/** Warm replies that react without parroting the listener’s words back. */

const LIGHT_COMMENTS = [
  "Ha — that would have kept the corner shop busy for a week.",
  "Well I never. You’ve got a knack for spotting the funny side.",
  "That’s the sort of thing that makes a good cup of tea taste better.",
  "Sounds like you’ve lived a bit — the best stories usually have.",
  "I can just picture the neighbours leaning on the fence for that one.",
  "There’s a smile in that, isn’t there? Lovely.",
  "That’s proper village wisdom, that is.",
  "You’d have got on famously with Jean from number twelve.",
  "Fair play — I’d have needed a biscuit after that.",
  "That’s gone straight into the good gossip drawer.",
];

function hashText(text: string): number {
  let total = 0;
  for (let i = 0; i < text.length; i += 1) total += text.charCodeAt(i);
  return total;
}

export function lightCommentForReply(reply: string): string {
  const trimmed = reply.trim();
  if (!trimmed) {
    return "No rush at all — chatting is optional, like a second biscuit.";
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes("bus") || lower.includes("taxi")) {
    return "Transport tales always run late and end with a good moan — classic.";
  }
  if (lower.includes("doctor") || lower.includes("hospital") || lower.includes("chemist")) {
    return "Health errands and waiting rooms — the unofficial village social club.";
  }
  if (lower.includes("cat") || lower.includes("dog") || lower.includes("pet")) {
    return "Animals do run the street, don’t they? Better manners than some people.";
  }
  if (lower.includes("rain") || lower.includes("weather") || lower.includes("snow")) {
    return "British weather: never finished, always something to say about it.";
  }
  if (lower.includes("garden") || lower.includes("tomato") || lower.includes("rose")) {
    return "Gardens and opinions — you can’t have one without the other.";
  }

  return LIGHT_COMMENTS[hashText(trimmed) % LIGHT_COMMENTS.length];
}

export function buildIndividualQuestion(storyTitle: string): string {
  return `That one about ${storyTitle.toLowerCase()} sounds familiar. Have you ever had something like that happen near you? When you are ready, you can reply if you like — or just choose what to do next.`;
}

export function buildGroupQuestion(storyTitle: string): string {
  return `Here’s a question for the group about ${storyTitle.toLowerCase()}. Have any of you had something like that happen near you? Take a few minutes to talk it over together. The organiser will move us on when you are ready.`;
}

export function buildIndividualFollowUp(reply: string, hasNext: boolean): string {
  const comment = lightCommentForReply(reply);
  const next = hasNext
    ? "When you are ready, you can repeat that story, hear the next one, or finish for now."
    : "When you are ready, you can repeat that story, hear another suggestion, or finish for now.";
  return `${comment} ${next}`;
}

export function buildGroupDiscussPrompt(): string {
  return "Over to you. Have a chat in the room — no need to speak to the tablet. When the conversation winds down, the organiser can play the next story or finish the session.";
}
