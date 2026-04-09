const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const ROOT = __dirname;

function loadEnvFile() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, 'utf8');
  content.split(/\r?\n/).forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const separator = trimmed.indexOf('=');
    if (separator === -1) return;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  });
}

loadEnvFile();

const PORT = Number(process.env.PORT || 3000);

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function sendText(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(payload);
}

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.html') return 'text/html; charset=utf-8';
  if (ext === '.css') return 'text/css; charset=utf-8';
  if (ext === '.js') return 'application/javascript; charset=utf-8';
  if (ext === '.json') return 'application/json; charset=utf-8';
  if (ext === '.md') return 'text/markdown; charset=utf-8';
  return 'application/octet-stream';
}

function parseRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) {
        reject(new Error('Request body too large.'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(new Error('Invalid JSON body.'));
      }
    });
    req.on('error', reject);
  });
}

function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Model did not return JSON.');
  }
  return JSON.parse(text.slice(start, end + 1));
}

async function fetchWithTimeout(url, options, timeoutMs = 9000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

const FALLBACK_QUESTIONS = [
  { category: 'Behavioral', text: 'Tell me about a time you handled a difficult stakeholder.' },
  { category: 'Behavioral', text: 'Describe a time you had to deliver under a tight deadline.' },
  { category: 'Behavioral', text: 'Tell me about a mistake you made and what you learned from it.' },
  { category: 'Technical', text: 'Explain a technical problem you solved recently.' },
  { category: 'Technical', text: 'How do you approach debugging when the issue is unclear?' },
  { category: 'Situational', text: 'How would you handle conflicting priorities from multiple team members?' },
  { category: 'Situational', text: 'What would you do if requirements kept changing mid-project?' },
  { category: 'General', text: 'Tell me about yourself and your recent work.' },
];

function shuffleArray(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

async function analyzeWithOpenRouter(payload) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;

  if (!apiKey || !model) {
    throw new Error('OPENROUTER_API_KEY or OPENROUTER_MODEL is missing in .env');
  }

  const fallbackModels = [
    model,
    'meta-llama/llama-3.2-3b-instruct:free',
  ].filter((value, index, list) => value && list.indexOf(value) === index);

  const { question, writeText, speakText, audio } = payload;
  const shouldSendAudio = Boolean(audio?.data && audio?.format === 'ogg' && !String(model).includes(':free'));
  const userContent = [
    {
      type: 'text',
      text: [
        'Analyze this interview answer and return JSON only.',
        `Question: ${question?.text || ''}`,
        `Written answer: ${writeText || ''}`,
        `Spoken transcript: ${speakText || ''}`,
        'Return keys: clarity, efficiency, grammar, overall, writingScore, speakingScore, strengths, improvements, corrections, issueSummary, feedback, writing, speaking.',
        'writing must include: score, grammar, structure, vocabulary, issues, suggestions, corrections, notes.',
        'speaking must include: score, fluency, delivery, concision, issues, suggestions, corrections, notes.',
        'Scores must be integers 1-100. Keep issueSummary and suggestions concise.',
        shouldSendAudio ? 'Audio is included. Use it only for pacing, fluency, and spoken clarity observations.' : 'Do not expect audio input for this request.'
      ].join('\n')
    }
  ];

  if (shouldSendAudio) {
    userContent.push({
      type: 'input_audio',
      inputAudio: {
        data: audio.data,
        format: 'ogg'
      }
    });
  }

  let lastError = 'Unknown OpenRouter error';

  for (const candidateModel of fallbackModels) {
    const response = await fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://localhost:' + PORT,
        'X-Title': 'SpeakSharp'
      },
      body: JSON.stringify({
        model: candidateModel,
        messages: [
          {
            role: 'system',
            content: 'You are SpeakSharp, an interview coach. Return valid JSON only with the requested schema and no markdown.'
          },
          {
            role: 'user',
            content: userContent
          }
        ],
        temperature: 0.2,
        max_tokens: 1200
      })
    }, 8000);

    if (!response.ok) {
      lastError = `Model ${candidateModel} failed with HTTP ${response.status}: ${await response.text()}`;
      continue;
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    const text = typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content.map(part => part?.text || '').join('\n')
        : '';

    try {
      return extractJson(text);
    } catch (error) {
      lastError = `Model ${candidateModel} returned invalid JSON.`;
    }
  }

  throw new Error(lastError);
}

async function generateQuestionsWithOpenRouter(payload) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) {
    return {
      questions: shuffleArray(FALLBACK_QUESTIONS).slice(0, payload.count || 5),
      source: 'fallback',
    };
  }

  const fallbackModels = [
    model,
    'meta-llama/llama-3.2-3b-instruct:free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'openrouter/free',
  ].filter((value, index, list) => value && list.indexOf(value) === index);

  const { profile, count = 5 } = payload;
  const prompt = [
    'Generate interview questions as JSON only.',
    `Name: ${profile?.name || ''}`,
    `Designation: ${profile?.role || ''}`,
    `Role level: ${profile?.level || ''}`,
    `Total years of experience: ${profile?.experience || ''}`,
    `Return exactly ${count} interview questions.`,
    'Output shape: {"questions":[{"category":"Behavioral|Technical|Situational|General","text":"..."}]}',
    'Questions must fit the candidate profile, reflect the role level, and vary across categories.',
  ].join('\n');

  let lastError = 'Question generation failed.';
  for (const candidateModel of fallbackModels) {
    const response = await fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://localhost:' + PORT,
        'X-Title': 'SpeakSharp'
      },
      body: JSON.stringify({
        model: candidateModel,
        messages: [
          {
            role: 'system',
            content: 'You generate interview questions. Return valid JSON only with no markdown.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.5,
        max_tokens: 500
      })
    }, 7000);

    if (!response.ok) {
      lastError = `Model ${candidateModel} failed with HTTP ${response.status}: ${await response.text()}`;
      continue;
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    const text = typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content.map(part => part?.text || '').join('\n')
        : '';

    try {
      const parsed = extractJson(text);
      if (Array.isArray(parsed.questions) && parsed.questions.length >= count) {
        return {
          questions: parsed.questions.slice(0, count),
          source: candidateModel,
        };
      }
      lastError = `Model ${candidateModel} returned an invalid question list.`;
    } catch (error) {
      lastError = `Model ${candidateModel} returned invalid JSON.`;
    }
  }

  return {
    questions: shuffleArray(FALLBACK_QUESTIONS).slice(0, count),
    source: 'fallback',
    error: lastError,
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === 'GET' && url.pathname === '/api/status') {
      sendJson(res, 200, {
        aiConfigured: Boolean(process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_MODEL),
        model: process.env.OPENROUTER_MODEL || ''
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/analyze') {
      const body = await parseRequestBody(req);
      const analysis = await analyzeWithOpenRouter(body);
      sendJson(res, 200, analysis);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/generate-questions') {
      const body = await parseRequestBody(req);
      const result = await generateQuestionsWithOpenRouter(body);
      sendJson(res, 200, result);
      return;
    }

    if (req.method !== 'GET') {
      sendText(res, 405, 'Method not allowed');
      return;
    }

    const requestedPath = url.pathname === '/' ? '/index.html' : url.pathname;
    const safePath = path.normalize(requestedPath).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(ROOT, safePath);

    if (!filePath.startsWith(ROOT)) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    if (path.basename(filePath).startsWith('.')) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      sendText(res, 404, 'Not found');
      return;
    }

    res.writeHead(200, { 'Content-Type': getContentType(filePath) });
    fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    console.error('[server error]', error.message);
    sendText(res, 500, 'Server error');
  }
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
