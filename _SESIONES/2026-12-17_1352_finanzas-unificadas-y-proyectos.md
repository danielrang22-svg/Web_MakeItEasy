# Sesión 2026-12-17 13:52 — Finanzas Unificadas, Limpieza Proyectos y Botones Otrosí

## Objetivo
1. Quitar la tarjeta **Flujos (Automations)** y la pestaña **Integraciones n8n** de `/proyectos/[id]`.
2. Unificar **Compras** e **Ingresos** dentro de **Finanzas** (`/finanzas`) con categorías y filtros idénticos a Finanzas de cada proyecto.
3. Ajustar los 3 botones de modo en el modal de contrato/Otrosí a **Cargar Otrosí**, **Cargar manual** y **Cargar con IA**.

## Skills usadas
- `lint-and-validate`: `npm test` (97/97), `eslint` (0 errores) y `tsc --noEmit --types node` (0 errores).

## Cambios
- `make-it-easy-crm/src/app/proyectos/[id]/page.tsx`
- `make-it-easy-crm/src/components/proyectos/GastosPanel.tsx`
- `make-it-easy-crm/src/components/proyectos/IngresosPanel.tsx`
- `make-it-easy-crm/src/app/(dashboard)/finanzas/page.tsx`
- `make-it-easy-crm/src/components/layout/Sidebar.tsx`
- `make-it-easy-crm/src/app/compras/page.tsx`
- `make-it-easy-crm/src/app/cotizaciones/page.tsx`

## Aprendizajes
- Reutilizar `IngresosPanel` y `GastosPanel` con `proyectoId?` opcional garantiza paridad visual y de categorías entre Finanzas global y Finanzas por proyecto.

## Comandos
- `npm test` → 97/97 OK
- `npx eslint ...` → 0 errores
- `npx tsc --noEmit --types node` → 0 errores
