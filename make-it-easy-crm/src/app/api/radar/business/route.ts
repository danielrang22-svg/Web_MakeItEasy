import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { verifyAuthRole } from '@/lib/auth';
import { normalizePhoneCO } from '@/lib/radar/phone';

export const maxDuration = 30;

interface BusinessBody {
  businessId?: unknown;
  phone?: unknown;
}

/** Edición manual del teléfono de una ficha del Radar. */
export async function PATCH(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as BusinessBody;
  const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
  if (!businessId) {
    return NextResponse.json({ error: 'Falta el negocio' }, { status: 400 });
  }
  if (typeof body.phone !== 'string') {
    return NextResponse.json({ error: 'Teléfono inválido' }, { status: 400 });
  }

  const raw = body.phone.trim().slice(0, 60);
  const phone = raw ? normalizePhoneCO(raw) : '';

  const exists = await prisma.radarBusiness.findUnique({
    where: { externalId: businessId },
    select: { externalId: true },
  });
  if (!exists) {
    return NextResponse.json({ error: 'Negocio no encontrado' }, { status: 404 });
  }

  const updated = await prisma.radarBusiness.update({
    where: { externalId: businessId },
    data: { phone, phoneSource: phone ? 'manual' : '' },
    select: { phone: true, phoneSource: true },
  });

  return NextResponse.json(updated);
}
