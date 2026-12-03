import { playEarcon } from '../utils/accessibility';

class SpeechOutputManager {
  private lastGuidanceKey = '';
  private lastGuidanceTime = 0;
  private isPromptSpeaking = false;
  private currentSpeechId = 0;

  public speak(
    text: string,
    options: {
      rate?: number;
      lang?: string;
      earcon?: 'listen-start' | 'listen-stop' | 'success' | 'error';
      onStart?: () => void;
      onEnd?: () => void;
      interrupt?: boolean;
    } = {},
  ): boolean {
    if (options.earcon) {
      playEarcon(options.earcon);
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      options.onEnd?.();
      return false;
    }

    try {
      this.currentSpeechId += 1;
      const speechId = this.currentSpeechId;

      if (options.interrupt !== false) {
        window.speechSynthesis.cancel();
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = Math.min(1.8, Math.max(0.7, options.rate ?? 1.0));
      utterance.lang = options.lang || 'en-US';

      this.isPromptSpeaking = true;
      options.onStart?.();

      let finished = false;
      const done = () => {
        if (finished || speechId !== this.currentSpeechId) return;
        finished = true;
        this.isPromptSpeaking = false;
        options.onEnd?.();
      };

      utterance.onend = done;
      utterance.onerror = done;

      window.speechSynthesis.speak(utterance);

      // Safety fallback in case a browser drops onend on a short utterance
      const estimatedMs = Math.max(2500, text.length * 85);
      setTimeout(done, estimatedMs);
      return true;
    } catch {
      this.isPromptSpeaking = false;
      options.onEnd?.();
      return false;
    }
  }

  /**
   * Speaks live camera positioning instructions with anti-spam throttling so
   * the exact same guidance isn't repeated continuously.
   */
  public speakThrottledGuidance(
    key: string,
    text: string,
    options: {
      rate?: number;
      minIntervalMs?: number;
      repeatSameMs?: number;
      onStart?: () => void;
      onEnd?: () => void;
    } = {},
  ): boolean {
    const now = Date.now();
    const minInterval = options.minIntervalMs ?? 2400;
    const repeatSame = options.repeatSameMs ?? 6500;

    if (this.isPromptSpeaking) return false;
    if (key === this.lastGuidanceKey && now - this.lastGuidanceTime < repeatSame) {
      return false;
    }
    if (now - this.lastGuidanceTime < minInterval) {
      return false;
    }

    this.lastGuidanceKey = key;
    this.lastGuidanceTime = now;
    return this.speak(text, {
      rate: options.rate ?? 1.05,
      interrupt: true,
      onStart: options.onStart,
      onEnd: options.onEnd,
    });
  }

  public resetGuidanceThrottle(): void {
    this.lastGuidanceKey = '';
    this.lastGuidanceTime = 0;
  }

  public cancel(): void {
    this.currentSpeechId += 1;
    this.isPromptSpeaking = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }
}

export const speechOutputManager = new SpeechOutputManager();
