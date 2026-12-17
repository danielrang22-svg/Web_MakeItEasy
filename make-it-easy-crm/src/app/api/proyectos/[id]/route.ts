import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { verifyAuthRole } from '@/lib/auth';
import { auditLog } from '@/lib/audit';
import { recordProjectEvent } from '@/lib/notify';
import { setProyectoProductionUrl } from '@/lib/proyectoHealth';
import { canUserEditProyecto } from '@/lib/proyectoAccess';

export async function PUT(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const auth = await verifyAuthRole(request);
    if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const { id } = await props.params;
    const canEdit = await canUserEditProyecto(id, auth.email, auth.role);
    if (!canEdit) {
      return NextResponse.json(
        { error: "Solo tienes permiso de lectura en este proyecto. Pide acceso de editor a Daniel." },
        { status: 403 }
      );
    }
    const body = await request.json();
    
    // Sanitize body to only allow safe fields
    const { estado, notas, fechaEntregaEstimada, herramientasUsadas, githubRepo, localPath, driveFolderId, driveFolderUrl, productionUrl, desarrolladorEmail, desarrolladorNombre } = body;
    const dataToUpdate: any = {};
    if (estado !== undefined) dataToUpdate.estado = estado;
    if (notas !== undefined) dataToUpdate.notas = notas;
    if (fechaEntregaEstimada !== undefined) dataToUpdate.fechaEntregaEstimada = fechaEntregaEstimada ? new Date(fechaEntregaEstimada) : null;
    if (herramientasUsadas !== undefined) dataToUpdate.herramientasUsadas = herramientasUsadas;
    if (githubRepo !== undefined) dataToUpdate.githubRepo = githubRepo;
    if (localPath !== undefined) dataToUpdate.localPath = localPath || null;
    if (driveFolderId !== undefined) dataToUpdate.driveFolderId = driveFolderId || null;
    if (driveFolderUrl !== undefined) dataToUpdate.driveFolderUrl = driveFolderUrl || null;
    if (desarrolladorEmail !== undefined) dataToUpdate.desarrolladorEmail = desarrolladorEmail || null;
    if (desarrolladorNombre !== undefined) dataToUpdate.desarrolladorNombre = desarrolladorNombre || null;

    const updated = await prisma.proyecto.update({ where: { id }, data: dataToUpdate });

    if (productionUrl !== undefined) {
      await setProyectoProductionUrl(id, productionUrl || null);
    }

    if (desarrolladorEmail !== undefined) {
      await recordProjectEvent({
        proyectoId: id,
        autorNombre: auth.nombre,
        autorEmail: auth.email,
        entrada: desarrolladorEmail
          ? `Desarrollador asignado actualizado a ${desarrolladorNombre || desarrolladorEmail}.`
          : "Se removió la asignación de desarrollador del proyecto.",
        webhookEvent: "proyecto.desarrollador_actualizado",
        webhookData: {
          proyectoTitulo: updated.titulo,
          desarrolladorEmail: updated.desarrolladorEmail,
          desarrolladorNombre: updated.desarrolladorNombre,
        },
      });
    }
    
    // Pipeline triggers: sync lead stage with project state
    if (estado && updated.leadId) {
        let nuevaEtapa: string | null = null;

        if (estado === "EN_REVISION") {
            nuevaEtapa = "EN_REVISION";
        } else if (estado === "ACEPTADO_CLIENTE") {
            nuevaEtapa = "GANADO";
        } else if (estado === "COMPLETADO") {
            nuevaEtapa = "COMPLETADO";
        } else if (estado === "SOPORTE") {
            nuevaEtapa = "GANADO";
        }

        if (nuevaEtapa) {
            await prisma.lead.update({
                where: { id: updated.leadId },
                data: { etapa: nuevaEtapa }
            });
        }
    }
    
    auditLog("UPDATE_PROYECTO", id, auth.email);
    return NextResponse.json(updated);
  } catch (error) { 
    console.error("Error PUT proyectos:", error);
    return NextResponse.json({ error: 'Error al actualizar proyecto' }, { status: 500 }); 
  }
}

export async function DELETE(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const auth = await verifyAuthRole(request, ["admin"]);
    if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const { id } = await props.params;
    // Cascade delete related automation flows
    await prisma.automationFlow.deleteMany({ where: { proyectoId: id } });
    await prisma.proyecto.delete({ where: { id } });
    
    auditLog("DELETE_PROYECTO", id, auth.email);
    return NextResponse.json({ success: true });
  } catch (error) { 
    console.error("Error DELETE proyectos:", error);
    return NextResponse.json({ error: 'Error al eliminar proyecto' }, { status: 500 }); 
  }
}
