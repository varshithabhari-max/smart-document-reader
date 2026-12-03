export function splitIntoParagraphs(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  // If the OCR output has no double newlines but is very long, split into ~3-sentence sections
  if (blocks.length === 1 && blocks[0].length > 550) {
    const sentences = splitIntoSentences(blocks[0]);
    const chunks: string[] = [];
    for (let i = 0; i < sentences.length; i += 3) {
      chunks.push(sentences.slice(i, i + 3).join(' '));
    }
    return chunks;
  }

  return blocks;
}

export function splitIntoSentences(paragraph: string): string[] {
  const clean = paragraph.trim();
  if (!clean) return [];

  // Supports Latin periods/question/exclamation + Devanagari/Indic danda (।)
  const parts = clean.match(/[^.!?।]+(?:[.!?।]+|$)/g);
  if (!parts) return [clean];
  return parts.map((s) => s.trim()).filter(Boolean);
}

let audioCtx: AudioContext | null = null;

export function playEarcon(type: 'listen-start' | 'listen-stop' | 'success' | 'error'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'listen-start') {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.11);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === 'listen-stop') {
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.1);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'success') {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.setValueAtTime(200, now + 0.1);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.22);
    }
  } catch {
    // Audio feedback is non-critical; ignore browser autoplay restrictions
  }
}

export function speakShortConfirmation(
  message: string,
  enabled = true,
  rate = 1.05,
): void {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.rate = Math.min(1.5, Math.max(0.8, rate));
    utterance.lang = 'en-US';
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore synthesis errors in restricted environments
  }
}

export const SAMPLE_ACCESSIBLE_DOCUMENT = `Community Health & Pharmacy Notice

Patient Care Summary — City General Outpatient Clinic
Date: December 2, 2026

Prescription Instructions:
Take one 500 milligram tablet of Amoxicillin twice daily after meals for seven days. Complete the full course even if symptoms improve earlier. Drink plenty of water and avoid taking this medication on an empty stomach.

Follow-up Appointment:
Your scheduled review with Dr. Meera Nair is on Wednesday, December 9, 2026 at 10:30 AM in Room 204, Second Floor. Please bring your previous test report and photo identification.

Accessibility & Help Desk:
If you need large-print labels, Braille medication guides, or audio assistance, call the patient support desk at 1800-555-0194 between 8:00 AM and 8:00 PM.`;
