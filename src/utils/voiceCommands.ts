import { ParsedVoiceCommand } from '../types';

export interface VoiceCommandExample {
  phrase: string;
  description: string;
  category:
    | 'Document & Files'
    | 'Camera & Scanning'
    | 'Reading & Playback'
    | 'Navigation & Language';
  testTranscript: string;
}

export const VOICE_COMMAND_EXAMPLES: VoiceCommandExample[] = [
  {
    phrase: '"Scan a document"',
    description: 'Start camera with spoken alignment guidance & auto-capture',
    category: 'Camera & Scanning',
    testTranscript: 'scan a document',
  },
  {
    phrase: '"Capture now" / "Take picture"',
    description: 'Capture current camera frame immediately',
    category: 'Camera & Scanning',
    testTranscript: 'capture now',
  },
  {
    phrase: '"Scan again"',
    description: 'Restart camera positioning and scanning',
    category: 'Camera & Scanning',
    testTranscript: 'scan again',
  },
  {
    phrase: '"Stop camera" / "Cancel scanning"',
    description: 'Turn off the camera and stop scanning',
    category: 'Camera & Scanning',
    testTranscript: 'stop camera',
  },
  {
    phrase: '"Read scanned document"',
    description: 'Read the most recently scanned document aloud',
    category: 'Camera & Scanning',
    testTranscript: 'read scanned document',
  },
  {
    phrase: '"List my documents"',
    description: 'Hear all documents available in your library',
    category: 'Document & Files',
    testTranscript: 'list my documents',
  },
  {
    phrase: '"Open my Biology notes"',
    description: 'Search user-selected files & open matching document',
    category: 'Document & Files',
    testTranscript: 'open my biology notes',
  },
  {
    phrase: '"Find my Biology PDF"',
    description: 'Locate a PDF file by name and confirm before opening',
    category: 'Document & Files',
    testTranscript: 'find my biology pdf',
  },
  {
    phrase: '"Open the second document"',
    description: 'Open a document by its numbered position',
    category: 'Document & Files',
    testTranscript: 'open the second document',
  },
  {
    phrase: '"Select another file" / "Open my PDF"',
    description: 'Open file picker or open your available PDF document',
    category: 'Document & Files',
    testTranscript: 'select another file',
  },
  {
    phrase: '"Read next page"',
    description: 'Advance to the next page of a multi-page PDF',
    category: 'Document & Files',
    testTranscript: 'read next page',
  },
  {
    phrase: '"I want to read something" / "Read the document"',
    description: 'Start reading the active document aloud',
    category: 'Reading & Playback',
    testTranscript: 'read the document',
  },
  {
    phrase: '"Pause"',
    description: 'Pause speech playback',
    category: 'Reading & Playback',
    testTranscript: 'pause',
  },
  {
    phrase: '"Continue" / "Resume"',
    description: 'Continue paused speech playback',
    category: 'Reading & Playback',
    testTranscript: 'continue',
  },
  {
    phrase: '"Stop reading"',
    description: 'Stop reading and reset playback position',
    category: 'Reading & Playback',
    testTranscript: 'stop reading',
  },
  {
    phrase: '"Repeat paragraph"',
    description: 'Repeat the current paragraph from the start',
    category: 'Reading & Playback',
    testTranscript: 'repeat paragraph',
  },
  {
    phrase: '"Next paragraph" / "Previous paragraph"',
    description: 'Move forward or back one paragraph',
    category: 'Reading & Playback',
    testTranscript: 'next paragraph',
  },
  {
    phrase: '"Make your voice slower" / "Increase speed"',
    description: 'Adjust speaking pace up or down naturally',
    category: 'Reading & Playback',
    testTranscript: 'make your voice slower',
  },
  {
    phrase: '"Change language to Kannada"',
    description: 'Switch reading & OCR language to Kannada',
    category: 'Navigation & Language',
    testTranscript: 'change language to kannada',
  },
  {
    phrase: '"Change language to English"',
    description: 'Switch reading & OCR language to English',
    category: 'Navigation & Language',
    testTranscript: 'change language to english',
  },
  {
    phrase: '"Return to home" / "Open settings"',
    description: 'Navigate to Home or Accessibility Settings',
    category: 'Navigation & Language',
    testTranscript: 'return to home',
  },
  {
    phrase: '"What can you do?" / "Repeat instructions"',
    description: 'Hear available voice commands and instructions',
    category: 'Navigation & Language',
    testTranscript: 'what can you do',
  },
  {
    phrase: '"Exit assistant"',
    description: 'Turn off continuous voice assistant listening',
    category: 'Navigation & Language',
    testTranscript: 'exit assistant',
  },
];

function stripConversationalWrappers(text: string): string {
  let s = text;
  const prefixPattern =
    /^(?:hey\s+|hi\s+|hello\s+)?(?:visionvoice\s+|vision\s+voice\s+|assistant\s+|please\s+|can\s+you\s+|could\s+you\s+|would\s+you\s+|will\s+you\s+|i\s+want\s+to\s+|i\s+would\s+like\s+to\s+|i'd\s+like\s+to\s+|i\s+need\s+to\s+|help\s+me\s+|let's\s+|lets\s+)/;
  let prev = '';
  while (s !== prev) {
    prev = s;
    s = s.replace(prefixPattern, '').trim();
  }
  return s.replace(/\s+please$/, '').trim();
}

function extractOrdinalIndex(normalized: string): number | null {
  if (/\b(fifth|5th|five|5)\b/.test(normalized)) return 4;
  if (/\b(fourth|4th|four|4)\b/.test(normalized)) return 3;
  if (/\b(third|3rd|three|3)\b/.test(normalized)) return 2;
  if (/\b(second|2nd|two|2)\b/.test(normalized)) return 1;
  if (/\b(first|1st|one|1)\b/.test(normalized)) return 0;
  return null;
}

export function parseVoiceCommand(
  transcript: string,
  hasPendingConfirmation = false,
): ParsedVoiceCommand {
  const raw = transcript.trim();
  const baseNormalized = raw
    .toLowerCase()
    .replace(/['’]/g, "'")
    .replace(/[.,!?।]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!baseNormalized) {
    return {
      type: 'UNKNOWN',
      spokenConfirmation: "Sorry, I didn't understand. Please repeat.",
      rawTranscript: raw,
    };
  }

  const normalized = stripConversationalWrappers(baseNormalized);
  if (!normalized) {
    return {
      type: 'UNKNOWN',
      spokenConfirmation: "Sorry, I didn't understand. Please repeat.",
      rawTranscript: raw,
    };
  }

  // Exit continuous assistant
  if (
    /\b(exit|stop|close|turn off|disable)\s+(?:the\s+)?(?:voice\s+)?assistant\b/.test(normalized) ||
    normalized.includes('stop listening') ||
    normalized.includes('turn off microphone') ||
    normalized.includes('mute microphone')
  ) {
    return {
      type: 'EXIT_ASSISTANT',
      spokenConfirmation: 'Voice assistant paused. Press Start Voice Assistant whenever you need me.',
      rawTranscript: raw,
    };
  }

  // Affirmative / negative / ordinal responses when a confirmation prompt is active
  if (hasPendingConfirmation) {
    if (
      /^(?:yes|yeah|yep|yup|sure|okay|ok|confirm|affirmative|of course)(?:\s+(?:please|open it|read it|read it aloud|read aloud|continue|proceed|go ahead|do it|read|open))?$/.test(
        normalized,
      ) ||
      /^(?:open it|read it|read it aloud|read aloud|continue|proceed|go ahead|do it|please do)$/.test(
        normalized,
      )
    ) {
      return {
        type: 'CONFIRM_YES',
        spokenConfirmation: 'Confirmed.',
        rawTranscript: raw,
      };
    }

    if (
      /^(?:no|nope|nah|cancel|never mind|stop|skip|dont|don't|not now|not right now)(?:\s+(?:thanks|thank you|cancel|skip))?$/.test(
        normalized,
      ) ||
      /^(?:no thanks|no thank you)$/.test(normalized)
    ) {
      return {
        type: 'CONFIRM_NO',
        spokenConfirmation: 'Cancelled.',
        rawTranscript: raw,
      };
    }

    const pendingOrd = extractOrdinalIndex(normalized);
    if (pendingOrd !== null && !normalized.includes('page') && !normalized.includes('paragraph')) {
      return {
        type: 'SELECT_ORDINAL',
        ordinalIndex: pendingOrd,
        spokenConfirmation: `Selecting option ${pendingOrd + 1}.`,
        rawTranscript: raw,
      };
    }
  }

  // Language switches (English + Kannada + Hindi + Telugu + Tamil)
  if (
    normalized.includes('kannada') ||
    normalized.includes('ಕನ್ನಡ') ||
    normalized.includes('कन्नड़')
  ) {
    return {
      type: 'SET_LANGUAGE',
      language: 'kn',
      spokenConfirmation: 'Language changed to Kannada.',
      rawTranscript: raw,
    };
  }
  if (
    normalized.includes('english') ||
    normalized.includes('ಇಂಗ್ಲಿಷ್') ||
    normalized.includes('अंग्रेजी')
  ) {
    return {
      type: 'SET_LANGUAGE',
      language: 'en',
      spokenConfirmation: 'Language changed to English.',
      rawTranscript: raw,
    };
  }
  if (
    normalized.includes('hindi') ||
    normalized.includes('हिन्दी') ||
    normalized.includes('हिंदी') ||
    normalized.includes('ಹಿಂದಿ')
  ) {
    return {
      type: 'SET_LANGUAGE',
      language: 'hi',
      spokenConfirmation: 'Language changed to Hindi.',
      rawTranscript: raw,
    };
  }
  if (normalized.includes('telugu') || normalized.includes('తెలుగు')) {
    return {
      type: 'SET_LANGUAGE',
      language: 'te',
      spokenConfirmation: 'Language changed to Telugu.',
      rawTranscript: raw,
    };
  }
  if (normalized.includes('tamil') || normalized.includes('தமிழ்')) {
    return {
      type: 'SET_LANGUAGE',
      language: 'ta',
      spokenConfirmation: 'Language changed to Tamil.',
      rawTranscript: raw,
    };
  }
  if (/^(change|switch|set)\s+(?:the\s+|reading\s+)?language$/.test(normalized)) {
    return {
      type: 'GO_SETTINGS',
      spokenConfirmation:
        'Say Change language to English, Kannada, Hindi, Telugu, or Tamil.',
      rawTranscript: raw,
    };
  }

  // Camera & Document Scanning Intents
  if (
    /\b(cancel|stop|close|turn off|exit)\s+(?:the\s+)?(?:scanning|camera|scanner)\b/.test(
      normalized,
    )
  ) {
    return {
      type: 'STOP_CAMERA',
      spokenConfirmation: 'Camera scanning stopped.',
      rawTranscript: raw,
    };
  }

  if (/\b(scan again|rescan|re-scan|retry scan|scan another)\b/.test(normalized)) {
    return {
      type: 'SCAN_AGAIN',
      spokenConfirmation: 'Restarting camera scan.',
      rawTranscript: raw,
    };
  }

  if (
    /\b(capture now|capture document|capture the document|take picture|take a picture|take photo|take a photo|snap photo|snap picture)\b/.test(
      normalized,
    ) ||
    normalized === 'capture'
  ) {
    return {
      type: 'CAPTURE_NOW',
      spokenConfirmation: 'Capturing document now.',
      rawTranscript: raw,
    };
  }

  if (
    /\b(start|open|turn on|use|launch|activate)\s+(?:the\s+)?(?:camera|scanner)\b/.test(
      normalized,
    ) ||
    /\bscan\s+(?:a\s+|the\s+|my\s+|this\s+)?(?:document|page|paper|letter|note|book|receipt|text)?\b/.test(
      normalized,
    ) ||
    normalized.includes('move camera')
  ) {
    return {
      type: 'SCAN_DOCUMENT',
      spokenConfirmation: 'Opening camera scanner with voice positioning guidance.',
      rawTranscript: raw,
    };
  }

  if (
    /\bread\s+(?:the\s+|my\s+)?scanned\s+(?:document|page|text)\b/.test(normalized) ||
    normalized.includes('read what you scanned')
  ) {
    return {
      type: 'READ_SCANNED_DOCUMENT',
      spokenConfirmation: 'Reading your scanned document.',
      rawTranscript: raw,
    };
  }

  // Selected text
  if (
    normalized.includes('selected text') ||
    normalized.includes('read selection') ||
    normalized.includes('highlighted text')
  ) {
    return {
      type: 'READ_SELECTED',
      spokenConfirmation: 'Reading selected text.',
      rawTranscript: raw,
    };
  }

  // Multi-page PDF navigation
  if (
    /\b(read\s+)?(?:the\s+)?next\s+page\b/.test(normalized) ||
    /\bturn\s+(?:the\s+)?page\b/.test(normalized) ||
    /\bgo\s+to\s+(?:the\s+)?next\s+page\b/.test(normalized)
  ) {
    return {
      type: 'READ_NEXT_PAGE',
      spokenConfirmation: 'Moving to the next page.',
      rawTranscript: raw,
    };
  }
  if (
    /\b(read\s+)?(?:the\s+)?(?:previous|last|prior)\s+page\b/.test(normalized) ||
    /\bgo\s+back\s+(?:a\s+)?page\b/.test(normalized)
  ) {
    return {
      type: 'READ_PREVIOUS_PAGE',
      spokenConfirmation: 'Moving to the previous page.',
      rawTranscript: raw,
    };
  }

  // Speed controls (supports conversational intents like "make your voice slower", "talk faster")
  if (
    /\b(increase|raise|boost|faster|quicker|speed up)\b/.test(normalized) ||
    /\b(?:speak|read|talk|voice|go)\s+(?:a\s+bit\s+|a\s+little\s+)?faster\b/.test(normalized) ||
    normalized.includes('ವೇಗ ಹೆಚ್ಚಿಸಿ') ||
    normalized.includes('तेज बोलो')
  ) {
    return {
      type: 'INCREASE_SPEED',
      spokenConfirmation: 'Speaking speed increased.',
      rawTranscript: raw,
    };
  }

  if (
    /\b(decrease|reduce|lower|slower|slow down)\b/.test(normalized) ||
    /\b(?:speak|read|talk|voice|go)\s+(?:a\s+bit\s+|a\s+little\s+)?slower\b/.test(normalized) ||
    normalized.includes('ವೇಗ ಕಡಿಮೆ') ||
    normalized.includes('धीरे बोलो')
  ) {
    return {
      type: 'DECREASE_SPEED',
      spokenConfirmation: 'Speaking speed decreased.',
      rawTranscript: raw,
    };
  }

  // Paragraph navigation
  if (
    /\b(next|skip|forward)\s+paragraph\b/.test(normalized) ||
    normalized === 'next' ||
    normalized === 'next section'
  ) {
    return {
      type: 'NEXT_PARAGRAPH',
      spokenConfirmation: 'Moving to next paragraph.',
      rawTranscript: raw,
    };
  }
  if (
    /\b(previous|back|last|prior)\s+paragraph\b/.test(normalized) ||
    normalized === 'previous' ||
    normalized === 'go back a paragraph'
  ) {
    return {
      type: 'PREVIOUS_PARAGRAPH',
      spokenConfirmation: 'Moving to previous paragraph.',
      rawTranscript: raw,
    };
  }

  // Playback controls
  if (
    /\bpause(?:\s+reading|\s+speaking|\s+the\s+document)?\b/.test(normalized) ||
    normalized === 'hold on' ||
    normalized === 'wait' ||
    normalized.includes('ನಿಲ್ಲಿಸಿ') ||
    normalized.includes('रोको')
  ) {
    return {
      type: 'PAUSE_READING',
      spokenConfirmation: 'Reading paused.',
      rawTranscript: raw,
    };
  }

  if (
    /\b(resume|continue|keep\s+reading|go\s+on|carry\s+on|unpause)(?:\s+reading|\s+the\s+document)?\b/.test(
      normalized,
    ) ||
    normalized.includes('ಮುಂದುವರಿಸಿ') ||
    normalized.includes('जारी रखो')
  ) {
    return {
      type: 'RESUME_READING',
      spokenConfirmation: 'Resuming reading.',
      rawTranscript: raw,
    };
  }

  if (
    /\bstop\s+(?:reading|speaking|talking|audio|playback)\b/.test(normalized) ||
    normalized === 'stop' ||
    normalized === 'be quiet' ||
    normalized.includes('बंद करो')
  ) {
    return {
      type: 'STOP_READING',
      spokenConfirmation: 'Reading stopped.',
      rawTranscript: raw,
    };
  }

  if (
    /\brepeat\s+(?:instructions|the\s+instructions|commands|help)\b/.test(normalized) ||
    /\bwhat\s+can\s+you\s+do\b/.test(normalized) ||
    /\bwhat\s+(?:are\s+)?(?:my\s+|the\s+)?(?:options|commands)\b/.test(normalized) ||
    /\bhow\s+(?:does\s+this\s+work|do\s+i\s+use\s+this)\b/.test(normalized) ||
    normalized.includes('help') ||
    normalized === 'commands' ||
    normalized === 'instructions'
  ) {
    return {
      type: 'HELP',
      spokenConfirmation:
        'You can say Scan a document, Open my Biology notes, List my documents, Read the document, Pause, Continue, Make your voice slower, Change language to Kannada, or Return to home.',
      rawTranscript: raw,
    };
  }

  if (
    /\brepeat(?:\s+paragraph|\s+that|\s+this|\s+reading)?\b/.test(normalized) ||
    normalized === 'say that again' ||
    normalized === 'read again' ||
    normalized === 'read that again' ||
    normalized.includes('ಮತ್ತೆ ಓದಿ') ||
    normalized.includes('फिर से पढ़ो')
  ) {
    return {
      type: 'REPEAT_READING',
      spokenConfirmation: 'Repeating current paragraph.',
      rawTranscript: raw,
    };
  }

  if (
    /\b(read|speak)\s+(?:a\s+|the\s+|my\s+|this\s+)?(?:document|page|text|something|this|it|aloud|out\s+loud)\b/.test(
      normalized,
    ) ||
    /\bstart\s+reading\b/.test(normalized) ||
    /\bbegin\s+reading\b/.test(normalized) ||
    normalized === 'read' ||
    normalized === 'play' ||
    normalized === 'read something' ||
    normalized === 'read aloud' ||
    normalized.includes('ಓದಿ') ||
    normalized.includes('दस्तावेज़ पढ़ो')
  ) {
    return {
      type: 'READ_DOCUMENT',
      spokenConfirmation: 'Starting document reading.',
      rawTranscript: raw,
    };
  }

  // Folder & Document Library Voice Selection
  if (
    /\b(list|show|what\s+are)\s+(?:my\s+|the\s+|available\s+|selected\s+)*(?:documents|files)\b/.test(
      normalized,
    ) ||
    normalized === 'my documents' ||
    normalized === 'available documents' ||
    normalized.includes('what files do i have')
  ) {
    return {
      type: 'LIST_DOCUMENTS',
      spokenConfirmation: 'Checking your available documents.',
      rawTranscript: raw,
    };
  }

  if (
    /\b(select|choose|pick|grant|open)\s+(?:a\s+|my\s+)?folder\b/.test(normalized) ||
    normalized.includes('grant folder access')
  ) {
    return {
      type: 'SELECT_FOLDER',
      spokenConfirmation: 'Opening folder selector.',
      rawTranscript: raw,
    };
  }

  if (
    /\b(select|choose|pick|open|load)\s+(?:another|different|new)\s+(?:file|document)\b/.test(
      normalized,
    ) ||
    /^(?:open|choose|pick|select|upload)\s+(?:a\s+)?(?:file|image|photo)$/.test(normalized) ||
    normalized === 'upload document'
  ) {
    return {
      type: 'SELECT_ANOTHER_FILE',
      spokenConfirmation: 'Opening file picker. Please select a document to open.',
      rawTranscript: raw,
    };
  }

  if (/^(?:upload|choose|pick)\s+(?:a\s+)?pdf$/.test(normalized)) {
    return {
      type: 'UPLOAD_PDF',
      spokenConfirmation: 'Opening PDF file picker.',
      rawTranscript: raw,
    };
  }

  if (/^(?:open|read|find|load)\s+(?:my\s+|a\s+|the\s+)?pdf$/.test(normalized)) {
    return {
      type: 'OPEN_MY_PDF',
      spokenConfirmation: 'Checking your available PDF documents.',
      rawTranscript: raw,
    };
  }

  if (
    normalized === 'open document' ||
    normalized === 'open my document' ||
    normalized === 'open reader' ||
    normalized === 'open document reader' ||
    normalized === 'reader'
  ) {
    return {
      type: 'OPEN_DOCUMENT',
      spokenConfirmation: 'Opening Document Reader.',
      rawTranscript: raw,
    };
  }

  // Ordinal document open: "open the second document", "open second file"
  const openOrdinalMatch = normalized.match(
    /\b(?:open|select|pick|read)\s+(?:the\s+)?(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th)\s+(?:document|file|one|pdf)\b/,
  );
  if (openOrdinalMatch) {
    const idx = extractOrdinalIndex(openOrdinalMatch[1]);
    if (idx !== null) {
      return {
        type: 'SELECT_ORDINAL',
        ordinalIndex: idx,
        spokenConfirmation: `Opening document number ${idx + 1}.`,
        rawTranscript: raw,
      };
    }
  }

  // Filename query: "open my biology notes", "find physics assignment", "find my biology pdf"
  const namedMatch = normalized.match(
    /^(?:open|find|load|search(?:\s+for)?|look\s+for|locate|get)\s+(?:the\s+)?(?:my\s+)?(?:file\s+|document\s+)?(?:named\s+|called\s+)?(.+)$/,
  );
  if (namedMatch && namedMatch[1]) {
    const query = namedMatch[1]
      .replace(/^(?:my|the|a|an)\s+/i, '')
      .trim();
    if (
      query &&
      query !== 'settings' &&
      query !== 'home' &&
      query !== 'camera' &&
      query !== 'reader' &&
      query !== 'document reader' &&
      query !== 'assistant' &&
      query !== 'ai assistant' &&
      query !== 'voice assistant' &&
      query !== 'folder' &&
      query !== 'pdf'
    ) {
      return {
        type: 'OPEN_FILE_BY_QUERY',
        query,
        spokenConfirmation: `Searching your documents for ${query}.`,
        rawTranscript: raw,
      };
    }
  }

  if (normalized.includes('clear document') || normalized.includes('remove document')) {
    return {
      type: 'CLEAR_DOCUMENT',
      spokenConfirmation: 'Document cleared.',
      rawTranscript: raw,
    };
  }

  if (normalized.includes('summarize')) {
    return {
      type: 'SUMMARIZE_DOCUMENT',
      spokenConfirmation: 'Opening AI assistant to summarize document.',
      rawTranscript: raw,
    };
  }

  if (normalized.includes('high contrast') || normalized.includes('contrast mode')) {
    return {
      type: 'TOGGLE_HIGH_CONTRAST',
      spokenConfirmation: 'Toggling high contrast mode.',
      rawTranscript: raw,
    };
  }

  if (
    normalized.includes('home') ||
    normalized.includes('main menu') ||
    normalized.includes('start screen')
  ) {
    return {
      type: 'GO_HOME',
      spokenConfirmation: 'Going to Home Page.',
      rawTranscript: raw,
    };
  }

  if (normalized.includes('ai assistant') || normalized === 'assistant') {
    return {
      type: 'GO_ASSISTANT',
      spokenConfirmation: 'Opening AI Document Assistant.',
      rawTranscript: raw,
    };
  }

  if (normalized.includes('voice assistant') || normalized.includes('voice commands')) {
    return {
      type: 'GO_VOICE',
      spokenConfirmation: 'Opening Voice Assistant.',
      rawTranscript: raw,
    };
  }

  if (normalized.includes('settings')) {
    return {
      type: 'GO_SETTINGS',
      spokenConfirmation: 'Opening Settings.',
      rawTranscript: raw,
    };
  }

  return {
    type: 'UNKNOWN',
    spokenConfirmation: "Sorry, I didn't understand that command. Please repeat.",
    rawTranscript: raw,
  };
}
