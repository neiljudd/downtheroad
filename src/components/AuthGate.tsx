import { useState, type FormEvent } from "react";
import {
  loginAccount,
  logoutAccount,
  signupAccount,
  startPayPalCheckout,
  type AuthUser,
} from "../lib/auth";
import type { PlanType } from "../lib/settings";
import BrandLogo from "./BrandLogo";

interface Props {
  user: AuthUser | null;
  onAuthenticated: (user: AuthUser) => void;
  onSignedOut: () => void;
}

export default function AuthGate({ user, onAuthenticated, onSignedOut }: Props) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [plan, setPlan] = useState<PlanType>("individual");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const authed =
        mode === "login"
          ? await loginAccount(email, password)
          : await signupAccount({ name, email, password, organisation, plan });
      onAuthenticated(authed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePayPal(selectedPlan: PlanType) {
    setError(null);
    setBusy(true);
    try {
      const { approveUrl } = await startPayPalCheckout(selectedPlan);
      window.location.href = approveUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open PayPal.");
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    try {
      await logoutAccount();
      onSignedOut();
    } finally {
      setBusy(false);
    }
  }

  // Signed in, but trial ended or subscription cancelled
  if (user && !user.hasAccess) {
    return (
      <div className="app">
        <header className="topbar">
          <BrandLogo />
          <a className="link-btn" href="/">
            Back to home
          </a>
        </header>

        <section className="panel" aria-label="Subscription required">
          <p className="section-label">Licence check</p>
          <h1 className="hello">
            {user.status === "cancelled"
              ? "Your subscription is paused"
              : "Your free trial has finished"}
          </h1>
          <p className="sub">
            Signed in as <strong>{user.email}</strong>. Subscribe with PayPal to keep listening and
            keep all your saved local places.
          </p>

          {error ? <p className="error">{error}</p> : null}

          <div className="stack-actions">
            <button
              type="button"
              className="save-btn"
              disabled={busy}
              onClick={() => void handlePayPal("individual")}
            >
              Subscribe — Individual / family (£8.99 / month)
            </button>
            <button
              type="button"
              className="save-btn"
              disabled={busy}
              onClick={() => void handlePayPal("group")}
            >
              Subscribe — Group / venue (£39 / month)
            </button>
            <button
              type="button"
              className="secondary-btn"
              disabled={busy}
              onClick={() => void handleLogout()}
            >
              Sign out
            </button>
          </div>

          <p className="note">
            Paying by care-home invoice or bank transfer instead? Reply to your welcome email and we
            can activate your account straight away.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <BrandLogo />
        <a className="link-btn" href="/">
          Back to website
        </a>
      </header>

      <section className="panel" aria-label="Sign in">
        <p className="section-label">Account</p>
        <h1 className="hello">
          {mode === "login" ? "Sign in to Down the Road" : "Start your free trial"}
        </h1>
        <p className="sub">
          {mode === "login"
            ? "Sign in to open the player and your saved local places."
            : "Create your account for an instant free trial — 7 days for families, 14 days for groups."}
        </p>

        <div className="chips" role="group" aria-label="Account mode">
          <button
            type="button"
            aria-pressed={mode === "login"}
            onClick={() => {
              setMode("login");
              setError(null);
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            aria-pressed={mode === "signup"}
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
          >
            Start free trial
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-actions">
          {mode === "signup" ? (
            <>
              <label className="field">
                <span>Your name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  required
                />
              </label>
              <label className="field">
                <span>Organisation (optional)</span>
                <input
                  type="text"
                  value={organisation}
                  onChange={(event) => setOrganisation(event.target.value)}
                  placeholder="Care home, coffee morning, or leave blank"
                />
              </label>
              <label className="field">
                <span>Plan</span>
                <select
                  value={plan}
                  onChange={(event) => setPlan(event.target.value as PlanType)}
                >
                  <option value="individual">Individual / family — 7-day trial, then £8.99/mo</option>
                  <option value="group">Group / venue — 14-day pilot, then £39/mo</option>
                </select>
              </label>
            </>
          ) : null}

          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={8}
              required
            />
          </label>

          {error ? <p className="error">{error}</p> : null}

          <button type="submit" className="save-btn" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Sign in"
                : "Create free trial account"}
          </button>
        </form>
      </section>
    </div>
  );
}
