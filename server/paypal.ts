import { config } from "./config.js";
import type { PlanCode } from "./db.js";

function baseUrl(): string {
  return config.paypal.mode === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";
}

export function isPayPalConfigured(): boolean {
  return Boolean(
    config.paypal.clientId &&
      config.paypal.clientSecret &&
      (config.paypal.planIndividual || config.paypal.planGroup)
  );
}

export function planIdFor(plan: PlanCode): string {
  return plan === "group" ? config.paypal.planGroup : config.paypal.planIndividual;
}

export function planCodeFromPlanId(planId: string): PlanCode | null {
  if (planId && planId === config.paypal.planGroup) return "group";
  if (planId && planId === config.paypal.planIndividual) return "individual";
  return null;
}

async function getAccessToken(): Promise<string> {
  const credentials = Buffer.from(
    `${config.paypal.clientId}:${config.paypal.clientSecret}`
  ).toString("base64");

  const res = await fetch(`${baseUrl()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`PayPal auth failed (${res.status}): ${body}`);
  }

  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

export async function createPayPalSubscription(input: {
  plan: PlanCode;
  userId: string;
  email: string;
  name: string;
}): Promise<{ subscriptionId: string; approveUrl: string }> {
  const planId = planIdFor(input.plan);
  if (!planId) {
    throw new Error(`PayPal plan ID not configured for ${input.plan}.`);
  }

  const token = await getAccessToken();
  const [givenName, ...rest] = input.name.trim().split(/\s+/);
  const surname = rest.join(" ") || givenName || "Subscriber";

  const res = await fetch(`${baseUrl()}/v1/billing/subscriptions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      plan_id: planId,
      custom_id: input.userId,
      subscriber: {
        name: { given_name: givenName || "Friend", surname },
        email_address: input.email,
      },
      application_context: {
        brand_name: "Down the Road",
        locale: "en-GB",
        shipping_preference: "NO_SHIPPING",
        user_action: "SUBSCRIBE_NOW",
        return_url: `${config.appUrl}/app?paypal=success&plan=${input.plan}`,
        cancel_url: `${config.appUrl}/app?paypal=cancelled`,
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`PayPal create subscription failed (${res.status}): ${body}`);
  }

  const data = (await res.json()) as {
    id: string;
    links?: Array<{ rel: string; href: string }>;
  };

  const approveUrl = data.links?.find((link) => link.rel === "approve")?.href;
  if (!approveUrl) {
    throw new Error("PayPal did not return an approval link.");
  }

  return { subscriptionId: data.id, approveUrl };
}

export async function getPayPalSubscription(subscriptionId: string): Promise<{
  id: string;
  status: string;
  plan_id: string;
  custom_id?: string;
}> {
  const token = await getAccessToken();
  const res = await fetch(
    `${baseUrl()}/v1/billing/subscriptions/${encodeURIComponent(subscriptionId)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    }
  );

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`PayPal lookup failed (${res.status}): ${body}`);
  }

  return (await res.json()) as {
    id: string;
    status: string;
    plan_id: string;
    custom_id?: string;
  };
}

export async function verifyPayPalWebhook(
  headers: Record<string, string | string[] | undefined>,
  eventBody: unknown
): Promise<boolean> {
  if (!config.paypal.webhookId) {
    // Allow local testing if webhook ID isn't configured yet, but warn loudly.
    console.warn("[paypal] PAYPAL_WEBHOOK_ID not set — skipping signature verification.");
    return true;
  }

  const header = (name: string) => {
    const val = headers[name] ?? headers[name.toLowerCase()];
    return Array.isArray(val) ? val[0] : val ?? "";
  };

  const token = await getAccessToken();
  const res = await fetch(`${baseUrl()}/v1/notifications/verify-webhook-signature`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      auth_algo: header("paypal-auth-algo"),
      cert_url: header("paypal-cert-url"),
      transmission_id: header("paypal-transmission-id"),
      transmission_sig: header("paypal-transmission-sig"),
      transmission_time: header("paypal-transmission-time"),
      webhook_id: config.paypal.webhookId,
      webhook_event: eventBody,
    }),
  });

  if (!res.ok) return false;
  const data = (await res.json()) as { verification_status?: string };
  return data.verification_status === "SUCCESS";
}
