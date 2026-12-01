import prisma from "@/lib/prisma";

export const RADAR_LIMITS = {
  dailySearches: Number(process.env.RADAR_DAILY_SEARCHES ?? 20),
  dailyExhaustive: Number(process.env.RADAR_DAILY_EXHAUSTIVE ?? 3),
  dailySiteScans: Number(process.env.RADAR_DAILY_SITE_SCANS ?? 200),
  dailyPlaceLookups: Number(process.env.RADAR_DAILY_PLACE_LOOKUPS ?? 200),
  maxResults: Number(process.env.RADAR_MAX_RESULTS ?? 60),
};

/** Colombia no tiene horario de verano: UTC-5 fijo. */
const BOGOTA_OFFSET_MS = 5 * 60 * 60 * 1000;

export interface UsageInfo {
  used: number;
  exhaustiveUsed: number;
  siteScansUsed: number;
  limits: typeof RADAR_LIMITS;
  resetsAt: string;
  timezone: "America/Bogota";
}

/** Día actual en hora de Colombia (00:00 a 24:00). */
export function bogotaDayRange(now = new Date()): { start: Date; end: Date; resetsAt: Date } {
  const shifted = new Date(now.getTime() - BOGOTA_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  const start = new Date(Date.UTC(year, month, day, 5, 0, 0, 0));
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end, resetsAt: end };
}

export async function getUsage(email: string): Promise<UsageInfo> {
  const { start, end, resetsAt } = bogotaDayRange();
  const where = { userEmail: email, createdAt: { gte: start, lt: end } };

  const [used, exhaustiveUsed, siteScansUsed] = await Promise.all([
    prisma.radarSearchLog.count({ where }),
    prisma.radarSearchLog.count({ where: { ...where, mode: "exhaustive" } }),
    prisma.radarSiteScan.count({
      where: { userEmail: email, createdAt: { gte: start, lt: end } },
    }),
  ]);

  return {
    used,
    exhaustiveUsed,
    siteScansUsed,
    limits: RADAR_LIMITS,
    resetsAt: resetsAt.toISOString(),
    timezone: "America/Bogota",
  };
}

export class RadarQuotaError extends Error {
  status = 429;
  code = "RADAR_QUOTA";
  usage: UsageInfo;
  constructor(message: string, usage: UsageInfo) {
    super(message);
    this.name = "RadarQuotaError";
    this.usage = usage;
  }
}

export async function assertQuota(email: string, mode: "fast" | "exhaustive"): Promise<UsageInfo> {
  const usage = await getUsage(email);

  if (usage.used >= usage.limits.dailySearches) {
    throw new RadarQuotaError(
      `Límite diario de ${usage.limits.dailySearches} búsquedas alcanzado. Se reinicia a las 00:00 (hora Colombia).`,
      usage
    );
  }

  if (mode === "exhaustive" && usage.exhaustiveUsed >= usage.limits.dailyExhaustive) {
    throw new RadarQuotaError(
      `Límite diario de ${usage.limits.dailyExhaustive} búsquedas exhaustivas alcanzado. Se reinicia a las 00:00 (hora Colombia).`,
      usage
    );
  }

  return usage;
}

export async function assertSiteScanQuota(email: string, count: number): Promise<UsageInfo> {
  const usage = await getUsage(email);
  const remaining = Math.max(0, usage.limits.dailySiteScans - usage.siteScansUsed);

  if (count > remaining) {
    throw new RadarQuotaError(
      remaining === 0
        ? `Límite diario de ${usage.limits.dailySiteScans} webs analizadas alcanzado. Se reinicia a las 00:00 (hora Colombia).`
        : `Solo quedan ${remaining} análisis de web hoy. Reduce la selección a ${remaining} o espera al reinicio (00:00, hora Colombia).`,
      usage
    );
  }

  return usage;
}

export async function recordSearch(input: {
  email: string;
  zoneKey: string;
  niche: string;
  mode: string;
  provider: string;
  resultCount: number;
  newCount: number;
  cached: boolean;
}): Promise<void> {
  await prisma.radarSearchLog.create({
    data: {
      userEmail: input.email,
      zoneKey: input.zoneKey.slice(0, 120),
      niche: input.niche.slice(0, 80),
      mode: input.mode,
      provider: input.provider,
      resultCount: input.resultCount,
      newCount: input.newCount,
      cached: input.cached,
    },
  });
}

/** Clave del día en curso en hora Colombia: "2026-12-01". */
export function bogotaDayKey(now = new Date()): string {
  const shifted = new Date(now.getTime() - BOGOTA_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

export interface PlacesUsageInfo {
  used: number;
  limit: number;
  day: string;
}

export async function getPlacesUsage(now = new Date()): Promise<PlacesUsageInfo> {
  const day = bogotaDayKey(now);
  const row = await prisma.radarUsageDay.findUnique({ where: { day } });
  return { used: row?.placesCalls ?? 0, limit: RADAR_LIMITS.dailyPlaceLookups, day };
}

export class RadarPlacesQuotaError extends Error {
  status = 429;
  code = "RADAR_PLACES_QUOTA";
  usage: PlacesUsageInfo;
  constructor(message: string, usage: PlacesUsageInfo) {
    super(message);
    this.name = "RadarPlacesQuotaError";
    this.usage = usage;
  }
}

/** Tope global diario de llamadas a Google Places (protege la factura). */
export async function assertPlacesQuota(count: number, now = new Date()): Promise<PlacesUsageInfo> {
  const usage = await getPlacesUsage(now);
  if (usage.used + count > usage.limit) {
    throw new RadarPlacesQuotaError(
      `Tope diario de ${usage.limit} consultas a Google alcanzado (${usage.day}). Se reinicia a las 00:00, hora Colombia.`,
      usage
    );
  }
  return usage;
}

/** Suma las llamadas hechas y devuelve el acumulado del día. */
export async function recordPlacesCalls(calls: number, now = new Date()): Promise<PlacesUsageInfo> {
  if (calls <= 0) return getPlacesUsage(now);

  const day = bogotaDayKey(now);
  const month = day.slice(0, 7);
  const row = await prisma.radarUsageDay.upsert({
    where: { day },
    create: { day, placesCalls: calls },
    update: { placesCalls: { increment: calls } },
  });

  await prisma.radarUsage
    .upsert({
      where: { month },
      create: { month, placesCalls: calls },
      update: { placesCalls: { increment: calls } },
    })
    .catch(() => undefined);

  return { used: row.placesCalls, limit: RADAR_LIMITS.dailyPlaceLookups, day };
}
