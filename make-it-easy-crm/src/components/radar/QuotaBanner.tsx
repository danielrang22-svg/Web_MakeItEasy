"use client";

import { useEffect, useState } from "react";
import { AlarmClock, Gauge } from "lucide-react";

export interface QuotaUsage {
  used: number;
  exhaustiveUsed: number;
  siteScansUsed: number;
  limits: {
    dailySearches: number;
    dailyExhaustive: number;
    dailySiteScans: number;
    dailyPlaceLookups?: number;
    maxResults: number;
  };
  resetsAt: string;
}

export interface PlacesUsage {
  used: number;
  limit: number;
  remaining: number;
}

function remainingLabel(target: string, now: number): string {
  const ms = new Date(target).getTime() - now;
  if (!Number.isFinite(ms) || ms <= 0) return "menos de 1 min";
  const totalMinutes = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours} h ${minutes} min`;
  return `${minutes} min`;
}

export default function QuotaBanner({
  usage,
  places,
}: {
  usage: QuotaUsage | null;
  places: PlacesUsage | null;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  if (!usage) return null;

  const searchesLeft = Math.max(0, usage.limits.dailySearches - usage.used);
  const scansLeft = Math.max(0, usage.limits.dailySiteScans - usage.siteScansUsed);
  const placesLimit = places?.limit ?? usage.limits.dailyPlaceLookups ?? 200;
  const placesLeft = places ? Math.max(0, places.limit - places.used) : null;

  const exhausted = searchesLeft === 0 || scansLeft === 0 || placesLeft === 0;
  const wait = remainingLabel(usage.resetsAt, now);

  return (
    <div
      className={`mt-4 rounded-xl px-3 py-2 text-[11px] ring-1 ${
        exhausted
          ? "bg-red-500/10 ring-red-500/30 text-red-200"
          : "bg-muted/60 ring-border text-muted-foreground"
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-1 font-semibold">
          <Gauge size={12} /> Cuotas de hoy
        </span>
        <span>
          Búsquedas <strong className={searchesLeft === 0 ? "text-red-300" : ""}>{searchesLeft}</strong>/
          {usage.limits.dailySearches}
        </span>
        <span>
          Webs <strong className={scansLeft === 0 ? "text-red-300" : ""}>{scansLeft}</strong>/
          {usage.limits.dailySiteScans}
        </span>
        <span>
          Google{" "}
          <strong className={placesLeft === 0 ? "text-red-300" : ""}>
            {placesLeft === null ? "—" : placesLeft}
          </strong>
          /{placesLimit}
        </span>
        <span className="flex items-center gap-1 ml-auto">
          <AlarmClock size={12} /> Se reinicia en {wait}
        </span>
      </div>
      {exhausted && (
        <p className="mt-1 font-semibold">
          Límite diario alcanzado. Podrás volver a buscar en {wait} (00:00, hora Colombia).
        </p>
      )}
    </div>
  );
}
