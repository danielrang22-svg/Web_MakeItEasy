interface FaseCotizacion {
  nombre?: string;
  objetivo?: string;
  detalles?: string;
}

/**
 * Generates an initial _BLUEPRINT/PLAN_DE_TRABAJO.md compatible with syncService.parsePlanMarkdown
 * from a quotation's phases JSON.
 */
export function buildInitialPlanMarkdown(
  tituloPropuesta: string,
  fasesJson?: string | null
): string {
  let fases: FaseCotizacion[] = [];
  if (fasesJson) {
    try {
      const parsed = JSON.parse(fasesJson);
      if (Array.isArray(parsed)) fases = parsed;
    } catch {
      fases = [];
    }
  }

  if (fases.length === 0) {
    fases = [
      {
        nombre: "Configuración e Inicio",
        objetivo: "Preparar entorno, arquitectura base y entregables iniciales.",
        detalles: "Setup inicial del proyecto y validación con el cliente.",
      },
    ];
  }

  const sections = fases.map((fase, idx) => {
    const faseNum = idx + 1;
    const nombre = (fase.nombre || `Fase ${faseNum}`).replace(/\|/g, "-").trim();
    const objetivo = (fase.objetivo || "Cumplir entregables de la fase.").replace(/\|/g, "-").trim();
    const detalle = (fase.detalles || objetivo).replace(/[\r\n|]+/g, " ").trim().slice(0, 140);

    return [
      `## FASE ${faseNum}: ${nombre}`,
      `**Objetivo:** ${objetivo}`,
      "",
      "| | ID Tarea | Título | Descripción | Módulo | Puntos | Prioridad | Fecha | Estado |",
      "|---|---|---|---|---|---|---|---|---|",
      `| | ${faseNum}.1 | ${nombre} | ${detalle} | Development | 3 | Alta | - | ⬜ Pendiente |`,
      "",
    ].join("\n");
  });

  return [
    `# Plan de Trabajo — ${tituloPropuesta}`,
    "",
    "> Generado automáticamente desde Make It Easy CRM. Actualiza los estados y haz push a `main` para sincronizar el tablero.",
    "",
    ...sections,
  ].join("\n");
}
