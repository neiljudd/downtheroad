import bcrypt from "bcryptjs";
import express, { type Express } from "express";
import { buildGroupQuestion, buildIndividualQuestion } from "../src/lib/chatResponses.js";
import { personalizeStory } from "../src/lib/personalize.js";
import { pickPersonalizedRound } from "../src/lib/recommend.js";
import { DEFAULT_SETTINGS, type FamilySettings } from "../src/lib/settings.js";
import { STORIES } from "../src/data/stories.js";
import { config } from "./config.js";
import {
  consumeOAuthCode,
  createOAuthCode,
  createOAuthTokens,
  findUserByEmail,
  findUserByOAuthAccessToken,
  rotateOAuthRefreshToken,
  type UserRecord,
} from "./db.js";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeHtml(text: string): string {
  return escapeXml(text);
}

function hasActiveLicence(user: UserRecord): boolean {
  const isAdmin = Boolean(config.adminEmail && user.email.toLowerCase() === config.adminEmail);
  if (isAdmin || user.status === "active") return true;
  if (user.status === "trial" && new Date(user.trialEndsAt).getTime() > Date.now()) return true;
  return false;
}

function parseUserSettings(user: UserRecord): FamilySettings {
  if (!user.settingsJson) {
    return {
      ...DEFAULT_SETTINGS,
      planType: user.plan,
    };
  }
  try {
    const parsed = JSON.parse(user.settingsJson) as Partial<FamilySettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      profile: {
        ...DEFAULT_SETTINGS.profile,
        ...(parsed.profile ?? {}),
      },
    };
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      planType: user.plan,
    };
  }
}

function alexaResponse(options: {
  ssml: string;
  reprompt?: string;
  shouldEndSession?: boolean;
  sessionAttributes?: Record<string, unknown>;
  card?: { type: "Simple" | "LinkAccount"; title?: string; content?: string };
}) {
  return {
    version: "1.0",
    sessionAttributes: options.sessionAttributes ?? {},
    response: {
      outputSpeech: {
        type: "SSML",
        ssml: `<speak>${options.ssml}</speak>`,
      },
      ...(options.reprompt
        ? {
            reprompt: {
              outputSpeech: {
                type: "SSML",
                ssml: `<speak>${options.reprompt}</speak>`,
              },
            },
          }
        : {}),
      ...(options.card ? { card: options.card } : {}),
      shouldEndSession: options.shouldEndSession ?? false,
    },
  };
}

function renderOAuthPage(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  error?: string;
}): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Link Down the Road to Alexa</title>
  <style>
    body { font-family: "Segoe UI", system-ui, sans-serif; background: #eef3f0; color: #1c2420; margin: 0; padding: 24px; }
    .card { max-width: 420px; margin: 24px auto; background: #fff; border: 1px solid #d5ddd7; border-radius: 16px; padding: 24px; }
    h1 { font-family: Georgia, serif; color: #1f5c48; font-size: 1.5rem; margin: 0 0 8px; }
    p { color: #5a665f; font-size: 0.95rem; line-height: 1.45; }
    label { display: block; margin-top: 14px; font-weight: 600; font-size: 0.95rem; }
    input { width: 100%; box-sizing: border-box; margin-top: 6px; padding: 12px; border: 1px solid #d5ddd7; border-radius: 10px; font-size: 1rem; }
    button { width: 100%; margin-top: 20px; padding: 14px; border: 0; border-radius: 12px; background: #2f6b56; color: #fff; font-size: 1rem; font-weight: 600; cursor: pointer; }
    .err { color: #8a3b3b; background: #fdf2f2; border: 1px solid #f0c8c8; border-radius: 8px; padding: 10px; margin-top: 12px; font-size: 0.92rem; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Link Down the Road</h1>
    <p>Sign in with your Down the Road account to play your personalised local stories on Alexa.</p>
    ${params.error ? `<div class="err">${escapeHtml(params.error)}</div>` : ""}
    <form method="POST" action="/api/oauth/authorize">
      <input type="hidden" name="client_id" value="${escapeHtml(params.clientId)}" />
      <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirectUri)}" />
      <input type="hidden" name="state" value="${escapeHtml(params.state)}" />
      <label>Email
        <input type="email" name="email" autocomplete="email" required />
      </label>
      <label>Password
        <input type="password" name="password" autocomplete="current-password" required />
      </label>
      <button type="submit">Sign in &amp; link Alexa</button>
    </form>
  </div>
</body>
</html>`;
}

function storyPromptText(hasNext: boolean, isGroup: boolean): string {
  if (isGroup) {
    return hasNext
      ? "Say talk about this for a discussion question, repeat, or next story."
      : "Say talk about this for a discussion question, repeat, or stop.";
  }
  return hasNext
    ? "Say next for another story, repeat to hear it again, or talk about this."
    : "Say repeat to hear it again, talk about this, or stop.";
}

export function registerAlexaRoutes(app: Express) {
  const urlEncoded = express.urlencoded({ extended: false });

  // 1. OAuth2 Authorization Page (opened by the Alexa app during Account Linking)
  app.get("/api/oauth/authorize", (req, res) => {
    const clientId = String(req.query.client_id ?? "");
    const redirectUri = String(req.query.redirect_uri ?? "");
    const state = String(req.query.state ?? "");

    if (!redirectUri) {
      res.status(400).send("Missing redirect_uri.");
      return;
    }

    res.type("html").send(renderOAuthPage({ clientId, redirectUri, state }));
  });

  app.post("/api/oauth/authorize", urlEncoded, async (req, res) => {
    const clientId = String(req.body?.client_id ?? "");
    const redirectUri = String(req.body?.redirect_uri ?? "");
    const state = String(req.body?.state ?? "");
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");

    if (config.alexa.clientId && clientId && clientId !== config.alexa.clientId) {
      res.status(400).type("html").send(
        renderOAuthPage({ clientId, redirectUri, state, error: "Invalid Alexa client ID." })
      );
      return;
    }

    const user = await findUserByEmail(email);
    const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !ok) {
      res.status(401).type("html").send(
        renderOAuthPage({
          clientId,
          redirectUri,
          state,
          error: "Email or password didn’t match. Please try again.",
        })
      );
      return;
    }

    const code = await createOAuthCode(user.id, redirectUri);
    const sep = redirectUri.includes("?") ? "&" : "?";
    const target = `${redirectUri}${sep}code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
    res.redirect(302, target);
  });

  // 2. OAuth2 Token Exchange (called by Amazon servers)
  app.post("/api/oauth/token", urlEncoded, async (req, res) => {
    // Validate client secret if configured
    if (config.alexa.clientSecret) {
      let clientId = String(req.body?.client_id ?? "");
      let clientSecret = String(req.body?.client_secret ?? "");
      const authHeader = String(req.headers.authorization ?? "");
      if (authHeader.startsWith("Basic ")) {
        const decoded = Buffer.from(authHeader.slice(6), "base64").toString("utf8");
        const idx = decoded.indexOf(":");
        if (idx !== -1) {
          clientId = decoded.slice(0, idx);
          clientSecret = decoded.slice(idx + 1);
        }
      }
      if (clientId !== config.alexa.clientId || clientSecret !== config.alexa.clientSecret) {
        res.status(401).json({ error: "invalid_client" });
        return;
      }
    }

    const grantType = String(req.body?.grant_type ?? "");
    if (grantType === "authorization_code") {
      const code = String(req.body?.code ?? "");
      const redirectUri = String(req.body?.redirect_uri ?? "");
      const userId = await consumeOAuthCode(code, redirectUri);
      if (!userId) {
        res.status(400).json({ error: "invalid_grant" });
        return;
      }
      const tokens = await createOAuthTokens(userId);
      res.json({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
        token_type: "Bearer",
        expires_in: 90 * 24 * 60 * 60,
      });
      return;
    }

    if (grantType === "refresh_token") {
      const refreshToken = String(req.body?.refresh_token ?? "");
      const tokens = await rotateOAuthRefreshToken(refreshToken);
      if (!tokens) {
        res.status(400).json({ error: "invalid_grant" });
        return;
      }
      res.json({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
        token_type: "Bearer",
        expires_in: 90 * 24 * 60 * 60,
      });
      return;
    }

    res.status(400).json({ error: "unsupported_grant_type" });
  });

  // 3. Alexa Skill HTTPS Endpoint
  app.post("/api/alexa", async (req, res) => {
    try {
      const body = req.body as {
        session?: {
          attributes?: { storyIds?: string[]; index?: number };
          user?: { accessToken?: string };
        };
        context?: { System?: { user?: { accessToken?: string } } };
        request?: { type?: string; intent?: { name?: string } };
      };

      const requestType = body.request?.type ?? "";
      const intentName = body.request?.intent?.name ?? "";

      if (requestType === "SessionEndedRequest") {
        res.json(alexaResponse({ ssml: "", shouldEndSession: true }));
        return;
      }

      if (intentName === "AMAZON.StopIntent" || intentName === "AMAZON.CancelIntent") {
        res.json(
          alexaResponse({
            ssml: "Cheerio for now. Say Alexa, open Down the Road whenever you fancy another story.",
            shouldEndSession: true,
          })
        );
        return;
      }

      if (intentName === "AMAZON.HelpIntent") {
        res.json(
          alexaResponse({
            ssml: "Down the Road reads neighbourhood stories personalised with your local places. Say next for another story, repeat to hear it again, talk about this for a discussion question, or stop when you are finished.",
            reprompt: "Say next, repeat, talk about this, or stop.",
            sessionAttributes: body.session?.attributes ?? {},
          })
        );
        return;
      }

      // Authenticate linked user via OAuth accessToken
      const accessToken =
        body.session?.user?.accessToken || body.context?.System?.user?.accessToken || "";
      if (!accessToken) {
        res.json(
          alexaResponse({
            ssml: "Welcome to Down the Road. Please open the Alexa app on your phone and link your Down the Road account to hear your personalised local stories.",
            shouldEndSession: true,
            card: { type: "LinkAccount" },
          })
        );
        return;
      }

      const user = await findUserByOAuthAccessToken(accessToken);
      if (!user) {
        res.json(
          alexaResponse({
            ssml: "Your Down the Road account link has expired. Please relink your account in the Alexa app.",
            shouldEndSession: true,
            card: { type: "LinkAccount" },
          })
        );
        return;
      }

      if (!hasActiveLicence(user)) {
        res.json(
          alexaResponse({
            ssml: "Your Down the Road free trial has finished. Please visit the Down the Road website to subscribe and keep listening.",
            shouldEndSession: true,
          })
        );
        return;
      }

      const settings = parseUserSettings(user);
      const isGroup = settings.planType === "group";
      const listenerLabel = isGroup ? settings.groupName : settings.listenerName;

      // Build or restore the current round
      let storyIds = Array.isArray(body.session?.attributes?.storyIds)
        ? body.session.attributes.storyIds
        : [];
      let index = typeof body.session?.attributes?.index === "number"
        ? body.session.attributes.index
        : 0;

      if (
        storyIds.length === 0 ||
        requestType === "LaunchRequest" ||
        intentName === "PlayRoundIntent"
      ) {
        const round = pickPersonalizedRound(settings.topics, settings.profile, 4);
        storyIds = round.map((s) => s.id);
        index = 0;
      } else if (intentName === "AMAZON.NextIntent") {
        index = Math.min(index + 1, storyIds.length - 1);
      } else if (intentName === "AMAZON.PreviousIntent") {
        index = Math.max(index - 1, 0);
      }

      const rawStory = STORIES.find((s) => s.id === storyIds[index]) ?? STORIES[0];
      const story = personalizeStory(rawStory, settings.profile, listenerLabel);
      const hasNext = index < storyIds.length - 1;

      if (intentName === "TalkAboutIntent") {
        const question = isGroup
          ? buildGroupQuestion(story.title)
          : buildIndividualQuestion(story.title);
        const prompt = hasNext
          ? "When you are ready, say next story, or stop."
          : "When you are ready, say repeat, or stop.";
        res.json(
          alexaResponse({
            ssml: `${escapeXml(question)} <break time="800ms"/> ${escapeXml(prompt)}`,
            reprompt: escapeXml(prompt),
            sessionAttributes: { storyIds, index },
            card: {
              type: "Simple",
              title: "Talk it over",
              content: question,
            },
          })
        );
        return;
      }

      const greeting =
        requestType === "LaunchRequest"
          ? isGroup
            ? `Hello everyone. Welcome to Down the Road. <break time="400ms"/> `
            : `Hello ${escapeXml(listenerLabel)}. Welcome to Down the Road. <break time="400ms"/> `
          : "";

      const prompt = storyPromptText(hasNext, isGroup);
      const ssml = `${greeting}${escapeXml(story.title)}. <break time="600ms"/> ${escapeXml(story.script)} <break time="800ms"/> ${escapeXml(prompt)}`;

      res.json(
        alexaResponse({
          ssml,
          reprompt: escapeXml(prompt),
          sessionAttributes: { storyIds, index },
          card: {
            type: "Simple",
            title: story.title,
            content: story.script.slice(0, 400) + "…",
          },
        })
      );
    } catch (err) {
      console.error("[alexa]", err);
      res.json(
        alexaResponse({
          ssml: "Sorry, something went wrong fetching your story. Please try again in a moment.",
          shouldEndSession: true,
        })
      );
    }
  });
}
