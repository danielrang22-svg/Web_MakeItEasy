# Sesión — Optimización SEO, H1s y limpieza de indexación

Fecha: 2026-12-28 21:45 · Proyecto: Web_MakeItEasy
Estado: **en rama `fix/seo-ctr-indexation`** (listo para PR a `main`)

## Objetivo
Ajustar SEO On-Page, H1s y canonicalización a partir de las métricas reales de Google Search Console (últimos 28 días: 4 clics, 174 impresiones, CTR 2.3%).

## Skills usadas
- `seo-audit`: diagnóstico de CTR, H1s, canonicalización, `?lang=es-CO` y subdominio `n8n`.
- `lint-and-validate`: validación de HTML, JSON-LD, sintaxis JS y E2E Playwright.

## Decisiones
| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-12-28 | H1 de Home (`/`) alineado en HTML + `es-CO.json`: *Agentes de IA para WhatsApp, automatización y software a la medida.* | La Home solo rankeaba por marca; la única demanda real de servicio es agente IA WhatsApp (18 imp, pos 5–9) |
| 2026-12-28 | No perseguir `automatizacion de guias` (9 imp) | Intención logística (guías de envío), fuera de oferta |
| 2026-12-28 | Eliminar `?lang=es-CO` en `hreflang` y limpiar URL con `history.replaceState` + 301 nginx | Evitar indexación duplicada frente a la canónica `/` |

## Cambios (archivos)
- `index.html`, `i18n/es-CO.json`: H1 y subtítulo unificados (`Agentes de IA para WhatsApp, automatización y software a la medida.`).
- `guias/agente-whatsapp-pymes.html`: `<title>` (51 car.), `<meta description>` (153 car.), `<h1>`, `dateModified: 2026-12-28`, tabla WhatsApp Business App vs API Oficial y enlace a `/herramientas`.
- `precios.html`: corregida `<meta description>` (`Precios desde $300.000 COP...`), `<title>` (55 car.) y enlaces internos a guías y simulador.
- `guias.html`, `herramientas.html`, `casos.html`: `<title>`, `<meta description>` y `<h1>` afinados.
- `scripts/i18n.js`: `es-CO` y `x-default` apuntan a URL limpia sin `?lang=es-CO`; limpieza automática con `history.replaceState`.
- `deploy/nginx-makeiteasy.conf`: 301 de `?lang=es-CO` a URL limpia.
- `sitemap.xml`: `<lastmod>` actualizado a `2026-12-28`.
- `STYLE_GUIDE.md`: guía de estilo web (§4.15) creada y actualizada.

## Verificación
- `verify_seo.mjs`: 9/9 HTML con `canonical` limpio, `h1=1`, JSON-LD válido, `sitemap.xml` (9 URLs) válido.
- `node --check scripts/i18n.js`: OK.
- Playwright E2E (`e2e_seo_check.mjs`): `E2E_SEO_OK` — `?lang=es-CO` limpio a `/`, `hreflang` válido, rutas 200.
- Rendimiento (§4.14, mediana 3 corridas desktop y móvil): `/` `133.5 KB` (8 reqs) · `/precios` `220.4 KB` (4 reqs) · `/guias/agente-whatsapp-pymes` `220.4 KB` (4 reqs).

## Aprendizajes
- `scripts/i18n.js` inyectaba `?lang=es-CO` en `<link rel="alternate" hreflang="es-CO">`, haciendo que Googlebot indexara URLs parametrizadas duplicadas; el idioma por defecto debe apuntar siempre a la URL canónica limpia.

## Pendientes
- [ ] En VPS: aplicar `X-Robots-Tag: noindex, nofollow` al bloque nginx de `n8n.makeiteasycol.com` y pedir retirada en GSC.
- [ ] En `index.html`: reemplazar `<meta name="ga4-id" content="G-XXXXXXXXXX" />` por el ID real de GA4.
- [ ] En GSC: solicitar reindexación de `/`, `/precios`, `/guias/agente-whatsapp-pymes` y `/herramientas`.

## Próximo paso
Mergear PR de `fix/seo-ctr-indexation` a `main` y solicitar reindexación en Search Console.
