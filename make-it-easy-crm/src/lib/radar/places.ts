/**
 * Google Places API (New) — enriquecimiento de teléfonos para el Radar.
 *
 * Estrategia de costo:
 * 1. Text Search con FieldMask `places.id` (SKU IDs-only, sin costo).
 * 2. Place Details Enterprise solo para los primeros candidatos (~US$0,02 c/u,
 *    1.000 gratis al mes).
 *
 * El match exige cercanía (≤ 50 m) y nombre parecido (≥ 0,6; ≥ 0,8 si está a
 * más de 25 m) para no pegar el teléfono de otro negocio.
 */

import { normalizePhoneCO } from "@/lib/radar/phone";

export const PLACES_MATCH = {
  maxCandidates: 3,
  maxDistanceM: 50,
  /** Nombre mínimo si la distancia es grande; con ≤ 25 m basta 0,6. */
  minNameScore: 0.6,
  strictNameScore: 0.8,
  strictDistanceM: 25,
  ambiguityMargin: 0.05,
  searchRadiusM: 500,
  timeoutMs: 9000,
} as const;

export type GoogleMatchStatus = "matched" | "ambiguous" | "none" | "error";

export interface GooglePlace {
  placeId: string;
  name: string;
  address: string;
  phone: string;
  website: string;
  rating: number | null;
  reviews: number;
  lat: number | null;
  lng: number | null;
}

export interface MatchInput {
  name: string;
  lat: number | null;
  lng: number | null;
}

export interface MatchResult {
  status: Exclude<GoogleMatchStatus, "error">;
  place: GooglePlace | null;
  distanceM: number | null;
  nameScore: number;
}

export interface EnrichOutcome {
  status: GoogleMatchStatus;
  place: GooglePlace | null;
  requests: number;
  distanceM: number | null;
  nameScore: number;
  error?: string;
}

export function haversineMeters(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const earthRadius = 6371000;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(h))));
}

const STOP_WORDS = new Set([
  "de",
  "del",
  "la",
  "las",
  "el",
  "los",
  "y",
  "e",
  "en",
  "sas",
  "ltda",
  "sa",
  "cia",
  "sucursal",
  "sede",
  "principal",
]);

export function nameTokens(name: string): string[] {
  return (name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

/** Similitud 0–1 entre dos nombres (Jaccard de tokens + contención). */
export function nameSimilarity(a: string, b: string): number {
  const left = new Set(nameTokens(a));
  const right = new Set(nameTokens(b));
  if (left.size === 0 || right.size === 0) return 0;

  let shared = 0;
  for (const token of left) {
    if ([...right].some((other) => tokensMatch(token, other))) shared += 1;
  }

  const union = left.size + right.size - shared;
  const jaccard = union === 0 ? 0 : shared / union;
  const containment = shared / Math.min(left.size, right.size);

  return Math.round((0.55 * jaccard + 0.45 * containment) * 100) / 100;
}

/** "dentales" y "dental" cuentan como el mismo token. */
function tokensMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4) return false;
  return a.startsWith(b) || b.startsWith(a);
}

interface Candidate {
  place: GooglePlace;
  nameScore: number;
  distanceM: number | null;
}

function distanceBetween(input: MatchInput, place: GooglePlace): number | null {
  if (input.lat == null || input.lng == null) return null;
  if (place.lat == null || place.lng == null) return null;
  return haversineMeters(input.lat, input.lng, place.lat, place.lng);
}

function isAcceptable(candidate: Candidate): boolean {
  if (candidate.nameScore < PLACES_MATCH.minNameScore) return false;
  if (candidate.distanceM == null) {
    return candidate.nameScore >= PLACES_MATCH.strictNameScore;
  }
  if (candidate.distanceM > PLACES_MATCH.maxDistanceM) return false;
  if (candidate.distanceM > PLACES_MATCH.strictDistanceM) {
    return candidate.nameScore >= PLACES_MATCH.strictNameScore;
  }
  return true;
}

/**
 * Elige el candidato correcto o marca `ambiguous` cuando dos negocios
 * cumplen los criterios con evidencia parecida.
 */
export function pickBestMatch(input: MatchInput, places: GooglePlace[]): MatchResult {
  const candidates: Candidate[] = places
    .map((place) => ({
      place,
      nameScore: nameSimilarity(input.name, place.name),
      distanceM: distanceBetween(input, place),
    }))
    .filter(isAcceptable)
    .sort((a, b) => {
      if (b.nameScore !== a.nameScore) return b.nameScore - a.nameScore;
      return (a.distanceM ?? 0) - (b.distanceM ?? 0);
    });

  if (candidates.length === 0) {
    return { status: "none", place: null, distanceM: null, nameScore: 0 };
  }

  const [best, second] = candidates;
  const closeSecond =
    second &&
    second.nameScore - best.nameScore < PLACES_MATCH.ambiguityMargin &&
    Math.abs((best.distanceM ?? 0) - (second.distanceM ?? 0)) < 25;

  if (closeSecond) {
    return {
      status: "ambiguous",
      place: null,
      distanceM: best.distanceM,
      nameScore: best.nameScore,
    };
  }

  return {
    status: "matched",
    place: best.place,
    distanceM: best.distanceM,
    nameScore: best.nameScore,
  };
}

const ENDPOINT = "https://places.googleapis.com/v1";

interface RawPlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  rating?: number;
  userRatingCount?: number;
  location?: { latitude?: number; longitude?: number };
}

function apiKey(): string {
  return (process.env.GOOGLE_PLACES_API_KEY || "").trim();
}

export function placesConfigured(): boolean {
  return apiKey().length > 0;
}

async function callPlaces(
  path: string,
  init: { method: "GET" | "POST"; fieldMask: string; body?: unknown },
  key: string
): Promise<unknown> {
  const response = await fetch(`${ENDPOINT}${path}`, {
    method: init.method,
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": init.fieldMask,
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(PLACES_MATCH.timeoutMs),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Places ${response.status}: ${detail.slice(0, 180)}`);
  }

  return response.json();
}

function toPlace(raw: RawPlace): GooglePlace | null {
  const placeId = (raw.id || "").trim();
  if (!placeId) return null;

  const phone = normalizePhoneCO(raw.nationalPhoneNumber || raw.internationalPhoneNumber || "");

  return {
    placeId,
    name: (raw.displayName?.text || "").trim(),
    address: (raw.formattedAddress || "").trim(),
    phone,
    website: (raw.websiteUri || "").trim(),
    rating: typeof raw.rating === "number" ? raw.rating : null,
    reviews: Number.isFinite(raw.userRatingCount) ? Number(raw.userRatingCount) : 0,
    lat: typeof raw.location?.latitude === "number" ? raw.location.latitude : null,
    lng: typeof raw.location?.longitude === "number" ? raw.location.longitude : null,
  };
}

async function searchPlaceIds(input: MatchInput, address: string, key: string): Promise<string[]> {
  const queries = [input.name, [input.name, address].filter(Boolean).join(" ")]
    .map((query) => query.trim().slice(0, 240))
    .filter((query, index, list) => query.length > 0 && list.indexOf(query) === index);

  const ids: string[] = [];
  let lastError: unknown = null;
  for (const textQuery of queries) {
    if (ids.length >= PLACES_MATCH.maxCandidates) break;

    const body: Record<string, unknown> = {
      textQuery,
      languageCode: "es",
      maxResultCount: 5,
    };

    if (input.lat != null && input.lng != null) {
      body.locationBias = {
        circle: {
          center: { latitude: input.lat, longitude: input.lng },
          radius: PLACES_MATCH.searchRadiusM,
        },
      };
    }

    try {
      const json = (await callPlaces(
        "/places:searchText",
        { method: "POST", fieldMask: "places.id", body },
        key
      )) as { places?: Array<{ id?: string }> };

      for (const place of json.places ?? []) {
        const id = (place.id || "").trim();
        if (id && !ids.includes(id)) ids.push(id);
      }
    } catch (error) {
      lastError = error;
    }
  }

  if (ids.length === 0 && lastError) throw lastError;
  return ids.slice(0, PLACES_MATCH.maxCandidates);
}

const DETAIL_FIELDS = [
  "id",
  "displayName",
  "formattedAddress",
  "nationalPhoneNumber",
  "internationalPhoneNumber",
  "websiteUri",
  "rating",
  "userRatingCount",
  "location",
  "businessStatus",
].join(",");

async function fetchPlace(placeId: string, key: string): Promise<GooglePlace | null> {
  const json = (await callPlaces(
    `/places/${encodeURIComponent(placeId)}?languageCode=es`,
    { method: "GET", fieldMask: DETAIL_FIELDS },
    key
  )) as RawPlace;

  return toPlace(json);
}

/**
 * Busca el teléfono de un negocio en Google Places.
 * Devuelve cuántas llamadas se hicieron para poder descontarlas de la cuota.
 */
export async function enrichWithGoogle(
  input: MatchInput & { address?: string }
): Promise<EnrichOutcome> {
  const key = apiKey();
  if (!key) {
    return {
      status: "error",
      place: null,
      requests: 0,
      distanceM: null,
      nameScore: 0,
      error: "GOOGLE_PLACES_API_KEY no configurada",
    };
  }

  let requests = 0;
  try {
    requests += 1;
    const ids = await searchPlaceIds(input, input.address || "", key);
    if (ids.length === 0) {
      return { status: "none", place: null, requests, distanceM: null, nameScore: 0 };
    }

    requests += ids.length;
    const settled = await Promise.allSettled(ids.map((id) => fetchPlace(id, key)));
    const places = settled
      .filter((item): item is PromiseFulfilledResult<GooglePlace | null> => item.status === "fulfilled")
      .map((item) => item.value)
      .filter((place): place is GooglePlace => place !== null);

    if (places.length === 0) {
      const firstError = settled.find((item) => item.status === "rejected");
      return {
        status: "error",
        place: null,
        requests,
        distanceM: null,
        nameScore: 0,
        error:
          firstError && firstError.status === "rejected"
            ? String(firstError.reason).slice(0, 180)
            : "Sin detalles de Google",
      };
    }

    const match = pickBestMatch(input, places);
    return {
      status: match.status,
      place: match.place,
      requests,
      distanceM: match.distanceM,
      nameScore: match.nameScore,
    };
  } catch (error) {
    return {
      status: "error",
      place: null,
      requests,
      distanceM: null,
      nameScore: 0,
      error: error instanceof Error ? error.message.slice(0, 180) : "Error consultando Google",
    };
  }
}
