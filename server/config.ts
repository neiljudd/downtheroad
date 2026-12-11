import "dotenv/config";

export const config = {
  port: Number(process.env.PORT) || 3001,
  appUrl: (process.env.APP_URL || "http://localhost:5174").replace(/\/+$/, ""),
  isProd: process.env.NODE_ENV === "production",
  databaseUrl: (process.env.DATABASE_URL || "").trim(),
  adminEmail: (process.env.ADMIN_EMAIL || "").trim().toLowerCase(),
  ownerNotifyEmail: (process.env.OWNER_NOTIFY_EMAIL || process.env.ADMIN_EMAIL || "").trim(),

  trialDaysIndividual: 7,
  trialDaysGroup: 14,

  paypal: {
    mode: (process.env.PAYPAL_MODE === "live" ? "live" : "sandbox") as "sandbox" | "live",
    clientId: (process.env.PAYPAL_CLIENT_ID || "").trim(),
    clientSecret: (process.env.PAYPAL_CLIENT_SECRET || "").trim(),
    planIndividual: (process.env.PAYPAL_PLAN_INDIVIDUAL || "").trim(),
    planGroup: (process.env.PAYPAL_PLAN_GROUP || "").trim(),
    webhookId: (process.env.PAYPAL_WEBHOOK_ID || "").trim(),
  },

  smtp: {
    host: (process.env.SMTP_HOST || "").trim(),
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === "true",
    user: (process.env.SMTP_USER || "").trim(),
    pass: (process.env.SMTP_PASS || "").trim(),
    from: (process.env.SMTP_FROM || "Down the Road <hello@downtheroad.app>").trim(),
  },

  alexa: {
    clientId: (process.env.ALEXA_CLIENT_ID || "down-the-road-alexa").trim(),
    clientSecret: (process.env.ALEXA_CLIENT_SECRET || "").trim(),
  },
};
