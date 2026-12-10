export type InterestPlan = "individual" | "group" | "trial";

export interface SignupLead {
  name: string;
  email: string;
  organisation: string;
  plan: InterestPlan;
  message: string;
  createdAt: string;
}

const STORAGE_KEY = "down-the-road-leads";

export function saveLead(lead: Omit<SignupLead, "createdAt">): SignupLead {
  const entry: SignupLead = {
    ...lead,
    createdAt: new Date().toISOString(),
  };

  try {
    const existing = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as SignupLead[];
    existing.push(entry);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // ignore storage failures in private mode
  }

  return entry;
}
