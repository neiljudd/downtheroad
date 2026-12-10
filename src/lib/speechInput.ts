/** Browser speech-to-text (Web Speech API). Free, no key — Chrome/Edge best. */

export type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionEventLike = {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
};

type RecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): RecognitionCtor | null {
  const w = window as Window & {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechInputSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export function createRecognizer(lang = "en-GB"): SpeechRecognitionLike | null {
  const Ctor = getRecognitionCtor();
  if (!Ctor) return null;
  const recognition = new Ctor();
  recognition.lang = lang;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  return recognition;
}

export function listenOnce(options: {
  lang?: string;
  timeoutMs?: number;
  onInterim?: (text: string) => void;
}): Promise<string> {
  return new Promise((resolve, reject) => {
    const recognition = createRecognizer(options.lang ?? "en-GB");
    if (!recognition) {
      reject(new Error("Speech recognition is not available in this browser."));
      return;
    }

    let finalText = "";
    let settled = false;

    const timer = window.setTimeout(() => {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
      if (!settled) {
        settled = true;
        if (finalText.trim()) resolve(finalText.trim());
        else reject(new Error("I didn’t catch a reply. You can try again or choose a button below."));
      }
    }, options.timeoutMs ?? 12000);

    recognition.onresult = (event) => {
      let interim = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        const piece = result[0]?.transcript ?? "";
        if ((result as { isFinal?: boolean }).isFinal) finalText += `${piece} `;
        else interim += piece;
      }
      options.onInterim?.((finalText + interim).trim());
    };

    recognition.onerror = (event) => {
      window.clearTimeout(timer);
      if (settled) return;
      settled = true;
      if (event.error === "aborted" || event.error === "no-speech") {
        reject(new Error("I didn’t hear anything that time. Tap reply and have another go."));
        return;
      }
      if (event.error === "not-allowed") {
        reject(new Error("Microphone permission is blocked. You can still use the buttons below."));
        return;
      }
      reject(new Error("Could not listen just now. You can still choose what to do next."));
    };

    recognition.onend = () => {
      window.clearTimeout(timer);
      if (settled) return;
      settled = true;
      if (finalText.trim()) resolve(finalText.trim());
      else reject(new Error("I didn’t catch a reply. Tap reply to try again, or pick a button below."));
    };

    try {
      recognition.start();
    } catch {
      window.clearTimeout(timer);
      settled = true;
      reject(new Error("Could not start the microphone. Use the buttons below instead."));
    }
  });
}
