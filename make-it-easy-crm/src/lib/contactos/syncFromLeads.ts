import type { PrismaClient } from '@prisma/client';

export interface LeadContactSource {
  nombreContacto: string;
  empresa: string;
  telefono: string;
  email: string;
  notas: string;
  origenLead: string;
  etapa: string;
}

export interface ContactoRecordLike {
  id: string;
  nombre: string;
  cargo: string;
  empresaId: string | null;
  empresaNombre: string;
  telefono: string;
  telefono2: string;
  email: string;
  email2: string;
  notas: string;
  tags: string | string[] | null | undefined;
  fechaCreacion: Date | string;
  fechaActualizacion: Date | string;
}

/**
 * Normaliza el campo `tags` almacenado como string separado por comas en SQLite
 * a un arreglo limpio `string[]` esperado por la UI y el store.
 */
export function parseContactoTags(tags: string | string[] | null | undefined): string[] {
  if (Array.isArray(tags)) {
    return tags.map((t) => String(t).trim()).filter(Boolean);
  }
  if (typeof tags === 'string') {
    return tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  }
  return [];
}

/**
 * Serializa un Contacto de Prisma para devolver siempre `tags: string[]`.
 */
export function serializeContacto<T extends ContactoRecordLike>(contacto: T) {
  return {
    ...contacto,
    tags: parseContactoTags(contacto.tags),
  };
}

function norm(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function isSameContact(
  existing: { nombre: string; email: string; telefono: string; empresaNombre: string },
  lead: LeadContactSource
): boolean {
  const leadEmail = norm(lead.email);
  if (leadEmail && norm(existing.email) === leadEmail) {
    return true;
  }

  const leadNombre = norm(lead.nombreContacto);
  if (!leadNombre || norm(existing.nombre) !== leadNombre) {
    return false;
  }

  const leadEmpresa = norm(lead.empresa);
  const existingEmpresa = norm(existing.empresaNombre);
  if (leadEmpresa && existingEmpresa && leadEmpresa === existingEmpresa) {
    return true;
  }

  const leadTel = norm(lead.telefono);
  const existingTel = norm(existing.telefono);
  if (leadTel && existingTel && leadTel === existingTel) {
    return true;
  }

  return !leadEmail && !leadEmpresa && !leadTel;
}

type SyncPrisma = Pick<PrismaClient, 'contacto' | 'empresa' | 'lead'>;

/**
 * Crea un Contacto a partir de un Lead si aún no existe uno equivalente
 * (por email, o por nombre + empresa/teléfono).
 */
export async function syncContactoFromLead(
  db: SyncPrisma,
  lead: LeadContactSource
): Promise<{ created: boolean; contactoId?: string }> {
  const nombre = (lead.nombreContacto ?? '').trim();
  if (!nombre) return { created: false };

  const existingContacts = await db.contacto.findMany({
    select: { id: true, nombre: true, email: true, telefono: true, empresaNombre: true },
  });

  const match = existingContacts.find((c) => isSameContact(c, lead));
  if (match) {
    return { created: false, contactoId: match.id };
  }

  const empresaNombre = (lead.empresa ?? '').trim();
  let empresaId: string | null = null;
  if (empresaNombre) {
    const empresas = await db.empresa.findMany({ select: { id: true, nombre: true } });
    const empMatch = empresas.find((e) => norm(e.nombre) === norm(empresaNombre));
    if (empMatch) empresaId = empMatch.id;
  }

  const tags = [lead.origenLead, lead.etapa]
    .map((t) => (t ?? '').trim())
    .filter(Boolean)
    .join(',');

  const created = await db.contacto.create({
    data: {
      nombre,
      cargo: '',
      empresaId,
      empresaNombre,
      telefono: (lead.telefono ?? '').trim(),
      telefono2: '',
      email: (lead.email ?? '').trim(),
      email2: '',
      notas: (lead.notas ?? '').trim(),
      tags,
    },
  });

  return { created: true, contactoId: created.id };
}

/**
 * Sincroniza todos los Leads existentes hacia la tabla `contactos` sin duplicar.
 */
export async function syncAllLeadsToContactos(db: SyncPrisma): Promise<number> {
  const [leads, existingContacts, empresas] = await Promise.all([
    db.lead.findMany({
      select: {
        nombreContacto: true,
        empresa: true,
        telefono: true,
        email: true,
        notas: true,
        origenLead: true,
        etapa: true,
      },
      orderBy: { fechaCreacion: 'desc' },
    }),
    db.contacto.findMany({
      select: { id: true, nombre: true, email: true, telefono: true, empresaNombre: true },
    }),
    db.empresa.findMany({ select: { id: true, nombre: true } }),
  ]);

  let createdCount = 0;

  for (const lead of leads) {
    const nombre = (lead.nombreContacto ?? '').trim();
    if (!nombre) continue;

    if (existingContacts.some((c) => isSameContact(c, lead))) {
      continue;
    }

    const empresaNombre = (lead.empresa ?? '').trim();
    const empMatch = empresaNombre
      ? empresas.find((e) => norm(e.nombre) === norm(empresaNombre))
      : undefined;

    const tags = [lead.origenLead, lead.etapa]
      .map((t) => (t ?? '').trim())
      .filter(Boolean)
      .join(',');

    const created = await db.contacto.create({
      data: {
        nombre,
        cargo: '',
        empresaId: empMatch?.id ?? null,
        empresaNombre,
        telefono: (lead.telefono ?? '').trim(),
        telefono2: '',
        email: (lead.email ?? '').trim(),
        email2: '',
        notas: (lead.notas ?? '').trim(),
        tags,
      },
    });

    existingContacts.push({
      id: created.id,
      nombre: created.nombre,
      email: created.email,
      telefono: created.telefono,
      empresaNombre: created.empresaNombre,
    });
    createdCount += 1;
  }

  return createdCount;
}
