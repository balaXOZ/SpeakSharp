const STORAGE_KEYS = {
  history: 'interviewHistory',
  session: 'interviewCurrentSession'
};

const QUESTIONS_PER_INTERVIEW = 5;
const EMPTY_TRANSCRIPT_TEXT = 'Your speech will appear here...';

const allQuestions = [
  { category: 'Behavioral', text: 'Tell me about a time you had to work with a difficult colleague.' },
  { category: 'Behavioral', text: 'Describe a situation where you had to meet a tight deadline.' },
  { category: 'Behavioral', text: 'Tell me about a time you failed and how you handled it.' },
  { category: 'Behavioral', text: "Describe a project you're proud of completing." },
  { category: 'Behavioral', text: 'Tell me about a time you had to adapt to change.' },
  { category: 'Behavioral', text: 'Describe a time you showed leadership.' },
  { category: 'Behavioral', text: 'Tell me about a goal you achieved and how you did it.' },
  { category: 'Behavioral', text: 'Describe a situation where you had to resolve a conflict.' },
  { category: 'Technical', text: 'Explain a complex technical concept in simple terms.' },
  { category: 'Technical', text: 'Describe your approach to debugging a problem.' },
  { category: 'Technical', text: 'How do you stay updated with new technologies?' },
  { category: 'Technical', text: 'Describe your experience with version control systems.' },
  { category: 'Situational', text: 'How would you handle a project with unclear requirements?' },
  { category: 'Situational', text: 'What would you do if you disagreed with your manager?' },
  { category: 'Situational', text: 'How would you prioritize multiple urgent tasks?' },
  { category: 'Situational', text: 'How would you handle receiving negative feedback?' },
  { category: 'General', text: 'Tell me about yourself.' },
  { category: 'General', text: 'What are your greatest strengths and weaknesses?' },
  { category: 'General', text: 'Why do you want to work here?' },
  { category: 'General', text: 'Where do you see yourself in 5 years?' },
  { category: 'General', text: 'What motivates you professionally?' },
  { category: 'General', text: 'How do you handle pressure?' }
];

let recognition = null;
let isRecording = false;
let manualStop = false;
let mediaRecorder = null;
let mediaStream = null;
let pendingAudioChunks = [];
let answerAudio = new Map();
let history = loadHistory();
let session = null;

const elements = {
  startScreen: document.getElementById('startScreen'),
  questionScreen: document.getElementById('questionScreen'),
  resultsScreen: document.getElementById('resultsScreen'),
  progressBar: document.getElementById('progressBar'),
  headerScore: document.getElementById('headerScore'),
  headerScoreValue: document.getElementById('headerScoreValue'),
  aiStatusBadge: document.getElementById('aiStatusBadge'),
  currentQ: document.getElementById('currentQ'),
  totalQ: document.getElementById('totalQ'),
  questionCategory: document.getElementById('questionCategory'),
  questionText: document.getElementById('questionText'),
  questionProgressLabel: document.getElementById('questionProgressLabel'),
  questionCompletedLabel: document.getElementById('questionCompletedLabel'),
  stepFocusLabel: document.getElementById('stepFocusLabel'),
  stepWrite: document.getElementById('stepWrite'),
  stepSpeak: document.getElementById('stepSpeak'),
  stepDone: document.getElementById('stepDone'),
  writeSection: document.getElementById('writeSection'),
  speakSection: document.getElementById('speakSection'),
  responseText: document.getElementById('responseText'),
  wordCount: document.getElementById('wordCount'),
  transcript: document.getElementById('transcript'),
  prevBtn: document.getElementById('prevBtn'),
  nextBtn: document.getElementById('nextBtn'),
  finalScore: document.getElementById('finalScore'),
  breakdownList: document.getElementById('breakdownList'),
  historyList: document.getElementById('historyList'),
  loading: document.getElementById('loading'),
  errorMessage: document.getElementById('errorMessage'),
  writeCoachLive: document.getElementById('writeCoachLive'),
  speakCoachLive: document.getElementById('speakCoachLive'),
  writingSignals: document.getElementById('writingSignals'),
  speakingSignals: document.getElementById('speakingSignals'),
  writingMicroFeedback: document.getElementById('writingMicroFeedback'),
  speakingMicroFeedback: document.getElementById('speakingMicroFeedback'),
  recordingHint: document.getElementById('recordingHint'),
  startBtn: document.getElementById('startBtn'),
  candidateName: document.getElementById('candidateName'),
  candidateRole: document.getElementById('candidateRole'),
  candidateLevel: document.getElementById('candidateLevel'),
  candidateExperience: document.getElementById('candidateExperience'),
  resumeBtn: document.getElementById('resumeBtn'),
  discardSessionBtn: document.getElementById('discardSessionBtn'),
  resumePanel: document.getElementById('resumePanel'),
  resumeNote: document.getElementById('resumeNote'),
  resumeMeta: document.getElementById('resumeMeta'),
  submitWriteBtn: document.getElementById('submitWriteBtn'),
  submitSpeakBtn: document.getElementById('submitSpeakBtn'),
  resetTranscriptBtn: document.getElementById('resetTranscriptBtn'),
  recordBtn: document.getElementById('recordBtn'),
  newInterviewBtn: document.getElementById('newInterviewBtn'),
  backToStartBtn: document.getElementById('backToStartBtn')
};

function createEmptyAnswer() {
  return {
    write: '',
    speak: '',
    analysis: null,
    transcriptConfidence: null
  };
}

function createNewSession() {
  answerAudio = new Map();
  return {
    profile: {
      name: '',
      role: '',
      level: '',
      experience: ''
    },
    questions: [],
    currentIndex: 0,
    answers: Array.from({ length: QUESTIONS_PER_INTERVIEW }, createEmptyAnswer),
    completed: false,
    updatedAt: new Date().toISOString()
  };
}

function sanitizeStoredSession(rawSession) {
  if (!rawSession || !Array.isArray(rawSession.questions) || !Array.isArray(rawSession.answers)) {
    return null;
  }

  if (rawSession.questions.length !== QUESTIONS_PER_INTERVIEW) {
    return null;
  }

  return {
    profile: {
      name: String(rawSession.profile?.name || ''),
      role: String(rawSession.profile?.role || ''),
      level: String(rawSession.profile?.level || ''),
      experience: String(rawSession.profile?.experience || '')
    },
    questions: rawSession.questions.map(item => ({
      category: String(item.category || 'General'),
      text: String(item.text || '')
    })),
    currentIndex: clampIndex(Number(rawSession.currentIndex) || 0),
    answers: rawSession.answers.slice(0, QUESTIONS_PER_INTERVIEW).map(answer => ({
      write: String(answer?.write || ''),
      speak: String(answer?.speak || ''),
      analysis: sanitizeAnalysis(answer?.analysis),
      transcriptConfidence: typeof answer?.transcriptConfidence === 'number' ? answer.transcriptConfidence : null
    })),
    completed: Boolean(rawSession.completed),
    updatedAt: rawSession.updatedAt || new Date().toISOString()
  };
}

function sanitizeAnalysis(rawAnalysis) {
  if (!rawAnalysis) return null;

  const sanitizeDetail = detail => ({
    score: Number(detail?.score) || 0,
    grammar: Number(detail?.grammar) || 0,
    structure: Number(detail?.structure) || 0,
    vocabulary: Number(detail?.vocabulary) || 0,
    fluency: Number(detail?.fluency) || 0,
    delivery: Number(detail?.delivery) || 0,
    concision: Number(detail?.concision) || 0,
    issues: Array.isArray(detail?.issues) ? detail.issues.map(String) : [],
    suggestions: Array.isArray(detail?.suggestions) ? detail.suggestions.map(String) : [],
    corrections: Array.isArray(detail?.corrections) ? detail.corrections.map(String) : [],
    notes: Array.isArray(detail?.notes) ? detail.notes.map(String) : []
  });

  return {
    clarity: Number(rawAnalysis.clarity) || 0,
    efficiency: Number(rawAnalysis.efficiency) || 0,
    grammar: Number(rawAnalysis.grammar) || 0,
    overall: Number(rawAnalysis.overall) || 0,
    writingScore: Number(rawAnalysis.writingScore) || 0,
    speakingScore: Number(rawAnalysis.speakingScore) || 0,
    strengths: Array.isArray(rawAnalysis.strengths) ? rawAnalysis.strengths.map(String) : [],
    improvements: Array.isArray(rawAnalysis.improvements) ? rawAnalysis.improvements.map(String) : [],
    corrections: Array.isArray(rawAnalysis.corrections) ? rawAnalysis.corrections.map(String) : [],
    issueSummary: Array.isArray(rawAnalysis.issueSummary) ? rawAnalysis.issueSummary.map(String) : [],
    feedback: String(rawAnalysis.feedback || ''),
    writing: sanitizeDetail(rawAnalysis.writing),
    speaking: sanitizeDetail(rawAnalysis.speaking)
  };
}

function clampIndex(index) {
  return Math.max(0, Math.min(QUESTIONS_PER_INTERVIEW - 1, index));
}

function ensureAnswersLength(currentSession) {
  while (currentSession.answers.length < QUESTIONS_PER_INTERVIEW) {
    currentSession.answers.push(createEmptyAnswer());
  }
}

function ensureAnswer(index) {
  ensureAnswersLength(session);
  if (!session.answers[index]) {
    session.answers[index] = createEmptyAnswer();
  }
  return session.answers[index];
}

function shuffleArray(arr) {
  const shuffled = [...arr];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
  }
  return shuffled;
}

function countWords(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeQuestion(item) {
  return {
    category: String(item?.category || 'General'),
    text: String(item?.text || '')
  };
}

function buildProfileQuestions(profile) {
  const role = profile?.role?.trim() || 'your target role';
  const level = profile?.level?.trim() || 'professional';
  const experience = profile?.experience?.trim() || 'your experience level';

  return [
    {
      category: 'General',
      text: `Tell me about yourself and summarize your experience as a ${level} ${role}.`
    },
    {
      category: 'Technical',
      text: `Describe a technical challenge you handled as a ${level} ${role} and explain the result.`
    },
    {
      category: 'Behavioral',
      text: `Tell me about a time you had to perform at the expectations of a ${level} ${role} during your ${experience} years of experience.`
    },
    {
      category: 'Situational',
      text: `If you joined as a ${level} ${role}, how would you handle unclear requirements in a new project?`
    },
    {
      category: 'Behavioral',
      text: `Describe an achievement from your ${experience} years of experience that best shows your fit for a ${level} ${role} role.`
    }
  ];
}

function renderTranscript(text, interim = '') {
  elements.transcript.textContent = '';

  if (!text && !interim) {
    const placeholder = document.createElement('span');
    placeholder.className = 'transcript-placeholder';
    placeholder.textContent = EMPTY_TRANSCRIPT_TEXT;
    elements.transcript.appendChild(placeholder);
    return;
  }

  if (text) {
    elements.transcript.appendChild(document.createTextNode(text));
  }

  if (interim) {
    const interimNode = document.createElement('span');
    interimNode.style.color = 'var(--muted)';
    interimNode.textContent = interim;
    elements.transcript.appendChild(interimNode);
  }
}

function getAnswerAudioKey(index = session?.currentIndex) {
  return session ? `${session.updatedAt}:${index}` : `draft:${index ?? 0}`;
}

function setAnswerAudio(index, audio) {
  answerAudio.set(getAnswerAudioKey(index), audio);
}

function getAnswerAudio(index) {
  return answerAudio.get(getAnswerAudioKey(index)) || null;
}

function showError(message) {
  elements.errorMessage.textContent = message;
  elements.errorMessage.classList.add('show');
  window.clearTimeout(showError.timeoutId);
  showError.timeoutId = window.setTimeout(() => {
    elements.errorMessage.classList.remove('show');
  }, 4000);
}

async function refreshAiStatus() {
  try {
    const response = await fetch('/api/status');
    if (!response.ok) {
      throw new Error('Status unavailable');
    }

    const data = await response.json();
    if (data.aiConfigured) {
      elements.aiStatusBadge.textContent = data.model
        ? `AI Active: ${data.model}`
        : 'AI Analysis Active';
      elements.aiStatusBadge.className = 'ai-status-badge active';
    } else {
      elements.aiStatusBadge.textContent = 'AI Off';
      elements.aiStatusBadge.className = 'ai-status-badge';
    }
  } catch (error) {
    elements.aiStatusBadge.textContent = 'Server Offline';
    elements.aiStatusBadge.className = 'ai-status-badge offline';
  }
}

function hideError() {
  elements.errorMessage.classList.remove('show');
}

function setQuestionScreenVisible(isVisible) {
  elements.questionScreen.hidden = !isVisible;
}

function setHeaderProgressVisible(isVisible) {
  elements.progressBar.hidden = !isVisible;
}

function setHeaderScoreValue(score) {
  if (score === null) {
    elements.headerScore.hidden = true;
    elements.headerScoreValue.textContent = '--';
    elements.headerScoreValue.className = 'header-score-value';
    return;
  }

  elements.headerScore.hidden = false;
  elements.headerScoreValue.textContent = score;
  elements.headerScoreValue.className = `header-score-value ${getScoreClass(score)}`;
}

function computeSessionAverage() {
  if (!session) return null;

  const scoredAnswers = session.answers
    .filter(answer => answer && answer.analysis)
    .map(answer => answer.analysis.overall);

  if (scoredAnswers.length === 0) return null;

  return Math.round(scoredAnswers.reduce((sum, score) => sum + score, 0) / scoredAnswers.length);
}

function updateHeaderScore() {
  setHeaderScoreValue(computeSessionAverage());
}

function updateWordCount() {
  elements.wordCount.textContent = `${countWords(elements.responseText.value)} / 300 words`;
  if (session) {
    const answer = ensureAnswer(session.currentIndex);
    renderWritingSignals(elements.responseText.value, session.questions[session.currentIndex], answer.write);
    updateCoachingFeedback(session.questions[session.currentIndex], {
      ...answer,
      write: elements.responseText.value
    });
  }
}

function updateButtons() {
  const answer = session ? session.answers[session.currentIndex] : null;
  const canProceed = Boolean(answer && answer.write && answer.speak && answer.analysis);
  elements.nextBtn.disabled = !canProceed;
  elements.prevBtn.disabled = !session || session.currentIndex === 0;
}

function updateStepIndicator(answer) {
  elements.stepWrite.className = 'step';
  elements.stepSpeak.className = 'step';
  elements.stepDone.className = 'step';

  if (answer.write) {
    elements.stepWrite.classList.add('completed');
    elements.stepWrite.innerHTML = '<i data-lucide="check-circle"></i> Write';
    elements.writeSection.classList.remove('show');
    elements.speakSection.classList.add('show');
    elements.stepFocusLabel.textContent = answer.speak
      ? 'Current step: Review feedback and continue'
      : 'Current step: Record your spoken answer';
  } else {
    elements.stepWrite.classList.add('active');
    elements.stepWrite.innerHTML = '<i data-lucide="pen-line"></i> Write';
    elements.writeSection.classList.add('show');
    elements.speakSection.classList.remove('show');
    elements.stepFocusLabel.textContent = 'Current step: Write your answer';
  }

  if (answer.speak) {
    elements.stepSpeak.classList.add('completed');
    elements.stepSpeak.innerHTML = '<i data-lucide="check-circle"></i> Speak';
  } else if (answer.write) {
    elements.stepSpeak.classList.add('active');
    elements.stepSpeak.innerHTML = '<i data-lucide="mic"></i> Speak';
  } else {
    elements.stepSpeak.innerHTML = '<i data-lucide="mic"></i> Speak';
  }

  if (answer.analysis) {
    elements.stepDone.classList.add('completed');
    elements.stepFocusLabel.textContent = 'Current step: Review feedback and move on';
  }
  elements.stepDone.innerHTML = '<i data-lucide="check-circle"></i> Done';
}

function saveSession() {
  if (!session || session.completed) {
    localStorage.removeItem(STORAGE_KEYS.session);
    updateResumeControls();
    return;
  }

  session.updatedAt = new Date().toISOString();
  localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(session));
  updateResumeControls();
}

function loadSavedSession() {
  try {
    return sanitizeStoredSession(JSON.parse(localStorage.getItem(STORAGE_KEYS.session) || 'null'));
  } catch (error) {
    return null;
  }
}

function discardSavedSession() {
  session = null;
  localStorage.removeItem(STORAGE_KEYS.session);
  updateResumeControls();
  resetToStartScreen();
}

function updateResumeControls() {
  const savedSession = loadSavedSession();
  const hasSavedSession = Boolean(savedSession);

  elements.resumeBtn.hidden = !hasSavedSession;
  elements.discardSessionBtn.hidden = !hasSavedSession;
  elements.resumePanel.hidden = !hasSavedSession;

  if (hasSavedSession) {
    const completedCount = savedSession.answers.filter(answer => answer?.analysis).length;
    const updatedLabel = new Date(savedSession.updatedAt).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
    elements.resumeMeta.textContent = `Last saved ${updatedLabel} • Question ${savedSession.currentIndex + 1} • ${completedCount}/${QUESTIONS_PER_INTERVIEW} completed`;
  } else {
    elements.resumeMeta.textContent = '';
  }
}

function loadHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

function saveHistory() {
  localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
}

function getCandidateProfileFromForm() {
  return {
    name: elements.candidateName.value.trim(),
    role: elements.candidateRole.value.trim(),
    level: elements.candidateLevel.value.trim(),
    experience: elements.candidateExperience.value.trim()
  };
}

function setCandidateProfileForm(profile) {
  elements.candidateName.value = profile?.name || '';
  elements.candidateRole.value = profile?.role || '';
  elements.candidateLevel.value = profile?.level || '';
  elements.candidateExperience.value = profile?.experience || '';
}

function buildListHtml(items, className, emptyLabel) {
  if (!Array.isArray(items) || items.length === 0) {
    return `<li class="${className} muted-text">${escapeHtml(emptyLabel)}</li>`;
  }

  return items.map(item => `<li class="${className}">${escapeHtml(item)}</li>`).join('');
}

function buildSignalListHtml(items) {
  return items.map(item => `<span class="signal-pill ${escapeHtml(item.tone)}">${escapeHtml(item.label)}</span>`).join('');
}

function buildBreakdownHtml(item) {
  if (!item.analysis) {
    return '<span class="mini-score">Pending</span>';
  }

  const topIssues = (item.analysis.issueSummary || []).slice(0, 2);
  const extraIssues = (item.analysis.issueSummary || []).slice(2);

  return `
    <div class="score-metrics">
      <span class="mini-score ${getScoreClass(item.analysis.clarity)}">Clarity ${item.analysis.clarity}</span>
      <span class="mini-score ${getScoreClass(item.analysis.efficiency)}">Efficiency ${item.analysis.efficiency}</span>
      <span class="mini-score ${getScoreClass(item.analysis.grammar)}">Grammar ${item.analysis.grammar}</span>
      <span class="mini-score ${getScoreClass(item.analysis.overall)}">Overall ${item.analysis.overall}</span>
      <span class="mini-score ${getScoreClass(item.analysis.writingScore || 0)}">Writing ${item.analysis.writingScore || 0}</span>
      <span class="mini-score ${getScoreClass(item.analysis.speakingScore || 0)}">Speaking ${item.analysis.speakingScore || 0}</span>
    </div>
    <div class="issue-stack">
      <div class="issue-heading">Top issues</div>
      <ul class="analysis-list compact">
        ${buildListHtml(topIssues, 'analysis-item', 'No major issues detected.')}
      </ul>
    </div>
    <details class="analysis-details">
      <summary>Show more</summary>
      ${extraIssues.length ? `<div class="analysis-summary"><strong>Additional issues:</strong> ${escapeHtml(extraIssues.join(' '))}</div>` : ''}
      <div class="analysis-grid">
        <section class="analysis-panel">
          <h4>Writing</h4>
          <div class="score-metrics compact">
            <span class="mini-score ${getScoreClass(item.analysis.writing?.grammar || 0)}">Grammar ${item.analysis.writing?.grammar || 0}</span>
            <span class="mini-score ${getScoreClass(item.analysis.writing?.structure || 0)}">Structure ${item.analysis.writing?.structure || 0}</span>
            <span class="mini-score ${getScoreClass(item.analysis.writing?.vocabulary || 0)}">Vocabulary ${item.analysis.writing?.vocabulary || 0}</span>
          </div>
          <ul class="analysis-list">
            ${buildListHtml(item.analysis.writing?.issues, 'analysis-item', 'No major writing issues detected.')}
          </ul>
          <ul class="analysis-list">
            ${buildListHtml(item.analysis.writing?.corrections, 'analysis-item hint', 'No writing corrections suggested.')}
          </ul>
        </section>
        <section class="analysis-panel">
          <h4>Speaking</h4>
          <div class="score-metrics compact">
            <span class="mini-score ${getScoreClass(item.analysis.speaking?.fluency || 0)}">Fluency ${item.analysis.speaking?.fluency || 0}</span>
            <span class="mini-score ${getScoreClass(item.analysis.speaking?.delivery || 0)}">Delivery ${item.analysis.speaking?.delivery || 0}</span>
            <span class="mini-score ${getScoreClass(item.analysis.speaking?.concision || 0)}">Concision ${item.analysis.speaking?.concision || 0}</span>
          </div>
          <ul class="analysis-list">
            ${buildListHtml(item.analysis.speaking?.issues, 'analysis-item', 'No major speaking issues detected from the transcript.')}
          </ul>
          <ul class="analysis-list">
            ${buildListHtml(item.analysis.speaking?.suggestions, 'analysis-item hint', 'No extra speaking suggestions.')}
          </ul>
        </section>
      </div>
      <div class="analysis-summary">
        <strong>Strengths:</strong> ${escapeHtml((item.analysis.strengths || []).join(' '))}
      </div>
      <div class="analysis-summary">
        <strong>Focus Next:</strong> ${escapeHtml((item.analysis.improvements || []).join(' '))}
      </div>
      <div class="score-feedback">${escapeHtml(item.analysis.feedback || '')}</div>
    </details>
  `;
}

function renderHistory() {
  if (history.length === 0) {
    elements.historyList.innerHTML = '<p class="muted-text">No saved interview history yet.</p>';
    return;
  }

  elements.historyList.innerHTML = history.map(item => `
    <div class="history-item">
      <div class="history-header">
        <span class="history-date">${new Date(item.date).toLocaleDateString()}</span>
        <span class="history-score-big ${getScoreClass(item.score)}">${item.score}</span>
      </div>
      <div class="history-questions">${item.questions} questions completed</div>
      ${Array.isArray(item.breakdown) ? `
        <details class="history-details">
          <summary>View breakdown</summary>
          ${item.breakdown.map(question => `
            <div class="history-question">
              <div>${escapeHtml(question.category)}: ${escapeHtml(question.question)}</div>
              <div class="score-metrics">
                <span class="mini-score ${question.analysis ? getScoreClass(question.analysis.clarity) : ''}">Clarity ${question.analysis ? question.analysis.clarity : '--'}</span>
                <span class="mini-score ${question.analysis ? getScoreClass(question.analysis.efficiency) : ''}">Efficiency ${question.analysis ? question.analysis.efficiency : '--'}</span>
                <span class="mini-score ${question.analysis ? getScoreClass(question.analysis.grammar) : ''}">Grammar ${question.analysis ? question.analysis.grammar : '--'}</span>
                <span class="mini-score ${question.analysis ? getScoreClass(question.analysis.overall) : ''}">Overall ${question.analysis ? question.analysis.overall : '--'}</span>
                <span class="mini-score ${question.analysis ? getScoreClass(question.analysis.writingScore || 0) : ''}">Writing ${question.analysis ? question.analysis.writingScore || '--' : '--'}</span>
                <span class="mini-score ${question.analysis ? getScoreClass(question.analysis.speakingScore || 0) : ''}">Speaking ${question.analysis ? question.analysis.speakingScore || '--' : '--'}</span>
              </div>
              ${Array.isArray(question.analysis?.issueSummary) && question.analysis.issueSummary.length > 0 ? `
                <div class="score-feedback">${escapeHtml(question.analysis.issueSummary.join(' '))}</div>
              ` : ''}
            </div>
          `).join('')}
        </details>
      ` : ''}
    </div>
  `).join('');
}

function resetToStartScreen() {
  setQuestionScreenVisible(false);
  elements.resultsScreen.classList.remove('show');
  setHeaderProgressVisible(false);
  elements.startScreen.hidden = false;
  hideError();
  setHeaderScoreValue(null);
  renderTranscript('');
  setCandidateProfileForm(session?.profile || loadSavedSession()?.profile || { name: '', role: '', level: '', experience: '' });
}

function openInterview(currentSession) {
  session = currentSession;
  ensureAnswersLength(session);
  session.currentIndex = clampIndex(session.currentIndex);

  elements.totalQ.textContent = QUESTIONS_PER_INTERVIEW;
  elements.startScreen.hidden = true;
  elements.resultsScreen.classList.remove('show');
  setQuestionScreenVisible(true);
  setHeaderProgressVisible(true);

  loadQuestion(session.currentIndex);
  saveSession();
}

async function generateQuestions(profile) {
  const response = await fetch('/api/generate-questions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      profile,
      count: QUESTIONS_PER_INTERVIEW
    })
  });

  if (!response.ok) {
    throw new Error(await response.text() || `HTTP ${response.status}`);
  }

  const data = await response.json();
  if (!Array.isArray(data.questions) || data.questions.length !== QUESTIONS_PER_INTERVIEW) {
    throw new Error('Question generation returned an invalid payload.');
  }

  return data.questions.map(normalizeQuestion);
}

async function personalizePendingQuestions(targetSession, profile) {
  try {
    const generatedQuestions = await generateQuestions(profile);

    if (session !== targetSession || session.completed) {
      return;
    }

    const mergedQuestions = [...session.questions];
    for (let index = 1; index < QUESTIONS_PER_INTERVIEW; index += 1) {
      const answer = session.answers[index];
      if (!answer?.write && !answer?.speak && !answer?.analysis) {
        mergedQuestions[index] = generatedQuestions[index];
      }
    }

    session.questions = mergedQuestions.map(normalizeQuestion);
    saveSession();

    if (!elements.questionScreen.hidden) {
      loadQuestion(session.currentIndex);
    }
  } catch (error) {
    // Keep the instant local questions when AI generation is slow or unavailable.
  }
}

async function startInterview() {
  const profile = getCandidateProfileFromForm();
  if (!profile.name || !profile.role || !profile.level || !profile.experience) {
    showError('Please enter your name, designation, role level, and years of experience.');
    return;
  }

  const nextSession = createNewSession();
  nextSession.profile = profile;
  nextSession.questions = buildProfileQuestions(profile);
  openInterview(nextSession);
  personalizePendingQuestions(nextSession, profile);
}

function resumeInterview() {
  const savedSession = loadSavedSession();
  if (!savedSession) {
    updateResumeControls();
    showError('No saved interview was found.');
    return;
  }

  openInterview(savedSession);
}

function loadQuestion(index) {
  const question = session.questions[index];
  const answer = ensureAnswer(index);

  elements.currentQ.textContent = index + 1;
  elements.questionCategory.textContent = question.category;
  elements.questionText.textContent = question.text;
  elements.questionProgressLabel.textContent = `Question ${index + 1} of ${QUESTIONS_PER_INTERVIEW}`;
  elements.questionCompletedLabel.textContent = `${session.answers.filter(item => item?.analysis).length} completed`;
  elements.responseText.value = answer.write;
  updateWordCount();
  renderTranscript(answer.speak);
  updateStepIndicator(answer);
  renderWritingSignals(answer.write, question, answer.write);
  renderSpeakingSignals(answer.speak, question, answer.transcriptConfidence);
  updateCoachingFeedback(question, answer);
  updateButtons();
  updateHeaderScore();
  hideError();
  lucide.createIcons();
}

function getWritingSignals(text, question, submittedText = '') {
  const sentences = splitSentences(text);
  const punctuationOk = !text.trim() || /[.!?]$/.test(text.trim());
  const hasTransition = /\b(first|then|because|so|finally|after that|as a result|however)\b/i.test(text);
  const onTopic = text.trim() ? analyzeClarityScore(text, question) >= 68 : false;

  return [
    { label: `${sentences.length} sentence${sentences.length === 1 ? '' : 's'}`, tone: sentences.length >= 3 && sentences.length <= 5 ? 'good' : 'neutral' },
    { label: punctuationOk ? 'Ending punctuation looks good' : 'Add ending punctuation', tone: punctuationOk ? 'good' : 'warn' },
    { label: hasTransition ? 'Includes transition wording' : 'Add a transition word', tone: hasTransition ? 'good' : 'warn' },
    { label: submittedText || !text.trim() ? (onTopic ? 'Answer sounds on-topic' : 'State the outcome more directly') : 'Aim for a clear outcome and lesson', tone: onTopic ? 'good' : 'neutral' }
  ];
}

function renderWritingSignals(text, question, submittedText = '') {
  elements.writingSignals.innerHTML = buildSignalListHtml(getWritingSignals(text, question, submittedText));
}

function getSpeakingSignals(text, question, transcriptConfidence = null) {
  const fillerCount = getFillerMatches(text).length;
  const firstSentence = splitSentences(text)[0] || text;
  const directnessGood = text.trim() ? analyzeClarityScore(firstSentence, question) >= 62 : false;
  const confidenceLabel = transcriptConfidence === null
    ? 'Transcript confidence unavailable'
    : transcriptConfidence >= 0.75
      ? `Transcript confidence ${Math.round(transcriptConfidence * 100)}%`
      : `Low transcript confidence ${Math.round(transcriptConfidence * 100)}%`;

  return [
    { label: `Filler words ${fillerCount}`, tone: fillerCount === 0 ? 'good' : fillerCount <= 2 ? 'neutral' : 'warn' },
    { label: directnessGood ? 'Opening sounds direct' : 'Answer the question earlier', tone: directnessGood ? 'good' : 'warn' },
    { label: confidenceLabel, tone: transcriptConfidence === null ? 'neutral' : transcriptConfidence >= 0.75 ? 'good' : 'warn' }
  ];
}

function renderSpeakingSignals(text, question, transcriptConfidence = null) {
  elements.speakingSignals.innerHTML = buildSignalListHtml(getSpeakingSignals(text, question, transcriptConfidence));
}

function updateCoachingFeedback(question, answer) {
  const writtenWords = countWords(answer.write);
  const spokenWords = countWords(answer.speak);
  const categoryTone = question.category === 'Technical'
    ? 'Define the problem, your method, and the result.'
    : question.category === 'Situational'
      ? 'State the situation, your decision, and the outcome.'
      : 'Use a short STAR structure with a concrete result.';

  if (!answer.write) {
    elements.writeCoachLive.textContent = categoryTone;
    elements.writingMicroFeedback.textContent = writtenWords < 20
      ? 'Write a focused answer with an outcome and lesson.'
      : 'Tighten the answer so each sentence adds a useful detail.';
  } else {
    elements.writeCoachLive.textContent = `Written answer saved at ${writtenWords} words.`;
    elements.writingMicroFeedback.textContent = answer.analysis?.writing?.issues?.[0]
      || 'Written step complete. Revisit only if you want a cleaner structure.';
  }

  if (!answer.write) {
    elements.speakCoachLive.textContent = 'Finish the writing step before recording.';
    elements.speakingMicroFeedback.textContent = 'Speaking feedback will unlock after the written answer is submitted.';
  } else if (!answer.speak) {
    elements.speakCoachLive.textContent = 'Speak for 20-40 seconds and lead with the answer.';
    elements.speakingMicroFeedback.textContent = 'Keep the first sentence direct and reduce filler words.';
  } else {
    elements.speakCoachLive.textContent = `Transcript captured at ${spokenWords} words.`;
    elements.speakingMicroFeedback.textContent = answer.analysis?.speaking?.issues?.[0]
      || 'Spoken step complete. Aim for the same directness on the next answer.';
  }

  elements.recordingHint.textContent = isRecording
    ? 'Recording in progress. Click to stop.'
    : answer.write
      ? 'Click to start or stop recording'
      : 'Submit the written answer to unlock speaking';
}

function getScoreClass(score) {
  if (score >= 80) return 'good';
  if (score >= 60) return 'medium';
  return 'poor';
}

function clampScore(score) {
  return Math.max(1, Math.min(100, Math.round(score)));
}

function getUniqueWords(text) {
  return new Set(text.toLowerCase().match(/[a-z']+/g) || []);
}

function splitSentences(text) {
  return text
    .split(/[.!?]+/)
    .map(part => part.trim())
    .filter(Boolean);
}

function getFillerMatches(text) {
  return text.toLowerCase().match(/\b(um+|uh+|like|you know|sort of|kind of|basically|actually|literally|right\?|i mean|so yeah|and stuff|anyway)\b/g) || [];
}

function getConsecutiveRepeatMatches(text) {
  return text.toLowerCase().match(/\b([a-z']+)\s+\1\b/g) || [];
}

function findGrammarCorrections(text) {
  const corrections = [];
  const typoMap = [
    ['dont', "Use 'don't'."],
    ['cant', "Use 'can't'."],
    ['wont', "Use 'won't'."],
    ['didnt', "Use 'didn't'."],
    ['thier', "Use 'their' instead of 'thier'."],
    ['becuase', "Use 'because' instead of 'becuase'."],
    ['alot', "Use 'a lot' instead of 'alot'."],
    ['iam', "Use 'I am' instead of 'iam'."]
  ];

  if (/\bi\b/.test(text)) {
    corrections.push("Capitalize the pronoun 'I'.");
  }

  if (!/[.!?]$/.test(text.trim())) {
    corrections.push('End the response with clear punctuation.');
  }

  if (/\s{2,}/.test(text)) {
    corrections.push('Remove repeated spaces to improve readability.');
  }

  typoMap.forEach(([pattern, message]) => {
    if (new RegExp(`\\b${pattern}\\b`, 'i').test(text)) {
      corrections.push(message);
    }
  });

  return corrections;
}

function analyzeGrammarScore(text) {
  const sentences = splitSentences(text);
  const properStarts = sentences.filter(sentence => /^[A-Z]/.test(sentence)).length;
  const fillerCount = getFillerMatches(text).length;
  const punctuationBonus = /[.!?]$/.test(text) ? 8 : 0;
  const repeatPenalty = getConsecutiveRepeatMatches(text).length * 5;
  const correctionPenalty = findGrammarCorrections(text).length * 4;
  const sentenceRatio = sentences.length > 0 ? properStarts / sentences.length : 0;
  return clampScore(60 + sentenceRatio * 22 + punctuationBonus - fillerCount * 3 - repeatPenalty - correctionPenalty);
}

function analyzeClarityScore(text, question) {
  const words = countWords(text);
  const uniqueWords = getUniqueWords(text).size;
  const questionWords = getUniqueWords(question.text);
  const responseWords = getUniqueWords(text);
  let overlap = 0;

  questionWords.forEach(word => {
    if (responseWords.has(word)) overlap += 1;
  });

  const structureBonus = /\b(first|then|because|result|finally|learned)\b/i.test(text) ? 10 : 0;
  const overlapBonus = Math.min(15, overlap * 3);

  return clampScore(45 + Math.min(25, words * 0.7) + Math.min(15, uniqueWords * 0.35) + structureBonus + overlapBonus);
}

function analyzeEfficiencyScore(writeText, speakText) {
  const combined = `${writeText} ${speakText}`.trim();
  const totalWords = countWords(combined);
  const sentenceCount = combined.split(/[.!?]+/).filter(Boolean).length || 1;
  const averageSentenceLength = totalWords / sentenceCount;
  const conciseBonus = averageSentenceLength <= 20 ? 12 : Math.max(0, 12 - (averageSentenceLength - 20) * 1.5);
  const repetitionPenalty = Math.max(0, totalWords - getUniqueWords(combined).size * 1.4);

  return clampScore(55 + Math.min(20, totalWords * 0.35) + conciseBonus - repetitionPenalty);
}

function analyzeWritingDetail(question, writeText) {
  const sentences = splitSentences(writeText);
  const averageSentenceLength = countWords(writeText) / Math.max(sentences.length, 1);
  const grammarCorrections = findGrammarCorrections(writeText);
  const repeatedWords = getConsecutiveRepeatMatches(writeText);
  const transitionCount = (writeText.match(/\b(first|then|because|so|finally|after that|as a result)\b/gi) || []).length;
  const uniqueRatio = countWords(writeText) > 0 ? getUniqueWords(writeText).size / countWords(writeText) : 0;
  const issues = [];
  const suggestions = [];

  if (averageSentenceLength > 24) issues.push('Several written sentences are too long and may feel hard to follow.');
  if (sentences.length < 2) issues.push('The written answer reads like one block instead of a developed response.');
  if (grammarCorrections.length > 0) issues.push('There are small grammar or punctuation problems in the writing.');
  if (repeatedWords.length > 0) issues.push('Some words repeat back-to-back, which weakens polish.');
  if (transitionCount === 0) suggestions.push('Add transitions such as "first", "then", or "as a result" to improve flow.');
  if (uniqueRatio < 0.45) suggestions.push('Use more specific verbs and nouns to make the answer sound less generic.');

  const grammar = analyzeGrammarScore(writeText);
  const structure = clampScore(52 + transitionCount * 10 + Math.min(14, sentences.length * 5) - Math.max(0, averageSentenceLength - 22) * 1.6);
  const vocabulary = clampScore(50 + uniqueRatio * 55 + Math.min(10, analyzeClarityScore(writeText, question) / 12));
  const score = clampScore((grammar + structure + vocabulary) / 3);

  return {
    score,
    grammar,
    structure,
    vocabulary,
    issues: issues.slice(0, 3),
    suggestions: suggestions.slice(0, 3),
    corrections: grammarCorrections.slice(0, 4),
    notes: [
      transitionCount > 0 ? 'The writing uses at least some transition language.' : 'The writing would benefit from clearer transitions.'
    ]
  };
}

function analyzeSpeakingDetail(question, speakText) {
  const fillerCount = getFillerMatches(speakText).length;
  const repeatedWords = getConsecutiveRepeatMatches(speakText).length;
  const sentences = splitSentences(speakText);
  const totalWords = countWords(speakText);
  const averageSentenceLength = totalWords / Math.max(sentences.length, 1);
  const overlap = analyzeClarityScore(speakText, question);
  const issues = [];
  const suggestions = [];

  if (fillerCount >= 2) issues.push('The transcript shows filler words that may weaken fluency.');
  if (repeatedWords > 0) issues.push('There are repeated words, which often signals hesitation or restarts.');
  if (averageSentenceLength > 22) issues.push('The spoken answer may be running too long before reaching the point.');
  if (!/[.!?]/.test(speakText)) issues.push('The transcript has no clear pause markers, so delivery may sound rushed.');

  if (fillerCount > 0) suggestions.push('Pause briefly instead of filling space with words like "um" or "like".');
  if (averageSentenceLength > 20) suggestions.push('Break your spoken answer into shorter idea groups.');
  if (overlap < 70) suggestions.push('Answer the question more directly in the first sentence.');

  const fluency = clampScore(72 - fillerCount * 8 - repeatedWords * 6 + Math.min(10, totalWords * 0.2));
  const delivery = clampScore(58 + (/[.!?]/.test(speakText) ? 10 : 0) + Math.min(16, overlap / 6) - fillerCount * 3);
  const concision = clampScore(78 - Math.max(0, averageSentenceLength - 18) * 2.2 - Math.max(0, totalWords - 90) * 0.45);
  const score = clampScore((fluency + delivery + concision) / 3);

  return {
    score,
    fluency,
    delivery,
    concision,
    issues: issues.slice(0, 3),
    suggestions: suggestions.slice(0, 3),
    corrections: [],
    notes: ['Use this feedback to improve pacing, clarity, and directness in your spoken answer.']
  };
}

function buildFeedback(clarity, efficiency, grammar, writing, speaking) {
  const strengths = [];
  const improvements = [];
  const corrections = [...writing.corrections];
  const issueSummary = [...writing.issues, ...speaking.issues].slice(0, 4);

  if (clarity >= 75) strengths.push('Your answer stays on topic and is easy to follow.');
  else improvements.push('State the situation, action, and outcome more explicitly.');

  if (efficiency >= 75) strengths.push('You keep the response concise without losing key points.');
  else improvements.push('Trim repeated points and get to the main result faster.');

  if (grammar >= 75) strengths.push('Sentence structure and wording are mostly polished.');
  else improvements.push('Slow down and use cleaner sentence boundaries and punctuation.');

  if (writing.score >= 75) strengths.push('The written response is organized and reasonably polished.');
  else improvements.push('Strengthen the written structure with clearer transitions and cleaner sentence control.');

  if (speaking.score >= 75) strengths.push('The spoken transcript reads as confident and direct.');
  else improvements.push('Reduce filler words and break the spoken answer into shorter parts.');

  return {
    strengths: strengths.slice(0, 3),
    improvements: improvements.slice(0, 3),
    corrections: corrections.slice(0, 4),
    issueSummary,
    feedback: clarity >= 75 && efficiency >= 75 && grammar >= 75 && writing.score >= 75 && speaking.score >= 75
      ? 'Strong answer with good written structure and a direct spoken delivery.'
      : 'Useful practice answer; the next gains will come from cleaner grammar, tighter structure, and fewer speaking fillers.'
  };
}

async function analyzeAnswer(question, writeText, speakText) {
  const audio = getAnswerAudio(session.currentIndex);
  try {
    return await analyzeAnswerWithOpenRouter(question, writeText, speakText, audio);
  } catch (error) {
    showError('AI analysis unavailable — using local scoring.');
    refreshAiStatus();
  }

  return analyzeAnswerLocally(question, writeText, speakText);
}

async function enrichAnswerAnalysisInBackground(targetSession, index, question, writeText, speakText, transcriptConfidence) {
  try {
    const remoteAnalysis = await analyzeAnswerWithOpenRouter(question, writeText, speakText, getAnswerAudio(index));

    if (session !== targetSession) {
      return;
    }

    const currentAnswer = ensureAnswer(index);
    if (currentAnswer.write !== writeText || currentAnswer.speak !== speakText) {
      return;
    }

    currentAnswer.analysis = remoteAnalysis;
    currentAnswer.transcriptConfidence = transcriptConfidence;
    saveSession();

    if (session.currentIndex === index && !elements.questionScreen.hidden) {
      updateStepIndicator(currentAnswer);
      renderSpeakingSignals(currentAnswer.speak, session.questions[index], currentAnswer.transcriptConfidence);
      updateCoachingFeedback(session.questions[index], currentAnswer);
      updateButtons();
      updateHeaderScore();
      lucide.createIcons();
    }
  } catch (error) {
    // Keep the instant local analysis if AI refinement is slow or unavailable.
  }
}

async function analyzeAnswerLocally(question, writeText, speakText) {
  const combinedText = `${writeText} ${speakText}`.trim();
  const writing = analyzeWritingDetail(question, writeText);
  const speaking = analyzeSpeakingDetail(question, speakText);
  const clarity = analyzeClarityScore(combinedText, question);
  const efficiency = analyzeEfficiencyScore(writeText, speakText);
  const grammar = analyzeGrammarScore(combinedText);
  const overall = clampScore((clarity + efficiency + grammar + writing.score + speaking.score) / 5);
  const feedback = buildFeedback(clarity, efficiency, grammar, writing, speaking);

  return {
    clarity,
    efficiency,
    grammar,
    overall,
    writingScore: writing.score,
    speakingScore: speaking.score,
    strengths: feedback.strengths,
    improvements: feedback.improvements,
    corrections: feedback.corrections,
    issueSummary: feedback.issueSummary,
    feedback: feedback.feedback,
    writing,
    speaking
  };
}

async function blobToBase64(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(arrayBuffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function normalizeRemoteAnalysis(remote, fallback) {
  const local = fallback;
  const remoteWriting = remote?.writing || {};
  const remoteSpeaking = remote?.speaking || {};

  return sanitizeAnalysis({
    clarity: remote?.clarity ?? local.clarity,
    efficiency: remote?.efficiency ?? local.efficiency,
    grammar: remote?.grammar ?? local.grammar,
    overall: remote?.overall ?? local.overall,
    writingScore: remote?.writingScore ?? local.writingScore,
    speakingScore: remote?.speakingScore ?? local.speakingScore,
    strengths: Array.isArray(remote?.strengths) ? remote.strengths : local.strengths,
    improvements: Array.isArray(remote?.improvements) ? remote.improvements : local.improvements,
    corrections: Array.isArray(remote?.corrections) ? remote.corrections : local.corrections,
    issueSummary: Array.isArray(remote?.issueSummary) ? remote.issueSummary : local.issueSummary,
    feedback: String(remote?.feedback || local.feedback),
    writing: {
      ...local.writing,
      ...remoteWriting
    },
    speaking: {
      ...local.speaking,
      ...remoteSpeaking
    }
  });
}

async function analyzeAnswerWithOpenRouter(question, writeText, speakText, audio) {
  const fallback = await analyzeAnswerLocally(question, writeText, speakText);
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      question,
      writeText,
      speakText,
      audio: audio?.blob && audio?.format === 'ogg'
        ? {
            data: await blobToBase64(audio.blob),
            format: 'ogg'
          }
        : null
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || `HTTP ${response.status}`);
  }

  const data = await response.json();
  return normalizeRemoteAnalysis(data, fallback);
}

function stopRecordingUi() {
  isRecording = false;
  elements.recordBtn.classList.remove('recording');
  if (session) {
    const answer = ensureAnswer(session.currentIndex);
    updateCoachingFeedback(session.questions[session.currentIndex], answer);
    renderSpeakingSignals(answer.speak, session.questions[session.currentIndex], answer.transcriptConfidence);
  }
}

function getSupportedAudioMimeType() {
  if (!window.MediaRecorder) return '';
  const candidates = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus'];
  return candidates.find(type => MediaRecorder.isTypeSupported(type)) || '';
}

async function startAudioCapture() {
  const mimeType = getSupportedAudioMimeType();
  if (!mimeType) return;

  mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  pendingAudioChunks = [];
  mediaRecorder = new MediaRecorder(mediaStream, { mimeType });
  mediaRecorder.ondataavailable = event => {
    if (event.data && event.data.size > 0) {
      pendingAudioChunks.push(event.data);
    }
  };
  mediaRecorder.onstop = () => {
    if (pendingAudioChunks.length > 0) {
      const blob = new Blob(pendingAudioChunks, { type: mimeType });
      setAnswerAudio(session.currentIndex, {
        blob,
        format: mimeType.includes('ogg') ? 'ogg' : 'unsupported'
      });
    }
    pendingAudioChunks = [];
    if (mediaStream) {
      mediaStream.getTracks().forEach(track => track.stop());
      mediaStream = null;
    }
    mediaRecorder = null;
  };
  mediaRecorder.start();
}

function stopAudioCapture() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
}

function initSpeechRecognition() {
  if (!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
    elements.recordingHint.textContent = 'Speech input is not supported in this browser.';
    return;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-US';

  let accumulatedText = '';
  let confidenceScores = [];

  recognition.onstart = () => {
    accumulatedText = ensureAnswer(session.currentIndex).speak || '';
    confidenceScores = [];
  };

  recognition.onresult = event => {
    let final = '';
    let interim = '';

    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      if (event.results[index].isFinal) {
        final += `${event.results[index][0].transcript} `;
        if (typeof event.results[index][0].confidence === 'number') {
          confidenceScores.push(event.results[index][0].confidence);
        }
      } else {
        interim += event.results[index][0].transcript;
      }
    }

    if (final) {
      accumulatedText += final;
    }

    renderTranscript(accumulatedText.trim(), interim);
    const answer = ensureAnswer(session.currentIndex);
    answer.transcriptConfidence = confidenceScores.length
      ? confidenceScores.reduce((sum, score) => sum + score, 0) / confidenceScores.length
      : answer.transcriptConfidence;
    renderSpeakingSignals(`${accumulatedText.trim()} ${interim}`.trim(), session.questions[session.currentIndex], answer.transcriptConfidence);
  };

  recognition.onerror = event => {
    stopAudioCapture();
    stopRecordingUi();
    const errorMap = {
      'not-allowed': 'Microphone access was denied. Allow microphone access and try again.',
      'service-not-allowed': 'Microphone access is blocked in this browser.',
      'audio-capture': 'No microphone was detected. Check your microphone and try again.',
      'no-speech': 'No speech was detected. Try speaking a little louder and closer to the microphone.'
    };
    showError(errorMap[event.error] || `Speech recognition error: ${event.error}`);
  };

  recognition.onend = () => {
    if (!manualStop && isRecording) {
      try {
        recognition.start();
      } catch (error) {
        stopAudioCapture();
        stopRecordingUi();
      }
      return;
    }

    stopAudioCapture();
    stopRecordingUi();
  };
}

function toggleRecording() {
  if (!session) return;
  if (!recognition) initSpeechRecognition();
  if (!recognition) {
    showError('Speech input is not supported in this browser.');
    return;
  }

  if (isRecording) {
    manualStop = true;
    recognition.stop();
    stopAudioCapture();
    stopRecordingUi();
    return;
  }

  manualStop = false;
  try {
    startAudioCapture().catch(() => {
      setAnswerAudio(session.currentIndex, null);
    });
    recognition.start();
    isRecording = true;
    elements.recordBtn.classList.add('recording');
    updateCoachingFeedback(session.questions[session.currentIndex], ensureAnswer(session.currentIndex));
  } catch (error) {
    showError('Failed to start recording.');
  }
}

function resetTranscript() {
  if (!session) return;
  if (isRecording && recognition) {
    manualStop = true;
    recognition.stop();
  }
  stopAudioCapture();
  const answer = ensureAnswer(session.currentIndex);
  answer.speak = '';
  answer.analysis = null;
  answer.transcriptConfidence = null;
  setAnswerAudio(session.currentIndex, null);
  renderTranscript('');
  renderSpeakingSignals('', session.questions[session.currentIndex], null);
  updateStepIndicator(answer);
  updateCoachingFeedback(session.questions[session.currentIndex], answer);
  updateButtons();
  updateHeaderScore();
  saveSession();
  lucide.createIcons();
}

async function submitWrittenAnswer() {
  if (!session) return;

  const text = elements.responseText.value.trim();
  if (!text) {
    showError('Please type your answer first');
    return;
  }
  if (countWords(text) < 20) {
    showError('Please write at least 20 words');
    return;
  }

  const answer = ensureAnswer(session.currentIndex);
  answer.write = text;
  answer.analysis = answer.speak ? null : answer.analysis;
  updateStepIndicator(answer);
  renderWritingSignals(answer.write, session.questions[session.currentIndex], answer.write);
  updateCoachingFeedback(session.questions[session.currentIndex], answer);
  updateButtons();
  saveSession();
  lucide.createIcons();
}

async function submitSpokenAnswer() {
  if (!session) return;

  const text = elements.transcript.textContent.trim();
  if (!text) {
    showError(recognition ? 'Please record your answer before submitting.' : 'Speech input is not supported in this browser.');
    return;
  }
  if (countWords(text) < 10) {
    showError('Transcript is too short. Speak for at least 10 words.');
    return;
  }

  const answer = ensureAnswer(session.currentIndex);
  answer.speak = text;
  answer.analysis = null;
  elements.loading.classList.add('show');

  try {
    const questionIndex = session.currentIndex;
    const question = session.questions[questionIndex];
    const writtenAnswer = answer.write;
    const spokenAnswer = answer.speak;
    const transcriptConfidence = answer.transcriptConfidence;

    answer.analysis = await analyzeAnswerLocally(question, writtenAnswer, spokenAnswer);
    updateStepIndicator(answer);
    renderSpeakingSignals(answer.speak, question, answer.transcriptConfidence);
    updateCoachingFeedback(question, answer);
    updateButtons();
    updateHeaderScore();
    saveSession();
    lucide.createIcons();
    enrichAnswerAnalysisInBackground(session, questionIndex, question, writtenAnswer, spokenAnswer, transcriptConfidence);
  } catch (error) {
    showError(`Failed to analyze: ${error.message}`);
  } finally {
    elements.loading.classList.remove('show');
  }
}

function showResults() {
  if (!session) return;
  if (session.completed) {
    setQuestionScreenVisible(false);
    setHeaderProgressVisible(false);
    elements.resultsScreen.classList.add('show');
    return;
  }

  setQuestionScreenVisible(false);
  setHeaderProgressVisible(false);
  elements.resultsScreen.classList.add('show');

  const completedAnswers = session.answers.filter(answer => answer.analysis);
  const finalScore = completedAnswers.length
    ? Math.round(completedAnswers.reduce((sum, answer) => sum + answer.analysis.overall, 0) / completedAnswers.length)
    : 0;

  elements.finalScore.textContent = finalScore;
  setHeaderScoreValue(finalScore);

  elements.breakdownList.innerHTML = session.questions.map((question, index) => `
    <div class="breakdown-item">
      <div>
        <span class="breakdown-question">${index + 1}. ${escapeHtml(question.text)}</span>
        ${buildBreakdownHtml({
          analysis: session.answers[index]?.analysis || null
        })}
      </div>
    </div>
  `).join('');

  history.unshift({
    date: new Date().toISOString(),
    score: finalScore,
    questions: session.questions.length,
    breakdown: session.questions.map((question, index) => ({
      question: question.text,
      category: question.category,
      analysis: session.answers[index]?.analysis || null
    }))
  });

  if (history.length > 10) {
    history = history.slice(0, 10);
  }

  saveHistory();
  renderHistory();

  session.completed = true;
  saveSession();
  updateResumeControls();
}

function nextQuestion() {
  if (!session) return;

  if (session.currentIndex < QUESTIONS_PER_INTERVIEW - 1) {
    session.currentIndex += 1;
    saveSession();
    loadQuestion(session.currentIndex);
    return;
  }

  showResults();
}

function prevQuestion() {
  if (!session || session.currentIndex === 0) return;
  session.currentIndex -= 1;
  saveSession();
  loadQuestion(session.currentIndex);
}

function backToStartScreen() {
  if (!session) {
    resetToStartScreen();
    return;
  }

  if (isRecording && recognition) {
    manualStop = true;
    recognition.stop();
  }
  stopAudioCapture();
  saveSession();
  resetToStartScreen();
}

function bindEvents() {
  elements.startBtn.addEventListener('click', startInterview);
  elements.resumeBtn.addEventListener('click', resumeInterview);
  elements.discardSessionBtn.addEventListener('click', discardSavedSession);
  elements.submitWriteBtn.addEventListener('click', submitWrittenAnswer);
  elements.submitSpeakBtn.addEventListener('click', submitSpokenAnswer);
  elements.resetTranscriptBtn.addEventListener('click', resetTranscript);
  elements.recordBtn.addEventListener('click', toggleRecording);
  elements.nextBtn.addEventListener('click', nextQuestion);
  elements.prevBtn.addEventListener('click', prevQuestion);
  elements.backToStartBtn.addEventListener('click', backToStartScreen);
  elements.newInterviewBtn.addEventListener('click', () => {
    session = null;
    resetToStartScreen();
  });
  elements.responseText.addEventListener('input', updateWordCount);
}

function init() {
  bindEvents();
  refreshAiStatus();
  renderHistory();
  updateResumeControls();
  resetToStartScreen();
  lucide.createIcons();
}

init();
