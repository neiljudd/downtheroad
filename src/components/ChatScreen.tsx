import { useState } from "react";
import {
  buildGroupDiscussPrompt,
  buildGroupQuestion,
  buildIndividualFollowUp,
  buildIndividualQuestion,
  lightCommentForReply,
} from "../lib/chatResponses";
import type { PlanType } from "../lib/settings";
import { isSpeechInputSupported, listenOnce } from "../lib/speechInput";
import { speak, stopSpeaking } from "../lib/tts";
import { BtnLabel } from "./Icons";

type ChatPhase = "start" | "asking" | "ready" | "listening" | "replying" | "discuss" | "choose";

interface Props {
  storyTitle: string;
  voiceURI: string | null;
  hasNext: boolean;
  planType: PlanType;
  onRepeat: () => void;
  onAnother: () => void;
  onFinish: () => void;
}

function buildChoicePrompt(hasNext: boolean): string {
  return hasNext
    ? "You can repeat that story, hear the next one, or finish for now."
    : "You can repeat that story, hear another suggestion, or finish for now.";
}

export default function ChatScreen({
  storyTitle,
  voiceURI,
  hasNext,
  planType,
  onRepeat,
  onAnother,
  onFinish,
}: Props) {
  const isGroup = planType === "group";
  const [phase, setPhase] = useState<ChatPhase>("start");
  const [interim, setInterim] = useState("");
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState(
    isGroup ? "Tap below to read the question for the room." : "Tap below to hear the question."
  );
  const [error, setError] = useState<string | null>(null);
  const micSupported = isSpeechInputSupported() && !isGroup;
  const question = isGroup
    ? buildGroupQuestion(storyTitle)
    : buildIndividualQuestion(storyTitle);

  function leaveToPlay(action: () => void) {
    stopSpeaking();
    action();
  }

  function hearQuestion() {
    setError(null);
    setPhase("asking");
    setStatus(isGroup ? "Reading the question for the room…" : "Reading the question…");
    stopSpeaking();
    void speak(question, {
      voiceURI,
      onEnd: () => {
        if (isGroup) {
          setPhase("discuss");
          setStatus("Discussion time — people talk to each other, not the tablet.");
          void speak(buildGroupDiscussPrompt(), {
            voiceURI,
            onEnd: () => setStatus("When you are ready, the organiser can choose below."),
          });
          return;
        }
        setPhase("ready");
        setStatus(
          micSupported
            ? "Optional: tap reply, or choose what to do next."
            : "Choose what to do next below."
        );
      },
      onError: () => {
        setPhase(isGroup ? "discuss" : "ready");
        setStatus(
          isGroup
            ? "Discuss in the room — then the organiser chooses below."
            : "Choose reply or a button below."
        );
      },
    });
  }

  async function startReply() {
    if (isGroup) return;
    setError(null);
    setInterim("");
    stopSpeaking();
    setPhase("listening");
    setStatus("Listening… say what’s on your mind.");

    try {
      const text = await listenOnce({
        onInterim: setInterim,
      });
      const followUp = buildIndividualFollowUp(text, hasNext);
      setComment(lightCommentForReply(text));
      setPhase("replying");
      setStatus("A little comment — then choose what to do next.");
      void speak(followUp, {
        voiceURI,
        onEnd: () => {
          setPhase("choose");
          setStatus("Choose what to do next.");
        },
        onError: () => {
          setPhase("choose");
          setStatus("Choose what to do next.");
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not hear a reply.";
      setError(message);
      setPhase("replying");
      setStatus("No worry — choose what to do next.");
      void speak(`No worry if that didn’t work. ${buildChoicePrompt(hasNext)}`, {
        voiceURI,
        onEnd: () => setPhase("choose"),
        onError: () => setPhase("choose"),
      });
    }
  }

  function skipToChoices() {
    stopSpeaking();
    setPhase("choose");
    setStatus("Choose what to do next.");
    void speak(`That’s fine. ${buildChoicePrompt(hasNext)}`, {
      voiceURI,
    });
  }

  const showNextButtons =
    phase === "ready" ||
    phase === "replying" ||
    phase === "choose" ||
    phase === "start" ||
    phase === "discuss";

  return (
    <section className="panel" aria-label="After the story">
      <p className="section-label">{isGroup ? "Group discussion" : "After the story"}</p>
      <h1 className="hello">{isGroup ? "Talk it over" : "Shall we chat?"}</h1>

      <div className="chat-box">
        {isGroup ? (
          <div className="welcome-box">
            <p className="welcome-title">Facilitated chat</p>
            <p>
              The question is for the room. People speak to each other — the microphone stays off.
              The organiser decides when to continue.
            </p>
          </div>
        ) : null}

        <div className="bubble them">{question}</div>

        {comment ? <div className="bubble them">{comment}</div> : null}
        {!isGroup && !comment && interim ? <div className="bubble">Hearing: {interim}</div> : null}

        <p className="chat-status" aria-live="polite">
          {status}
        </p>
        {error ? <p className="error">{error}</p> : null}

        {phase === "asking" ? (
          <p className="note">Please wait while the question is read aloud.</p>
        ) : null}

        {phase === "discuss" ? (
          <div className="listening-pill" role="status">
            Discussion time
          </div>
        ) : null}

        {phase === "listening" ? (
          <div className="listening-pill" role="status">
            Listening…
          </div>
        ) : null}

        <div className="stack-actions">
          {phase === "start" || phase === "ready" || phase === "choose" || phase === "discuss" ? (
            <button type="button" className="save-btn" onClick={hearQuestion}>
              <BtnLabel icon="play">
                {phase === "start"
                  ? isGroup
                    ? "Read question to the group"
                    : "Hear the question"
                  : isGroup
                    ? "Read the question again"
                    : "Hear the question again"}
              </BtnLabel>
            </button>
          ) : null}

          {(phase === "ready" || phase === "choose") && micSupported ? (
            <button type="button" className="save-btn" onClick={() => void startReply()}>
              <BtnLabel icon="chat">Tap to reply</BtnLabel>
            </button>
          ) : null}

          {phase === "ready" && !isGroup ? (
            <button type="button" className="secondary-btn" onClick={skipToChoices}>
              Skip to choices
            </button>
          ) : null}

          {phase === "asking" ? (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                stopSpeaking();
                setPhase(isGroup ? "discuss" : "ready");
                setStatus(
                  isGroup
                    ? "Discuss in the room — organiser chooses when to continue."
                    : "Choose reply or a button below."
                );
              }}
            >
              Skip reading
            </button>
          ) : null}
        </div>

        {showNextButtons ? (
          <div className="stack-actions">
            <p className="section-label">
              {isGroup ? "Organiser controls" : "Or choose now"}
            </p>
            <button type="button" className="secondary-btn" onClick={() => leaveToPlay(onRepeat)}>
              <BtnLabel icon="repeat">Repeat that story</BtnLabel>
            </button>
            <button type="button" className="secondary-btn" onClick={() => leaveToPlay(onAnother)}>
              <BtnLabel icon="play">{hasNext ? "Play next story" : "Tell me another"}</BtnLabel>
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                stopSpeaking();
                onFinish();
              }}
            >
              <BtnLabel icon="home">{isGroup ? "End session" : "Finish for now"}</BtnLabel>
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
