import { useEffect, useRef, useState } from "react";
import {
  describeBestVoiceHint,
  rankVoices,
  saveVoiceURI,
  whenVoicesReady,
} from "../lib/tts";

interface Props {
  voiceURI: string | null;
  onChange: (voiceURI: string | null) => void;
}

export default function VoicePicker({ voiceURI, onChange }: Props) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const didAutoSelect = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const list = await whenVoicesReady();
      if (cancelled) return;
      const ranked = rankVoices("en-GB");
      setVoices(ranked.length ? ranked : list);

      if (!didAutoSelect.current && !voiceURI && ranked[0]) {
        didAutoSelect.current = true;
        onChange(ranked[0].voiceURI);
        saveVoiceURI(ranked[0].voiceURI);
      }
    }

    void load();
    const onVoices = () => {
      void load();
    };
    window.speechSynthesis?.addEventListener("voiceschanged", onVoices);
    return () => {
      cancelled = true;
      window.speechSynthesis?.removeEventListener("voiceschanged", onVoices);
    };
    // Only need initial auto-select; voiceURI changes come from the select control.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onChange]);

  const englishVoices = voices.filter((voice) => voice.lang.toLowerCase().startsWith("en"));

  return (
    <div className="voice-picker">
      <label className="field">
        <span>Reading voice</span>
        <select
          value={voiceURI ?? ""}
          onChange={(event) => {
            const next = event.target.value || null;
            onChange(next);
            saveVoiceURI(next);
          }}
        >
          {englishVoices.length === 0 ? (
            <option value="">Loading voices…</option>
          ) : (
            englishVoices.map((voice) => (
              <option key={voice.voiceURI} value={voice.voiceURI}>
                {voice.name} ({voice.lang})
              </option>
            ))
          )}
        </select>
      </label>
      <p className="note">{describeBestVoiceHint()}</p>
    </div>
  );
}
