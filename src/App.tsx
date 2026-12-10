import { useEffect, useRef, useState } from "react";
import AdminPanel from "./components/AdminPanel";
import AuthGate from "./components/AuthGate";
import BrandLogo from "./components/BrandLogo";
import FamilyView from "./components/FamilyView";
import LandingPage from "./components/LandingPage";
import ListenerView from "./components/ListenerView";
import {
  confirmPayPalSubscription,
  fetchCurrentUser,
  fetchRemoteSettings,
  logoutAccount,
  saveRemoteSettings,
  type AuthUser,
} from "./lib/auth";
import { loadSettings, saveSettings, type FamilySettings } from "./lib/settings";

type Role = "listener" | "family" | "admin";

function ProductApp() {
  const [role, setRole] = useState<Role>("listener");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [billingNotice, setBillingNotice] = useState<string | null>(null);
  const [settings, setSettings] = useState<FamilySettings>(() => loadSettings());
  const remoteLoadedRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        let current = await fetchCurrentUser();

        // Handle return from PayPal subscription approval
        const params = new URLSearchParams(window.location.search);
        const paypalState = params.get("paypal");
        const subscriptionId = params.get("subscription_id");
        if (current && paypalState === "success" && subscriptionId) {
          try {
            current = await confirmPayPalSubscription(subscriptionId);
            if (active) {
              setBillingNotice("Thank you — your PayPal subscription is now active.");
              setRole("family");
            }
          } catch (err) {
            if (active) {
              setBillingNotice(
                err instanceof Error ? err.message : "Could not confirm PayPal subscription yet."
              );
              setRole("family");
            }
          }
          window.history.replaceState({}, "", "/app");
        } else if (paypalState === "cancelled") {
          window.history.replaceState({}, "", "/app");
        }

        if (active) {
          setUser(current);
          setAuthChecked(true);
        }
      } catch {
        if (active) {
          setUser(null);
          setAuthChecked(true);
        }
      }
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  // Load saved settings from server when signed in
  useEffect(() => {
    if (!user?.hasAccess) return;
    let active = true;
    void fetchRemoteSettings()
      .then((remote) => {
        if (!active) return;
        if (remote) {
          setSettings(remote);
          saveSettings(remote);
        }
        remoteLoadedRef.current = true;
      })
      .catch(() => {
        remoteLoadedRef.current = true;
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.hasAccess]);

  // Persist locally and sync to server when signed in
  useEffect(() => {
    saveSettings(settings);
    if (!user?.hasAccess || !remoteLoadedRef.current) return;

    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void saveRemoteSettings(settings).catch(() => {
        // localStorage already saved; ignore transient sync errors
      });
    }, 500);

    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [settings, user?.hasAccess]);

  async function handleLogout() {
    await logoutAccount();
    remoteLoadedRef.current = false;
    setUser(null);
    setRole("listener");
  }

  if (!authChecked) {
    return (
      <div className="app">
        <header className="topbar">
          <BrandLogo />
        </header>
        <section className="panel">
          <p className="sub">Checking your account…</p>
        </section>
      </div>
    );
  }

  if (!user || !user.hasAccess) {
    return (
      <AuthGate
        user={user}
        onAuthenticated={(authed) => {
          setUser(authed);
          setRole("listener");
        }}
        onSignedOut={() => {
          setUser(null);
          setRole("listener");
        }}
      />
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <BrandLogo />
        <div className="role-toggle" role="group" aria-label="Whose screen">
          <button
            type="button"
            aria-pressed={role === "listener"}
            onClick={() => setRole("listener")}
          >
            {settings.planType === "group" ? "Play" : "Listener"}
          </button>
          <button
            type="button"
            aria-pressed={role === "family"}
            onClick={() => setRole("family")}
          >
            {settings.planType === "group" ? "Organiser" : "Family"}
          </button>
          {user.isAdmin ? (
            <button
              type="button"
              aria-pressed={role === "admin"}
              onClick={() => setRole("admin")}
            >
              Admin
            </button>
          ) : null}
        </div>
      </header>

      {role === "listener" ? (
        <ListenerView settings={settings} />
      ) : role === "admin" && user.isAdmin ? (
        <AdminPanel />
      ) : (
        <FamilyView
          settings={settings}
          onChange={setSettings}
          user={user}
          billingNotice={billingNotice}
          onLogout={() => void handleLogout()}
        />
      )}
    </div>
  );
}

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const isApp = path === "/app" || path.startsWith("/app/");

  if (!isApp) {
    return <LandingPage />;
  }

  return <ProductApp />;
}
