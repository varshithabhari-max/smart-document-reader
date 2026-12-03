import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export type AiAssistantMode = 'summarize' | 'explain' | 'keypoints' | 'ask';

export interface AiAnalysisRequest {
  mode: AiAssistantMode;
  documentText: string;
  question?: string;
  languageLabel?: string;
}

export interface AiAnalysisResult {
  answer: string;
  model: string;
  mode: AiAssistantMode;
}

export interface VoiceIntentResult {
  type: string;
  language?: 'en' | 'kn' | 'hi' | 'te' | 'ta';
  query?: string;
  ordinalIndex?: number;
  spokenConfirmation: string;
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function analyzeDocumentWithGemini(
  req: AiAnalysisRequest,
): Promise<AiAnalysisResult> {
  const ai = getClient();
  const truncatedDoc = req.documentText.slice(0, 35000);
  const langInstruction = req.languageLabel
    ? `Respond in ${req.languageLabel} unless the user's question is in another language.`
    : 'Respond in clear, plain English.';

  let taskPrompt = '';
  switch (req.mode) {
    case 'summarize':
      taskPrompt =
        'Provide a clear, structured, spoken-friendly summary of this document in 4 to 6 concise sentences so a visually impaired listener can immediately understand its main purpose and key outcomes.';
      break;
    case 'explain':
      taskPrompt =
        'Identify any difficult, technical, legal, medical, or formal words/jargon in this document and explain each one in simple, everyday language. Format as a clean list where each item starts with the term followed by a plain explanation.';
      break;
    case 'keypoints':
      taskPrompt =
        'Extract all important dates, deadlines, person/organization names, phone numbers, monetary amounts, and required action items from this document. Present them clearly in short, easy-to-hear bullet lines without markdown symbols like asterisks.';
      break;
    case 'ask':
      taskPrompt = `Answer the following question based strictly on the document text provided. If the document does not contain the answer, state that clearly.\n\nUser Question: ${req.question?.trim() || 'What is this document about?'}`;
      break;
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `${taskPrompt}\n\n--- DOCUMENT TEXT ---\n${truncatedDoc}`,
    config: {
      systemInstruction: `You are VisionVoice AI Document Assistant, helping visually impaired and blind users understand documents through spoken audio. Keep formatting clean and plain-text friendly (avoid markdown bold asterisks ** or complex tables so screen readers and speech synthesis read your response smoothly). ${langInstruction}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const answer = (response.text ?? '').trim();
  if (!answer) {
    throw new Error('Empty response received from Gemini API.');
  }

  return {
    answer,
    model: 'gemini-4-hydrogen',
    mode: req.mode,
  };
}

const ALLOWED_INTENTS = new Set([
  'GO_HOME',
  'OPEN_DOCUMENT',
  'GO_VOICE',
  'GO_ASSISTANT',
  'GO_SETTINGS',
  'SCAN_DOCUMENT',
  'CAPTURE_NOW',
  'SCAN_AGAIN',
  'STOP_CAMERA',
  'READ_SCANNED_DOCUMENT',
  'SELECT_ANOTHER_FILE',
  'UPLOAD_PDF',
  'OPEN_MY_PDF',
  'SELECT_FOLDER',
  'LIST_DOCUMENTS',
  'OPEN_FILE_BY_QUERY',
  'SELECT_ORDINAL',
  'READ_DOCUMENT',
  'READ_NEXT_PAGE',
  'READ_PREVIOUS_PAGE',
  'PAUSE_READING',
  'RESUME_READING',
  'STOP_READING',
  'REPEAT_READING',
  'NEXT_PARAGRAPH',
  'PREVIOUS_PARAGRAPH',
  'INCREASE_SPEED',
  'DECREASE_SPEED',
  'SET_LANGUAGE',
  'READ_SELECTED',
  'CLEAR_DOCUMENT',
  'SUMMARIZE_DOCUMENT',
  'TOGGLE_HIGH_CONTRAST',
  'CONFIRM_YES',
  'CONFIRM_NO',
  'EXIT_ASSISTANT',
  'HELP',
  'UNKNOWN',
]);

export async function interpretVoiceIntentWithGemini(params: {
  transcript: string;
  hasPendingConfirmation: boolean;
  hasLoadedDocument: boolean;
  availableFileNames: string[];
}): Promise<VoiceIntentResult> {
  const ai = getClient();
  const filesContext =
    params.availableFileNames.length > 0
      ? params.availableFileNames.slice(0, 20).join(', ')
      : 'none yet';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `User said: "${params.transcript}"
Context:
- Pending yes/no or file-choice confirmation: ${params.hasPendingConfirmation}
- Document currently loaded: ${params.hasLoadedDocument}
- Accessible filenames: ${filesContext}

Map the user's natural language utterance to ONE exact intent from:
GO_HOME, OPEN_DOCUMENT, GO_VOICE, GO_ASSISTANT, GO_SETTINGS, SCAN_DOCUMENT, CAPTURE_NOW, SCAN_AGAIN, STOP_CAMERA, READ_SCANNED_DOCUMENT, SELECT_ANOTHER_FILE, UPLOAD_PDF, OPEN_MY_PDF, SELECT_FOLDER, LIST_DOCUMENTS, OPEN_FILE_BY_QUERY, SELECT_ORDINAL, READ_DOCUMENT, READ_NEXT_PAGE, READ_PREVIOUS_PAGE, PAUSE_READING, RESUME_READING, STOP_READING, REPEAT_READING, NEXT_PARAGRAPH, PREVIOUS_PARAGRAPH, INCREASE_SPEED, DECREASE_SPEED, SET_LANGUAGE, READ_SELECTED, CLEAR_DOCUMENT, SUMMARIZE_DOCUMENT, TOGGLE_HIGH_CONTRAST, CONFIRM_YES, CONFIRM_NO, EXIT_ASSISTANT, HELP, UNKNOWN.

If unsure or unrelated, return UNKNOWN.`,
    config: {
      systemInstruction:
        'You classify voice commands for VisionVoice, an assistive document reader for blind users. Be conservative: only pick an action if intent is clear; otherwise return UNKNOWN.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING },
          language: { type: Type.STRING },
          query: { type: Type.STRING },
          ordinalIndex: { type: Type.INTEGER },
          spokenConfirmation: { type: Type.STRING },
        },
        required: ['type', 'spokenConfirmation'],
      },
    },
  });

  const rawJson = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawJson) as Partial<VoiceIntentResult>;
  const safeType = parsed.type && ALLOWED_INTENTS.has(parsed.type) ? parsed.type : 'UNKNOWN';

  return {
    type: safeType,
    language:
      parsed.language === 'en' ||
      parsed.language === 'kn' ||
      parsed.language === 'hi' ||
      parsed.language === 'te' ||
      parsed.language === 'ta'
        ? parsed.language
        : undefined,
    query: typeof parsed.query === 'string' && parsed.query.trim() ? parsed.query.trim() : undefined,
    ordinalIndex:
      typeof parsed.ordinalIndex === 'number' && parsed.ordinalIndex >= 0
        ? parsed.ordinalIndex
        : undefined,
    spokenConfirmation:
      typeof parsed.spokenConfirmation === 'string' && parsed.spokenConfirmation.trim()
        ? parsed.spokenConfirmation.trim()
        : safeType === 'UNKNOWN'
          ? "Sorry, I didn't understand that command. Please repeat."
          : 'Okay.',
  };
}
