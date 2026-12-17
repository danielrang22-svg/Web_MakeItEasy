import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { verifyAuthRole } from '@/lib/auth';
import { exportProjectPlanToGithub } from '@/lib/github/syncService';
import { canUserEditProyecto } from '@/lib/proyectoAccess';

// GET /api/tareas?proyectoId=xxx
export async function GET(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const proyectoId = searchParams.get('proyectoId');
  const parentId = searchParams.get('parentId');

  if (!proyectoId) return NextResponse.json({ error: 'proyectoId requerido' }, { status: 400 });

  try {
    const where: any = { proyectoId };
    if (parentId === 'null' || parentId === '') {
      where.parentId = null;
    } else if (parentId) {
      where.parentId = parentId;
    }

    const tareas = await prisma.tarea.findMany({
      where,
      include: {
        subtareas: {
          include: {
            comentarios: { orderBy: { createdAt: 'asc' } },
          },
        },
        comentarios: { orderBy: { createdAt: 'asc' } },
        milestone: { select: { id: true, nombre: true } },
      },
      orderBy: [{ prioridad: 'desc' }, { createdAt: 'asc' }],
    });

    return NextResponse.json(tareas);
  } catch (error) {
    console.error('GET /api/tareas error:', error);
    return NextResponse.json({ error: 'Error al obtener tareas' }, { status: 500 });
  }
}

// POST /api/tareas
export async function POST(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  try {
    const body = await request.json();
    const {
      proyectoId, parentId, milestoneId, titulo, descripcion,
      tipo, estado, prioridad, asignadoEmail, estimado,
      githubBranch, fechaLimite, etiquetas,
      origen, reportadoPorNombre, reportadoPorEmail, urlReferencia, evidenciasJson,
    } = body;

    if (!proyectoId || !titulo) {
      return NextResponse.json({ error: 'proyectoId y titulo son requeridos' }, { status: 400 });
    }

    const canEdit = await canUserEditProyecto(proyectoId, auth.email, auth.role);
    if (!canEdit) {
      return NextResponse.json(
        { error: 'Solo tienes permiso de lectura en este proyecto.' },
        { status: 403 }
      );
    }

    const safeOrigen =
      origen === 'COMERCIAL' || origen === 'CLIENTE' || origen === 'INTERNO'
        ? origen
        : 'INTERNO';

    const tarea = await prisma.tarea.create({
      data: {
        proyectoId,
        parentId: parentId || null,
        milestoneId: milestoneId || null,
        titulo,
        descripcion: descripcion || null,
        tipo: tipo || 'development',
        estado: estado || 'PENDIENTE',
        prioridad: typeof prioridad === 'number' ? prioridad : 0,
        origen: safeOrigen,
        reportadoPorNombre: reportadoPorNombre || (safeOrigen === 'COMERCIAL' ? auth.nombre : null),
        reportadoPorEmail: reportadoPorEmail || (safeOrigen === 'COMERCIAL' ? auth.email : null),
        urlReferencia: urlReferencia || null,
        evidenciasJson: evidenciasJson || null,
        asignadoEmail: asignadoEmail || null,
        estimado: estimado ? Number(estimado) : null,
        githubBranch: githubBranch || null,
        fechaLimite: fechaLimite ? new Date(fechaLimite) : null,
        etiquetas: etiquetas ? JSON.stringify(etiquetas) : null,
      },
      include: {
        subtareas: true,
        comentarios: true,
        milestone: { select: { id: true, nombre: true } },
      },
    });

    if (tarea.proyectoId) {
      void exportProjectPlanToGithub(tarea.proyectoId).catch((err) =>
        console.error('Auto-sync CRM->GitHub error (POST):', err)
      );
    }

    return NextResponse.json(tarea, { status: 201 });
  } catch (error) {
    console.error('POST /api/tareas error:', error);
    return NextResponse.json({ error: 'Error al crear tarea' }, { status: 500 });
  }
}
