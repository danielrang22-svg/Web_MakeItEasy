import test from "node:test";
import assert from "node:assert/strict";
import {
  PROSPECT_HEADERS,
  buildProspectRows,
  inferArea,
  inferBookingSource,
  inferCoverage,
  inferDiscoveryPrompt,
  inferSpecialty,
  toCsv,
} from "../prospect";
import type { RadarBusiness, RadarLead } from "../types";

function business(overrides: Partial<RadarBusiness> = {}): RadarBusiness {
  return {
    id: "osm:node/1",
    source: "osm",
    name: "Dentales Estudio",
    category: "Clínicas dentales",
    address: "Calle 46, 13-16 · 110231 Bogotá",
    phone: "",
    website: "",
    websiteKind: "none",
    lat: 4.6333251,
    lng: -74.0664938,
    mapsUrl: "https://www.openstreetmap.org/node/1",
    rating: null,
    reviews: null,
    tags: {},
    score: 78,
    breakdown: [],
    whatsappKind: "unknown",
    ...overrides,
  };
}

function lead(overrides: Partial<RadarLead> = {}): RadarLead {
  return {
    businessId: "osm:node/1",
    status: "CONTACTADO",
    notes: "",
    nextActionAt: "2026-12-05T00:00:00.000Z",
    code: "BOG-01",
    ownerName: "Daniel",
    nextAction: "Confirmar cobertura de domingos",
    lastContactAt: "2026-12-01T00:00:00.000Z",
    linearIssue: "LIN-123",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    business: business(),
    ...overrides,
  };
}

test("la lista tiene las 16 columnas de la hoja, en orden", () => {
  assert.equal(PROSPECT_HEADERS.length, 16);
  assert.equal(PROSPECT_HEADERS[0], "Lead ID");
  assert.equal(PROSPECT_HEADERS[4], "Public WhatsApp");
  assert.equal(PROSPECT_HEADERS[15], "Batch");
});

test("clasifica especialidad y área", () => {
  assert.equal(inferSpecialty(business()), "Clínica dental");
  assert.equal(inferArea("Calle 46, 13-16 · 110231 Bogotá"), "Bogotá");
  assert.equal(inferArea("", "Chapinero"), "Chapinero");
});

test("cubre teléfono, WhatsApp público y estado del lead", () => {
  const rows = buildProspectRows([
    {
      business: business({ whatsappNumber: "+573103229348", phone: "+576015551234" }),
      lead: lead(),
    },
  ]);
  const [row] = rows;
  assert.equal(row[0], "BOG-01");
  assert.equal(row[1], "Dentales Estudio");
  assert.equal(row[2], "Contactado");
  assert.equal(row[4], "+573103229348");
  assert.equal(row[5], "Confirmar cobertura de domingos");
  assert.equal(row[6], "2026-12-05");
  assert.equal(row[7], "2026-12-01");
  assert.equal(row[8], "LIN-123");
  assert.equal(row[15], "Lote 1");
});

test("sin lead deja las columnas de seguimiento vacías", () => {
  const [row] = buildProspectRows([{ business: business({ phone: "+573001234567" }) }]);
  assert.equal(row[0], "");
  assert.equal(row[2], "");
  assert.equal(row[4], "+573001234567");
});

test("cobertura y fuente de reserva", () => {
  assert.match(inferCoverage(business({ whatsappKind: "none" })), /Sin WhatsApp/);
  assert.match(inferCoverage(business({ whatsappKind: "automation" })), /Automatización/);
  assert.equal(inferCoverage(business({ whatsappKind: "manual" }), "humano"), "Verificado: una persona responde el WhatsApp.");

  assert.equal(inferBookingSource(business()), "Sin fuente oficial detectada");
  assert.equal(
    inferBookingSource(business({ website: "https://x.com", websiteKind: "own" })),
    "Página oficial del negocio"
  );
});

test("el discovery prompt cambia por especialidad", () => {
  assert.match(inferDiscoveryPrompt(business()), /domingos/);
  assert.match(inferDiscoveryPrompt(business({ category: "Fisioterapeutas", name: "Fisio" })), /fuera del horario/);
});

test("los lotes se agrupan de 10 en 10", () => {
  const items = Array.from({ length: 11 }, (_, index) => ({
    business: business({ id: `osm:node/${index}`, name: `Negocio ${index}` }),
  }));
  const rows = buildProspectRows(items);
  assert.equal(rows[9][15], "Lote 1");
  assert.equal(rows[10][15], "Lote 2");
});

test("CSV escapa comillas y usa punto y coma", () => {
  const csv = toCsv(["A", "B"], [['Dice "hola"', "x;y"]]);
  assert.equal(csv, '"A";"B"\r\n"Dice ""hola""";"x;y"');
});
