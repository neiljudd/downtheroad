import { useRef, useState } from "react";
import { TOPIC_LABELS, type Topic } from "../data/stories";
import { startPayPalCheckout, type AuthUser } from "../lib/auth";
import { FAMILY_GUIDE, hasCompletedGuide, resetGuide } from "../lib/guides";
import {
  applyLandmarks,
  EMPTY_LANDMARKS,
  fetchNearbyLandmarks,
  lookupPlace,
  type NearbyLandmarks,
} from "../lib/placeLookup";
import {
  INTEREST_LABELS,
  newExtraLandmark,
  type InterestId,
  type PersonalProfile,
} from "../lib/profile";
import { profileSummary } from "../lib/personalize";
import { toggleInterest } from "../lib/recommend";
import {
  PLAN_BLURBS,
  PLAN_LABELS,
  TONE_LABELS,
  type FamilySettings,
  type PlanType,
  type SessionLength,
  type Tone,
} from "../lib/settings";
import WelcomeGuide from "./WelcomeGuide";

interface Props {
  settings: FamilySettings;
  onChange: (next: FamilySettings) => void;
  user?: AuthUser | null;
  billingNotice?: string | null;
  onLogout?: () => void;
}

function sameTown(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export default function FamilyView({ settings, onChange, user, billingNotice, onLogout }: Props) {
  const [saved, setSaved] = useState(false);
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(() => !hasCompletedGuide("family"));
  const [lookupStatus, setLookupStatus] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [mapSuggestions, setMapSuggestions] = useState<NearbyLandmarks["suggestions"]>([]);
  const [extraDraft, setExtraDraft] = useState({ name: "", note: "" });
  const lookupAbortRef = useRef<AbortController | null>(null);
  const isGroup = settings.planType === "group";
  const profile = settings.profile;

  function update(partial: Partial<FamilySettings>) {
    setSaved(false);
    onChange({ ...settings, ...partial });
  }

  function updateProfile(partial: Partial<PersonalProfile>) {
    update({ profile: { ...profile, ...partial } });
  }

  function toggleTopic(topic: Topic) {
    const has = settings.topics.includes(topic);
    const topics = has
      ? settings.topics.filter((item) => item !== topic)
      : [...settings.topics, topic];
    update({ topics: topics.length ? topics : [topic] });
  }

  function toggleSlot(id: FamilySettings["schedule"][number]["id"]) {
    update({
      schedule: settings.schedule.map((slot) =>
        slot.id === id ? { ...slot, enabled: !slot.enabled } : slot
      ),
    });
  }

  async function findPlaceAndLandmarks() {
    const query = [profile.town, profile.county].filter(Boolean).join(", ") || profile.town;
    if (!query.trim()) {
      setLookupStatus("Enter a town or village first.");
      return;
    }

    lookupAbortRef.current?.abort();
    const controller = new AbortController();
    lookupAbortRef.current = controller;

    setLookingUp(true);
    setLookupStatus("Finding the place…");

    try {
      const hint = await lookupPlace(query, controller.signal);
      if (!hint) {
        setLookupStatus("Couldn’t find that place — check the spelling, or fill landmarks yourself.");
        return;
      }

      // Typed town name may already match — use previous coords to detect a real place change.
      const townChanged =
        profile.lat == null ||
        profile.lon == null ||
        Math.abs(profile.lat - hint.lat) > 0.02 ||
        Math.abs(profile.lon - hint.lon) > 0.02 ||
        !sameTown(hint.town, profile.town);

      // Clear previous nearby places as soon as the new town resolves.
      setMapSuggestions([]);
      let nextProfile: PersonalProfile = {
        ...profile,
        ...EMPTY_LANDMARKS,
        town: hint.town,
        county: hint.county || (townChanged ? "" : profile.county),
        lat: hint.lat,
        lon: hint.lon,
        extraLandmarks: townChanged ? [] : profile.extraLandmarks,
      };
      update({ profile: nextProfile });
      setLookupStatus(`Found ${hint.displayName}. Looking for nearby places…`);

      try {
        const nearby = await fetchNearbyLandmarks(
          hint.lat,
          hint.lon,
          hint.town,
          controller.signal
        );
        if (controller.signal.aborted) return;
        nextProfile = { ...nextProfile, ...applyLandmarks(nextProfile, nearby) };
        setMapSuggestions(nearby.suggestions);
        const filled = [
          nearby.chemistName,
          nearby.surgeryName,
          nearby.hospitalName,
          nearby.parkName,
          nearby.churchName,
          nearby.cafeName,
          nearby.shopName,
          nearby.highStreet,
        ].filter(Boolean).length;
        setLookupStatus(
          filled > 0
            ? `Found ${hint.displayName}. Filled ${filled} nearby place${filled === 1 ? "" : "s"} from the map. You can edit any field or add personal places below.`
            : `Found ${hint.displayName}. No nearby places came back quickly — type them by hand or try again.`
        );
      } catch (error) {
        // Only stop if the user started a newer lookup — ignore per-request timeouts.
        if (controller.signal.aborted) return;
        console.warn("Nearby place lookup failed", error);
        setMapSuggestions([]);
        setLookupStatus(
          `Found ${hint.displayName}, but nearby places didn’t load. You can still type landmarks by hand.`
        );
      }

      if (!controller.signal.aborted) {
        update({ profile: nextProfile });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      console.warn("Place lookup failed", error);
      setLookupStatus("Lookup didn’t work — check you’re online, or type landmarks by hand.");
    } finally {
      if (lookupAbortRef.current === controller) {
        setLookingUp(false);
      }
    }
  }

  function addExtraLandmark() {
    const name = extraDraft.name.trim();
    if (!name) return;
    updateProfile({
      extraLandmarks: [
        ...profile.extraLandmarks,
        newExtraLandmark(name, extraDraft.note.trim()),
      ],
    });
    setExtraDraft({ name: "", note: "" });
  }

  function addSuggestionAsExtra(name: string, kind: string) {
    if (profile.extraLandmarks.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
      return;
    }
    updateProfile({
      extraLandmarks: [...profile.extraLandmarks, newExtraLandmark(name, kind)],
    });
  }

  function removeExtraLandmark(id: string) {
    updateProfile({
      extraLandmarks: profile.extraLandmarks.filter((item) => item.id !== id),
    });
  }

  if (showGuide) {
    return (
      <WelcomeGuide
        role="family"
        steps={FAMILY_GUIDE}
        onFinished={() => setShowGuide(false)}
      />
    );
  }

  return (
    <section className="panel" aria-label="Organiser settings">
      <h1 className="hello">
        {isGroup ? `${settings.groupName} settings` : `${settings.listenerName}'s week`}
      </h1>
      <p className="sub">
        {isGroup
          ? "Organiser setup — plan style, local colour, interests, and session length."
          : "Family setup — add their town and interests so stories feel closer to home."}
      </p>

      <div className="welcome-box">
        <p className="welcome-title">Make it personal</p>
        <p>
          Enter a town and tap find nearby places — we’ll pull chemist, surgery, park and more from
          the map. Then add any extra spots that mean something to them.
        </p>
        <p className="note">{profileSummary(profile)}</p>
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            resetGuide("family");
            setShowGuide(true);
          }}
        >
          Show the step-by-step guide again
        </button>
      </div>

      <p className="section-label">Plan type</p>
      <div className="chips" role="group" aria-label="Plan type">
        {(Object.keys(PLAN_LABELS) as PlanType[]).map((plan) => (
          <button
            key={plan}
            type="button"
            aria-pressed={settings.planType === plan}
            onClick={() => update({ planType: plan })}
          >
            {PLAN_LABELS[plan]}
          </button>
        ))}
      </div>
      <p className="note">{PLAN_BLURBS[settings.planType]}</p>

      {isGroup ? (
        <label className="field">
          <span>Group or session name</span>
          <input
            type="text"
            value={settings.groupName}
            onChange={(event) => update({ groupName: event.target.value || "Morning circle" })}
          />
        </label>
      ) : (
        <label className="field">
          <span>Listener name</span>
          <input
            type="text"
            value={settings.listenerName}
            onChange={(event) => update({ listenerName: event.target.value || "Margaret" })}
          />
        </label>
      )}

      <p className="section-heading">Where they live</p>
      <label className="field">
        <span>Town or village</span>
        <input
          type="text"
          value={profile.town}
          onChange={(event) => updateProfile({ town: event.target.value })}
          placeholder="e.g. Hebden Bridge"
        />
      </label>
      <label className="field">
        <span>County or area (optional)</span>
        <input
          type="text"
          value={profile.county}
          onChange={(event) => updateProfile({ county: event.target.value })}
          placeholder="e.g. West Yorkshire"
        />
      </label>
      <div className="stack-actions">
        <button
          type="button"
          className="save-btn"
          onClick={() => void findPlaceAndLandmarks()}
          disabled={lookingUp}
        >
          {lookingUp ? "Finding nearby places…" : "Find town & nearby places"}
        </button>
      </div>
      {lookupStatus ? <p className="note">{lookupStatus}</p> : null}
      <p className="note">
        Map data from OpenStreetMap. Finding a town clears the previous nearby places first, then
        fills fresh ones. Personal places are cleared only when the town changes.
      </p>

      <p className="section-label">Nearby places (edit anytime)</p>
      <label className="field">
        <span>High street or market</span>
        <input
          type="text"
          value={profile.highStreet}
          onChange={(event) => updateProfile({ highStreet: event.target.value })}
          placeholder="Filled from the map when possible"
        />
      </label>
      <label className="field">
        <span>Chemist / pharmacy</span>
        <input
          type="text"
          value={profile.chemistName}
          onChange={(event) => updateProfile({ chemistName: event.target.value })}
        />
      </label>
      <label className="field">
        <span>Doctor’s surgery</span>
        <input
          type="text"
          value={profile.surgeryName}
          onChange={(event) => updateProfile({ surgeryName: event.target.value })}
        />
      </label>
      <label className="field">
        <span>Hospital</span>
        <input
          type="text"
          value={profile.hospitalName}
          onChange={(event) => updateProfile({ hospitalName: event.target.value })}
        />
      </label>
      <label className="field">
        <span>Park</span>
        <input
          type="text"
          value={profile.parkName}
          onChange={(event) => updateProfile({ parkName: event.target.value })}
        />
      </label>
      <label className="field">
        <span>Church or chapel</span>
        <input
          type="text"
          value={profile.churchName}
          onChange={(event) => updateProfile({ churchName: event.target.value })}
        />
      </label>
      <label className="field">
        <span>Cafe</span>
        <input
          type="text"
          value={profile.cafeName}
          onChange={(event) => updateProfile({ cafeName: event.target.value })}
        />
      </label>
      <label className="field">
        <span>Local shop</span>
        <input
          type="text"
          value={profile.shopName}
          onChange={(event) => updateProfile({ shopName: event.target.value })}
          placeholder="Supermarket, corner shop, bakery…"
        />
      </label>

      {mapSuggestions.length > 0 ? (
        <div>
          <p className="section-label">Also nearby — tap to save as a personal place</p>
          <div className="chips" role="group" aria-label="Map suggestions">
            {mapSuggestions.map((item) => (
              <button
                key={`${item.kind}-${item.name}`}
                type="button"
                onClick={() => addSuggestionAsExtra(item.name, item.kind)}
              >
                {item.name}
                <span className="chip-kind"> · {item.kind}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <p className="section-heading">Personal places</p>
      <p className="note">
        Extra spots that mean something to them — allotment, old school, working men’s club, bowling
        green — even if the map doesn’t list them.
      </p>
      {profile.extraLandmarks.map((item) => (
        <div key={item.id} className="extra-landmark-row">
          <div>
            <strong>{item.name}</strong>
            {item.note ? <span className="note"> — {item.note}</span> : null}
          </div>
          <button type="button" className="link-btn" onClick={() => removeExtraLandmark(item.id)}>
            Remove
          </button>
        </div>
      ))}
      <label className="field">
        <span>Add a personal place</span>
        <input
          type="text"
          value={extraDraft.name}
          onChange={(event) => setExtraDraft((draft) => ({ ...draft, name: event.target.value }))}
          placeholder="e.g. the bowling club / Nana’s old street"
        />
      </label>
      <label className="field">
        <span>Why it matters (optional)</span>
        <input
          type="text"
          value={extraDraft.note}
          onChange={(event) => setExtraDraft((draft) => ({ ...draft, note: event.target.value }))}
          placeholder="e.g. where they played bowls every Thursday"
        />
      </label>
      <button type="button" className="secondary-btn" onClick={addExtraLandmark}>
        Add personal place
      </button>

      <p className="section-heading">Interests</p>
      <div className="chips" role="group" aria-label="Interests">
        {(Object.keys(INTEREST_LABELS) as InterestId[]).map((interest) => (
          <button
            key={interest}
            type="button"
            aria-pressed={profile.interests.includes(interest)}
            onClick={() =>
              updateProfile({ interests: toggleInterest(profile.interests, interest) })
            }
          >
            {INTEREST_LABELS[interest]}
          </button>
        ))}
      </div>

      <label className="field">
        <span>Things they like or find interesting</span>
        <textarea
          className="profile-textarea"
          value={profile.likes}
          onChange={(event) => updateProfile({ likes: event.target.value })}
          placeholder="e.g. buses, dancing, baking, the allotment, Coronation Street"
        />
      </label>
      <label className="field">
        <span>Things to go easy on</span>
        <textarea
          className="profile-textarea"
          value={profile.dislikes}
          onChange={(event) => updateProfile({ dislikes: event.target.value })}
          placeholder="e.g. hospitals, sad endings, politics"
        />
      </label>
      <label className="field">
        <span>Medication / chemist routine (optional)</span>
        <textarea
          className="profile-textarea"
          value={profile.medicationNotes}
          onChange={(event) => updateProfile({ medicationNotes: event.target.value })}
          placeholder="e.g. blood pressure tablets — for story flavour only"
        />
      </label>
      <p className="note">
        Medication notes stay on this device and only flavour chemist-style stories. Not a medical
        record and not advice.
      </p>

      <label className="field">
        <span>Tone</span>
        <select
          value={settings.tone}
          onChange={(event) => update({ tone: event.target.value as Tone })}
        >
          {(Object.keys(TONE_LABELS) as Tone[]).map((tone) => (
            <option key={tone} value={tone}>
              {TONE_LABELS[tone]}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Session length</span>
        <select
          value={settings.sessionLength}
          onChange={(event) =>
            update({ sessionLength: Number(event.target.value) as SessionLength })
          }
        >
          <option value={5}>5 minutes</option>
          <option value={10}>10 minutes</option>
          <option value={15}>15 minutes</option>
        </select>
      </label>

      <div>
        <p className="section-label">{isGroup ? "Usual session times" : "Daily schedule"}</p>
        {settings.schedule.map((slot) => (
          <label key={slot.id} className="schedule-row">
            <span>
              {slot.label} · {slot.time}
            </span>
            <input
              type="checkbox"
              checked={slot.enabled}
              onChange={() => toggleSlot(slot.id)}
              aria-label={`${slot.label} enabled`}
            />
          </label>
        ))}
      </div>

      <p className="section-label">Favourite topics</p>
      <div className="chips" role="group" aria-label="Favourite topics">
        {(Object.keys(TOPIC_LABELS) as Topic[]).map((topic) => (
          <button
            key={topic}
            type="button"
            aria-pressed={settings.topics.includes(topic)}
            onClick={() => toggleTopic(topic)}
          >
            {TOPIC_LABELS[topic]}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="save-btn"
        onClick={() => {
          setSaved(true);
        }}
      >
        Save settings
      </button>
      {saved ? (
        <p className="status">
          Saved. Open {isGroup ? "Play" : "Listener"} — stories will use this local colour.
        </p>
      ) : (
        <p className="status" />
      )}

      {user ? (
        <div className="welcome-box">
          <p className="welcome-title">Account &amp; subscription</p>
          <p>
            Signed in as <strong>{user.email}</strong> ·{" "}
            {user.status === "active"
              ? "Active subscription"
              : user.status === "trial"
                ? `Free trial (${user.daysLeft} day${user.daysLeft === 1 ? "" : "s"} left)`
                : `Status: ${user.status}`}
          </p>
          {billingNotice ? <p className="status">{billingNotice}</p> : null}
          {billingError ? <p className="error">{billingError}</p> : null}
          <div className="stack-actions">
            {user.status !== "active" ? (
              <button
                type="button"
                className="save-btn"
                disabled={billingBusy}
                onClick={async () => {
                  setBillingBusy(true);
                  setBillingError(null);
                  try {
                    const { approveUrl } = await startPayPalCheckout(settings.planType);
                    window.location.href = approveUrl;
                  } catch (err) {
                    setBillingError(
                      err instanceof Error ? err.message : "Could not open PayPal."
                    );
                    setBillingBusy(false);
                  }
                }}
              >
                {billingBusy
                  ? "Opening PayPal…"
                  : settings.planType === "group"
                    ? "Subscribe with PayPal (£39/month)"
                    : "Subscribe with PayPal (£8.99/month)"}
              </button>
            ) : null}
            {onLogout ? (
              <button type="button" className="secondary-btn" onClick={onLogout}>
                Sign out
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
