import { useState, type FormEvent } from "react";
import { signupAccount } from "../lib/auth";
import { type InterestPlan } from "../lib/signup";
import "../marketing.css";

const PLANS: Array<{
  id: InterestPlan;
  title: string;
  price: string;
  period: string;
  points: string[];
}> = [
  {
    id: "individual",
    title: "Individual / family",
    price: "£8.99",
    period: "/ month",
    points: [
      "One listener at home",
      "Stories coloured with their town and local places",
      "Picks based on interests, likes and dislikes",
      "Optional gentle chat after stories",
      "7-day free trial",
    ],
  },
  {
    id: "group",
    title: "Group / venue",
    price: "£39",
    period: "/ month per lounge",
    points: [
      "Care homes, coffee mornings, clubs",
      "Local landmarks woven into the tales",
      "Facilitated discussion mode (no mic reply)",
      "Organiser controls for group sessions",
      "2-week pilot for activity teams",
    ],
  },
];

export default function LandingPage() {
  const [plan, setPlan] = useState<InterestPlan>("group");
  const [submitted, setSubmitted] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function scrollTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError("Please add your name and email.");
      return;
    }
    if (password.length < 8) {
      setError("Please choose a password of at least 8 characters.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await signupAccount({
        name: name.trim(),
        email: email.trim(),
        password,
        organisation: organisation.trim(),
        plan: plan === "group" ? "group" : "individual",
        message: message.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start trial just now.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mkt">
      <div className="mkt-shell">
        <nav className="mkt-nav" aria-label="Marketing">
          <a className="mkt-nav-brand" href="/">
            <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
              <rect width="64" height="64" rx="14" fill="#2f6b56" />
              <path
                d="M18 48c6-1 10-7 14-7s8 6 14 7"
                fill="none"
                stroke="#fff"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path d="M22 34h8v10h-8zm4-4 4 4h-8zm10 2h10v12H36zm5-5 5 5H36z" fill="#fff" />
            </svg>
            <strong>Down the Road</strong>
          </a>
          <div className="mkt-nav-actions">
            <button type="button" className="mkt-btn mkt-btn-secondary" onClick={() => scrollTo("personal")}>
              Personal
            </button>
            <button type="button" className="mkt-btn mkt-btn-secondary" onClick={() => scrollTo("pricing")}>
              Plans
            </button>
            <a className="mkt-btn mkt-btn-primary" href="/app">
              Open the app
            </a>
          </div>
        </nav>
      </div>

      <header className="mkt-hero">
        <div className="mkt-hero-media">
          <img src="/hero-village.jpg" alt="" />
        </div>
        <div className="mkt-hero-shade" />
        <div className="mkt-hero-copy">
          <p className="mkt-hero-brand">Down the Road</p>
          <p className="mkt-hero-line">
            Everyday stories from their town — their chemist, their surgery, their high street —
            chosen around what they love to talk about.
          </p>
          <div className="mkt-hero-ctas">
            <button type="button" className="mkt-btn mkt-btn-primary" onClick={() => scrollTo("signup")}>
              Start free trial
            </button>
            <button type="button" className="mkt-btn mkt-btn-ghost" onClick={() => scrollTo("personal")}>
              See personalisation
            </button>
          </div>
        </div>
      </header>

      <section className="mkt-section" id="what">
        <div className="mkt-shell mkt-split">
          <div>
            <p className="mkt-kicker">What it is</p>
            <h2 className="mkt-h2">Stories you’ll lean into</h2>
          </div>
          <p className="mkt-lead">
            Down the Road reads aloud the little dramas of daily life — the chemist queue, the bus
            that never came, next door’s washing in the rain. Add their town and the places they
            know, and those tales start sounding closer to home. At home it keeps the mind ticking
            and the memories flowing. In a care home or coffee morning, it gives everyone something
            shared to chew over.
          </p>
        </div>
      </section>

      <section className="mkt-section mkt-section-alt" id="personal">
        <div className="mkt-shell">
          <p className="mkt-kicker">Personalisation</p>
          <h2 className="mkt-h2">Their town. Their tastes. Their stories.</h2>
          <p className="mkt-lead">
            Enter a town and we’ll look up nearby places from the map — chemist, surgery, park and
            more. Then add any extra spots that mean something to them. Stories pick that colour up.
          </p>
          <ul className="mkt-benefit-list">
            <li>
              <h3>Find nearby places</h3>
              <p>
                Type the town or village and we’ll pull chemist, surgery, shops, cafe, park and more
                — ranked by what’s closest. Edit anything the map gets wrong.
              </p>
            </li>
            <li>
              <h3>Add personal places too</h3>
              <p>
                Allotment, bowling club, old school, Nana’s street — the spots that matter even if
                they’re not on the map.
              </p>
            </li>
            <li>
              <h3>Interests, likes and dislikes</h3>
              <p>
                Gardening, buses, memories, shops… We lean into what lights them up, and go easy on
                what they’d rather skip.
              </p>
            </li>
            <li>
              <h3>Chemist routine, if useful</h3>
              <p>
                Optional notes for prescription-style chat (stored on the device). Helps chemist
                stories sound familiar — never medical advice.
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section className="mkt-section" id="who">
        <div className="mkt-shell">
          <p className="mkt-kicker">Who it’s for</p>
          <h2 className="mkt-h2">For home, lounges and coffee mornings</h2>
          <p className="mkt-lead">
            For people who love a bit of local life and a good natter — and for families and
            activity leads who want an easy way to get that going.
          </p>
          <div className="mkt-audience">
            <article>
              <h3>At home with family</h3>
              <p>
                Add their village, the places they know, and what they like. One big Play button.
                Stories feel nearer home; afterwards they can chat if they fancy.
              </p>
            </article>
            <article>
              <h3>Groups and clubs</h3>
              <p>
                Set the local area for the lounge or club. Play a story, then float a question for
                the room. People talk among themselves while the organiser keeps things moving.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="mkt-section mkt-section-alt" id="why">
        <div className="mkt-shell">
          <p className="mkt-kicker">Why people like it</p>
          <h2 className="mkt-h2">Engaged, reminded, in the mix</h2>
          <ul className="mkt-benefit-list">
            <li>
              <h3>Keeps you in the swing of daily life</h3>
              <p>
                Errands, neighbours, weather, outings — ordinary stuff, with touches of their own
                streets and shops when you’ve added them.
              </p>
            </li>
            <li>
              <h3>Gets the memories going</h3>
              <p>
                One story about the bus or the dance hall and suddenly everyone’s saying “that
                happened to us as well…”
              </p>
            </li>
            <li>
              <h3>Feels like being part of the community</h3>
              <p>
                That “did you hear about…?” feeling — shared news that sounds like it could be from
                round their way.
              </p>
            </li>
            <li>
              <h3>Easy to join in</h3>
              <p>
                Press play, have a listen, then a natter if you want. Works just as well in a lounge
                as it does with a cup of tea at home.
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section className="mkt-section" id="how">
        <div className="mkt-shell">
          <p className="mkt-kicker">How it works</p>
          <h2 className="mkt-h2">Three simple steps</h2>
          <ol className="mkt-steps">
            <li>
              <h3>Add their place</h3>
              <p>Enter the town, fetch nearby landmarks, then add personal spots and interests.</p>
            </li>
            <li>
              <h3>Get a personal round</h3>
              <p>Today’s stories lean toward what they enjoy, with local colour woven through.</p>
            </li>
            <li>
              <h3>Press play</h3>
              <p>Listen together, then chat at home — or open discussion time for the group.</p>
            </li>
          </ol>
        </div>
      </section>

      <section className="mkt-section" id="pricing">
        <div className="mkt-shell">
          <p className="mkt-kicker">Plans</p>
          <h2 className="mkt-h2">Clear pricing, free to try</h2>
          <p className="mkt-lead">
            Start with a trial. Keep the full story library. New stories arrive every week.
          </p>
          <div className="mkt-pricing">
            {PLANS.map((item) => (
              <button
                key={item.id}
                type="button"
                className="mkt-plan"
                aria-pressed={plan === item.id}
                onClick={() => {
                  setPlan(item.id);
                  scrollTo("signup");
                }}
              >
                <h3>{item.title}</h3>
                <p className="mkt-price">
                  {item.price}
                  <span>{item.period}</span>
                </p>
                <ul>
                  {item.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
                <span className="mkt-btn mkt-btn-primary">Choose this plan</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="mkt-section mkt-section-alt" id="signup">
        <div className="mkt-shell">
          <p className="mkt-kicker">Sign up</p>
          <h2 className="mkt-h2">Start your trial</h2>
          <p className="mkt-lead">
            Tell us who you are and which plan you want. We’ll confirm by email and open your trial.
            Payment can wait until you’ve tried it.
          </p>

          {submitted ? (
            <div className="mkt-success">
              <h3>Your free trial is ready</h3>
              <p>
                Thanks{name ? `, ${name.split(" ")[0]}` : ""}. Your{" "}
                {plan === "group" ? "14-day Group / venue pilot" : "7-day Individual / family trial"}{" "}
                is active and we’ve sent confirmation to your email. You’re already signed in.
              </p>
              <p style={{ marginTop: "0.9rem" }}>
                <a className="mkt-btn mkt-btn-primary" href="/app">
                  Open Down the Road
                </a>
              </p>
            </div>
          ) : (
            <form className="mkt-form" onSubmit={(event) => void onSubmit(event)}>
              <label>
                Your name
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  required
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                Choose a password (for signing in)
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  placeholder="At least 8 characters"
                  required
                />
              </label>
              <label>
                Organisation (optional)
                <input
                  value={organisation}
                  onChange={(event) => setOrganisation(event.target.value)}
                  placeholder="Care home, church group, or leave blank"
                />
              </label>
              <label>
                Plan
                <select
                  value={plan}
                  onChange={(event) => setPlan(event.target.value as InterestPlan)}
                >
                  <option value="individual">Individual / family — 7-day trial, then £8.99/mo</option>
                  <option value="group">Group / venue — 14-day pilot, then £39/mo per lounge</option>
                  <option value="trial">Not sure — start with a 7-day trial</option>
                </select>
              </label>
              <label>
                Anything we should know?
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Number of residents, coffee morning size, or a question"
                />
              </label>
              {error ? <p className="mkt-form-note" style={{ color: "#8a3b3b" }}>{error}</p> : null}
              <button type="submit" className="mkt-btn mkt-btn-primary" disabled={submitting}>
                {submitting ? "Creating your trial…" : "Start free trial"}
              </button>
              <p className="mkt-form-note">
                No card needed for your trial. Subscribe with PayPal inside the app whenever you’re
                ready. Already have an account? <a href="/app">Sign in here</a>.
              </p>
            </form>
          )}
        </div>
      </section>

      <footer className="mkt-shell mkt-footer">
        <strong>Down the Road</strong>
        <span>Neighbourhood stories that get people talking.</span>
        <a href="/app">Open the app</a>
      </footer>
    </div>
  );
}
