# Sesión 2026-12-01 17:59 — Teléfonos del Radar: web + Google Places

## Objetivo
Que el Radar deje de mostrar "Sin teléfono" en negocios que sí tienen número en Google
(caso reportado: **Dentales Estudio**, Calle 46 #13-16, Bogotá → 310 3229348 en Maps).

## Diagnóstico
- `node/4110474984` de OSM solo tiene `name`, `amenity`, `healthcare` y dirección: **sin `phone` ni `website`**.
- El Radar leía el teléfono únicamente de `extra.phone`/`contact:phone` de OSM (`osm.ts:549` y `:690`).
- El escáner de webs ya extraía `contacts.phones`, pero `siteScanStore.ts` **no lo guardaba**.
- `radar_usage` estaba reservada para Google Places, que nunca se implementó.

## Cambios (archivos)
| Archivo | Qué |
|---|---|
| `prisma/schema.prisma` + `migrations/20261201180000_radar_phone_enrich` | `phoneSource`, `googlePlaceId`, `googleRating`, `googleReviews`, `googleMatchStatus`, `googleMatchedAt`; tabla `radar_usage_day` |
| `src/lib/radar/phone.ts` | normalización E.164 colombiana (`+57…`) y formato legible |
| `src/lib/radar/places.ts` | Google Places (New): Text Search IDs-only (gratis) + Place Details Enterprise; match por distancia ≤ 50 m y nombre (≥ 0,8 salvo ≤ 25 m, mínimo 0,6); ambiguo no escribe |
| `src/lib/radar/quota.ts` | `dailyPlaceLookups` (200/día), `assertPlacesQuota`, `recordPlacesCalls`, día en hora Colombia |
| `src/app/api/radar/enrich/route.ts` | POST por lotes (máx. 20), caché 90 días, resumen y cuota; GET de estado |
| `src/app/api/radar/business/route.ts` | PATCH teléfono manual (`phoneSource=manual`) |
| `src/lib/radar/siteScanStore.ts` | guarda el teléfono raspado de la web solo si falta |
| `src/app/api/radar/search/route.ts` | no borra teléfono/web en el upsert y devuelve lo guardado |
| `src/app/radar/page.tsx` | botón «Traer teléfonos (n)», progreso, errores y chip de origen |
| `src/app/radar/negocio/page.tsx` | «Buscar en Google», edición manual, chip de origen y aviso de match dudoso |
| `.env.example` / `docs/RADAR.md` | `GOOGLE_PLACES_API_KEY`, `RADAR_DAILY_PLACE_LOOKUPS` y tabla de fuentes |

## Evidencia de la puerta
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | 0 errores |
| `npm test` | 60/60 (8 nuevas de `places`/`phone`) |
| `eslint` en archivos tocados | 0 errores |
| `npm run build` | OK |

Nota: `npm run lint` global sigue rojo por problemas previos del repo (590 errores en
`node_modules`/archivos ajenos); en los archivos de esta sesión es 0.

## Bloqueo externo (2026-12-01)
La clave anterior respondía **403 ACCESS_DENIED** en `places.googleapis.com`: la *Places API (New)*
no estaba habilitada en el proyecto (PageSpeed sí funcionaba, así que la facturación estaba bien).

## Clave nueva y match real (2026-12-01 18:20)
- Con la clave rotada la API responde **200** desde el VPS.
- La primera consulta (`nombre + dirección`) devolvía tres dentistas vecinos y no el negocio real.
  Ahora se busca **primero por nombre** y luego por `nombre + dirección`, se unen los ids y se
  piden como máximo 3 detalles (PR #19, `f214b73`).
- Prueba real de punta a punta con `enrichWithGoogle`: **matched**, `+573103229348`,
  «DENTALES ESTUDIO TATIANA SIMANCA ROA KOMET BRASSELER», `Cl. 46 #13-26`, **8 m**, score 0,61.
- Coste por negocio: 1 búsqueda IDs-only (gratis) + 3 detalles Enterprise (~US$0,06).
- Deploy por workflow en verde y `pm2` recargado con la clave nueva (`pm2 env` la muestra).

## Pendientes
- [ ] Habilitar Places API (New) y volver a probar «Traer teléfonos» con Dentales Estudio.
- [ ] Acción en lote en Mis leads (hoy se enriquece desde Buscar y desde la ficha).
- [ ] `PAGESPEED_API_KEY` sigue vacía en el VPS aunque la clave nueva sirve para ambas.

## Próximo paso
Merge del PR y deploy por workflow; `deploy.sh` corre `prisma migrate deploy`.

## Deploy y incidentes (2026-12-01 18:00)
- PR **#18** mergeado (squash `faf81fd`). Workflow rojo en el primer intento: `curl` 60
  (certificado TLS inválido) y luego se descubrió que **el sitio `mie-crm` estaba deshabilitado
  y su certificado había sido borrado a las 22:52 UTC** (el dominio servía el cert de
  `control.makeiteasycol.com`, de ahí el aviso de seguridad y el «no aparece en producción»).
- Restaurado: emitido certificado nuevo con Certbot (`/etc/letsencrypt/live/crm.makeiteasycol.com`),
  sitio habilitado con el split `/crm → :3020` y el resto → `:3011`, `nginx -t` + reload OK.
- Deploy manual con `scripts/deploy.sh` (build + `prisma migrate deploy` + `pm2 reload`) y
  después **rerun del workflow en verde**. Producción verificada: `/login` 200, `/radar` 307,
  `/crm` 307, `POST /api/radar/enrich` y `PATCH /api/radar/business` 401 sin sesión.
- Aviso: otra sesión (proyecto `atiende`) estaba editando nginx a la misma hora y retiró también
  `atiende.makeiteasycol.com` y `crm.atiende.makeiteasycol.com`. No se tocaron.
