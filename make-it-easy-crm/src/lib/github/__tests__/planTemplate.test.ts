import test from "node:test";
import assert from "node:assert/strict";
import { buildInitialPlanMarkdown } from "../planTemplate";
import {
  parsePlanMarkdown,
  pickMostRecentPlanBranch,
  updateExistingPlanMarkdown,
} from "../syncService";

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

test("parsePlanMarkdown y updateExistingPlanMarkdown preservan formato Vibe Forge y Bitácora", () => {
  const sample = `# Plan de Trabajo — Carnes MG
## FASE 0: Estructura Vibe Forge y Diseño
**Objetivo:** Gobernanza

| | ID Tarea | Título | Descripción | Módulo | Puntos | Prioridad | Fecha | Estado |
|---|---|---|---|---|---|---|---|---|
| | 0.1 | Estructura Vibe Forge | Setup inicial | Setup | 3 | Alta | 2026-12-17 | ✅ Completada |

## FASE 1: Página web
**Objetivo:** Tienda online

| | ID Tarea | Título | Descripción | Módulo | Puntos | Prioridad | Fecha | Estado |
|---|---|---|---|---|---|---|---|---|
| | 1.1 | Buscador de cortes | Buscador | Development | 3 | Alta | - | 🔄 En progreso |

## Bitácora de cambios
| Fecha | Sesión | Cambio / ajuste | Tareas afectadas |
|---|---|---|---|
| 2026-12-17 | inicio | Normalización V1.25 | — |`;

  const phases = parsePlanMarkdown(sample);
  assert.equal(phases.length, 2);
  assert.equal(phases[0].tasks[0].code, "0.1");
  assert.equal(phases[0].tasks[0].status, "COMPLETADO");
  assert.equal(phases[1].tasks[0].status, "EN_PROGRESO");

  const updated = updateExistingPlanMarkdown(sample, [
    { titulo: "Buscador de cortes", estado: "COMPLETADO", etiquetas: JSON.stringify(["Plan: 1.1"]) },
    {
      titulo: "Carrito WhatsApp",
      estado: "PENDIENTE",
      etiquetas: null,
      descripcion: "Enviar pedido al WhatsApp",
      tipo: "development",
      prioridad: 3,
      estimado: 5,
      milestoneNombre: "FASE 1: Página web",
    },
  ]);
  assert.ok(updated.includes("✅ Completada"));
  assert.ok(updated.includes("| 2 | 1.2 | Carrito WhatsApp | Enviar pedido al WhatsApp | development | 5 | Alta | - | ⬜ Pendiente |"));
  assert.ok(updated.includes("## Bitácora de cambios"));
  assert.ok(updated.includes("Normalización V1.25"));
});

test("pickMostRecentPlanBranch elige la rama activa más reciente sobre main desactualizada", () => {
  const best = pickMostRecentPlanBranch([
    { branch: "main", dateIso: "2026-12-17T15:00:00Z" },
    { branch: "feat/fase-1-catalogo", dateIso: "2026-12-17T19:11:00Z" },
    { branch: "chore/old", dateIso: "2026-12-16T10:00:00Z" },
  ]);
  assert.equal(best, "feat/fase-1-catalogo");
  assert.equal(pickMostRecentPlanBranch([]), undefined);
});
