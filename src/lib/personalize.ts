import type { Story } from "../data/stories";
import type { PersonalProfile } from "./profile";

function clean(value: string): string {
  return value.trim();
}

function replaceCi(source: string, pattern: RegExp, replacement: string): string {
  return source.replace(pattern, replacement);
}

/**
 * Weave town, landmarks, name and light health-routine flavour into a story script.
 * Keeps the original plot; swaps generic places for familiar ones when provided.
 */
export function personalizeScript(
  script: string,
  profile: PersonalProfile,
  listenerName: string
): string {
  let text = script;
  const town = clean(profile.town);
  const chemist = clean(profile.chemistName);
  const surgery = clean(profile.surgeryName);
  const hospital = clean(profile.hospitalName);
  const park = clean(profile.parkName);
  const church = clean(profile.churchName);
  const cafe = clean(profile.cafeName);
  const shop = clean(profile.shopName);
  const highStreet = clean(profile.highStreet);
  const meds = clean(profile.medicationNotes);
  const name = clean(listenerName);

  if (town) {
    text = replaceCi(text, /\binto town\b/gi, `into ${town}`);
    text = replaceCi(text, /\bin town\b/gi, `in ${town}`);
    text = replaceCi(text, /\bthe whole street\b/gi, `the whole street in ${town}`);
    text = replaceCi(text, /\bAround here\b/g, `Around ${town}`);
    text = replaceCi(text, /\baround here\b/g, `around ${town}`);
  }

  if (highStreet) {
    text = replaceCi(text, /\bthe high street\b/gi, highStreet);
    text = replaceCi(text, /\bmarket day\b/gi, `market day on ${highStreet}`);
  } else if (town) {
    text = replaceCi(text, /\bthe high street\b/gi, `${town} high street`);
  }

  if (chemist) {
    text = replaceCi(text, /\bthe chemist\b/gi, chemist);
  } else if (town) {
    text = replaceCi(text, /\bthe chemist\b/gi, `the chemist in ${town}`);
  }

  if (surgery) {
    text = replaceCi(text, /\bthe surgery\b/gi, surgery);
    text = replaceCi(text, /\bthe doctor's surgery\b/gi, surgery);
    text = replaceCi(text, /\bthe GP\b/gi, `the GP at ${surgery}`);
  } else if (town) {
    text = replaceCi(text, /\bthe surgery\b/gi, `the surgery in ${town}`);
  }

  if (hospital) {
    text = replaceCi(text, /\bthe hospital\b/gi, hospital);
  } else if (town) {
    text = replaceCi(text, /\bthe hospital\b/gi, `the hospital near ${town}`);
  }

  if (park) {
    text = replaceCi(text, /\bthe park\b/gi, park);
  }

  if (church) {
    text = replaceCi(text, /\bthe church\b/gi, church);
  } else if (town) {
    text = replaceCi(text, /\bthe church\b/gi, `the church in ${town}`);
  }

  if (cafe) {
    text = replaceCi(text, /\bthe cafe\b/gi, cafe);
    text = replaceCi(text, /\bthe little cafe\b/gi, cafe);
  }

  if (shop) {
    text = replaceCi(text, /\bthe corner shop\b/gi, shop);
    text = replaceCi(text, /\bthe shop\b/gi, shop);
  }

  const extras = profile.extraLandmarks
    .map((item) => item.name.trim())
    .filter(Boolean);
  if (extras.length) {
    const special = extras[0];
    if (!shop) text = replaceCi(text, /\bthe corner shop\b/gi, special);
    text = replaceCi(text, /\bthe community centre\b/gi, special);
    // Light local aside when the story mentions the street / village life
    if (/\bthe street\b/i.test(text) && !text.includes(special)) {
      text = replaceCi(
        text,
        /\bthe street\b/i,
        `the street near ${special}`
      );
    }
  }

  if (meds) {
    // Only flavour chemist/prescription wording — never invent dosages or advice.
    text = replaceCi(
      text,
      /\bher blood pressure tablets\b/gi,
      `her ${meds}`
    );
    text = replaceCi(
      text,
      /\bblood pressure tablets\b/gi,
      meds
    );
    text = replaceCi(
      text,
      /\bher tablets\b/gi,
      `her ${meds}`
    );
  }

  if (name && town) {
    // Occasional soft aside — only if the story opens in a familiar way
    if (/^Did you hear/i.test(text)) {
      text = text.replace(
        /^Did you hear/i,
        `Now then ${name}, did you hear`
      );
    }
  }

  return text;
}

export function personalizeStory(
  story: Story,
  profile: PersonalProfile,
  listenerName: string
): Story {
  return {
    ...story,
    script: personalizeScript(story.script, profile, listenerName),
  };
}

export function personalizeStories(
  stories: Story[],
  profile: PersonalProfile,
  listenerName: string
): Story[] {
  return stories.map((story) => personalizeStory(story, profile, listenerName));
}

/** One-line summary for the organiser UI. */
export function profileSummary(profile: PersonalProfile): string {
  const bits: string[] = [];
  if (profile.town.trim()) {
    bits.push(profile.county.trim() ? `${profile.town}, ${profile.county}` : profile.town);
  }
  const landmarkCount = [
    profile.chemistName,
    profile.surgeryName,
    profile.hospitalName,
    profile.parkName,
    profile.churchName,
    profile.cafeName,
    profile.shopName,
    profile.highStreet,
  ].filter((value) => value.trim()).length;
  if (landmarkCount) bits.push(`${landmarkCount} map places`);
  if (profile.extraLandmarks.some((item) => item.name.trim())) {
    bits.push(`${profile.extraLandmarks.filter((item) => item.name.trim()).length} personal places`);
  }
  if (profile.interests.length) bits.push(`${profile.interests.length} interests`);
  if (profile.likes.trim()) bits.push("likes noted");
  if (profile.medicationNotes.trim()) bits.push("chemist routine noted");
  return bits.length ? bits.join(" · ") : "No personal details yet — add a town to fetch nearby places.";
}
