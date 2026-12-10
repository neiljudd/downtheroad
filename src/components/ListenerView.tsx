import { useEffect, useMemo, useState } from "react";
import { STORIES, TOPIC_LABELS, type Story, type Topic } from "../data/stories";
import { hasCompletedGuide, LISTENER_GUIDE, resetGuide } from "../lib/guides";
import { personalizeStories } from "../lib/personalize";
import { hasLocation } from "../lib/profile";
import { pickPersonalizedRound, pickRecommendations } from "../lib/recommend";
import type { FamilySettings } from "../lib/settings";
import { useStoryPlayer } from "../hooks/useStoryPlayer";
import ChatScreen from "./ChatScreen";
import { BtnLabel } from "./Icons";
import StoryReadout from "./StoryReadout";
import VoicePicker from "./VoicePicker";
import WelcomeGuide from "./WelcomeGuide";

type Screen = "home" | "playing" | "chat";

interface Props {
  settings: FamilySettings;
}

const RECOMMENDATION_COUNT = 5;

export default function ListenerView({ settings }: Props) {
  const [screen, setScreen] = useState<Screen>("home");
  const [topic, setTopic] = useState<Topic | "all">("all");
  const [showGuide, setShowGuide] = useState(() => !hasCompletedGuide("listener"));
  const [shuffleToken, setShuffleToken] = useState(0);
  const player = useStoryPlayer();

  const listenerLabel = settings.planType === "group" ? settings.groupName : settings.listenerName;

  const todaysRound = useMemo(() => {
    const picked = pickPersonalizedRound(settings.topics, settings.profile, 3);
    return personalizeStories(picked, settings.profile, listenerLabel);
  }, [settings.topics, settings.profile, listenerLabel]);

  const roundIds = useMemo(() => new Set(todaysRound.map((story) => story.id)), [todaysRound]);

  const recommendations = useMemo(() => {
    const picked = pickRecommendations(
      roundIds,
      settings.profile,
      topic,
      RECOMMENDATION_COUNT
    );
    return personalizeStories(picked, settings.profile, listenerLabel);
    // shuffleToken reshuffles when the user asks or changes topic
  }, [roundIds, topic, shuffleToken, settings.profile, listenerLabel]);

  useEffect(() => {
    setShuffleToken((token) => token + 1);
  }, [topic]);

  function startRound() {
    player.playStories(todaysRound, 0);
    setScreen("playing");
  }

  function startFromRound(story: Story) {
    const index = todaysRound.findIndex((item) => item.id === story.id);
    player.playStories(todaysRound, Math.max(0, index));
    setScreen("playing");
  }

  function startRecommendation(story: Story) {
    player.playStories([story], 0);
    setScreen("playing");
  }

  function backHome() {
    player.stop();
    setScreen("home");
  }

  if (showGuide) {
    return (
      <WelcomeGuide
        role="listener"
        steps={LISTENER_GUIDE}
        onFinished={() => setShowGuide(false)}
      />
    );
  }

  if (screen === "chat" && player.current) {
    return (
      <ChatScreen
        storyTitle={player.current.title}
        voiceURI={player.voiceURI}
        hasNext={player.hasNext}
        planType={settings.planType}
        onRepeat={() => {
          // Switch screen first, then start speech after chat unmounts so it is not cancelled.
          setScreen("playing");
          window.setTimeout(() => player.repeat(), 0);
        }}
        onAnother={() => {
          setScreen("playing");
          window.setTimeout(() => {
            if (player.hasNext) {
              player.next();
              return;
            }
            const fallbackList = personalizeStories(
              [
                recommendations[0] ??
                  STORIES.find((s) => s.id !== player.current?.id) ??
                  STORIES[0],
              ],
              settings.profile,
              listenerLabel
            );
            player.playStories(fallbackList, 0);
          }, 0);
        }}
        onFinish={backHome}
      />
    );
  }

  if (screen === "playing" && player.current) {
    const between = player.phase === "between";

    return (
      <section className="panel" aria-label={between ? "Between stories" : "Now playing"}>
        <p className="section-label">
          {between
            ? `Story finished · ${player.position} of ${player.queueLength}`
            : `Now playing · ${player.position} of ${player.queueLength}`}
        </p>
        <div className="now-card">
          <h2>{player.current.title}</h2>
          <StoryReadout
            sentences={player.sentences}
            sentenceIndex={player.sentenceIndex}
            finished={between}
          />

          {between ? (
            <>
              <p className="between-note">
                {player.hasNext
                  ? `Next story in ${player.betweenSecondsLeft}s — or choose below.`
                  : "That was the last story in this round. Repeat it, talk it over, or finish."}
              </p>
              <div className="stack-actions">
                <button type="button" className="save-btn" onClick={player.repeat}>
                  <BtnLabel icon="repeat">Repeat this story</BtnLabel>
                </button>
                {player.hasNext ? (
                  <button type="button" className="secondary-btn" onClick={player.next}>
                    <BtnLabel icon="next">Play next now</BtnLabel>
                  </button>
                ) : null}
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => {
                    player.stop();
                    setScreen("chat");
                  }}
                >
                  <BtnLabel icon="chat">Talk about this</BtnLabel>
                </button>
                <button type="button" className="secondary-btn" onClick={backHome}>
                  <BtnLabel icon="home">Finish for now</BtnLabel>
                </button>
              </div>
            </>
          ) : (
            <div className="transport transport-four">
              <button type="button" onClick={player.previous}>
                <BtnLabel icon="back">Back</BtnLabel>
              </button>
              {player.phase === "paused" ? (
                <button type="button" className="primary" onClick={player.resume}>
                  <BtnLabel icon="play">Resume</BtnLabel>
                </button>
              ) : player.phase === "speaking" ? (
                <button type="button" className="primary" onClick={player.pause}>
                  <BtnLabel icon="pause">Pause</BtnLabel>
                </button>
              ) : (
                <button type="button" className="primary" onClick={player.repeat}>
                  <BtnLabel icon="play">Play</BtnLabel>
                </button>
              )}
              <button type="button" onClick={player.repeat}>
                <BtnLabel icon="repeat">Repeat</BtnLabel>
              </button>
              <button type="button" onClick={player.next}>
                <BtnLabel icon="next">Next</BtnLabel>
              </button>
            </div>
          )}
        </div>
        {player.error ? <p className="error">{player.error}</p> : null}
        {!between ? (
          <div className="stack-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                player.stop();
                setScreen("chat");
              }}
            >
              <BtnLabel icon="chat">Talk about this</BtnLabel>
            </button>
            <button type="button" className="secondary-btn" onClick={backHome}>
              <BtnLabel icon="home">Back to today&apos;s stories</BtnLabel>
            </button>
          </div>
        ) : null}
      </section>
    );
  }

  const minutes = settings.sessionLength;
  const topicLabel = topic === "all" ? "all topics" : TOPIC_LABELS[topic];
  const isGroup = settings.planType === "group";
  const greetName = isGroup ? settings.groupName : settings.listenerName;

  return (
    <section className="panel" aria-label="Today's stories">
      <h1 className="hello">Good day, {greetName}</h1>
      <p className="sub">
        {isGroup
          ? `Group session ready. Today’s round has ${todaysRound.length} stories — about ${minutes} minutes of listening, plus time to talk between them.`
          : `Welcome back. Today’s round has ${todaysRound.length} stories lined up — about ${minutes} minutes if you play them in order.`}
        {hasLocation(settings.profile)
          ? ` Stories are coloured with ${settings.profile.town}.`
          : ""}
      </p>

      <div className="welcome-box">
        <p className="welcome-title">{isGroup ? "How group play works" : "How to listen"}</p>
        {isGroup ? (
          <>
            <p>1. Pick a clear reading voice for the room (Edge “Natural” voices work well).</p>
            <p>2. Play today&apos;s round. After a story, use Talk it over — the question is for everyone.</p>
            <p>3. People chat with each other. No microphone reply. The organiser chooses next or finish.</p>
          </>
        ) : (
          <>
            <p>
              1. Pick a clear reading voice below (Edge “Natural” voices are best on Windows).
            </p>
            <p>
              2. Press the big green button to play <strong>today&apos;s round</strong> in order — or
              tap a numbered story below to start from there.
            </p>
            <p>
              3. Under that, <strong>More stories you might like</strong> are extra suggestions that
              shuffle — not part of today&apos;s line-up.
            </p>
          </>
        )}
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            resetGuide("listener");
            setShowGuide(true);
          }}
        >
          Show the step-by-step guide again
        </button>
      </div>

      {!player.supported ? (
        <p className="error">
          Text-to-speech is not available here. Open this app in Microsoft Edge or Chrome on the
          tablet.
        </p>
      ) : (
        <VoicePicker voiceURI={player.voiceURI} onChange={player.setVoiceURI} />
      )}

      <button type="button" className="play-main" onClick={startRound} disabled={!player.supported}>
        <span className="play-main-row">
          <BtnLabel icon="play">Play today&apos;s round</BtnLabel>
        </span>
        <span>Plays the {todaysRound.length} stories below in order · pause between each</span>
      </button>

      <div className="list-block">
        <p className="section-heading">Today&apos;s round</p>
        <p className="section-label">Lined up to play in this order</p>
        <div className="story-list" aria-label="Today's round in play order">
          {todaysRound.map((story, index) => (
            <button
              key={story.id}
              type="button"
              className="story-btn"
              onClick={() => startFromRound(story)}
              disabled={!player.supported}
            >
              <span className="story-order"> {index + 1}</span>
              <span className="story-btn-text">
                <strong>{story.title}</strong>
                <span>
                  {TOPIC_LABELS[story.topic]} · {story.durationLabel}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="list-block">
        <p className="section-heading">More stories you might like</p>
        <p className="section-label">
          Extra suggestions · shuffled · not part of today&apos;s round
          {topic === "all" ? "" : ` · filtered to ${topicLabel}`}
        </p>

        <div className="chips" role="group" aria-label="Filter suggestions by topic">
          <button type="button" aria-pressed={topic === "all"} onClick={() => setTopic("all")}>
            Any topic
          </button>
          {(Object.keys(TOPIC_LABELS) as Topic[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={topic === key}
              onClick={() => setTopic(key)}
            >
              {TOPIC_LABELS[key]}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="secondary-btn shuffle-btn"
          onClick={() => setShuffleToken((token) => token + 1)}
        >
          <BtnLabel icon="shuffle">Shuffle suggestions</BtnLabel>
        </button>

        <div className="story-list" aria-label="Recommended stories">
          {recommendations.length === 0 ? (
            <p className="note">No extra stories in this topic just now. Try Any topic.</p>
          ) : (
            recommendations.map((story) => (
              <button
                key={`${story.id}-${shuffleToken}`}
                type="button"
                className="story-btn"
                onClick={() => startRecommendation(story)}
                disabled={!player.supported}
              >
                <span className="story-btn-text">
                  <strong>{story.title}</strong>
                  <span>
                    Suggestion · {TOPIC_LABELS[story.topic]} · {story.durationLabel}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
