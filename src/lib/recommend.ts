import { STORIES, type Story, type Topic } from "../data/stories";
import {
  dislikedTopicsFromText,
  topicsFromInterests,
  type InterestId,
  type PersonalProfile,
} from "./profile";
import { shuffleList } from "./shuffle";

function scoreStory(
  story: Story,
  preferredTopics: Set<Topic>,
  interestTopics: Set<Topic>,
  disliked: Set<Topic>,
  likes: string,
  dislikes: string
): number {
  let score = 0;
  if (preferredTopics.has(story.topic)) score += 5;
  if (interestTopics.has(story.topic)) score += 4;
  if (disliked.has(story.topic)) score -= 6;

  const blob = `${story.title} ${story.script}`.toLowerCase();
  const likeWords = likes
    .toLowerCase()
    .split(/[,/]| and /)
    .map((w) => w.trim())
    .filter((w) => w.length > 2);
  const dislikeWords = dislikes
    .toLowerCase()
    .split(/[,/]| and /)
    .map((w) => w.trim())
    .filter((w) => w.length > 2);

  for (const word of likeWords) {
    if (blob.includes(word)) score += 2;
  }
  for (const word of dislikeWords) {
    if (blob.includes(word)) score -= 3;
  }

  return score;
}

export function pickPersonalizedRound(
  preferredTopics: Topic[],
  profile: PersonalProfile,
  count = 3
): Story[] {
  const preferred = new Set(preferredTopics);
  const fromInterests = new Set(topicsFromInterests(profile.interests));
  const disliked = new Set(dislikedTopicsFromText(profile.dislikes));

  // Merge organiser topics with interest-derived topics for a richer pool
  const poolTopics = new Set<Topic>([...preferred, ...fromInterests]);
  const pool =
    poolTopics.size > 0
      ? STORIES.filter((story) => poolTopics.has(story.topic) || preferred.has(story.topic))
      : STORIES;

  const ranked = [...pool]
    .map((story) => ({
      story,
      score: scoreStory(
        story,
        preferred,
        fromInterests,
        disliked,
        profile.likes,
        profile.dislikes
      ),
    }))
    .sort((a, b) => b.score - a.score || a.story.title.localeCompare(b.story.title));

  const chosen: Story[] = [];
  const usedTopics = new Set<Topic>();

  for (const row of ranked) {
    if (chosen.length >= count) break;
    if (usedTopics.has(row.story.topic) && chosen.length < count - 1) continue;
    if (disliked.has(row.story.topic) && chosen.length < count) continue;
    chosen.push(row.story);
    usedTopics.add(row.story.topic);
  }

  if (chosen.length < count) {
    for (const row of ranked) {
      if (chosen.length >= count) break;
      if (!chosen.some((item) => item.id === row.story.id)) chosen.push(row.story);
    }
  }

  return chosen.length ? chosen : STORIES.slice(0, count);
}

export function pickRecommendations(
  excludeIds: Set<string>,
  profile: PersonalProfile,
  topicFilter: Topic | "all",
  count = 5
): Story[] {
  const fromInterests = new Set(topicsFromInterests(profile.interests));
  const disliked = new Set(dislikedTopicsFromText(profile.dislikes));
  const preferred = new Set<Topic>();

  let pool = STORIES.filter((story) => !excludeIds.has(story.id));
  if (topicFilter !== "all") {
    pool = pool.filter((story) => story.topic === topicFilter);
  }

  const ranked = pool
    .map((story) => ({
      story,
      score: scoreStory(
        story,
        preferred,
        fromInterests,
        disliked,
        profile.likes,
        profile.dislikes
      ),
    }))
    .sort((a, b) => b.score - a.score);

  // Take a scored head, then shuffle lightly so suggestions still feel fresh
  const head = ranked.slice(0, Math.max(count * 2, count)).map((row) => row.story);
  return shuffleList(head).slice(0, count);
}

export function toggleInterest(
  interests: InterestId[],
  interest: InterestId
): InterestId[] {
  return interests.includes(interest)
    ? interests.filter((item) => item !== interest)
    : [...interests, interest];
}
