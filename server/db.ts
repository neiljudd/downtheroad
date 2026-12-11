import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { config } from "./config.js";

export type PlanCode = "individual" | "group";
export type AccountStatus = "trial" | "active" | "cancelled" | "expired";

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  organisation: string;
  plan: PlanCode;
  status: AccountStatus;
  trialEndsAt: string;
  paypalSubscriptionId: string | null;
  settingsJson: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
}

export interface OAuthCodeRecord {
  code: string;
  userId: string;
  redirectUri: string;
  expiresAt: string;
}

export interface OAuthTokenRecord {
  accessToken: string;
  refreshToken: string;
  userId: string;
  expiresAt: string;
}

type LocalStore = {
  users: UserRecord[];
  sessions: SessionRecord[];
  oauthCodes: OAuthCodeRecord[];
  oauthTokens: OAuthTokenRecord[];
};

const LOCAL_DB_PATH = path.resolve(process.cwd(), "data", "local-db.json");
let pool: Pool | null = null;

function usePostgres(): boolean {
  return Boolean(config.databaseUrl);
}

function readLocal(): LocalStore {
  try {
    if (!fs.existsSync(LOCAL_DB_PATH)) {
      return { users: [], sessions: [], oauthCodes: [], oauthTokens: [] };
    }
    const raw = fs.readFileSync(LOCAL_DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalStore>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      oauthCodes: Array.isArray(parsed.oauthCodes) ? parsed.oauthCodes : [],
      oauthTokens: Array.isArray(parsed.oauthTokens) ? parsed.oauthTokens : [],
    };
  } catch {
    return { users: [], sessions: [], oauthCodes: [], oauthTokens: [] };
  }
}

function writeLocal(store: LocalStore): void {
  fs.mkdirSync(path.dirname(LOCAL_DB_PATH), { recursive: true });
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(store, null, 2), "utf8");
}

function mapPgUser(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    name: String(row.name),
    organisation: String(row.organisation ?? ""),
    plan: (row.plan === "group" ? "group" : "individual") as PlanCode,
    status: (row.status as AccountStatus) || "trial",
    trialEndsAt: new Date(String(row.trial_ends_at)).toISOString(),
    paypalSubscriptionId: row.paypal_subscription_id ? String(row.paypal_subscription_id) : null,
    settingsJson: row.settings_json ? String(row.settings_json) : null,
    notes: String(row.notes ?? ""),
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

export async function initDb(): Promise<void> {
  if (!usePostgres()) {
    console.log(`[db] Using local JSON store at ${LOCAL_DB_PATH} (set DATABASE_URL for PostgreSQL)`);
    return;
  }

  const isLocalHost =
    config.databaseUrl.includes("localhost") || config.databaseUrl.includes("127.0.0.1");
  pool = new Pool({
    connectionString: config.databaseUrl,
    ssl: isLocalHost ? false : { rejectUnauthorized: false },
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      organisation TEXT NOT NULL DEFAULT '',
      plan TEXT NOT NULL DEFAULT 'individual',
      status TEXT NOT NULL DEFAULT 'trial',
      trial_ends_at TIMESTAMPTZ NOT NULL,
      paypal_subscription_id TEXT,
      settings_json TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_users_paypal_sub ON users(paypal_subscription_id);

    CREATE TABLE IF NOT EXISTS oauth_codes (
      code TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      redirect_uri TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL
    );

    CREATE TABLE IF NOT EXISTS oauth_tokens (
      access_token TEXT PRIMARY KEY,
      refresh_token TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL
    );
  `);

  console.log("[db] Connected to PostgreSQL and verified schema.");
}

export async function createUser(input: {
  email: string;
  passwordHash: string;
  name: string;
  organisation: string;
  plan: PlanCode;
  trialEndsAt: string;
  notes: string;
}): Promise<UserRecord> {
  const now = new Date().toISOString();
  const user: UserRecord = {
    id: crypto.randomUUID(),
    email: input.email.trim().toLowerCase(),
    passwordHash: input.passwordHash,
    name: input.name.trim(),
    organisation: input.organisation.trim(),
    plan: input.plan,
    status: "trial",
    trialEndsAt: input.trialEndsAt,
    paypalSubscriptionId: null,
    settingsJson: null,
    notes: input.notes.trim(),
    createdAt: now,
    updatedAt: now,
  };

  if (pool) {
    const res = await pool.query(
      `INSERT INTO users (id, email, password_hash, name, organisation, plan, status, trial_ends_at, notes, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        user.id,
        user.email,
        user.passwordHash,
        user.name,
        user.organisation,
        user.plan,
        user.status,
        user.trialEndsAt,
        user.notes,
        user.createdAt,
        user.updatedAt,
      ]
    );
    return mapPgUser(res.rows[0]);
  }

  const store = readLocal();
  store.users.push(user);
  writeLocal(store);
  return user;
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const normalized = email.trim().toLowerCase();
  if (pool) {
    const res = await pool.query("SELECT * FROM users WHERE email = $1 LIMIT 1", [normalized]);
    return res.rows[0] ? mapPgUser(res.rows[0]) : null;
  }
  const store = readLocal();
  return store.users.find((u) => u.email === normalized) ?? null;
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  if (pool) {
    const res = await pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [id]);
    return res.rows[0] ? mapPgUser(res.rows[0]) : null;
  }
  const store = readLocal();
  return store.users.find((u) => u.id === id) ?? null;
}

export async function findUserBySubscriptionId(subId: string): Promise<UserRecord | null> {
  if (pool) {
    const res = await pool.query(
      "SELECT * FROM users WHERE paypal_subscription_id = $1 LIMIT 1",
      [subId]
    );
    return res.rows[0] ? mapPgUser(res.rows[0]) : null;
  }
  const store = readLocal();
  return store.users.find((u) => u.paypalSubscriptionId === subId) ?? null;
}

export async function updateUser(
  id: string,
  patch: Partial<
    Pick<
      UserRecord,
      "plan" | "status" | "trialEndsAt" | "paypalSubscriptionId" | "settingsJson" | "notes"
    >
  >
): Promise<UserRecord | null> {
  const now = new Date().toISOString();
  if (pool) {
    const existing = await findUserById(id);
    if (!existing) return null;
    const next = { ...existing, ...patch, updatedAt: now };
    const res = await pool.query(
      `UPDATE users
       SET plan = $2, status = $3, trial_ends_at = $4, paypal_subscription_id = $5,
           settings_json = $6, notes = $7, updated_at = $8
       WHERE id = $1
       RETURNING *`,
      [
        id,
        next.plan,
        next.status,
        next.trialEndsAt,
        next.paypalSubscriptionId,
        next.settingsJson,
        next.notes,
        next.updatedAt,
      ]
    );
    return res.rows[0] ? mapPgUser(res.rows[0]) : null;
  }

  const store = readLocal();
  const idx = store.users.findIndex((u) => u.id === id);
  if (idx === -1) return null;
  store.users[idx] = { ...store.users[idx], ...patch, updatedAt: now };
  writeLocal(store);
  return store.users[idx];
}

export async function listUsers(): Promise<UserRecord[]> {
  if (pool) {
    const res = await pool.query("SELECT * FROM users ORDER BY created_at DESC LIMIT 200");
    return res.rows.map(mapPgUser);
  }
  const store = readLocal();
  return [...store.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createSession(userId: string): Promise<SessionRecord> {
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const session: SessionRecord = {
    token,
    userId,
    expiresAt,
    createdAt: now.toISOString(),
  };

  if (pool) {
    await pool.query(
      "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES ($1, $2, $3, $4)",
      [session.token, session.userId, session.expiresAt, session.createdAt]
    );
    return session;
  }

  const store = readLocal();
  store.sessions.push(session);
  writeLocal(store);
  return session;
}

export async function findSessionUser(token: string): Promise<UserRecord | null> {
  if (!token) return null;
  const now = Date.now();

  if (pool) {
    const res = await pool.query(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = $1 AND s.expires_at > NOW()
       LIMIT 1`,
      [token]
    );
    return res.rows[0] ? mapPgUser(res.rows[0]) : null;
  }

  const store = readLocal();
  const session = store.sessions.find(
    (s) => s.token === token && new Date(s.expiresAt).getTime() > now
  );
  if (!session) return null;
  return store.users.find((u) => u.id === session.userId) ?? null;
}

export async function deleteSession(token: string): Promise<void> {
  if (!token) return;
  if (pool) {
    await pool.query("DELETE FROM sessions WHERE token = $1", [token]);
    return;
  }
  const store = readLocal();
  store.sessions = store.sessions.filter((s) => s.token !== token);
  writeLocal(store);
}

export async function createOAuthCode(userId: string, redirectUri: string): Promise<string> {
  const code = crypto.randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  if (pool) {
    await pool.query(
      "INSERT INTO oauth_codes (code, user_id, redirect_uri, expires_at) VALUES ($1, $2, $3, $4)",
      [code, userId, redirectUri, expiresAt]
    );
    return code;
  }

  const store = readLocal();
  store.oauthCodes.push({ code, userId, redirectUri, expiresAt });
  writeLocal(store);
  return code;
}

export async function consumeOAuthCode(
  code: string,
  redirectUri: string
): Promise<string | null> {
  if (!code) return null;
  if (pool) {
    const res = await pool.query(
      `DELETE FROM oauth_codes
       WHERE code = $1 AND redirect_uri = $2 AND expires_at > NOW()
       RETURNING user_id`,
      [code, redirectUri]
    );
    return res.rows[0]?.user_id ? String(res.rows[0].user_id) : null;
  }

  const store = readLocal();
  const idx = store.oauthCodes.findIndex(
    (c) =>
      c.code === code &&
      c.redirectUri === redirectUri &&
      new Date(c.expiresAt).getTime() > Date.now()
  );
  if (idx === -1) return null;
  const [found] = store.oauthCodes.splice(idx, 1);
  writeLocal(store);
  return found.userId;
}

export async function createOAuthTokens(userId: string): Promise<OAuthTokenRecord> {
  const record: OAuthTokenRecord = {
    accessToken: crypto.randomBytes(32).toString("hex"),
    refreshToken: crypto.randomBytes(32).toString("hex"),
    userId,
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
  };

  if (pool) {
    await pool.query(
      `INSERT INTO oauth_tokens (access_token, refresh_token, user_id, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [record.accessToken, record.refreshToken, record.userId, record.expiresAt]
    );
    return record;
  }

  const store = readLocal();
  store.oauthTokens.push(record);
  writeLocal(store);
  return record;
}

export async function findUserByOAuthAccessToken(accessToken: string): Promise<UserRecord | null> {
  if (!accessToken) return null;
  if (pool) {
    const res = await pool.query(
      `SELECT u.* FROM oauth_tokens t
       JOIN users u ON u.id = t.user_id
       WHERE t.access_token = $1 AND t.expires_at > NOW()
       LIMIT 1`,
      [accessToken]
    );
    return res.rows[0] ? mapPgUser(res.rows[0]) : null;
  }

  const store = readLocal();
  const token = store.oauthTokens.find(
    (t) => t.accessToken === accessToken && new Date(t.expiresAt).getTime() > Date.now()
  );
  if (!token) return null;
  return store.users.find((u) => u.id === token.userId) ?? null;
}

export async function rotateOAuthRefreshToken(
  refreshToken: string
): Promise<OAuthTokenRecord | null> {
  if (!refreshToken) return null;
  if (pool) {
    const res = await pool.query(
      "DELETE FROM oauth_tokens WHERE refresh_token = $1 RETURNING user_id",
      [refreshToken]
    );
    const userId = res.rows[0]?.user_id ? String(res.rows[0].user_id) : null;
    if (!userId) return null;
    return createOAuthTokens(userId);
  }

  const store = readLocal();
  const idx = store.oauthTokens.findIndex((t) => t.refreshToken === refreshToken);
  if (idx === -1) return null;
  const [old] = store.oauthTokens.splice(idx, 1);
  writeLocal(store);
  return createOAuthTokens(old.userId);
}
