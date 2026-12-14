import test from "node:test";
import assert from "node:assert/strict";
import { buildInitialPlanMarkdown } from "../planTemplate";
import { parsePlanMarkdown } from "../syncService";

test("buildInitialPlanMarkdown generates phases parseable by syncService", () => {
  const fasesJson = JSON.stringify([
    {
      nombre: "Arquitectura y DB",
      objetivo: "Definir modelo de datos y APIs base.",
      detalles: "Prisma + endpoints REST",
    },
    {
      nombre: "Frontend y QA",
      objetivo: "Construir vistas y pruebas.",
      detalles: "Dashboard y verificación",
    },
  ]);

  const md = buildInitialPlanMarkdown("Portal Cliente Acme", fasesJson);
  const phases = parsePlanMarkdown(md);

  assert.equal(phases.length, 2);
  assert.equal(phases[0].title, "FASE1: Arquitectura y DB");
  assert.equal(phases[0].tasks.length, 1);
  assert.equal(phases[0].tasks[0].code, "1.1");
  assert.equal(phases[1].tasks[0].code, "2.1");
});

test("buildInitialPlanMarkdown falls back to default phase when fasesJson is empty", () => {
  const md = buildInitialPlanMarkdown("Proyecto Nuevo", null);
  const phases = parsePlanMarkdown(md);
  assert.equal(phases.length, 1);
  assert.equal(phases[0].tasks[0].code, "1.1");
});
