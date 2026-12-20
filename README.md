# VPA — Voice Personal Assistant

A multilingual voice-first assistant for English, Hindi and Tamil, originally developed as a 2024 college mini-project and redesigned as a modern local web application in 2026. VPA records speech in the browser, converts it into an editable transcript, generates context-aware responses, and can read replies aloud.

## Workspace preview

![VPA desktop workspace](docs/workspace.png)

The screenshot shows the local app before a Gemini key is configured.

## Features

- Microphone recording with real-time audio level meter, timer, stop/cancel controls and audio-file upload.
- English, Hindi, Tamil and automatic language selection; audio is transcribed directly rather than running English-only speech recognition first. Native scripts and code-switching are encouraged.
- Editable transcription: review and correct names, technical terms and ambiguous words before sending.
- Conversational replies (up to ten preceding messages supplied as context), language-aware speech playback and optional automatic voice replies.
- Gemini-generated WAV speech with device speech synthesis as a separately selectable alternative.
- Persistent local conversation history, multiple sessions, export to plain text, copy response and clear history.
- Responsive, accessible interface, input validation, clear error states, bounded audio size, request timeouts and a labeled key-free preview.
- Local-only server, no API key embedded in the frontend, automated tests and GitHub Actions CI.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, CSS, Lucide React |
| Recording | MediaRecorder, Web Audio API |
| Backend | Node.js 22+ and Express 5 |
| AI | Gemini Interactions REST API, Flash-Lite for transcription/chat and Flash-Lite TTS for spoken responses |
| Storage | Browser localStorage (text only); audio kept in memory |
| Tests | Node.js built-in test runner |

## Quick start (Windows / VS Code)

Node.js 22 or 24 LTS is recommended. No Python, Streamlit, PortAudio, pipwin or PyAudio is required in this redesigned version.

1. Extract the ZIP and open **the inner VPA folder that contains package.json** in VS Code.
2. Open Terminal → New Terminal. Run:

```powershell
npm ci
Copy-Item .env.example .env
```

3. Open [Google AI Studio API Keys](https://aistudio.google.com/api-keys), create your own key in an eligible unbilled project and verify the project's current quota and model availability. Do not enable billing if you want to avoid charges.
4. Open `.env` in VS Code and paste your own key:

```dotenv
GEMINI_API_KEY=your_actual_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_TTS_MODEL=gemini-3.8-flash-lite-tts
```

Never share the actual value or commit .env. The included .env.example contains no secrets. If your old key was exposed, revoke it and create a new one.

5. Start the local application:

```powershell
npm run dev
```

Open http://localhost:5173 in Chrome or Edge. Allow microphone access when prompted. If the port is in use, stop the other app first. The top-right connection status checks whether the local key is configured, not whether Google's service has authenticated it; a real voice/text request verifies access.

To use without creating an API key, run npm run dev, open Settings and enable preview responses. This mode is deliberately limited to fixed example text and microphone recording/playback; it does not simulate live transcription or pretend to generate AI answers.

## Usage

1. Pick Auto-detect, English, Hindi or Tamil.
2. Click the microphone, speak for up to 60 seconds and click Stop (or upload a compatible audio file up to 6 MB).
3. Review the detected language and editable transcript. Correct mistakes, then send.
4. Read the response or click its speaker icon. In Settings you can enable automatic voice replies or select a device voice (requires a matching voice installed on your OS/browser).
5. Use New conversation to start fresh. Previous chats remain in browser storage. Export chat saves a text file. Clear history removes local conversation history.

Try these example phrases:

| Language | Prompt |
| --- | --- |
| English | Explain REST APIs in simple terms. |
| Hindi | REST API क्या है? आसान भाषा में समझाओ। |
| Tamil | REST API என்றால் என்ன? எளிய தமிழில் விளக்கவும். |
| Code-switching | Python REST API எப்படி வேலை செய்கிறது? |

Accuracy varies with accent, audio quality, background noise, code-switching and model availability. Manual selection and editable transcripts improve control but do not guarantee correct recognition. Review important outputs.

## Architecture

```text
Browser microphone / audio upload
  → MediaRecorder (WebM/Opus or browser-supported format)
  → POST /api/transcribe (audio + language)
  → Gemini multimodal transcription
  → editable transcript
  → POST /api/chat (text + language + recent context)
  → multilingual reply
  → POST /api/speak (optional Gemini TTS)
  → WAV playback in browser
```

All Gemini requests are made by the local Express server, not directly by the browser. It loads the API key from .env and binds to 127.0.0.1, validates payloads, checks same-origin requests, sets a 90-second upstream request timeout and translates provider errors into helpful messages. No credentials, transcripts or audio are logged by the app.

```text
VPA/
├── src/
│   ├── App.tsx            # workspace, conversation and settings
│   ├── api.ts             # local HTTP client
│   ├── useRecorder.ts     # microphone and audio meter lifecycle
│   ├── types.ts           # typed models and languages
│   ├── styles.css         # responsive visual design
│   └── main.tsx
├── server/
│   ├── index.mjs          # local Express/Vite server and routes
│   └── assistant.mjs      # Gemini requests and validation
├── tests/
│   └── assistant.test.mjs
├── .github/workflows/ci.yml
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Gemini and free tier

The default text/audio model is Gemini 3.5 Flash-Lite. The optional cloud speech model uses Gemini 3.8 Flash-Lite TTS. Both are configurable in .env; see [model list](https://aistudio.google.com/docs/models), [pricing](https://aistudio.google.com/docs/pricing), [audio input](https://aistudio.google.com/docs/audio) and [speech generation](https://aistudio.google.com/docs/speech-generation) for current access and quotas.

Free-tier availability is account/project and model dependent. This project does not automatically enable billing or fall back to paid models. A voice turn normally takes one transcription request, one chat request and optionally one speech request. When quota is exhausted, the UI shows the error rather than retrying indefinitely. Device speech may avoid a TTS API call, but available voices vary.

Privacy: audio and chat text are sent to Google to generate results. The requests set store:false for stateless interactions; Google may still process or retain data under its own terms and may use free-tier content to improve products. Avoid sensitive information. Local chat history persists in this browser until cleared; audio is not written to disk by VPA. Device speech providers may have their own data-handling policies.

## Test and build

```powershell
npm test
npm run build
npm start
```

The last command serves the production build locally at http://localhost:5173. Stop any running dev server first.

13 automated tests verify model request construction, input validation, language handling, history limits, provider error mapping, empty audio, structured output, speech parsing and secret placement. Browser smoke tests used a simulated microphone and mocked Gemini responses; the live cloud calls and real multilingual accuracy must be validated with your own key and actual speech. No API key is necessary to run CI.

Manual verification:
- Record an English, Hindi and Tamil phrase, compare transcript to what was spoken, correct if needed and send.
- Verify that the reply stays in the selected language and play it aloud.
- Try a mixed-language prompt, silence/unclear audio, an invalid key, and a quota error.
- Export a conversation, reload the page, and clear history.
- Check a narrow mobile viewport and keyboard controls.

## Publish to GitHub (source only)

Create an empty public repository named VPA, without a generated README. From the project folder:

```powershell
git init
git add .
git status
git commit -m "Modernize VPA multilingual voice personal assistant"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/VPA.git
git push -u origin main
```

Before committing, confirm .env and node_modules are **not** staged. If GitHub authenticates with a different account, sign in to the repository owner account with GitHub CLI or Git Credential Manager. No hosting is required; reviewers can clone and run this locally using their own eligible key.

## What changed from the 2024 mini-project?

The original Python/Streamlit app used a fixed five-second recording, English-first recognition, text language detection, and local MP3 playback. The redesigned application replaces that pipeline with variable-length browser recording, direct multilingual audio analysis, editable transcripts, explicit language choice, natural-language responses, secure server-side API calls, conversation context and multilingual speech. It also adds structured error handling, tests and a polished responsive interface.

## Limitations and future improvements

- Internet access and an eligible API key are required for real AI operations; no always-listening or background monitoring.
- This is a turn-based assistant, not real-time duplex streaming.
- No independently measured word-error rate yet. A useful future step is to create a multilingual benchmark with consented native speakers and measure transcription accuracy.
- The voice assistant cannot control OS apps or execute commands.
