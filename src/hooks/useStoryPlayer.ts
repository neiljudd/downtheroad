import { useCallback, useEffect, useRef, useState } from "react";
import type { Story } from "../data/stories";
import { splitSentences } from "../lib/storyText";
import {
  getSavedVoiceURI,
  getSupportStatus,
  pauseSpeaking,
  resumeSpeaking,
  speak,
  stopSpeaking,
  whenVoicesReady,
} from "../lib/tts";

export type PlayerPhase = "idle" | "speaking" | "paused" | "between";

/** Seconds to wait on the choice screen before auto-advancing. */
export const BETWEEN_SECONDS = 25;

export function useStoryPlayer() {
  const [phase, setPhase] = useState<PlayerPhase>("idle");
  const [supported, setSupported] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [voiceURI, setVoiceURI] = useState<string | null>(() => getSavedVoiceURI());
  const queueRef = useRef<Story[]>([]);
  const indexRef = useRef(0);
  const betweenTimerRef = useRef<number | null>(null);
  const countdownRef = useRef<number | null>(null);
  const [current, setCurrent] = useState<Story | null>(null);
  const [queueLength, setQueueLength] = useState(0);
  const [position, setPosition] = useState(0);
  const [betweenSecondsLeft, setBetweenSecondsLeft] = useState(BETWEEN_SECONDS);
  const [hasNext, setHasNext] = useState(false);
  const [sentences, setSentences] = useState<string[]>([]);
  const [sentenceIndex, setSentenceIndex] = useState(0);

  const clearBetweenTimers = useCallback(() => {
    if (betweenTimerRef.current !== null) {
      window.clearTimeout(betweenTimerRef.current);
      betweenTimerRef.current = null;
    }
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  }, []);

  useEffect(() => {
    setSupported(getSupportStatus() !== "unsupported");
    void whenVoicesReady();
    return () => {
      clearBetweenTimers();
      stopSpeaking();
    };
  }, [clearBetweenTimers]);

  const playIndex = useCallback(
    (stories: Story[], index: number) => {
      if (!stories.length) return;
      clearBetweenTimers();
      const safeIndex = Math.max(0, Math.min(index, stories.length - 1));
      const story = stories[safeIndex];
      const parts = splitSentences(story.script);
      queueRef.current = stories;
      indexRef.current = safeIndex;
      setQueueLength(stories.length);
      setPosition(safeIndex + 1);
      setCurrent(story);
      setSentences(parts);
      setSentenceIndex(0);
      setHasNext(safeIndex + 1 < stories.length);
      setError(null);
      setPhase("speaking");

      void speak(story.script, {
        voiceURI,
        onSentence: (sentenceIdx) => {
          setSentenceIndex(sentenceIdx);
        },
        onEnd: () => {
          const next = indexRef.current + 1;
          const more = next < queueRef.current.length;
          setHasNext(more);
          setBetweenSecondsLeft(BETWEEN_SECONDS);
          setPhase("between");
          setSentenceIndex(Math.max(0, parts.length - 1));

          if (!more) return;

          countdownRef.current = window.setInterval(() => {
            setBetweenSecondsLeft((seconds) => Math.max(0, seconds - 1));
          }, 1000);

          betweenTimerRef.current = window.setTimeout(() => {
            clearBetweenTimers();
            playIndex(queueRef.current, next);
          }, BETWEEN_SECONDS * 1000);
        },
        onError: (message) => {
          setError(message);
          setPhase("idle");
        },
      });
    },
    [clearBetweenTimers, voiceURI]
  );

  const playStories = useCallback(
    (stories: Story[], startIndex = 0) => {
      if (getSupportStatus() === "unsupported") {
        setSupported(false);
        setError("Text-to-speech is not available in this browser. Try Microsoft Edge or Chrome.");
        return;
      }
      stopSpeaking();
      clearBetweenTimers();
      playIndex(stories, startIndex);
    },
    [clearBetweenTimers, playIndex]
  );

  const pause = useCallback(() => {
    pauseSpeaking();
    setPhase("paused");
  }, []);

  const resume = useCallback(() => {
    resumeSpeaking();
    setPhase("speaking");
  }, []);

  const stop = useCallback(() => {
    clearBetweenTimers();
    stopSpeaking();
    setPhase("idle");
  }, [clearBetweenTimers]);

  const repeat = useCallback(() => {
    if (!queueRef.current.length) return;
    clearBetweenTimers();
    stopSpeaking();
    playIndex(queueRef.current, indexRef.current);
  }, [clearBetweenTimers, playIndex]);

  const next = useCallback(() => {
    if (!queueRef.current.length) return;
    const nextIndex = indexRef.current + 1;
    if (nextIndex >= queueRef.current.length) {
      stop();
      return;
    }
    clearBetweenTimers();
    stopSpeaking();
    playIndex(queueRef.current, nextIndex);
  }, [clearBetweenTimers, playIndex, stop]);

  const previous = useCallback(() => {
    if (!queueRef.current.length) return;
    const prevIndex = Math.max(indexRef.current - 1, 0);
    clearBetweenTimers();
    stopSpeaking();
    playIndex(queueRef.current, prevIndex);
  }, [clearBetweenTimers, playIndex]);

  return {
    phase,
    supported,
    error,
    current,
    queueLength,
    position,
    betweenSecondsLeft,
    hasNext,
    sentences,
    sentenceIndex,
    voiceURI,
    setVoiceURI,
    playStories,
    pause,
    resume,
    stop,
    next,
    previous,
    repeat,
  };
}
