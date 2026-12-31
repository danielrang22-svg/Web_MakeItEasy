# Sesión 2026-12-01 19:05 — Lista de prospección exportable

## Objetivo
Que el Radar exporte la lista de prospección con las 16 columnas de la hoja de trabajo
(`Lead ID · Clinic · Stage · … · Batch`), esté disponible al terminar una búsqueda y en
Mis leads, no consuma cuota y avise con cuenta atrás cuando se agota el tope diario.

## Cambios (archivos)
| Archivo | Qué |
|---|---|
| `prisma/schema.prisma` + `migrations/20261201193000_radar_lead_prospect` | `code`, `nextAction`, `lastContactAt`, `linearIssue` en `radar_leads` + índice por dueño |
| `src/lib/radar/leadCode.ts` | Lead ID estable (`BOG-01`, `MED-02`…) por ciudad, con backfill de leads antiguos |
| `src/lib/radar/prospect.ts` | 16 columnas, derivados (especialidad, área, cobertura, prompt, reserva), CSV `;` + BOM y XLSX |
| `src/app/api/radar/leads/route.ts` | Código al crear, backfill en listado y PATCH de los tres campos nuevos |
| `src/lib/radar/repository.ts` + `types.ts` | `ownerName`, `code`, `nextAction`, `lastContactAt`, `linearIssue` |
| `src/app/radar/page.tsx` | Export «Lista CSV» / «XLSX» + «CSV completo», barra de cuotas y bloqueo al llegar al tope |
| `src/app/radar/leads/page.tsx` | Export de la lista desde Mis leads |
| `src/app/radar/negocio/page.tsx` | Campos editables: qué hacer, último contacto y Linear issue |
| `src/components/radar/QuotaBanner.tsx` | Cuotas con «Se reinicia en X h Y min» en vivo |

## Decisiones
- **Lead ID** se asigna al guardar el lead; en la búsqueda los negocios que aún no son leads salen sin ID (no se inventan códigos).
- **Contenido en español**, encabezados en inglés (como la hoja).
- **Lotes de 10** calculados al exportar.
- **El export no llama a Google ni a ninguna API**: se marca como gratis y no toca cuotas.

## Evidencia de la puerta
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | 0 errores |
| `npm test` | 69/69 (8 nuevas de prospección) |
| `eslint` archivos tocados | 0 errores (1 warning previo de `<img>`) |
| `npm run build` | OK |
| PR / deploy | **#20** squash `e18beb6`, workflow en verde |
| Producción | `/login` 200 · `/radar` 307 · columnas nuevas en `radar_leads` |

## Ejemplo de salida
```
"Lead ID";"Clinic";"Stage";"Owner";"Public WhatsApp";"Next action";"Next due";"Last contact";"Linear issue";"Specialty";"Area";"Coverage signal";"Discovery prompt";"Official booking source";"Contact checked";"Batch"
"BOG-01";"Dentales Estudio";"Contactado";"Daniel";"+573103229348";"Confirmar cobertura de domingos";"2026-12-05";"2026-12-01";"LIN-123";"Clínica dental";"Bogotá";"El negocio atiende WhatsApp de forma manual; horario sin verificar.";"¿Qué pasa con las solicitudes de cita por WhatsApp después del cierre y los domingos?";"Sin fuente oficial detectada";"";"Lote 1"
```

## Pendientes
- [ ] Cargar en el CRM las 10 clínicas de la hoja (BOG-01…BOG-10) para que el export traiga ID y etapa.
- [ ] Revisar las plantillas de *Discovery prompt* con ventas.
- [ ] Acción de exportar también por selección (hoy exporta lo filtrado).

## Próximo paso
Probar en producción: buscar «Bogotá + clínicas dentales», pulsar «Lista CSV» y abrir en Sheets.
