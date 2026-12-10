/** Place + nearby landmark lookup via OpenStreetMap Nominatim (fast, reliable). */

export interface PlaceHint {
  displayName: string;
  town: string;
  county: string;
  lat: number;
  lon: number;
}

export interface NearbyLandmarks {
  highStreet: string;
  chemistName: string;
  surgeryName: string;
  hospitalName: string;
  parkName: string;
  churchName: string;
  cafeName: string;
  shopName: string;
  suggestions: Array<{ name: string; kind: string }>;
}

export const EMPTY_LANDMARKS: Omit<NearbyLandmarks, "suggestions"> = {
  highStreet: "",
  chemistName: "",
  surgeryName: "",
  hospitalName: "",
  parkName: "",
  churchName: "",
  cafeName: "",
  shopName: "",
};

type NominatimHit = {
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  type?: string;
  class?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    hamlet?: string;
    suburb?: string;
    county?: string;
    state_district?: string;
    road?: string;
  };
};

type LandmarkField = Exclude<keyof NearbyLandmarks, "suggestions">;

const PLACE_SEARCHES: Array<{ field: LandmarkField; kind: string; query: (town: string) => string }> = [
  { field: "chemistName", kind: "Chemist", query: (town) => `pharmacy in ${town}` },
  { field: "surgeryName", kind: "Surgery", query: (town) => `doctors surgery in ${town}` },
  { field: "shopName", kind: "Shop", query: (town) => `supermarket in ${town}` },
  { field: "cafeName", kind: "Cafe", query: (town) => `cafe in ${town}` },
  { field: "parkName", kind: "Park", query: (town) => `park in ${town}` },
  { field: "churchName", kind: "Church", query: (town) => `church in ${town}` },
  { field: "highStreet", kind: "Road", query: (town) => `High Street ${town}` },
  { field: "hospitalName", kind: "Hospital", query: (town) => `hospital near ${town}` },
];

const EXTRA_SEARCHES: Array<{ kind: string; query: (town: string) => string }> = [
  { kind: "Shop", query: (town) => `convenience store in ${town}` },
  { kind: "Shop", query: (town) => `bakery in ${town}` },
  { kind: "Pub", query: (town) => `pub in ${town}` },
  { kind: "Library", query: (town) => `library in ${town}` },
];

function shortNominatimName(hit: NominatimHit): string {
  if (hit.name?.trim()) return hit.name.trim();
  const display = hit.display_name ?? "";
  return display.split(",")[0]?.trim() || display.trim();
}

function distanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Hard wall-clock race — does not rely on fetch abort alone (which can hang on some networks). */
function withDeadline<T>(promise: Promise<T>, ms: number, fallback: T, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      resolve(fallback);
    }, ms);
    const onAbort = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    promise
      .then((value) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        resolve(value);
      })
      .catch((error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        if (error instanceof DOMException && error.name === "AbortError") {
          reject(error);
          return;
        }
        resolve(fallback);
      });
  });
}

async function fetchJson<T>(
  url: string,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      window.clearTimeout(timer);
      throw new DOMException("Aborted", "AbortError");
    }
    signal.addEventListener("abort", onAbort, { once: true });
  }

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", onAbort);
  }
}

async function nominatimSearch(
  query: string,
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<Array<{ name: string; meters: number }>> {
  const delta = 0.05;
  const url =
    "https://nominatim.openstreetmap.org/search?" +
    new URLSearchParams({
      q: query,
      format: "json",
      addressdetails: "0",
      limit: "4",
      countrycodes: "gb",
      viewbox: `${lon - delta},${lat + delta},${lon + delta},${lat - delta}`,
      bounded: "1",
    });

  const data = await fetchJson<NominatimHit[]>(url, 4500, signal);
  return data
    .map((hit) => {
      const name = shortNominatimName(hit);
      if (!name) return null;
      const hLat = Number(hit.lat);
      const hLon = Number(hit.lon);
      const meters =
        Number.isFinite(hLat) && Number.isFinite(hLon)
          ? distanceMeters(lat, lon, hLat, hLon)
          : 99999;
      // Drop distant misses that slipped the viewbox
      if (meters > 5000) return null;
      return { name, meters };
    })
    .filter((row): row is { name: string; meters: number } => Boolean(row))
    .sort((a, b) => a.meters - b.meters);
}

export async function lookupPlace(
  query: string,
  signal?: AbortSignal
): Promise<PlaceHint | null> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return null;

  const url =
    "https://nominatim.openstreetmap.org/search?" +
    new URLSearchParams({
      q: trimmed,
      format: "json",
      addressdetails: "1",
      limit: "1",
      countrycodes: "gb",
    });

  const data = await withDeadline(
    fetchJson<NominatimHit[]>(url, 6000, signal),
    7000,
    [],
    signal
  );
  const hit = data[0];
  if (!hit?.lat || !hit?.lon) return null;

  const address = hit.address ?? {};
  const town =
    address.village ||
    address.town ||
    address.city ||
    address.hamlet ||
    address.suburb ||
    trimmed;
  const county = address.county || address.state_district || "";

  return {
    displayName: hit.display_name ?? trimmed,
    town,
    county,
    lat: Number(hit.lat),
    lon: Number(hit.lon),
  };
}

async function searchOne(
  query: string,
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<{ name: string; meters: number } | null> {
  const hits = await withDeadline(nominatimSearch(query, lat, lon, signal), 5000, [], signal);
  return hits[0] ?? null;
}

/** Fetch nearby amenities/shops — Nominatim only, paced, hard deadline. */
export async function fetchNearbyLandmarks(
  lat: number,
  lon: number,
  town = "",
  signal?: AbortSignal
): Promise<NearbyLandmarks> {
  const placeName = town.trim() || "nearby";
  const result: NearbyLandmarks = {
    ...EMPTY_LANDMARKS,
    suggestions: [],
  };
  const suggestionKeys = new Set<string>();
  const local = new AbortController();
  const onParentAbort = () => local.abort();
  if (signal) {
    if (signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    signal.addEventListener("abort", onParentAbort, { once: true });
  }
  const localSignal = local.signal;

  const addSuggestion = (name: string, kind: string) => {
    const key = `${kind}:${name.toLowerCase()}`;
    if (suggestionKeys.has(key)) return;
    suggestionKeys.add(key);
    if (result.suggestions.length < 16) {
      result.suggestions.push({ name, kind });
    }
  };

  // Nominatim asks for gentle use — short gap, hard stop at 10s so the UI never hangs.
  const run = async () => {
    for (const item of PLACE_SEARCHES) {
      if (localSignal.aborted) return;
      try {
        const hit = await searchOne(item.query(placeName), lat, lon, localSignal);
        if (hit) {
          result[item.field] = hit.name;
          if (item.kind !== "Road") addSuggestion(hit.name, item.kind);
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
      try {
        await sleep(150, localSignal);
      } catch {
        return;
      }
    }

    for (const item of EXTRA_SEARCHES) {
      if (localSignal.aborted) return;
      if (result.suggestions.length >= 12) break;
      try {
        const hit = await searchOne(item.query(placeName), lat, lon, localSignal);
        if (hit) addSuggestion(hit.name, item.kind);
        if (hit && !result.shopName && item.kind === "Shop") {
          result.shopName = hit.name;
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
      try {
        await sleep(150, localSignal);
      } catch {
        return;
      }
    }
  };

  try {
    await withDeadline(run(), 10000, undefined, signal);
  } finally {
    local.abort();
    signal?.removeEventListener("abort", onParentAbort);
  }
  return result;
}

/** Replace map landmark fields with fresh results (used when town changes). */
export function applyLandmarks(
  current: {
    highStreet: string;
    chemistName: string;
    surgeryName: string;
    hospitalName: string;
    parkName: string;
    churchName: string;
    cafeName: string;
    shopName: string;
  },
  nearby: NearbyLandmarks
): typeof current {
  return {
    highStreet: nearby.highStreet,
    chemistName: nearby.chemistName,
    surgeryName: nearby.surgeryName,
    hospitalName: nearby.hospitalName,
    parkName: nearby.parkName,
    churchName: nearby.churchName,
    cafeName: nearby.cafeName,
    shopName: nearby.shopName,
  };
}

/** @deprecated Prefer applyLandmarks when switching towns. */
export function mergeLandmarksPreferExisting(
  current: {
    highStreet: string;
    chemistName: string;
    surgeryName: string;
    hospitalName: string;
    parkName: string;
    churchName: string;
    cafeName: string;
    shopName: string;
  },
  nearby: NearbyLandmarks,
  overwriteEmptyOnly = true
): typeof current {
  if (!overwriteEmptyOnly) return applyLandmarks(current, nearby);

  const pick = (existing: string, incoming: string) => {
    if (existing.trim()) return existing;
    return incoming.trim() || existing;
  };

  return {
    highStreet: pick(current.highStreet, nearby.highStreet),
    chemistName: pick(current.chemistName, nearby.chemistName),
    surgeryName: pick(current.surgeryName, nearby.surgeryName),
    hospitalName: pick(current.hospitalName, nearby.hospitalName),
    parkName: pick(current.parkName, nearby.parkName),
    churchName: pick(current.churchName, nearby.churchName),
    cafeName: pick(current.cafeName, nearby.cafeName),
    shopName: pick(current.shopName, nearby.shopName),
  };
}
