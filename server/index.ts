import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import express, { type Request, type Response } from "express";
import { registerAlexaRoutes } from "./alexa.js";
import { config } from "./config.js";
import {
  createSession,
  createUser,
  deleteSession,
  findSessionUser,
  findUserByEmail,
  findUserById,
  findUserBySubscriptionId,
  initDb,
  listUsers,
  updateUser,
  type AccountStatus,
  type PlanCode,
  type UserRecord,
} from "./db.js";
import {
  sendOwnerSubscriptionAlert,
  sendOwnerTrialAlert,
  sendTrialWelcomeEmail,
} from "./email.js";
import {
  createPayPalSubscription,
  getPayPalSubscription,
  isPayPalConfigured,
  planCodeFromPlanId,
  verifyPayPalWebhook,
} from "./paypal.js";

const SESSION_COOKIE = "dtr_session";

function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProd,
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, { path: "/" });
}

function computeUserPayload(user: UserRecord) {
  const now = Date.now();
  const trialEndMs = new Date(user.trialEndsAt).getTime();
  const isAdmin = Boolean(config.adminEmail && user.email.toLowerCase() === config.adminEmail);
  const trialActive = user.status === "trial" && trialEndMs > now;
  const daysLeft = trialActive ? Math.max(1, Math.ceil((trialEndMs - now) / (24 * 60 * 60 * 1000))) : 0;

  let effectiveStatus: AccountStatus = user.status;
  if (user.status === "trial" && trialEndMs <= now) {
    effectiveStatus = "expired";
  }

  const hasAccess = isAdmin || user.status === "active" || trialActive;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    organisation: user.organisation,
    plan: user.plan,
    status: effectiveStatus,
    trialEndsAt: user.trialEndsAt,
    daysLeft,
    hasAccess,
    isAdmin,
    paypalConfigured: isPayPalConfigured(),
  };
}

async function getAuthedUser(req: Request): Promise<UserRecord | null> {
  const token = typeof req.cookies?.[SESSION_COOKIE] === "string" ? req.cookies[SESSION_COOKIE] : "";
  if (!token) return null;
  return findSessionUser(token);
}

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, paypalConfigured: isPayPalConfigured() });
});

registerAlexaRoutes(app);

app.post("/api/auth/signup", async (req, res) => {
  try {
    const name = String(req.body?.name ?? "").trim();
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    const organisation = String(req.body?.organisation ?? "").trim();
    const rawPlan = String(req.body?.plan ?? "individual");
    const plan: PlanCode = rawPlan === "group" ? "group" : "individual";
    const message = String(req.body?.message ?? "").trim();

    if (!name || !email || !email.includes("@")) {
      res.status(400).json({ error: "Please enter your name and a valid email address." });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: "Please choose a password of at least 8 characters." });
      return;
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      res.status(409).json({
        error: "An account with that email already exists. Please sign in instead.",
      });
      return;
    }

    const trialDays = plan === "group" ? config.trialDaysGroup : config.trialDaysIndividual;
    const trialEndsAt = new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000).toISOString();
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await createUser({
      email,
      passwordHash,
      name,
      organisation,
      plan,
      trialEndsAt,
      notes: message,
    });

    const session = await createSession(user.id);
    setSessionCookie(res, session.token);

    // Fire emails without blocking the signup response
    void sendTrialWelcomeEmail({ to: user.email, name: user.name, plan: user.plan, trialEndsAt });
    void sendOwnerTrialAlert({
      name: user.name,
      email: user.email,
      organisation: user.organisation,
      plan: user.plan,
      message,
      trialEndsAt,
    });

    res.status(201).json({ user: computeUserPayload(user) });
  } catch (err) {
    console.error("[auth/signup]", err);
    res.status(500).json({ error: "Could not create your trial account just now." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");

    if (!email || !password) {
      res.status(400).json({ error: "Enter your email and password." });
      return;
    }

    const user = await findUserByEmail(email);
    if (!user) {
      res.status(401).json({ error: "Email or password didn’t match." });
      return;
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: "Email or password didn’t match." });
      return;
    }

    const session = await createSession(user.id);
    setSessionCookie(res, session.token);
    res.json({ user: computeUserPayload(user) });
  } catch (err) {
    console.error("[auth/login]", err);
    res.status(500).json({ error: "Could not sign in just now." });
  }
});

app.post("/api/auth/logout", async (req, res) => {
  const token = typeof req.cookies?.[SESSION_COOKIE] === "string" ? req.cookies[SESSION_COOKIE] : "";
  if (token) await deleteSession(token);
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get("/api/auth/me", async (req, res) => {
  const user = await getAuthedUser(req);
  if (!user) {
    res.json({ user: null, paypalConfigured: isPayPalConfigured() });
    return;
  }
  res.json({ user: computeUserPayload(user), paypalConfigured: isPayPalConfigured() });
});

app.get("/api/settings", async (req, res) => {
  const user = await getAuthedUser(req);
  if (!user) {
    res.status(401).json({ error: "Not signed in." });
    return;
  }
  if (!user.settingsJson) {
    res.json({ settings: null });
    return;
  }
  try {
    res.json({ settings: JSON.parse(user.settingsJson) });
  } catch {
    res.json({ settings: null });
  }
});

app.put("/api/settings", async (req, res) => {
  const user = await getAuthedUser(req);
  if (!user) {
    res.status(401).json({ error: "Not signed in." });
    return;
  }
  const settings = req.body?.settings;
  if (!settings || typeof settings !== "object") {
    res.status(400).json({ error: "Invalid settings payload." });
    return;
  }
  await updateUser(user.id, { settingsJson: JSON.stringify(settings) });
  res.json({ ok: true });
});

app.post("/api/paypal/create-subscription", async (req, res) => {
  const user = await getAuthedUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }
  if (!isPayPalConfigured()) {
    res.status(503).json({
      error: "PayPal billing is not connected yet. Contact the organiser to activate your account.",
    });
    return;
  }

  try {
    const plan: PlanCode = req.body?.plan === "group" ? "group" : "individual";
    const result = await createPayPalSubscription({
      plan,
      userId: user.id,
      email: user.email,
      name: user.name,
    });
    await updateUser(user.id, {
      plan,
      paypalSubscriptionId: result.subscriptionId,
    });
    res.json(result);
  } catch (err) {
    console.error("[paypal/create-subscription]", err);
    res.status(500).json({ error: "Could not start PayPal checkout. Please try again." });
  }
});

app.post("/api/paypal/confirm", async (req, res) => {
  const user = await getAuthedUser(req);
  if (!user) {
    res.status(401).json({ error: "Please sign in first." });
    return;
  }

  const subscriptionId = String(req.body?.subscriptionId ?? "").trim();
  if (!subscriptionId) {
    res.status(400).json({ error: "Missing PayPal subscription ID." });
    return;
  }

  try {
    const sub = await getPayPalSubscription(subscriptionId);
    const activeStatuses = new Set(["ACTIVE", "APPROVED"]);
    if (!activeStatuses.has(sub.status)) {
      res.status(400).json({
        error: `Subscription is currently ${sub.status}. If you just paid, refresh in a moment.`,
      });
      return;
    }

    const plan = planCodeFromPlanId(sub.plan_id) ?? user.plan;
    const updated = await updateUser(user.id, {
      status: "active",
      plan,
      paypalSubscriptionId: sub.id,
    });

    if (updated) {
      void sendOwnerSubscriptionAlert({
        name: updated.name,
        email: updated.email,
        organisation: updated.organisation,
        plan: updated.plan,
        subscriptionId: sub.id,
      });
      res.json({ user: computeUserPayload(updated) });
      return;
    }
    res.status(404).json({ error: "Account not found." });
  } catch (err) {
    console.error("[paypal/confirm]", err);
    res.status(500).json({ error: "Could not verify PayPal subscription." });
  }
});

app.post("/api/paypal/webhook", async (req, res) => {
  try {
    const valid = await verifyPayPalWebhook(req.headers, req.body);
    if (!valid) {
      res.status(400).json({ error: "Invalid PayPal webhook signature." });
      return;
    }

    const eventType = String(req.body?.event_type ?? "");
    const resource = (req.body?.resource ?? {}) as Record<string, unknown>;
    const subscriptionId = String(
      resource.id ?? resource.billing_agreement_id ?? ""
    ).trim();
    const customUserId = String(resource.custom_id ?? "").trim();

    let user = subscriptionId ? await findUserBySubscriptionId(subscriptionId) : null;
    if (!user && customUserId) {
      user = await findUserById(customUserId);
    }

    if (user) {
      if (
        eventType === "BILLING.SUBSCRIPTION.ACTIVATED" ||
        eventType === "PAYMENT.SALE.COMPLETED"
      ) {
        const plan = planCodeFromPlanId(String(resource.plan_id ?? "")) ?? user.plan;
        await updateUser(user.id, {
          status: "active",
          plan,
          paypalSubscriptionId: subscriptionId || user.paypalSubscriptionId,
        });
      } else if (
        eventType === "BILLING.SUBSCRIPTION.CANCELLED" ||
        eventType === "BILLING.SUBSCRIPTION.SUSPENDED"
      ) {
        await updateUser(user.id, { status: "cancelled" });
      } else if (eventType === "BILLING.SUBSCRIPTION.EXPIRED") {
        await updateUser(user.id, { status: "expired" });
      }
    }

    res.json({ received: true });
  } catch (err) {
    console.error("[paypal/webhook]", err);
    res.status(500).json({ error: "Webhook error" });
  }
});

// Admin endpoints (only accessible when signed in as ADMIN_EMAIL)
async function requireAdmin(req: Request, res: Response): Promise<UserRecord | null> {
  const user = await getAuthedUser(req);
  if (!user || !config.adminEmail || user.email.toLowerCase() !== config.adminEmail) {
    res.status(403).json({ error: "Admin access required." });
    return null;
  }
  return user;
}

app.get("/api/admin/users", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const users = await listUsers();
  res.json({
    users: users.map((u) => ({
      ...computeUserPayload(u),
      notes: u.notes,
      paypalSubscriptionId: u.paypalSubscriptionId,
      createdAt: u.createdAt,
    })),
  });
});

app.post("/api/admin/users/:id", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = String(req.params.id ?? "");
  const action = String(req.body?.action ?? "");
  const target = await findUserById(id);
  if (!target) {
    res.status(404).json({ error: "User not found." });
    return;
  }

  let updated: UserRecord | null = null;
  if (action === "activate") {
    updated = await updateUser(id, { status: "active" });
  } else if (action === "extend_trial") {
    const days = Math.max(1, Math.min(90, Number(req.body?.days) || 14));
    const base = Math.max(Date.now(), new Date(target.trialEndsAt).getTime());
    updated = await updateUser(id, {
      status: "trial",
      trialEndsAt: new Date(base + days * 24 * 60 * 60 * 1000).toISOString(),
    });
  } else if (action === "cancel") {
    updated = await updateUser(id, { status: "cancelled" });
  } else {
    res.status(400).json({ error: "Unknown action." });
    return;
  }

  res.json({ user: updated ? computeUserPayload(updated) : null });
});

// Serve built frontend in production (or whenever dist/ exists)
const distDir = path.resolve(process.cwd(), "dist");
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get("/{*path}", (_req, res) => {
    res.sendFile(path.join(distDir, "index.html"));
  });
}

async function start() {
  await initDb();
  app.listen(config.port, () => {
    console.log(`[server] Down the Road API listening on http://localhost:${config.port}`);
  });
}

void start();
