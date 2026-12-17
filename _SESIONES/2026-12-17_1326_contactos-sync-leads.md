# Sesión 2026-12-17 13:26 — Sincronización de Leads a Contactos

## Objetivo
Corregir que el directorio `/contactos` del CRM muestre `0 contactos` aunque existan leads registrados en el sistema, y evitar el fallo de tipo en `tags`.

## Skills usadas
- `systematic-debugging`: diagnóstico de la desconexión entre `leads` y `contactos` y del tipo `tags` (`string` vs `string[]`).
- `test-driven-development`: pruebas unitarias en `syncFromLeads.test.ts`.
- `lint-and-validate`: `npm test`, `eslint` y `tsc --noEmit --types node`.

## Decisiones
- Crear `src/lib/contactos/syncFromLeads.ts` con sincronización idempotente (match por email o nombre + empresa/teléfono) y serialización de `tags` a `string[]`.
- Ejecutar `syncAllLeadsToContactos` en `GET /api/contactos` para poblar contactos desde leads ya existentes sin requerir migración manual, y `syncContactoFromLead` al crear leads en `/api/leads`, `/api/leads/public` y `/api/radar/import`.

## Cambios
- `make-it-easy-crm/src/lib/contactos/syncFromLeads.ts` (nuevo)
- `make-it-easy-crm/src/lib/contactos/__tests__/syncFromLeads.test.ts` (nuevo)
- `make-it-easy-crm/src/app/api/contactos/route.ts`
- `make-it-easy-crm/src/app/api/contactos/[id]/route.ts`
- `make-it-easy-crm/src/app/api/leads/route.ts`
- `make-it-easy-crm/src/app/api/leads/public/route.ts`
- `make-it-easy-crm/src/app/api/radar/import/route.ts`
- `make-it-easy-crm/src/lib/state/contactosStore.ts`
- `make-it-easy-crm/package.json`

## Aprendizajes
- Las entidades relacionadas que la UI presenta como "unificadas" (como `Leads` y `Contactos`) deben tener un punto único de sincronización y serialización en `src/lib/`, validando en tests que los tipos devueltos por la API (`tags: string[]`) coincidan con los del store/UI.

## Pendientes / Próximo paso
- Mergear el PR de `bugfix/contactos-sync-leads` a `main` para desplegar a `crm.makeiteasycol.com` y verificar `/contactos` con `Ctrl+F5`.

## Comandos
- `npm test` → 91/91 OK
- `npx eslint ...` → 0 errores
- `npx tsc --noEmit --types node` → 0 errores
