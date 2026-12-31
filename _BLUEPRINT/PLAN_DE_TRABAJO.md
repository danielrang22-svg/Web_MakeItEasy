# Plan de Trabajo: Web_MakeItEasy
Actualizado: 2026-12-31 08:31 | SesiÃ³n: sincronizacion-pc-vps-v1-32
**Generado:** 2026-12-17 | **Inicio estimado:** según estado actual
**Velocidad asumida:** [N] puntos / semana (ajustable según el equipo)

> **Documento vivo obligatorio (guía §0.7 y §0.12):** se actualiza SIEMPRE en cada cambio, ajuste, tarea completada/bloqueada/nueva o cierre de sesión. Actualizar cabecera `Actualizado:` y añadir fila en `## Bitácora de cambios` en la misma sesión/PR.

## Estado actual (sincronizado desde `_SESIONES/00_ESTADO_ACTUAL.md`)
# Estado actual — Web_MakeItEasy
Actualizado: 2026-12-16 11:15 | Sesión: 2026-12-16_1115_web-seo-estrategico.md

## Objetivo del proyecto
Sitio público de Make It Easy y CRM interno (leads, cotizaciones, proyectos y Radar de prospección).

## Hecho (verificado)
- [x] Radar desplegado en producción (`crm.makeiteasycol.com`, PM2 `mie-crm` en 127.0.0.1:3011) con build del 2026-10-26 17:42 UTC.
- [x] Geocodificación corregida a Colombia (PR #2, commit `712a547`): "Chía" y "Bogotá" resuelven en Colombia; Bogotá devuelve 38 talleres.
- [x] Cuota de `localStorage` corregida y desplegada (PR #3, commit `81ceea9`): análisis sin captura, tope de 50 y escrituras tolerantes a cuota.
- [x] Workflow de deploy corregido (PR #4, commit `677642a`): el CRM vuelve a sincronizarse al webroot.
- [x] Leads multiusuario desplegados (PR #6): tabla `radar_leads`, API propia, aislamiento por usuario y migración de datos legacy.
- [x] Tests del Radar con `npm test`: 7/7 (score, webs, estados, cuota y migración).
- [x] Migraciones de SQLite aplicadas en local y producción (radarPlaceId, agents.proposito, radar_usage, radar_leads).
- [x] APIs del Radar autenticadas responden: `/api/radar/config` 200 y `/radar` redirige al login.
- [x] Búsqueda OSM validada para Colombia (Bogotá 38 talleres, Medellín 9).
- [x] `.env.example`, `.gitignore`, `ecosystem.config.js`, README y `docs/RADAR.md` corregidos.
- [x] Radar 2.0 en local: segmento «web deficiente», chequeo rápido de webs (rotas/malas/mejorables/buenas), contacto enriquecido con email verificado por MX y decisor, filtros en leads y métrica de web mala en nichos.
- [x] Migración `20261117180000_radar_site_scan` aplicada en local (`radar_site_scans` + campos en `radar_businesses`).
- [x] Tests del Radar 26/26, `tsc --noEmit` limpio, `npm run build` OK y escaneo real de `makeiteasycol.com` (good, 100/100, 2 emails verificados).
- [x] Corregida la geocodificación de barrios sin polígono: Nominatim limit=10, se prefiere área sobre POI, expansión a radio 2.5 km y fallback Photon→Overpass. Tests 26/26.
- [x] Prueba real Mazurén/gimnasios: 5 en modo rápido y 35 en exhaustivo; restaurantes 200; Bodytech `weak` 60/100 y Smart Fit `good` 78/100.
- [x] Upsert de negocios también con caché, para que `/api/radar/site-scan` no responda `skipped`.
- [x] Radar 2.0 + fix de geocodificación desplegado a producción: PR #7, squash `f84165e`, run `44170942042` verde en 1m51s.
- [x] Verificación de producción: `/login` 200, `/radar` 307→login, `/api/radar/site-scan` 401 (ruta nueva activa) y `/api/radar/search` 401.
- [x] Cache de búsqueda versionada a `v2` y autocompletado de zonas desplegados: PR #8, run `44173169532` verde en 1m55s; `/api/radar/zones` 401 sin sesión.
- [x] El fallo reportado en producción era la fila de caché vieja: servía el resultado vacío con la zona de la parada de bus aunque el código nuevo ya estaba desplegado.
- [x] Selección de sugerencia corregida: se envían lat/lng/bbox y ya no se re-geocodifica el `display_name` largo. PR #9, run `44331727301` verde en 1m50s.
- [x] Prueba exacta del usuario (Mazurén, Usaquén): 6 gimnasios en rápido, sin error de geocodificación.
- [x] Radio 1/2/3/5 km con círculo real (Haversine + Overpass around), ficha sin auto-lead y “Convertir en lead”, tooltip/ajuste de Oportunidad. PR #10, run `44341250818` verde.
- [x] Detección de WhatsApp/automatización, matriz de servicios, filtros en leads y verificación manual. PR #11, run `44346562188` verde.
- [x] Producción verificada tras #10/#11: `/login` 200; `/api/radar/zones`, `/api/radar/site-scan` y `/api/radar/search` responden 401 sin sesión.
- [x] Prueba real de detección: Smart Fit = WhatsApp manual (573234583063); Bodytech = sin WhatsApp; makeiteasycol.com = automatización probable (WhatsApp Business API).
- [x] Filtro de WhatsApp en Buscar (sin agente/manual/automatización/sin analizar) y `contact:whatsapp` de OSM para negocios sin web. PR #12, run `44398458560` verde.
- [x] Cache de búsqueda a `v3` para forzar resultados frescos con los datos de WhatsApp. PR #13, run `44399424218` verde.
- [x] Producción tras #12/#13: `/login` 200; `/api/radar/search` y `/api/radar/zones` 401 sin sesión.
- [x] Competencia en la ficha: top 5 del mismo nicho a 5 km con oportunidad, web y WhatsApp. PR #14, run `44403350130` verde.
- [x] Producción tras #14: `/login` 200; `/api/radar/competitors` 401 sin sesión.
- [x] Crear cotización desde cualquier ficha (sin depender de auditoría), reanálisis de webs en lote en Mis leads y fusión de datos de `radar_businesses` en los leads. PR #15, run `44410126532` verde.
- [x] Auditoría ampliada con profundidad de contenido y formato de imágenes; lint global en 0 errores; `.gitignore` para backups y `.next-*`.
- [x] Producción tras #15: `/login` 200; `/api/radar/leads`, `/api/radar/competitors` y `/api/cotizaciones` 401 sin sesión.
- [x] Auditoría SEO ampliada con el marco de la skill `seo-audit`: schema en warn + Rich Results, hreflang self/x-default/códigos/estado, orden de encabezados, URL, mixed content, imágenes/srcset, anchor text, E-E-A-T, NAP/ciudad/GBP, redirecciones, enlaces roto, soft 404 y sitemap. PR #16, run `44418820386` verde.
- [x] Auditoría real de `makeiteasycol.com`: 62 checks, 5.7 s, 96/100; tests 52/52; lint 0 errores.
- [x] E-E-A-T en el análisis IA (experiencia, expertise, autoridad, confianza) con evidencia y bloque en ficha/imprimible; lectura por framework SEO en auditoría e informe. PR #17, run `44424128428` verde.
- [x] Producción tras #17: `/login` 200; `/api/radar/analyze` y `/api/radar/audit` 401 sin sesión.
- [x] **Radar reactivado (2026-12-01)**: `crm.makeiteasycol.com` devolvía 404 porque nginx apuntaba todo a `:3020` (CRM nuevo) y PM2 había perdido `mie-crm`. Ahora `/` y `/_next/static/` → `:3011` (Radar) y `/crm` → `:3020`. Verificado: `/login` 200, `/radar` 307, `/api/radar/*` 401, `/api/deploy` 401.

- [x] **Teléfonos del Radar (2026-12-01)**: se completan desde la web del negocio y Google Places (New), con match por distancia/nombre, caché 90 días y tope de 200 consultas/día. Probado con «Dentales Estudio»: `+57 310 322 9348` (8 m, PR #18/#19).
- [x] **Portal de Ajustes y Bugs + Flujo Completo Proyecto (2026-12-16)**: portal `/reporte/[token]`, pestaña Ajustes y Bugs con aviso WhatsApp, asignación de desarrollador y cargos, preguntas previas de GitHub/carpeta local (`localPath` + `.bat` + `GET /api/github/repos`), firma de contrato sincronizada con cotización/lead, cambio de contraseña en `/ajustes` y diagnóstico de integraciones (`/api/admin/health`). Desplegado en producción.

## En curso
- [ ] Probar el Radar autenticado en `crm.makeiteasycol.com/radar` (Mazurén + Gimnasios).
- [ ] Revisar `crm.atiende.makeiteasycol.com`: el contenedor corre con `basePath=/crm` y su raíz da 404.
- [ ] Configurar `PAGESPEED_API_KEY` en el VPS (opcional, gratis).
- [ ] Prueba funcional autenticada en producción (radio, ficha/Convertir en lead, WhatsApp, competencia, cotización) por el usuario, con Ctrl+F5.
- [ ] Ejecutar «Reanalizar webs» en Mis leads para actualizar WhatsApp en leads antiguos.

## Siguiente paso
1. Entrar a `crm.makeiteasycol.com` con Ctrl+F5.
2. Buscar `Mazurén` + `Gimnasios`; probar radio 5 km y filtro WhatsApp «Sin agente».
3. Abrir ficha, pulsar «Convertir en lead», analizar/reanalizar web y verificar WhatsApp manual.
4. Configurar `PAGESPEED_API_KEY`.
5. Probar cotización y reanálisis en producción.
6. Siguiente fase: Google Places/DataForSEO, enlaces roto/cadena de redirecciones y NullHub/n8n.

## Decisiones vigentes
| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-11-17 | Escaneo de webs manual con caché de 30 días | Evita ralentizar cada búsqueda y protege el VPS |
| 2026-11-17 | Sin Sellbird ni envío masivo; email manual | AGPL-3.0, deliverability y Ley 1581 |
| 2026-11-17 | Calidad de web en 5 niveles con nota 0–100 | Permite filtrar «web mala» y explicar el pitch |
| 2026-11-17 | Email verificado por MX, no por SMTP | Gratis y suficiente para distinguir dominio vivo/genérico |
| 2026-11-18 | Radio elegible 1/2/3/5 km con círculo real | Evita cajas cuadradas y da control al vendedor |
| 2026-11-18 | Ficha no crea lead hasta pulsar “Convertir en lead” | El usuario decide qué entra en Mis leads |
| 2026-11-18 | WhatsApp: etiquetas probables + verificación manual | No hay API pública para saber si un negocio tiene bot |
| 2026-11-18 | Cache de búsqueda v3 | Las filas v2 no traían WhatsApp desde etiquetas OSM |
| 2026-11-18 | Schema ausente = warn, no fail | Evita falsos negativos si el CMS inyecta JSON-LD por JS |
| 2026-11-18 | Auditoría con muestras de red (6 enlaces, 5 hreflang, 5 sitemap) | Añade evidencia real sin disparar el tiempo |
| 2026-11-18 | Filtro WhatsApp en Buscar | Permite prospectar “sin agente” sin pasar por Mis leads |
| 2026-11-18 | Impeccable solo como piloto project-scoped | Medir antes de adoptar; no contaminar los 11 agentes |
| 2026-10-26 | `RADAR_COUNTRY` default `co` | El geocoder estaba fijado a España y "Bogotá" resolvía en Madrid |
| 2026-12-01 | Un dominio, dos apps: `/crm` → Atiende CRM (:3020) y resto → Radar (:3011) | Los `/_next/static` no se comparten entre builds; el Radar no puede vivir bajo `/crm` || 2026-10-26 | El workflow debe sincronizar `make-it-easy-crm/` | `deploy.sh` compila desde el webroot; excluirlo deja código viejo |
| 2026-10-26 | PM2 en 3011 (standalone) | 3005 está ocupado por NullClaw |

## Bloqueos / riesgos
- `PAGESPEED_API_KEY` vacía en producción (PageSpeed deshabilitado).
- La calidad de web es un chequeo rápido, no la auditoría completa.
- Sitios que bloquean bots quedan `unknown`; no se penalizan.
- Falsos positivos del decisor en cargos genéricos (se filtra «arquitecto/diseñador/…»).
- La detección de WhatsApp es probabilística: un agente del lado de Meta puede no dejar rastro; la verificación manual manda.
- La auditoría SEO ahora hace muestras de red (enlaces/hreflang/sitemap); tarda ~5-6 s y los bloqueos se marcan `unknown`, no como fallo.
- CWV (LCP/INP/CLS), backlinks y Search Console siguen pendientes de clave/acceso.
- Algunos `@types` de `node_modules` están como placeholders de OneDrive y rompen `tsc` sin `--types node`.

## Entorno y comandos
- Levantar: `npm run dev` (CRM) · `npx next dev -p 3012` para pruebas aisladas.
- Tests/calidad: `npx eslint <archivos>` · `npx tsc --noEmit --types node`.
- Deploy: push a `main` → GitHub Actions (rsync + webhook) → `scripts/deploy.sh` en el VPS.

## Piloto Impeccable (en revisión)
- [x] Instalado project-scoped, telemetría off, hooks solo en este proyecto.
- [x] `PRODUCT.md` y `DESIGN.md` creados; precedencia en `AGENTS.md`.
- [x] `detect`: 57 → 49 anti-patrones; 0 saltos de encabezado; CTA visible a 1440.
- [x] `prefers-reduced-motion` ya no deja el titular oculto.
- [ ] Revisión visual y decisión de adopción. **Sin commit ni push.**

## Tareas
| # | Tarea | Descripción | Módulo | Puntos | Prioridad | Fecha estimada | Estado |
|---|---|---|---|---|---|---|---|
| 1.1 | Revisar y desglosar pendientes del estado actual | Convertir "En curso" y "Siguiente paso" en tareas concretas con estimación | — | — | Alta | — | ⬜ Pendiente |

## Bitácora de cambios
| Fecha | Sesión | Cambio / ajuste | Tareas afectadas |
|---|---|---|---|
| 2026-12-17 12:48 | normalizacion-v1-25 | Plan creado desde _SESIONES/00_ESTADO_ACTUAL.md (normalización V1.25) | — |
| 2026-12-17 13:26 | 2026-12-17_1326_contactos-sync-leads.md | Fix: sincronización automática de Leads → Contactos y normalización de `tags` (`bugfix/contactos-sync-leads`) | — |
| 2026-12-17 13:41 | 2026-12-17_1341_otrosi-y-export-pdf.md | Otrosí dentro de Actualizar Contrato y selector Cotización/Contrato en Exportar PDF | — |
| 2026-12-17 13:52 | 2026-12-17_1352_finanzas-unificadas-y-proyectos.md | Finanzas unificadas (Compras + Ingresos + categorías), quitar Flujos/n8n y 3 botones Otrosí | — |
| 2026-12-17 15:00 | 2026-12-17_1500_fix-502-y-plan-ramas.md | Fix 502 Bad Gateway (deploy desacoplado + gate HTTP 200) y sync 1-clic de rama más reciente de PLAN_DE_TRABAJO (Carnes MG 56%) | — |
| 2026-12-18 12:04 | plan-trabajo-github-v1-27-28 | V1.27: pruebas de navegador por feature + Feedback Loop completo; V1.28: guía como RAG local (índice + mapa + búsqueda). Plan revisado y subido a GitHub. | — |
| 2026-12-28 07:42 | 2026-12-28_0742_unificar-boton-cotizacion.md | Botón unificado Crear/Editar Cotización en Pipeline y Cotizaciones + suite Playwright E2E (3/3 passed) | — |
| 2026-12-31 07:21 | mantenimiento-mcps-versiones-v1-29 | V1.29: revision obligatoria de MCPs/skills/versiones (guia 0.24 + GLOBAL 23) y Hostinger MCP global; plan revisado y subido a GitHub. | — |
| 2026-12-31 07:59 | vps-limites-autorizacion-v1-30 | V1.30: regla de agentes en VPS (limites reales, paridad, seguridad); NO clonar proyectos en VPS sin autorizacion explicita. Plan revisado y subido a GitHub. | — |

## BitÃ¡cora de cambios
| Fecha | SesiÃ³n | Cambio / ajuste | Tareas afectadas |
|---|---|---|---|
| 2026-12-31 08:08 | replicacion-vps-v1-31 | V1.31: regla de agentes en VPS (limites reales, paridad, seguridad); NO clonar proyectos en VPS sin autorizacion explicita. Plan revisado y subido a GitHub. | â€” |
| 2026-12-31 08:31 | sincronizacion-pc-vps-v1-32 | V1.32: regla de agentes en VPS (limites reales, paridad, seguridad); NO clonar proyectos en VPS sin autorizacion explicita. Plan revisado y subido a GitHub. | â€” |
