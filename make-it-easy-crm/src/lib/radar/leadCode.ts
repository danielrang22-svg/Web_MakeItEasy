/**
 * Códigos estables de la lista de prospección (BOG-01, MED-02…).
 * Se asignan al crear el lead y no cambian entre exportaciones.
 */

import prisma from "@/lib/prisma";

const CITY_PREFIXES: Array<[string, string]> = [
  ["bogota", "BOG"],
  ["medellin", "MED"],
  ["cali", "CAL"],
  ["barranquilla", "BAQ"],
  ["cartagena", "CTG"],
  ["bucaramanga", "BUC"],
  ["pereira", "PEI"],
  ["manizales", "MZL"],
  ["santa marta", "SMR"],
  ["cucuta", "CUC"],
  ["ibague", "IBE"],
  ["villavicencio", "VIL"],
  ["neiva", "NVA"],
  ["armenia", "ARM"],
  ["sincelejo", "SIN"],
  ["monteria", "MTR"],
  ["pasto", "PSO"],
  ["tunja", "TUN"],
  ["chia", "CHI"],
  ["soacha", "SOA"],
  ["zipaquira", "ZIP"],
  ["palmira", "PAL"],
  ["buenaventura", "BUE"],
];

const DEFAULT_PREFIX = "LEAD";

function normalize(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Prefijo de ciudad a partir de la dirección del negocio. */
export function cityPrefix(address: string): string {
  const text = normalize(address);
  for (const [city, prefix] of CITY_PREFIXES) {
    if (text.includes(city)) return prefix;
  }
  return DEFAULT_PREFIX;
}

export function formatLeadCode(prefix: string, sequence: number): string {
  return `${prefix}-${String(sequence).padStart(2, "0")}`;
}

/** Devuelve el siguiente número libre por prefijo a partir de los códigos ya usados. */
export function nextSequence(codes: string[], prefix: string): number {
  let max = 0;
  for (const code of codes) {
    const match = code.match(new RegExp(`^${prefix}-(\\d+)$`));
    if (match) max = Math.max(max, Number(match[1]));
  }
  return max + 1;
}

async function usedCodes(ownerEmail: string): Promise<string[]> {
  const rows = await prisma.radarLead.findMany({
    where: { ownerEmail, code: { not: "" } },
    select: { code: true },
  });
  return rows.map((row) => row.code);
}

/** Asigna códigos a los leads que aún no tienen (backfill perezoso). */
export async function ensureLeadCodes(ownerEmail: string): Promise<void> {
  const pending = await prisma.radarLead.findMany({
    where: { ownerEmail, code: "" },
    orderBy: { fechaCreacion: "asc" },
    select: { businessId: true, business: true },
  });
  if (pending.length === 0) return;

  const codes = await usedCodes(ownerEmail);
  for (const row of pending) {
    let address = "";
    try {
      const parsed = JSON.parse(row.business) as { address?: string };
      address = typeof parsed.address === "string" ? parsed.address : "";
    } catch {
      address = "";
    }
    const prefix = cityPrefix(address);
    const code = formatLeadCode(prefix, nextSequence(codes, prefix));
    codes.push(code);
    await prisma.radarLead.update({
      where: { ownerEmail_businessId: { ownerEmail, businessId: row.businessId } },
      data: { code },
    });
  }
}

/** Calcula el código que le toca a cada negocio nuevo (sin escribir en la base). */
export async function planLeadCodes(
  ownerEmail: string,
  items: Array<{ businessId: string; address: string }>
): Promise<Map<string, string>> {
  const codes = await usedCodes(ownerEmail);
  const plan = new Map<string, string>();
  for (const item of items) {
    const prefix = cityPrefix(item.address);
    const code = formatLeadCode(prefix, nextSequence(codes, prefix));
    codes.push(code);
    plan.set(item.businessId, code);
  }
  return plan;
}
