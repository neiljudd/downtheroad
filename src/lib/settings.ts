import type { Topic } from "../data/stories";
import { DEFAULT_PROFILE, mergeProfile, type PersonalProfile } from "./profile";

export type Tone = "gentle" | "drama" | "light";
export type SessionLength = 5 | 10 | 15;
/** Individual home use vs facilitated group sessions (care home, coffee morning, etc.). */
export type PlanType = "individual" | "group";

export interface ScheduleSlot {
  id: "morning" | "lunch" | "evening";
  label: string;
  time: string;
  enabled: boolean;
}

export interface FamilySettings {
  planType: PlanType;
  listenerName: string;
  groupName: string;
  tone: Tone;
  sessionLength: SessionLength;
  topics: Topic[];
  schedule: ScheduleSlot[];
  profile: PersonalProfile;
}

const STORAGE_KEY = "down-the-road-settings";

export const DEFAULT_SETTINGS: FamilySettings = {
  planType: "individual",
  listenerName: "Margaret",
  groupName: "Morning circle",
  tone: "gentle",
  sessionLength: 10,
  topics: ["neighbours", "chemist", "outing", "shops", "memories", "pets"],
  schedule: [
    { id: "morning", label: "Morning tea", time: "10:00", enabled: true },
    { id: "lunch", label: "After lunch", time: "14:30", enabled: true },
    { id: "evening", label: "Evening wind-down", time: "19:00", enabled: false },
  ],
  profile: DEFAULT_PROFILE,
};

export function loadSettings(): FamilySettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<FamilySettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      planType: parsed.planType === "group" ? "group" : "individual",
      schedule: parsed.schedule ?? DEFAULT_SETTINGS.schedule,
      topics: parsed.topics ?? DEFAULT_SETTINGS.topics,
      profile: mergeProfile(parsed.profile),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: FamilySettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export const TONE_LABELS: Record<Tone, string> = {
  gentle: "Gentle and chatty",
  drama: "A bit of drama",
  light: "Keep it light · less medical",
};

export const PLAN_LABELS: Record<PlanType, string> = {
  individual: "Individual / family",
  group: "Group / facilitated",
};

export const PLAN_BLURBS: Record<PlanType, string> = {
  individual:
    "For one listener at home. Optional voice reply after a story — the app makes a light comment, then offers the next step.",
  group:
    "For care homes, coffee mornings, and clubs. The question is read aloud for the room; people talk to each other. No microphone reply — the organiser moves the session on.",
};
