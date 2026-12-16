import test from "node:test";
import assert from "node:assert/strict";
import {
  ENTIDADES_LEGALES,
  generateStandardContract,
} from "../contratoTemplate";

const BASE_DATA = {
  codigo: "COT-2026-099",
  empresaNombre: "Empresa Demo S.A.S.",
  contactoNombre: "Carlos Gómez",
  tituloPropuesta: "Automatización CRM y WhatsApp",
  totalProyectoCore: 4500000,
  feeMensual: 450000,
  feeMensualIncluye: "Soporte mensual",
  moneda: "COP",
  trmAplicada: 1,
  condicionesPago: "50% anticipo, 50% entrega",
  fasesJson: JSON.stringify([{ nombre: "Fase 1", descripcion: "Setup", costo: "100%" }]),
};

test("genera Contrato + NDA con Vibrand Col S.A.S. y Aleida López por defecto", () => {
  const doc = generateStandardContract(BASE_DATA);
  assert.ok(doc.includes("CONTRATO DE PRESTACIÓN DE SERVICIOS"));
  assert.ok(doc.includes("ANEXO 1: ACUERDO DE CONFIDENCIALIDAD Y NO DIVULGACIÓN (NDA)"));
  assert.ok(doc.includes("VIBRAND COL S.A.S."));
  assert.ok(doc.includes("901.954.463"));
  assert.ok(doc.includes("Aleida López"));
  assert.ok(doc.includes("37.695.799"));
  assert.equal(ENTIDADES_LEGALES.VIBRAND.firmaImg, "/signatures/firma-aleida-lopez.png");
});

test("permite generar solo con Make It Easy S.A.S. y Daniel Rangel", () => {
  const doc = generateStandardContract({
    ...BASE_DATA,
    entidadFirmante: "MAKE_IT_EASY",
    tipo: "CONTRATO",
  });
  assert.ok(doc.includes("MAKE IT EASY S.A.S."));
  assert.ok(doc.includes("901.452.731-2"));
  assert.ok(doc.includes("Daniel Rangel"));
  assert.ok(!doc.includes("ANEXO 1: ACUERDO DE CONFIDENCIALIDAD"));
  assert.equal(ENTIDADES_LEGALES.MAKE_IT_EASY.firmaImg, "/signatures/firma-daniel-rangel.png");
});

test("permite generar un NDA independiente sin cláusulas comerciales", () => {
  const doc = generateStandardContract({
    ...BASE_DATA,
    tipo: "NDA",
    entidadFirmante: "VIBRAND",
  });
  assert.ok(doc.includes("ACUERDO DE CONFIDENCIALIDAD Y NO DIVULGACIÓN (NDA)"));
  assert.ok(doc.includes("CLÁUSULA NDA-1"));
  assert.ok(!doc.includes("CLÁUSULA SEGUNDA: VALOR Y FORMA DE PAGO"));
});
