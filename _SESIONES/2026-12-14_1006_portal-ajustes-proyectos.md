# Sesión 2026-12-14 10:06 — Portal de Ajustes y Bugs por Proyecto

## Objetivo
Permitir que en cada proyecto del CRM (`make-it-easy-crm`) tanto el **cliente** (desde un enlace público único por proyecto) como el **comercial / equipo interno** (desde el detalle del proyecto) puedan reportar **ajustes** y **bugs** con capturas de pantalla (`Ctrl+V` o archivo) y hacer seguimiento en un flujo unificado sobre `Tarea`.

## Decisiones
- **Modelo unificado sobre `Tarea`**: se reutiliza `Tarea` y `ComentarioTarea` añadiendo `origen` (`INTERNO` | `COMERCIAL` | `CLIENTE`), `tipo = "ajuste"`, `reportadoPorNombre`, `reportadoPorEmail`, `urlReferencia` y `evidenciasJson`. Así los reportes entran directo al tablero Kanban/Lista del equipo.
- **Acceso público por token por proyecto**: `Proyecto.portalToken` (48 hex chars) + `Proyecto.portalActivo`, ruta `/reporte/[token]` y API `/api/portal/[token]/*`, siguiendo el patrón de `/contrato/[id]` pero con token revocable y sin exponer tareas internas ni datos financieros.
- **Almacenamiento seguro de adjuntos**: archivos (PNG/JPG/WEBP/GIF/PDF hasta 5 MB) guardados en `uploads/reportes/` (configurable vía `UPLOAD_DIR`) y servidos por `GET /api/uploads/reportes/[filename]` con `X-Content-Type-Options: nosniff` y validación anti path-traversal.
- **Rate limiting en memoria**: aplicado a los endpoints públicos de creación de reportes, comentarios y subida de archivos.

## Cambios (archivos)
- `make-it-easy-crm/prisma/schema.prisma` y `prisma/migrations/20261214100000_proyecto_portal_reportes/migration.sql`
- `make-it-easy-crm/src/lib/reportes/portal.ts`, `src/lib/uploads.ts`, `src/lib/types.ts`, `src/lib/state/tareasStore.ts`
- `make-it-easy-crm/src/middleware.ts`
- `make-it-easy-crm/src/app/api/proyectos/[id]/portal/route.ts`
- `make-it-easy-crm/src/app/api/portal/[token]/route.ts`, `reportes/route.ts`, `reportes/[tareaId]/comentarios/route.ts`, `upload/route.ts`
- `make-it-easy-crm/src/app/api/uploads/reportes/route.ts`, `uploads/reportes/[filename]/route.ts`
- `make-it-easy-crm/src/app/api/tareas/route.ts`, `src/app/api/comentarios/route.ts`
- `make-it-easy-crm/src/components/proyectos/ReporteForm.tsx`, `ReportesClientePanel.tsx`, `TaskPanel.tsx`, `CreateTaskModal.tsx`
- `make-it-easy-crm/src/app/reporte/[token]/page.tsx`, `src/app/proyectos/[id]/page.tsx`
- `make-it-easy-crm/src/lib/reportes/__tests__/portal.test.ts`, `make-it-easy-crm/package.json`

## Aprendizajes
- `prisma migrate diff --from-migrations` contra una DB con cambios previos por `db push` genera recreaciones innecesarias de tablas; usar migración `ALTER TABLE` mínima evita `DROP TABLE` en SQLite.

## Pendientes
- Sincronizar `make-it-easy-crm/prisma/schema.production.prisma` si se despliega contra PostgreSQL en el futuro.
- Prueba manual en `localhost` / producción del flujo completo cliente ↔ comercial.

## Próximo paso
1. Revisar en `localhost` (`/proyectos/[id]` → pestaña **Ajustes y Bugs** → generar enlace → abrir `/reporte/[token]`).
2. Abrir PR desde `feature/portal-ajustes-proyectos` hacia `main`.

## Comandos
- `cd make-it-easy-crm && npx prisma migrate deploy && npx prisma generate`
- `cd make-it-easy-crm && npm test` (75/75)
- `cd make-it-easy-crm && npx tsc --noEmit --types node`
- `cd make-it-easy-crm && npm run build`

## Skills usadas (agregado retroactivamente en V1.17)
- Ninguna registrada en esta sesion: es anterior a la regla de skills. Correccion aplicada sin borrar el historial.

