import { useEffect, useState } from "react";
import { fetchAdminUsers, updateAdminUser, type AdminUserRow } from "../lib/auth";

export default function AdminPanel() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setUsers(await fetchAdminUsers());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load accounts.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function act(id: string, action: "activate" | "extend_trial" | "cancel", days?: number) {
    setBusyId(id);
    setError(null);
    try {
      await updateAdminUser(id, action, days);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update account.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="panel" aria-label="Account administration">
      <p className="section-label">Owner admin</p>
      <h1 className="hello">Accounts &amp; licences</h1>
      <p className="sub">
        All trial signups and active subscribers. Use Activate for invoice-paying care homes or
        +14d to extend a pilot.
      </p>

      {error ? <p className="error">{error}</p> : null}
      {loading ? <p className="note">Loading accounts…</p> : null}

      {!loading && users.length === 0 ? <p className="note">No accounts yet.</p> : null}

      {users.map((row) => (
        <div key={row.id} className="welcome-box">
          <p className="welcome-title">
            {row.name} — {row.email}
          </p>
          <p className="note">
            Plan: <strong>{row.plan}</strong> · Status: <strong>{row.status}</strong>
            {row.status === "trial" ? ` (${row.daysLeft}d left)` : ""}
            {row.organisation ? ` · ${row.organisation}` : ""}
          </p>
          {row.notes ? <p className="note">Note: {row.notes}</p> : null}
          {row.paypalSubscriptionId ? (
            <p className="note">PayPal ID: {row.paypalSubscriptionId}</p>
          ) : null}
          <div className="chips">
            <button
              type="button"
              disabled={busyId === row.id}
              onClick={() => void act(row.id, "activate")}
            >
              Activate
            </button>
            <button
              type="button"
              disabled={busyId === row.id}
              onClick={() => void act(row.id, "extend_trial", 14)}
            >
              +14d trial
            </button>
            <button
              type="button"
              disabled={busyId === row.id}
              onClick={() => void act(row.id, "cancel")}
            >
              Cancel
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
