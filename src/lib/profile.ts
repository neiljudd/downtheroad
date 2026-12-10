import type { Topic } from "../data/stories";

export type InterestId =
  | "neighbours"
  | "shopping"
  | "garden"
  | "pets"
  | "memories"
  | "church"
  | "outings"
  | "health"
  | "weather"
  | "family"
  | "cafe";

export interface ExtraLandmark {
  id: string;
  name: string;
  /** Why it matters to them — optional. */
  note: string;
}

export interface PersonalProfile {
  town: string;
  county: string;
  lat: number | null;
  lon: number | null;
  /** Familiar places — auto-filled from the map when possible, editable anytime. */
  highStreet: string;
  chemistName: string;
  surgeryName: string;
  hospitalName: string;
  parkName: string;
  churchName: string;
  cafeName: string;
  shopName: string;
  /** Personal places that mean something (allotment, old school, club…). */
  extraLandmarks: ExtraLandmark[];
  /** Free-text likes, e.g. "buses, dancing, baking". */
  likes: string;
  /** Free-text dislikes to avoid pushing, e.g. "hospitals, loud drama". */
  dislikes: string;
  /**
   * Optional health/chemist chat flavour only (e.g. "blood pressure tablets").
   * Stored on this device for story wording — not medical advice or a care record.
   */
  medicationNotes: string;
  interests: InterestId[];
}

export const DEFAULT_PROFILE: PersonalProfile = {
  town: "",
  county: "",
  lat: null,
  lon: null,
  highStreet: "",
  chemistName: "",
  surgeryName: "",
  hospitalName: "",
  parkName: "",
  churchName: "",
  cafeName: "",
  shopName: "",
  extraLandmarks: [],
  likes: "",
  dislikes: "",
  medicationNotes: "",
  interests: [],
};

export const INTEREST_LABELS: Record<InterestId, string> = {
  neighbours: "Neighbours & street life",
  shopping: "Shops & market",
  garden: "Gardening",
  pets: "Animals & pets",
  memories: "Memories & schooldays",
  church: "Church & community",
  outings: "Outings & buses",
  health: "Chemist, doctor & appointments",
  weather: "Weather chat",
  family: "Family visits",
  cafe: "Cafes & a cuppa",
};

export const INTEREST_TO_TOPICS: Record<InterestId, Topic[]> = {
  neighbours: ["neighbours", "council"],
  shopping: ["shops", "post"],
  garden: ["garden"],
  pets: ["pets"],
  memories: ["memories"],
  church: ["church"],
  outings: ["outing"],
  health: ["chemist", "gp", "hospital"],
  weather: ["weather"],
  family: ["family"],
  cafe: ["cafe"],
};

export function mergeProfile(partial?: Partial<PersonalProfile>): PersonalProfile {
  return {
    ...DEFAULT_PROFILE,
    ...partial,
    interests: partial?.interests ?? DEFAULT_PROFILE.interests,
    extraLandmarks: partial?.extraLandmarks ?? DEFAULT_PROFILE.extraLandmarks,
    lat: partial?.lat ?? DEFAULT_PROFILE.lat,
    lon: partial?.lon ?? DEFAULT_PROFILE.lon,
  };
}

export function hasLocation(profile: PersonalProfile): boolean {
  return Boolean(profile.town.trim());
}

export function topicsFromInterests(interests: InterestId[]): Topic[] {
  const topics = new Set<Topic>();
  for (const interest of interests) {
    for (const topic of INTEREST_TO_TOPICS[interest]) topics.add(topic);
  }
  return [...topics];
}

export function dislikedTopicsFromText(dislikes: string): Topic[] {
  const text = dislikes.toLowerCase();
  const hits: Topic[] = [];
  if (/hospital|clinic|ward/.test(text)) hits.push("hospital");
  if (/doctor|gp|surgery/.test(text)) hits.push("gp");
  if (/chemist|tablet|medication|prescription/.test(text)) hits.push("chemist");
  if (/church|hymn|vicar/.test(text)) hits.push("church");
  if (/pet|cat|dog|animal/.test(text)) hits.push("pets");
  if (/garden|allotment/.test(text)) hits.push("garden");
  if (/bus|outing|travel/.test(text)) hits.push("outing");
  if (/weather|rain/.test(text)) hits.push("weather");
  return hits;
}

export function newExtraLandmark(name = "", note = ""): ExtraLandmark {
  return {
    id: `lm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    note,
  };
}
