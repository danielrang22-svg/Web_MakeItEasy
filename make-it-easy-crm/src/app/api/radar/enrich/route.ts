import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { verifyAuthRole } from '@/lib/auth';
import {
  assertPlacesQuota,
  getPlacesUsage,
  recordPlacesCalls,
  RadarPlacesQuotaError,
  type PlacesUsageInfo,
} from '@/lib/radar/quota';
import { enrichWithGoogle, PLACES_MATCH, placesConfigured } from '@/lib/radar/places';
import { normalizePhoneCO } from '@/lib/radar/phone';

export const maxDuration = 120;

const MAX_PER_CALL = 20;
const CACHE_DAYS = 90;
const REQUEST_BUDGET = 2 + PLACES_MATCH.maxCandidates;

interface EnrichBody {
  businessIds?: unknown;
}

export interface EnrichResultItem {
  businessId: string;
  status: 'matched' | 'ambiguous' | 'none' | 'error' | 'cached' | 'skipped';
  phone: string;
  phoneSource: string;
  website: string;
  rating: number | null;
  reviews: number;
  placeId: string;
  distanceM: number | null;
  nameScore: number;
  error?: string;
}

interface BusinessPayload {
  lat?: number | null;
  lng?: number | null;
}

function normalizeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
  return [...new Set(ids)].slice(0, MAX_PER_CALL);
}

function readCoordinates(payload: string): { lat: number | null; lng: number | null } {
  try {
    const parsed = JSON.parse(payload) as BusinessPayload;
    return {
      lat: typeof parsed.lat === 'number' ? parsed.lat : null,
      lng: typeof parsed.lng === 'number' ? parsed.lng : null,
    };
  } catch {
    return { lat: null, lng: null };
  }
}

function isFresh(date: Date | null): boolean {
  if (!date) return false;
  const age = Date.now() - date.getTime();
  return age < CACHE_DAYS * 24 * 60 * 60 * 1000;
}

export async function POST(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  if (!placesConfigured()) {
    return NextResponse.json(
      { error: 'Google Places no está configurado (falta GOOGLE_PLACES_API_KEY).' },
      { status: 503 }
    );
  }

  let usage: PlacesUsageInfo;
  try {
    usage = await assertPlacesQuota(1);
  } catch (error) {
    if (error instanceof RadarPlacesQuotaError) {
      return NextResponse.json({ error: error.message, code: error.code, usage: error.usage }, { status: 429 });
    }
    throw error;
  }

  const body = (await request.json().catch(() => ({}))) as EnrichBody;
  const ids = normalizeIds(body.businessIds);
  if (ids.length === 0) {
    return NextResponse.json({ error: 'Falta la lista de negocios a enriquecer' }, { status: 400 });
  }

  const rows = await prisma.radarBusiness.findMany({
    where: { externalId: { in: ids } },
    select: {
      externalId: true,
      name: true,
      address: true,
      phone: true,
      phoneSource: true,
      website: true,
      payload: true,
      googlePlaceId: true,
      googleRating: true,
      googleReviews: true,
      googleMatchStatus: true,
      googleMatchedAt: true,
    },
  });
  const byId = new Map(rows.map((row) => [row.externalId, row]));

  const results: Record<string, EnrichResultItem> = {};
  const summary = { found: 0, ambiguous: 0, none: 0, error: 0, cached: 0, skipped: 0 };
  let spent = 0;

  for (const businessId of ids) {
    const row = byId.get(businessId);
    if (!row) {
      results[businessId] = {
        businessId,
        status: 'skipped',
        phone: '',
        phoneSource: '',
        website: '',
        rating: null,
        reviews: 0,
        placeId: '',
        distanceM: null,
        nameScore: 0,
        error: 'Negocio no encontrado',
      };
      summary.skipped += 1;
      continue;
    }

    if (row.phoneSource === 'manual') {
      results[businessId] = {
        businessId,
        status: 'skipped',
        phone: row.phone,
        phoneSource: row.phoneSource,
        website: row.website,
        rating: row.googleRating,
        reviews: row.googleReviews,
        placeId: row.googlePlaceId,
        distanceM: null,
        nameScore: 0,
        error: 'Teléfono cargado a mano',
      };
      summary.skipped += 1;
      continue;
    }

    if (isFresh(row.googleMatchedAt)) {
      results[businessId] = {
        businessId,
        status: 'cached',
        phone: row.phone,
        phoneSource: row.phoneSource,
        website: row.website,
        rating: row.googleRating,
        reviews: row.googleReviews,
        placeId: row.googlePlaceId,
        distanceM: null,
        nameScore: 0,
      };
      summary.cached += 1;
      continue;
    }

    if (usage.used + spent + REQUEST_BUDGET > usage.limit) {
      results[businessId] = {
        businessId,
        status: 'skipped',
        phone: row.phone,
        phoneSource: row.phoneSource,
        website: row.website,
        rating: row.googleRating,
        reviews: row.googleReviews,
        placeId: row.googlePlaceId,
        distanceM: null,
        nameScore: 0,
        error: 'Tope diario de Google alcanzado',
      };
      summary.skipped += 1;
      continue;
    }

    const { lat, lng } = readCoordinates(row.payload);
    const outcome = await enrichWithGoogle({ name: row.name, address: row.address, lat, lng });
    spent += outcome.requests;

    const matchedPhone = outcome.place?.phone ? normalizePhoneCO(outcome.place.phone) : '';
    const phone = matchedPhone || row.phone;
    const phoneSource = matchedPhone ? 'google' : row.phoneSource;
    const website = row.website || outcome.place?.website || '';

    await prisma.radarBusiness.update({
      where: { externalId: businessId },
      data: {
        phone: phone.slice(0, 60),
        phoneSource,
        website: website.slice(0, 500),
        googlePlaceId: outcome.place?.placeId ?? row.googlePlaceId,
        googleRating: outcome.place?.rating ?? row.googleRating,
        googleReviews: outcome.place?.reviews ?? row.googleReviews,
        googleMatchStatus: outcome.status,
        googleMatchedAt: new Date(),
      },
    });

    if (outcome.status === 'matched') summary.found += 1;
    else if (outcome.status === 'ambiguous') summary.ambiguous += 1;
    else if (outcome.status === 'none') summary.none += 1;
    else summary.error += 1;

    results[businessId] = {
      businessId,
      status: outcome.status,
      phone,
      phoneSource,
      website,
      rating: outcome.place?.rating ?? row.googleRating,
      reviews: outcome.place?.reviews ?? row.googleReviews,
      placeId: outcome.place?.placeId ?? row.googlePlaceId,
      distanceM: outcome.distanceM,
      nameScore: outcome.nameScore,
      error: outcome.error,
    };
  }

  const dayUsage = await recordPlacesCalls(spent);
  const remaining = Math.max(0, dayUsage.limit - dayUsage.used);

  return NextResponse.json({
    results,
    summary,
    usage: { ...dayUsage, remaining },
    cached: summary.cached,
  });
}

export async function GET(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const usage = await getPlacesUsage();
  return NextResponse.json({
    configured: placesConfigured(),
    usage: { ...usage, remaining: Math.max(0, usage.limit - usage.used) },
  });
}
