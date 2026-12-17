import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { verifyAuthRole } from '@/lib/auth';
import { requireFields, sanitize } from '@/lib/validate';
import { generatePortalToken } from '@/lib/reportes/token';
import { recordProjectEvent } from '@/lib/notify';
import { getProyectoProductionUrlsMap } from '@/lib/proyectoHealth';
import { getActiveGrantorsForUser, getProjectAccess } from '@/lib/proyectoAccess';

export async function GET(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  try {
    const [proyectos, prodUrls, activeGrantors] = await Promise.all([
      prisma.proyecto.findMany({ orderBy: { fechaCreacion: 'desc' } }),
      getProyectoProductionUrlsMap(),
      auth.role === 'admin' ? Promise.resolve([] as string[]) : getActiveGrantorsForUser(auth.email),
    ]);
    return NextResponse.json(
      proyectos.map((p) => {
        const access = getProjectAccess({
          userEmail: auth.email,
          userRole: auth.role,
          desarrolladorEmail: p.desarrolladorEmail,
          activeGrantorEmails: activeGrantors,
        });
        return {
          ...p,
          productionUrl: prodUrls.get(p.id) ?? null,
          canEdit: access.canEdit,
          accessMode: access.accessMode,
          isShared: access.isShared,
        };
      })
    );
  } catch (error) {
    console.error('GET /api/proyectos error:', error);
    return NextResponse.json({ error: 'Error fetching proyectos' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  try {
    const body = await request.json();
    const fieldError = requireFields(body, ['cotizacionId', 'titulo', 'clienteNombre', 'estado']);
    if (fieldError) return NextResponse.json({ error: fieldError }, { status: 400 });

    let valorTotal = 0;
    let moneda = "COP";

    if (body.cotizacionId) {
      const cot = await prisma.cotizacion.findUnique({
        where: { id: body.cotizacionId }
      });
      if (cot) {
        valorTotal = cot.totalProyectoCore;
        moneda = cot.moneda;
      }
    }

    const desarrolladorEmail = body.desarrolladorEmail ? sanitize(body.desarrolladorEmail).trim() : null;
    const desarrolladorNombre = body.desarrolladorNombre ? sanitize(body.desarrolladorNombre).trim() : null;
    const localPath = body.localPath ? sanitize(body.localPath).trim() : null;

    const newProyecto = await prisma.proyecto.create({
      data: {
        leadId:               body.leadId            || null,
        cotizacionId:         body.cotizacionId,
        titulo:               sanitize(body.titulo),
        clienteNombre:        sanitize(body.clienteNombre),
        estado:               body.estado,
        fechaEntregaEstimada: body.fechaEntregaEstimada ? new Date(body.fechaEntregaEstimada) : null,
        notas:                sanitize(body.notas) ?? '',
        herramientasUsadas:   body.herramientasUsadas ?? '',
        localPath,
        desarrolladorEmail,
        desarrolladorNombre,
        portalToken:          generatePortalToken(),
        portalActivo:         true,
        valorTotal:           valorTotal,
        moneda:               moneda,
      },
    });

    if (desarrolladorEmail) {
      await recordProjectEvent({
        proyectoId: newProyecto.id,
        autorNombre: auth.nombre,
        autorEmail: auth.email,
        entrada: `Proyecto asignado a ${desarrolladorNombre || desarrolladorEmail}.`,
        webhookEvent: "proyecto.asignado",
        webhookData: {
          proyectoTitulo: newProyecto.titulo,
          clienteNombre: newProyecto.clienteNombre,
          desarrolladorEmail,
          desarrolladorNombre,
        },
      });
    }

    if (newProyecto.leadId) {
      await prisma.lead.update({
        where: { id: newProyecto.leadId },
        data: { etapa: "EN_DESARROLLO" },
      });
    }

    return NextResponse.json(newProyecto, { status: 201 });
  } catch (error) {
    console.error('POST /api/proyectos error:', error);
    const msg = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
