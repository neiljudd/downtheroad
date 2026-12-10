import { useState } from "react";
import {
  markGuideComplete,
  type GuideStep,
} from "../lib/guides";

interface Props {
  role: "listener" | "family";
  steps: GuideStep[];
  onFinished: () => void;
}

export default function WelcomeGuide({ role, steps, onFinished }: Props) {
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const isLast = index === steps.length - 1;

  function finish() {
    markGuideComplete(role);
    onFinished();
  }

  return (
    <section className="panel guide-panel" aria-label="Welcome guide">
      <p className="section-label">
        Quick guide · step {index + 1} of {steps.length}
      </p>
      <h1 className="hello">{step.title}</h1>
      <p className="guide-body">{step.body}</p>

      <div className="guide-dots" aria-hidden="true">
        {steps.map((item, dotIndex) => (
          <span
            key={item.title}
            className={dotIndex === index ? "guide-dot guide-dot-active" : "guide-dot"}
          />
        ))}
      </div>

      <div className="guide-actions">
        {index > 0 ? (
          <button type="button" className="secondary-btn" onClick={() => setIndex((i) => i - 1)}>
            Back
          </button>
        ) : (
          <button type="button" className="secondary-btn" onClick={finish}>
            Skip guide
          </button>
        )}
        {isLast ? (
          <button type="button" className="save-btn" onClick={finish}>
            Start using the app
          </button>
        ) : (
          <button type="button" className="save-btn" onClick={() => setIndex((i) => i + 1)}>
            Next
          </button>
        )}
      </div>
    </section>
  );
}
