import nodemailer from "nodemailer";
import { config } from "./config.js";
import type { PlanCode } from "./db.js";

function getTransporter() {
  if (!config.smtp.host || !config.smtp.user || !config.smtp.pass) {
    return null;
  }
  return nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass,
    },
  });
}

async function sendMail(options: { to: string; subject: string; text: string; html?: string }) {
  if (!options.to) return;
  const transporter = getTransporter();
  if (!transporter) {
    console.log(
      `\n[email:console] SMTP not configured — would send to ${options.to}\nSubject: ${options.subject}\n${options.text}\n`
    );
    return;
  }

  try {
    await transporter.sendMail({
      from: config.smtp.from,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
  } catch (err) {
    console.error("[email] Failed to send email:", err);
  }
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export async function sendTrialWelcomeEmail(input: {
  to: string;
  name: string;
  plan: PlanCode;
  trialEndsAt: string;
}) {
  const firstName = input.name.split(" ")[0] || "there";
  const planLabel = input.plan === "group" ? "Group / venue (£39/month)" : "Individual / family (£8.99/month)";
  const endDate = formatDate(input.trialEndsAt);
  const appLink = `${config.appUrl}/app`;

  const text = [
    `Hello ${firstName},`,
    "",
    "Welcome to Down the Road! Your free trial account is ready.",
    "",
    `Plan: ${planLabel}`,
    `Free trial runs until: ${endDate}`,
    `Sign in here: ${appLink}`,
    "",
    "Sign in with the email address and password you just chose.",
    "You can add your town and local places in Family / Organiser settings, then press Play.",
    "",
    "No card is needed during the trial. If you'd like to keep going afterwards, you can subscribe with PayPal from inside the app.",
    "",
    "Warm wishes,",
    "Down the Road",
  ].join("\n");

  await sendMail({
    to: input.to,
    subject: "Welcome to Down the Road — your free trial is ready",
    text,
  });
}

export async function sendOwnerTrialAlert(input: {
  name: string;
  email: string;
  organisation: string;
  plan: PlanCode;
  message: string;
  trialEndsAt: string;
}) {
  if (!config.ownerNotifyEmail) return;

  const text = [
    "New Down the Road free trial signup:",
    "",
    `Name: ${input.name}`,
    `Email: ${input.email}`,
    `Organisation: ${input.organisation || "(none)"}`,
    `Plan: ${input.plan === "group" ? "Group / venue (£39/mo)" : "Individual / family (£8.99/mo)"}`,
    `Trial ends: ${formatDate(input.trialEndsAt)}`,
    `Message: ${input.message || "(none)"}`,
    "",
    `Manage accounts: ${config.appUrl}/app`,
  ].join("\n");

  await sendMail({
    to: config.ownerNotifyEmail,
    subject: `[Down the Road] New trial: ${input.name} (${input.plan})`,
    text,
  });
}

export async function sendOwnerSubscriptionAlert(input: {
  name: string;
  email: string;
  organisation: string;
  plan: PlanCode;
  subscriptionId: string;
}) {
  if (!config.ownerNotifyEmail) return;

  const text = [
    "New active PayPal subscription on Down the Road:",
    "",
    `Name: ${input.name}`,
    `Email: ${input.email}`,
    `Organisation: ${input.organisation || "(none)"}`,
    `Plan: ${input.plan === "group" ? "Group / venue (£39/mo)" : "Individual / family (£8.99/mo)"}`,
    `PayPal Subscription ID: ${input.subscriptionId}`,
  ].join("\n");

  await sendMail({
    to: config.ownerNotifyEmail,
    subject: `[Down the Road] Paid subscriber: ${input.name} (${input.plan})`,
    text,
  });
}
