/**
 * Free TTS via the browser Web Speech API (speechSynthesis).
 * Quality depends on voices installed / exposed by the browser.
 * Microsoft Edge on Windows usually offers the best free "Natural" voices.
 *
 * Expression is approximated by varying rate/pitch/pauses per sentence —
 * the Web Speech API does not support true acting/SSML in most browsers.
 */

import { splitSentences } from "./storyText";

export type TtsStatus = "idle" | "speaking" | "paused" | "unsupported";

export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  lang?: string;
  voiceURI?: string | null;
  /** Extra pause after each sentence, in ms (expression may add more). */
  sentencePauseMs?: number;
  onSentence?: (index: number, sentence: string, total: number) => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

interface Expression {
  rate: number;
  pitch: number;
  pauseAfterMs: number;
}

const VOICE_STORAGE_KEY = "down-the-road-voice-uri";

let speakGeneration = 0;

function isSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function listVoices(): SpeechSynthesisVoice[] {
  if (!isSupported()) return [];
  return window.speechSynthesis.getVoices();
}

export function scoreVoice(voice: SpeechSynthesisVoice, lang = "en-GB"): number {
  let score = 0;
  const name = voice.name.toLowerCase();
  const voiceLang = voice.lang.toLowerCase();
  const target = lang.toLowerCase();

  if (voiceLang === target || voiceLang.replace("_", "-") === target) score += 8;
  else if (voiceLang.startsWith("en-gb") || voiceLang.startsWith("en_gb")) score += 7;
  else if (voiceLang.startsWith("en")) score += 3;

  if (name.includes("natural")) score += 12;
  if (name.includes("online")) score += 8;
  if (name.includes("neural")) score += 10;
  if (name.includes("enhanced")) score += 6;
  if (name.includes("premium")) score += 6;
  if (name.includes("microsoft")) score += 3;
  if (name.includes("google")) score += 4;
  if (name.includes("aria") || name.includes("sonia") || name.includes("jenny") || name.includes("ryan")) {
    score += 3;
  }
  if (
    name.includes("uk") ||
    name.includes("british") ||
    name.includes("united kingdom") ||
    name.includes("english (uk)")
  ) {
    score += 4;
  }

  if (
    name.includes("microsoft david") ||
    name.includes("microsoft zira") ||
    name.includes("microsoft hazel")
  ) {
    score -= 4;
  }
  if (name.includes("desktop")) score -= 2;
  if (
    name.includes("zarvox") ||
    name.includes("silly") ||
    name.includes("whisper") ||
    name.includes("bad news")
  ) {
    score -= 20;
  }
  if (voice.localService === false) score += 2;

  return score;
}

export function pickVoice(lang = "en-GB", preferredURI?: string | null): SpeechSynthesisVoice | null {
  const voices = listVoices();
  if (!voices.length) return null;

  if (preferredURI) {
    const preferred = voices.find((voice) => voice.voiceURI === preferredURI);
    if (preferred) return preferred;
  }

  const scored = [...voices].sort((a, b) => scoreVoice(b, lang) - scoreVoice(a, lang));
  return scored[0] ?? null;
}

export function getSavedVoiceURI(): string | null {
  try {
    return localStorage.getItem(VOICE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveVoiceURI(voiceURI: string | null): void {
  try {
    if (!voiceURI) localStorage.removeItem(VOICE_STORAGE_KEY);
    else localStorage.setItem(VOICE_STORAGE_KEY, voiceURI);
  } catch {
    // ignore
  }
}

export function rankVoices(lang = "en-GB"): SpeechSynthesisVoice[] {
  return [...listVoices()].sort((a, b) => scoreVoice(b, lang) - scoreVoice(a, lang));
}

export function whenVoicesReady(): Promise<SpeechSynthesisVoice[]> {
  if (!isSupported()) return Promise.resolve([]);

  const existing = window.speechSynthesis.getVoices();
  if (existing.length) return Promise.resolve(existing);

  return new Promise((resolve) => {
    const done = () => {
      window.speechSynthesis.removeEventListener("voiceschanged", done);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener("voiceschanged", done);
    window.setTimeout(done, 1200);
  });
}

export function stopSpeaking(): void {
  speakGeneration += 1;
  if (!isSupported()) return;
  window.speechSynthesis.cancel();
}

export function pauseSpeaking(): void {
  if (!isSupported()) return;
  window.speechSynthesis.pause();
}

export function resumeSpeaking(): void {
  if (!isSupported()) return;
  window.speechSynthesis.resume();
}

/** Light “performance” cues from punctuation and chatty village phrasing. */
export function expressionForSentence(
  sentence: string,
  baseRate = 1,
  basePitch = 1,
  basePause = 320
): Expression {
  const text = sentence.trim();
  const lower = text.toLowerCase();
  let rate = baseRate;
  let pitch = basePitch;
  let pauseAfterMs = basePause;

  if (text.endsWith("?")) {
    pitch += 0.12;
    rate -= 0.02;
    pauseAfterMs += 180;
  } else if (text.endsWith("!")) {
    pitch += 0.08;
    rate += 0.04;
    pauseAfterMs += 200;
  } else if (text.endsWith("...")) {
    rate -= 0.03;
    pitch -= 0.04;
    pauseAfterMs += 260;
  } else {
    pauseAfterMs += 60;
  }

  if (
    lower.startsWith("did you hear") ||
    lower.startsWith("well ") ||
    lower.startsWith("you know") ||
    lower.startsWith("and what do you think")
  ) {
    pitch += 0.06;
    rate -= 0.01;
    pauseAfterMs += 100;
  }

  if (
    lower.includes("would you believe") ||
    lower.includes("mark my words") ||
    lower.includes("typical") ||
    lower.includes("small world")
  ) {
    pitch += 0.05;
    pauseAfterMs += 120;
  }

  if (
    lower.includes("of course") ||
    lower.includes("ever so") ||
    lower.includes("none the worse") ||
    lower.includes("touch wood")
  ) {
    rate -= 0.01;
    pitch -= 0.02;
  }

  // Keep within a listenable range — slightly brisker than before
  rate = Math.min(1.08, Math.max(0.9, rate));
  pitch = Math.min(1.18, Math.max(0.9, pitch));

  return { rate, pitch, pauseAfterMs };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function speakChunk(
  text: string,
  voice: SpeechSynthesisVoice | null,
  rate: number,
  pitch: number,
  lang: string,
  generation: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (generation !== speakGeneration) {
      resolve();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice?.lang || lang;
    utterance.rate = rate;
    utterance.pitch = pitch;
    if (voice) utterance.voice = voice;

    utterance.onend = () => resolve();
    utterance.onerror = (event) => {
      if (event.error === "canceled" || event.error === "interrupted") {
        resolve();
        return;
      }
      reject(new Error(event.error || "Could not play this story."));
    };

    window.speechSynthesis.speak(utterance);
  });
}

export async function speak(text: string, options: SpeakOptions = {}): Promise<void> {
  if (!isSupported()) {
    options.onError?.("Speech is not supported in this browser.");
    return;
  }

  stopSpeaking();
  const generation = speakGeneration;
  await whenVoicesReady();

  const voice = pickVoice(options.lang ?? "en-GB", options.voiceURI ?? getSavedVoiceURI());
  const chunks = splitSentences(text);
  const baseRate = options.rate ?? 1;
  const basePitch = options.pitch ?? 1;
  const basePause = options.sentencePauseMs ?? 320;
  const lang = options.lang ?? "en-GB";

  try {
    for (let i = 0; i < chunks.length; i += 1) {
      if (generation !== speakGeneration) return;
      const sentence = chunks[i];
      options.onSentence?.(i, sentence, chunks.length);
      const expr = expressionForSentence(sentence, baseRate, basePitch, basePause);
      await speakChunk(sentence, voice, expr.rate, expr.pitch, lang, generation);
      if (generation !== speakGeneration) return;
      if (i < chunks.length - 1) await wait(expr.pauseAfterMs);
    }
    if (generation === speakGeneration) options.onEnd?.();
  } catch (error) {
    if (generation !== speakGeneration) return;
    options.onError?.(error instanceof Error ? error.message : "Could not play this story.");
  }
}

export function getSupportStatus(): TtsStatus | "ready" {
  if (!isSupported()) return "unsupported";
  return "ready";
}

export function describeBestVoiceHint(): string {
  const isEdge = typeof navigator !== "undefined" && /Edg\//.test(navigator.userAgent);
  if (isEdge) {
    return "Using Microsoft Edge — pick a voice with “Natural” in the name for the best free quality.";
  }
  return "For clearer free voices on Windows, open this app in Microsoft Edge and choose a “Natural” voice.";
}
