import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { verifyAuthRole } from '@/lib/auth';
import { requireFields, sanitize } from '@/lib/validate';
import { serializeContacto, syncAllLeadsToContactos } from '@/lib/contactos/syncFromLeads';

export async function GET(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  try {
    await syncAllLeadsToContactos(prisma).catch((err) => {
      console.error('Error syncing leads to contactos:', err);
    });
    const data = await prisma.contacto.findMany({ orderBy: { fechaCreacion: 'desc' } });
    return NextResponse.json(data.map(serializeContacto));
  } catch (error) { return NextResponse.json({ error: 'Error' }, { status: 500 }); }
}

export async function POST(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  try {
    const body = await request.json();
    const fieldError = requireFields(body, ['nombre', 'telefono', 'email']);
    if (fieldError) return NextResponse.json({ error: fieldError }, { status: 400 });

    let empresaId: string | null = body.empresaId ? String(body.empresaId).trim() : null;
    const empresaNombre = sanitize(body.empresaNombre) || '';
    if (!empresaId && empresaNombre) {
      const existingEmpresa = await prisma.empresa.findFirst({
        where: { nombre: empresaNombre },
        select: { id: true },
      });
      if (existingEmpresa) {
        empresaId = existingEmpresa.id;
      }
    }

    const newData = await prisma.contacto.create({
      data: {
        nombre: sanitize(body.nombre),
        cargo: sanitize(body.cargo) || '',
        empresaId: empresaId || null,
        empresaNombre,
        telefono: sanitize(body.telefono),
        telefono2: sanitize(body.telefono2) || '',
        email: sanitize(body.email),
        email2: sanitize(body.email2) || '',
        notas: sanitize(body.notas) || '',
        tags: Array.isArray(body.tags) ? body.tags.join(',') : (body.tags || ''),
      }
    });
    return NextResponse.json(serializeContacto(newData), { status: 201 });
  } catch (error) { return NextResponse.json({ error: 'Error' }, { status: 500 }); }
}
