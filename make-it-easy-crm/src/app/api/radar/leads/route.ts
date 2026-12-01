import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyAuthRole } from "@/lib/auth";
import { sanitize } from "@/lib/validate";
import { isRadarLeadStatus } from "@/lib/radar/statuses";
import { ensureLeadCodes, planLeadCodes } from "@/lib/radar/leadCode";
import type {
  EmailStatus,
  RadarBusiness,
  RadarLead,
  SiteQuality,
  WhatsAppConfidence,
  WhatsAppKind,
} from "@/lib/radar/types";

interface RadarLeadRow {
  businessId: string;
  ownerEmail: string;
  ownerName: string;
  status: string;
  notes: string;
  nextActionAt: Date | null;
  whatsappVerified: string;
  whatsappNotes: string;
  code: string;
  nextAction: string;
  lastContactAt: Date | null;
  linearIssue: string;
  business: string;
  fechaCreacion: Date;
  fechaActualizacion: Date;
}

const MAX_BUSINESSES = 200;
const MAX_BUSINESS_BYTES = 60_000;
const MAX_NOTES = 2_000;

function parseBusiness(raw: string): RadarBusiness | null {
  try {
    const value = JSON.parse(raw) as RadarBusiness;
    if (!value || typeof value.id !== "string" || typeof value.name !== "string") return null;
    return value;
  } catch {
    return null;
  }
}

function serializeLead(row: RadarLeadRow): RadarLead | null {
  const business = parseBusiness(row.business);
  if (!business) return null;
  return {
    businessId: row.businessId,
    status: isRadarLeadStatus(row.status) ? row.status : "NUEVO",
    notes: row.notes,
    nextActionAt: row.nextActionAt ? row.nextActionAt.toISOString() : null,
    whatsappVerified: row.whatsappVerified as RadarLead["whatsappVerified"],
    whatsappNotes: row.whatsappNotes,
    ownerName: row.ownerName,
    code: row.code,
    nextAction: row.nextAction,
    lastContactAt: row.lastContactAt ? row.lastContactAt.toISOString() : null,
    linearIssue: row.linearIssue,
    createdAt: row.fechaCreacion.toISOString(),
    updatedAt: row.fechaActualizacion.toISOString(),
    business,
  };
}

interface BusinessScanRow {
  externalId: string;
  siteQuality: string;
  siteGrade: number;
  siteCheckedAt: Date | null;
  email: string;
  emailStatus: string;
  contactName: string;
  contactRole: string;
  enrichedAt: Date | null;
  whatsappKind: string;
  whatsappProvider: string;
  whatsappConfidence: string;
  whatsappEvidence: string;
  whatsappNumber: string;
  whatsappCheckedAt: Date | null;
}

function parseEvidence(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function mergeBusinessScan(business: RadarBusiness, row: BusinessScanRow | undefined): RadarBusiness {
  if (!row) return business;
  return {
    ...business,
    siteQuality: row.siteQuality as SiteQuality,
    siteGrade: row.siteGrade,
    siteCheckedAt: row.siteCheckedAt?.toISOString(),
    email: row.email || business.email,
    emailStatus: (row.emailStatus || business.emailStatus) as EmailStatus | undefined,
    contactName: row.contactName || business.contactName,
    contactRole: row.contactRole || business.contactRole,
    enrichedAt: row.enrichedAt?.toISOString(),
    whatsappKind: row.whatsappKind as WhatsAppKind,
    whatsappProvider: row.whatsappProvider || undefined,
    whatsappConfidence: (row.whatsappConfidence || undefined) as WhatsAppConfidence | undefined,
    whatsappEvidence: parseEvidence(row.whatsappEvidence),
    whatsappNumber: row.whatsappNumber || undefined,
    whatsappCheckedAt: row.whatsappCheckedAt?.toISOString(),
  };
}

async function attachScans(leads: RadarLead[]): Promise<RadarLead[]> {
  const ids = [...new Set(leads.map((lead) => lead.businessId))];
  if (ids.length === 0) return leads;
  const scans = await prisma.radarBusiness.findMany({
    where: { externalId: { in: ids } },
    select: {
      externalId: true,
      siteQuality: true,
      siteGrade: true,
      siteCheckedAt: true,
      email: true,
      emailStatus: true,
      contactName: true,
      contactRole: true,
      enrichedAt: true,
      whatsappKind: true,
      whatsappProvider: true,
      whatsappConfidence: true,
      whatsappEvidence: true,
      whatsappNumber: true,
      whatsappCheckedAt: true,
    },
  });
  const byId = new Map(scans.map((scan) => [scan.externalId, scan]));
  return leads.map((lead) => ({
    ...lead,
    business: mergeBusinessScan(lead.business, byId.get(lead.businessId)),
  }));
}

async function listLeads(ownerEmail: string): Promise<RadarLead[]> {
  await ensureLeadCodes(ownerEmail).catch(() => undefined);
  const rows = await prisma.radarLead.findMany({
    where: { ownerEmail },
    orderBy: { fechaActualizacion: "desc" },
  });
  const leads = rows.map(serializeLead).filter((lead): lead is RadarLead => lead !== null);
  return attachScans(leads);
}

export async function GET(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  try {
    const scope = request.nextUrl.searchParams.get("scope");
    if (scope === "all" && auth.role === "admin") {
      const rows = await prisma.radarLead.findMany({
        orderBy: { fechaActualizacion: "desc" },
      });
      const leads = await attachScans(
        rows.map(serializeLead).filter((lead): lead is RadarLead => lead !== null)
      );
      return NextResponse.json({ leads, scope: "all" });
    }
    return NextResponse.json({ leads: await listLeads(auth.email) });
  } catch (error) {
    console.error("GET /api/radar/leads", error);
    return NextResponse.json({ error: "No se pudieron cargar los leads" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const businesses = Array.isArray(body?.businesses) ? body.businesses : null;
    if (!businesses || businesses.length === 0) {
      return NextResponse.json({ error: "No hay negocios que guardar" }, { status: 400 });
    }
    if (businesses.length > MAX_BUSINESSES) {
      return NextResponse.json(
        { error: `Máximo ${MAX_BUSINESSES} negocios por petición` },
        { status: 400 }
      );
    }

    const prepared: Array<{ businessId: string; business: string }> = [];
    for (const item of businesses) {
      const business = item as Partial<RadarBusiness> | null;
      if (!business || typeof business.id !== "string" || typeof business.name !== "string") {
        return NextResponse.json({ error: "Negocio inválido" }, { status: 400 });
      }
      const serialized = JSON.stringify(business);
      if (Buffer.byteLength(serialized, "utf8") > MAX_BUSINESS_BYTES) {
        return NextResponse.json({ error: "El negocio es demasiado grande" }, { status: 400 });
      }
      prepared.push({ businessId: business.id, business: serialized });
    }

    const existing = await prisma.radarLead.findMany({
      where: { ownerEmail: auth.email, businessId: { in: prepared.map((item) => item.businessId) } },
      select: { businessId: true },
    });
    const existingSet = new Set(existing.map((row) => row.businessId));
    const codePlan = await planLeadCodes(
      auth.email,
      prepared
        .filter((item) => !existingSet.has(item.businessId))
        .map((item) => {
          let address = "";
          try {
            const parsed = JSON.parse(item.business) as { address?: string };
            address = typeof parsed.address === "string" ? parsed.address : "";
          } catch {
            address = "";
          }
          return { businessId: item.businessId, address };
        })
    );

    await prisma.$transaction(
      prepared.map((item) =>
        prisma.radarLead.upsert({
          where: {
            ownerEmail_businessId: {
              ownerEmail: auth.email,
              businessId: item.businessId,
            },
          },
          create: {
            businessId: item.businessId,
            ownerEmail: auth.email,
            ownerName: auth.nombre || "",
            code: codePlan.get(item.businessId) ?? "",
            business: item.business,
          },
          update: {
            ownerName: auth.nombre || "",
            business: item.business,
          },
        })
      )
    );

    return NextResponse.json({ leads: await listLeads(auth.email) });
  } catch (error) {
    console.error("POST /api/radar/leads", error);
    return NextResponse.json({ error: "No se pudieron guardar los leads" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const businessId = typeof body?.businessId === "string" ? body.businessId : "";
    if (!businessId) {
      return NextResponse.json({ error: "Falta el negocio" }, { status: 400 });
    }

    const data: {
      status?: string;
      notes?: string;
      nextActionAt?: Date | null;
      whatsappVerified?: string;
      whatsappNotes?: string;
      whatsappVerifiedAt?: Date | null;
      nextAction?: string;
      lastContactAt?: Date | null;
      linearIssue?: string;
    } = {};

    if (body?.status !== undefined) {
      if (!isRadarLeadStatus(body.status)) {
        return NextResponse.json({ error: "Estado no válido" }, { status: 400 });
      }
      data.status = body.status;
    }

    if (body?.notes !== undefined) {
      if (typeof body.notes !== "string") {
        return NextResponse.json({ error: "Notas no válidas" }, { status: 400 });
      }
      data.notes = sanitize(body.notes).slice(0, MAX_NOTES);
    }

    if (body?.nextActionAt !== undefined) {
      if (body.nextActionAt === null || body.nextActionAt === "") {
        data.nextActionAt = null;
      } else {
        const date = new Date(String(body.nextActionAt));
        if (Number.isNaN(date.getTime())) {
          return NextResponse.json({ error: "Fecha no válida" }, { status: 400 });
        }
        data.nextActionAt = date;
      }
    }

    if (body?.whatsappVerified !== undefined) {
      const value = body.whatsappVerified;
      if (value !== "" && value !== "bot" && value !== "humano" && value !== "desconocido") {
        return NextResponse.json({ error: "Verificación de WhatsApp no válida" }, { status: 400 });
      }
      data.whatsappVerified = value;
      data.whatsappVerifiedAt = value ? new Date() : null;
    }

    if (body?.whatsappNotes !== undefined) {
      if (typeof body.whatsappNotes !== "string") {
        return NextResponse.json({ error: "Notas de WhatsApp no válidas" }, { status: 400 });
      }
      data.whatsappNotes = sanitize(body.whatsappNotes).slice(0, MAX_NOTES);
    }

    if (body?.nextAction !== undefined) {
      if (typeof body.nextAction !== "string") {
        return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
      }
      data.nextAction = sanitize(body.nextAction).slice(0, 300);
    }

    if (body?.lastContactAt !== undefined) {
      if (body.lastContactAt === null || body.lastContactAt === "") {
        data.lastContactAt = null;
      } else {
        const date = new Date(String(body.lastContactAt));
        if (Number.isNaN(date.getTime())) {
          return NextResponse.json({ error: "Fecha de contacto no válida" }, { status: 400 });
        }
        data.lastContactAt = date;
      }
    }

    if (body?.linearIssue !== undefined) {
      if (typeof body.linearIssue !== "string") {
        return NextResponse.json({ error: "Issue no válido" }, { status: 400 });
      }
      data.linearIssue = sanitize(body.linearIssue).slice(0, 120);
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "Nada que actualizar" }, { status: 400 });
    }

    const where = {
      ownerEmail_businessId: {
        ownerEmail: auth.email,
        businessId,
      },
    };
    const existing = await prisma.radarLead.findUnique({ where });
    if (!existing) {
      return NextResponse.json({ error: "Lead no encontrado" }, { status: 404 });
    }

    await prisma.radarLead.update({ where, data });
    return NextResponse.json({ leads: await listLeads(auth.email) });
  } catch (error) {
    console.error("PATCH /api/radar/leads", error);
    return NextResponse.json({ error: "No se pudo actualizar el lead" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (body?.all === true) {
      await prisma.radarLead.deleteMany({ where: { ownerEmail: auth.email } });
      return NextResponse.json({ leads: [] });
    }

    const businessId = typeof body?.businessId === "string" ? body.businessId : "";
    if (!businessId) {
      return NextResponse.json({ error: "Falta el negocio" }, { status: 400 });
    }

    await prisma.radarLead.deleteMany({
      where: { ownerEmail: auth.email, businessId },
    });
    return NextResponse.json({ leads: await listLeads(auth.email) });
  } catch (error) {
    console.error("DELETE /api/radar/leads", error);
    return NextResponse.json({ error: "No se pudo eliminar el lead" }, { status: 500 });
  }
}
