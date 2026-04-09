# SpeakSharp

![SpeakSharp Banner](./assets/speaksharp-cover.png)

SpeakSharp is a lightweight interview rehearsal app for practicing written and spoken answers in one flow. You answer one question at a time, submit a written response, record a spoken response, and review AI-assisted scoring and feedback at the end of the session.

## What It Does

- Runs a five-question interview practice session in the browser
- Collects both written and spoken answers for each question
- Stores in-progress sessions and history in `localStorage`
- Generates tailored interview questions when OpenRouter is configured
- Scores responses for clarity, efficiency, grammar, writing quality, and speaking quality
- Falls back to built-in questions when AI configuration is missing

## Stack

- Frontend: plain HTML, CSS, and JavaScript
- Backend: Node.js `http` server
- AI provider: OpenRouter API

## Project Files

- `index.html`: application markup
- `styles.css`: UI styling
- `app.js`: interview flow, browser state, speech handling, and rendering
- `server.js`: static server and AI endpoints
- `SPEC.md`: product specification

## Requirements

- Node.js 18 or newer

## Setup

1. Install Node.js 18+ if it is not already available.
2. Open the project folder.
3. Copy `.env.example` to `.env` if you want AI-generated questions and AI scoring.
4. Start the server:

```bash
npm start
```

5. Open `http://localhost:3000` in your browser.

## Optional AI Configuration

Start from `.env.example` and adjust values as needed:

```env
OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_MODEL=meta-llama/llama-3.3-70b-instruct:free
PORT=3000
```

Notes:

- If `OPENROUTER_API_KEY` or `OPENROUTER_MODEL` is missing, the app still works with fallback questions.
- Some OpenRouter models may not support audio input. The server already falls back across models where possible.

## How To Use

1. Enter your profile details on the start screen.
2. Click `Start Interview`.
3. Write your answer for the current question and submit it.
4. Record your spoken answer and submit it.
5. Move through all five questions.
6. Review the final score and per-question breakdown.
7. Resume saved sessions later from the home screen if one exists.

## Browser Features Used

- `localStorage` for session persistence
- Browser speech recognition for live transcript capture
- Microphone access for spoken-answer recording

For best results, use a modern Chromium-based browser with microphone permissions enabled.

## Why GPL-3.0-or-later

This project is licensed under `GPL-3.0-or-later` to keep derivative versions open when they are distributed. That choice is useful here because:

- Improvements to the app remain shareable under the same family of terms
- Users who receive modified builds must also be able to access the corresponding source
- `or-later` keeps the project compatible with future GPL versions published by the Free Software Foundation

If you distribute a modified version, GPL obligations apply, including preserving license notices and making corresponding source available under GPL-compatible terms.

## License

This project is licensed under the GNU General Public License, version 3 or later. See the [LICENSE](./LICENSE) file for the full text.
