# VisionVoice – Smart Document Reader

VisionVoice is an accessible, AI-powered web application designed to help visually impaired and blind users independently scan, read, and interact with printed documents, images, and PDFs using natural speech playback and hands-free voice commands.

## Key Features

- **Voice-First Accessibility Assistant**: Large accessible **Start Voice Assistant** activation control that greets the user verbally, requests microphone permission, and maintains continuous voice command listening across pages (automatically suspending the microphone while speech output is active).
- **CV-Guided Document Scanning & Perspective Correction**: Real-time computer vision analyzes camera frames for lighting, Laplacian blur sharpness, document boundaries, 4 corners, center offset, and tilt to deliver throttled spoken positioning guidance (*"Move your document to the right"*, *"Move your camera closer"*, etc.), followed by a 3-2-1 auto-capture countdown, 4-corner inverse-homography perspective correction, and Tesseract OCR.
- **Voice-Based File & Multi-Page PDF Opening**: Grant access to a folder or multiple files via browser pickers (or saved SQLite library), list documents aloud, search by filename (*"Open biology notes"*), confirm matches (*"Yes"* / *"Open the second document"*), and navigate multi-page PDFs by voice.
- **Natural Text-to-Speech**: Uses browser `SpeechSynthesis` with Play, Pause, Resume, Stop, Repeat, Previous/Next Paragraph, Read Selected Text, adjustable speed (`0.6x`–`2.0x`), and real-time sentence highlighting.
- **Voice Command Control**: Built-in `Web Speech API` recognition supports camera, file, reading, language, and navigation commands, with clickable button alternatives and live text transcripts for every spoken prompt.
- **Multilingual Support**: Supports English, Kannada (`ಕನ್ನಡ`), Hindi (`हिन्दी`), Telugu (`తెలుగు`), and Tamil (`தமிழ்`) OCR and SpeechSynthesis playback (system voice availability is detected automatically).
- **Optional AI Document Assistant**: Powered server-side by Gemini (`gemini-4-hydrogen`), offering document summarization, plain-language explanation of difficult words, extraction of key dates/names, and Q&A. Basic OCR, PDF reading, TTS, and voice commands work without an API key.
- **Accessibility & Privacy**: High-contrast mode, adjustable font size (`16px`–`24px`), keyboard shortcuts (`Alt+M`, `Alt+R`, `Alt+S`, `Alt+H`), screen-reader `aria-live` announcements, in-memory document processing, one-click **Clear Document**, and opt-in SQLite storage for preferences and saved documents.

## Running the Integrated Full-Stack App (Recommended)

This workspace includes a unified Node.js/Express + React + Vite server (`server.ts`) running Tesseract.js OCR, Jimp image preprocessing, `pdfjs-dist` PDF extraction, SQLite (`node:sqlite`), and server-side Gemini AI on port `3000`:

1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional: Copy `.env.example` to `.env` and add `GEMINI_API_KEY` if you want to enable the optional AI Document Assistant.
3. Start the application:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000` in Chrome or Edge (for full Web Speech API voice recognition support).

## Running the Standalone Python FastAPI Backend (Optional Local Setup)

If you prefer running the Python backend (`python_backend/`) with native OpenCV, `pytesseract`, and PyMuPDF (`fitz`):

1. Install system Tesseract OCR and language packs (e.g., on Ubuntu/Debian):
   ```bash
   sudo apt-get install tesseract-ocr tesseract-ocr-kan tesseract-ocr-hin tesseract-ocr-tel tesseract-ocr-tam
   ```
2. Create a Python virtual environment and install dependencies:
   ```bash
   cd python_backend
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```
3. Run the FastAPI server:
   ```bash
   uvicorn main:app --host 0.0.0.0 --port 8000 --reload
   ```
