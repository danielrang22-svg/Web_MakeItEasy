/**
 * Lista de prospección del Radar: mismas columnas que la hoja de trabajo.
 * Todo se deriva de datos ya guardados: no llama a ninguna API y no consume cuota.
 */

import type { RadarBusiness, RadarLead } from "@/lib/radar/types";
import { RADAR_LEAD_STATUSES } from "@/lib/radar/statuses";

export const PROSPECT_HEADERS = [
  "Lead ID",
  "Clinic",
  "Stage",
  "Owner",
  "Public WhatsApp",
  "Next action",
  "Next due",
  "Last contact",
  "Linear issue",
  "Specialty",
  "Area",
  "Coverage signal",
  "Discovery prompt",
  "Official booking source",
  "Contact checked",
  "Batch",
] as const;

export interface ProspectItem {
  business: RadarBusiness;
  lead?: RadarLead | null;
  zone?: string;
}

const SPECIALTIES: Array<[RegExp, string]> = [
  [/odont|dental|dentist|oral/i, "Clínica dental"],
  [/fisio|physio|rehabilit/i, "Fisioterapia ambulatoria"],
  [/oftalm|ocular|optic|óptic/i, "Oftalmología"],
  [/dermatolog/i, "Dermatología"],
  [/estetic|beauty|spa|uñas|manicur/i, "Estética ambulatoria"],
  [/veterinar/i, "Veterinaria"],
  [/psicolog|terapia/i, "Psicología"],
  [/ginecolog|obstetric/i, "Ginecología"],
  [/pediatr/i, "Pediatría"],
  [/cardiolog/i, "Cardiología"],
  [/laboratorio|clinica|clínica|ips/i, "Clínica ambulatoria"],
  [/gimnasio|fitness|crossfit/i, "Gimnasio"],
  [/restaurant|comida|cafeter/i, "Restaurante"],
  [/peluquer|barber/i, "Peluquería"],
  [/inmobiliar/i, "Inmobiliaria"],
  [/taller|mecanic/i, "Taller mecánico"],
  [/academia|colegio|escuela/i, "Academia"],
  [/optica|óptica/i, "Óptica"],
];

const DISCOVERY_PROMPTS: Record<string, string> = {
  "Clínica dental":
    "¿Qué pasa con las solicitudes de cita por WhatsApp después del cierre y los domingos?",
  "Fisioterapia ambulatoria":
    "¿Cómo se gestionan las solicitudes de cita que llegan fuera del horario de atención?",
  Oftalmología:
    "¿Qué horario cubre el equipo de agenda y qué pasa con los mensajes fuera de ese horario?",
  Dermatología:
    "¿Quién responde las solicitudes de valoración fuera de horario y cómo se confirma la cita?",
  "Estética ambulatoria":
    "¿Cómo convierten un mensaje de WhatsApp en una cita confirmada?",
};

export function inferSpecialty(business: RadarBusiness): string {
  const haystack = [
    business.name,
    business.category,
    ...Object.values(business.tags ?? {}),
  ]
    .filter(Boolean)
    .join(" ");
  for (const [pattern, label] of SPECIALTIES) {
    if (pattern.test(haystack)) return label;
  }
  return business.category || "Sin clasificar";
}

/** "Calle 46, 13-16 · 110231 Bogotá" → "Bogotá" */
export function inferArea(address: string, zone?: string): string {
  const text = (address || "").trim();
  if (text) {
    const parts = text
      .split("·")
      .map((part) => part.trim())
      .filter(Boolean);
    const last = parts[parts.length - 1] ?? text;
    const cleaned = last
      .replace(/^\d{4,6}\s*/, "")
      .replace(/\s*\d{4,6}$/, "")
      .trim();
    if (cleaned) return cleaned;
  }
  return (zone || "").trim();
}

export function inferCoverage(business: RadarBusiness, verified?: string): string {
  if (verified === "humano") return "Verificado: una persona responde el WhatsApp.";
  if (verified === "bot") return "Verificado: responde un bot/automatización.";
  if (verified === "desconocido") return "Verificado: sin respuesta al mensaje de prueba.";

  switch (business.whatsappKind) {
    case "manual":
      return "El negocio atiende WhatsApp de forma manual; horario sin verificar.";
    case "widget":
      return "Widget de WhatsApp en la web; horario sin verificar.";
    case "automation":
      return "Automatización de WhatsApp detectada; verificar cobertura fuera de horario.";
    case "none":
      return "Sin WhatsApp detectado; cobertura sin verificar.";
    default:
      return "Cobertura sin verificar.";
  }
}

export function inferDiscoveryPrompt(business: RadarBusiness): string {
  const specialty = inferSpecialty(business);
  const base =
    DISCOVERY_PROMPTS[specialty] ??
    (specialty === "Sin clasificar"
      ? "¿Quién responde los mensajes de nuevos clientes fuera del horario de atención?"
      : `¿Qué pasa con las solicitudes de ${specialty.toLowerCase()} fuera del horario de atención y los fines de semana?`);
  if (business.whatsappKind === "automation") {
    return `${base} Además, ¿cómo se cambia o cancela una cita ya agendada?`;
  }
  return base;
}

export function inferBookingSource(business: RadarBusiness): string {
  const booking = business.siteSignals?.find((signal) => signal.id === "conv_booking")?.status === "pass";
  if (business.websiteKind === "own" && business.website) {
    return booking ? "Página oficial (reserva online)" : "Página oficial del negocio";
  }
  if (business.websiteKind === "social") return "Red social";
  if (business.websiteKind === "directory") return "Ficha en directorio";
  return "Sin fuente oficial detectada";
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function stageLabel(lead: RadarLead | null | undefined): string {
  if (!lead) return "";
  return RADAR_LEAD_STATUSES.find((status) => status.value === lead.status)?.label ?? lead.status;
}

function contactChecked(business: RadarBusiness, verified?: string): string {
  if (!verified) return "";
  const label =
    verified === "humano" ? "Humano" : verified === "bot" ? "Bot" : "Sin respuesta";
  const date = formatDate(business.whatsappCheckedAt);
  return date ? `${label} · ${date}` : label;
}

export function buildProspectRows(items: ProspectItem[]): string[][] {
  return items.map((item, index) => {
    const { business, lead, zone } = item;
    const verified = lead?.whatsappVerified;
    return [
      lead?.code || "",
      business.name,
      stageLabel(lead),
      lead?.ownerName || "",
      business.whatsappNumber || business.phone || "",
      lead?.nextAction || "",
      formatDate(lead?.nextActionAt),
      formatDate(lead?.lastContactAt),
      lead?.linearIssue || "",
      inferSpecialty(business),
      inferArea(business.address, zone),
      inferCoverage(business, verified),
      inferDiscoveryPrompt(business),
      inferBookingSource(business),
      contactChecked(business, verified),
      `Lote ${Math.floor(index / 10) + 1}`,
    ];
  });
}

export function toCsv(headers: readonly string[], rows: string[][]): string {
  const all = [headers as string[], ...rows];
  return all
    .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(";"))
    .join("\r\n");
}

export function downloadCsv(filename: string, headers: readonly string[], rows: string[][]): void {
  const blob = new Blob(["\uFEFF" + toCsv(headers, rows)], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function downloadXlsx(
  filename: string,
  headers: readonly string[],
  rows: string[][]
): Promise<void> {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.aoa_to_sheet([headers as string[], ...rows]);
  sheet["!cols"] = headers.map((header) => ({
    wch: Math.min(40, Math.max(12, header.length + 4)),
  }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Prospección");
  XLSX.writeFile(book, filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
}

export function prospectFilename(seed: string, extension: "csv" | "xlsx"): string {
  const safe = (seed || "radar")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .toLowerCase();
  return `lista-prospeccion-${safe || "radar"}-${new Date().toISOString().slice(0, 10)}.${extension}`;
}
