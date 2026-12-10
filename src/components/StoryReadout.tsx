interface Props {
  sentences: string[];
  sentenceIndex: number;
  finished?: boolean;
}

/** Shows only the live line, with a faint previous line — not the whole story. */
export default function StoryReadout({ sentences, sentenceIndex, finished = false }: Props) {
  if (!sentences.length) return null;

  const index = Math.min(sentenceIndex, sentences.length - 1);
  const previous = index > 0 ? sentences[index - 1] : null;
  const current = sentences[index];
  const upcoming = !finished && index < sentences.length - 1 ? sentences[index + 1] : null;

  return (
    <div className="readout" aria-live="polite" aria-atomic="true">
      {previous ? <p className="readout-prev">{previous}</p> : null}
      <p className="readout-current">{current}</p>
      {upcoming ? <p className="readout-next">{upcoming}</p> : null}
      <p className="readout-progress">
        Line {index + 1} of {sentences.length}
      </p>
    </div>
  );
}
