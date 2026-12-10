const LISTENER_KEY = "down-the-road-guide-listener-done";
const FAMILY_KEY = "down-the-road-guide-family-done";

export function hasCompletedGuide(role: "listener" | "family"): boolean {
  try {
    return localStorage.getItem(role === "listener" ? LISTENER_KEY : FAMILY_KEY) === "1";
  } catch {
    return false;
  }
}

export function markGuideComplete(role: "listener" | "family"): void {
  try {
    localStorage.setItem(role === "listener" ? LISTENER_KEY : FAMILY_KEY, "1");
  } catch {
    // ignore
  }
}

export function resetGuide(role: "listener" | "family"): void {
  try {
    localStorage.removeItem(role === "listener" ? LISTENER_KEY : FAMILY_KEY);
  } catch {
    // ignore
  }
}

export interface GuideStep {
  title: string;
  body: string;
}

export const LISTENER_GUIDE: GuideStep[] = [
  {
    title: "Welcome",
    body: "Down the Road reads neighbourhood stories aloud — little bits of village life to listen to with a cup of tea. This short guide shows you what to do.",
  },
  {
    title: "Choose a voice",
    body: "Pick a reading voice first. On Windows, Microsoft Edge with a “Natural” voice usually sounds clearest. You can change it any time.",
  },
  {
    title: "Play a round",
    body: "Press the big green button — Play today’s round — to hear a few stories one after another. Or tap a topic, then tap a story title.",
  },
  {
    title: "While it plays",
    body: "Use the large buttons to Pause, Repeat, go Back, or skip to Next. Only one line of the story shows at a time so the screen stays calm.",
  },
  {
    title: "Between stories",
    body: "After each story there is a short pause. You can repeat it, talk about it, play the next one, or finish for now. Nothing rushes you.",
  },
];

export const FAMILY_GUIDE: GuideStep[] = [
  {
    title: "Welcome, family",
    body: "You set this up once so your relative can simply press play. Billing stays with you — they never need to see subscriptions or settings.",
  },
  {
    title: "Their name",
    body: "Enter the listener’s name so the home screen greets them personally. Keep it the name they like to be called.",
  },
  {
    title: "Topics they enjoy",
    body: "Choose favourite subjects — neighbours, chemist, memories, pets, and more. Today’s round is picked from what you select here.",
  },
  {
    title: "Tone and timing",
    body: "Set how long a session should feel, and which times of day suit them (morning tea, after lunch, evening). Save when you are happy.",
  },
  {
    title: "Hand it over",
    body: "Switch to the Listener tab for them. Show them the big Play button once — after that, most people manage on their own.",
  },
];
