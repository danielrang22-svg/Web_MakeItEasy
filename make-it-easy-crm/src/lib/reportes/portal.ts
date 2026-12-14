import { sanitize } from "@/lib/validate";

export const CLIENT_VISIBLE_ORIGINS = ["CLIENTE", "COMERCIAL"] as const;
export const ALLOWED_REPORT_TYPES = ["bug", "ajuste"] as const;

export type ReportType = (typeof ALLOWED_REPORT_TYPES)[number];
export type ReportOrigin = "INTERNO" | "COMERCIAL" | "CLIENTE";

export interface ClientStatusMeta {
  label: string;
  tone: "pending" | "progress" | "review" | "done";
}

export interface ValidatedReporteInput {
  titulo: string;
  descripcion: string | null;
  tipo: ReportType;
  prioridad: number;
  urlReferencia: string | null;
  fechaLimite: Date | null;
  reportadoPorNombre: string;
  reportadoPorEmail: string | null;
  evidencias: string[];
}

export interface ValidatedComentarioInput {
  cuerpo: string;
  autorNombre: string;
  autorEmail: string;
}

const RATE_LIMIT_MAP = new Map<string, number[]>();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SAFE_EVIDENCE_URL_REGEX = /^\/api\/uploads\/reportes\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif|pdf)$/;

/** Maps internal CRM task states to client-friendly status labels and tones. */
export function mapEstadoCliente(estado: string): ClientStatusMeta {
  switch (estado) {
    case "EN_PROGRESO":
      return { label: "En proceso", tone: "progress" };
    case "REVISION":
    case "QA":
      return { label: "En revisión", tone: "review" };
    case "COMPLETADO":
      return { label: "Resuelto", tone: "done" };
    case "BACKLOG":
    case "PENDIENTE":
    default:
      return { label: "Recibido", tone: "pending" };
  }
}

/** Safely parses evidences JSON stored on a task. */
export function parseEvidencias(evidenciasJson: string | null | undefined): string[] {
  if (!evidenciasJson) return [];
  try {
    const parsed = JSON.parse(evidenciasJson);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && SAFE_EVIDENCE_URL_REGEX.test(item));
  } catch {
    return [];
  }
}

/** Validates and sanitizes a bug/adjustment report payload. */
export function validateReportePayload(
  body: Record<string, unknown>,
  options: { requireReporterName: boolean }
): { ok: true; data: ValidatedReporteInput } | { ok: false; error: string } {
  const titulo = sanitize(body.titulo).trim().slice(0, 180);
  if (titulo.length < 3) {
    return { ok: false, error: "El título debe tener al menos 3 caracteres." };
  }

  const rawTipo = typeof body.tipo === "string" ? body.tipo.trim().toLowerCase() : "bug";
  if (!ALLOWED_REPORT_TYPES.includes(rawTipo as ReportType)) {
    return { ok: false, error: "Tipo de reporte inválido. Usa 'bug' o 'ajuste'." };
  }
  const tipo = rawTipo as ReportType;

  const descripcionRaw = sanitize(body.descripcion).trim();
  const descripcion = descripcionRaw ? descripcionRaw : null;

  const rawPrioridad = Number(body.prioridad ?? 2);
  const prioridad = Number.isInteger(rawPrioridad) && rawPrioridad >= 1 && rawPrioridad <= 4 ? rawPrioridad : 2;

  const urlRefRaw = sanitize(body.urlReferencia).trim().slice(0, 300);
  const urlReferencia = urlRefRaw ? urlRefRaw : null;

  let fechaLimite: Date | null = null;
  if (body.fechaLimite !== undefined && body.fechaLimite !== null && body.fechaLimite !== "") {
    const parsedDate = new Date(String(body.fechaLimite));
    if (Number.isNaN(parsedDate.getTime())) {
      return { ok: false, error: "La fecha requerida no es válida." };
    }
    fechaLimite = parsedDate;
  }

  const reportadoPorNombre = sanitize(body.reportadoPorNombre).trim().slice(0, 100);
  if (options.requireReporterName && reportadoPorNombre.length < 2) {
    return { ok: false, error: "Por favor indica tu nombre." };
  }

  const emailRaw = sanitize(body.reportadoPorEmail).trim().slice(0, 150);
  if (emailRaw && !EMAIL_REGEX.test(emailRaw)) {
    return { ok: false, error: "El correo electrónico no tiene un formato válido." };
  }

  const evidencias: string[] = [];
  if (Array.isArray(body.evidencias)) {
    for (const item of body.evidencias.slice(0, 6)) {
      if (typeof item === "string" && SAFE_EVIDENCE_URL_REGEX.test(item)) {
        evidencias.push(item);
      }
    }
  }

  return {
    ok: true,
    data: {
      titulo,
      descripcion,
      tipo,
      prioridad,
      urlReferencia,
      fechaLimite,
      reportadoPorNombre: reportadoPorNombre || "Equipo Comercial",
      reportadoPorEmail: emailRaw || null,
      evidencias,
    },
  };
}

/** Validates and sanitizes a public portal comment payload. */
export function validateComentarioPayload(
  body: Record<string, unknown>
): { ok: true; data: ValidatedComentarioInput } | { ok: false; error: string } {
  const cuerpo = sanitize(body.cuerpo).trim().slice(0, 2000);
  if (cuerpo.length < 1) {
    return { ok: false, error: "El comentario no puede estar vacío." };
  }

  const autorNombre = sanitize(body.autorNombre).trim().slice(0, 100);
  if (autorNombre.length < 2) {
    return { ok: false, error: "Indica tu nombre para comentar." };
  }

  const emailRaw = sanitize(body.autorEmail).trim().slice(0, 150);
  if (emailRaw && !EMAIL_REGEX.test(emailRaw)) {
    return { ok: false, error: "El correo electrónico no tiene un formato válido." };
  }

  return {
    ok: true,
    data: {
      cuerpo,
      autorNombre,
      autorEmail: emailRaw || "cliente@portal.local",
    },
  };
}

/** Sliding-window in-memory rate limiter for public portal endpoints. */
export function checkPortalRateLimit(
  key: string,
  maxRequests = 15,
  windowMs = 10 * 60 * 1000
): boolean {
  const now = Date.now();
  const timestamps = (RATE_LIMIT_MAP.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= maxRequests) {
    RATE_LIMIT_MAP.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  RATE_LIMIT_MAP.set(key, timestamps);
  return true;
}
