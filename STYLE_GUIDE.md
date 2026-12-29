# STYLE_GUIDE.md — Make It Easy (`makeiteasycol.com`)

> Guía de estilo web operativa (§4.15). Complementa a `PRODUCT.md` (propósito/audiencia) y `DESIGN.md` (tokens Impeccable).

## 1. Concepto rector
Sitio de agencia en modo **Persuade**: estética oscura, técnica y clara para pymes en Colombia y LatAm. Prioriza confianza, legibilidad y conversión a diagnóstico gratuito por WhatsApp/formulario.

## 2. Paleta de color
| Rol | Hex | Uso | Prohibido |
|---|---|---|---|
| Fondo base (`surface`) | `#0a0e16` | Fondo general de páginas | Blanco puro `#ffffff` como fondo |
| Superficie baja (`surface-low`) | `#0f131c` | Cards de guías, precios y formularios | Degradados morado-rosa genéricos |
| Superficie contenedor (`surface-container`) | `#151a23` | Inputs, bandas CTA y cabeceras de tabla | Bordes negros puros |
| Superficie elevada (`surface-high`) | `#1a202a` | Bento cards | Sombras duras opacas |
| Acento primario (`primary`) | `#8ff5ff` / `#00eefc` | CTAs primarios, enlaces activos, foco | Uso excesivo en bloques largos de texto |
| Acento secundario (`secondary`) | `#af88ff` | Badges/detalles técnicos puntuales | — |
| Texto principal (`on-surface`) | `#eef0fc` | Títulos y texto de alto contraste | — |
| Texto secundario (`on-surface-variant`) | `#9ba3b8` | Párrafos, listas y metadatos | Contraste < 4.5:1 (`opacity` < 0.9 en texto pequeño) |
| Estados | `#4ade80` (éxito), `#fbbf24` (aviso), `#ff716c` (error) | Feedback de formularios y estados | — |

## 3. Tipografía y escala
- **Familia única:** `Plus Jakarta Sans` (pesos `400`, `600`, `700`, `800`).
- **Display H1:** `clamp(1.9rem, 4.5vw, 3.25rem)`, `line-height: 1.05–1.1`, `letter-spacing: -0.02em`.
- **H2:** `1.4rem–1.75rem`.
- **Cuerpo:** `0.96rem–1rem`, `line-height: 1.6–1.75`.
- **Navbar / Labels:** mínimo `11.2px` (`0.7rem`) en todo viewport; `letter-spacing: 0.06em–0.18em`.

## 4. Estructura, navegación y componentes
- **Contenedor máximo:** `1280px` (artículos de guías: `780px` para lectura cómoda).
- **Header sticky (`.pnav`):** logo SVG + enlaces (`Inicio`, `Precios`, `Casos`, `Guías`, `Herramientas IA`) + CTA `Diagnóstico gratis`.
- **Tarjetas (`.price-card`, `.guide-card`, `.mini`):** borde `1px solid var(--outline-variant)`, radio `var(--radius-lg)`, hover con `border-color: var(--primary)`.
- **FAQ:** `<details>` nativo accesible con indicador `+` / `–`.
- **Imágenes:** `og-image.jpg` (1200×630, JPG), SVG de marca optimizados, `decoding="async"`.

## 5. Voz, SEO y microcopy
- Español neutro/colombiano directo, orientado a negocio (sin tecnicismos vacíos).
- Siempre incluir precios «desde» en COP (`$300.000 COP`) cuando se hable de inversión.
- Cada página pública debe tener `<title>` (50–60 car.), `<meta name="description">` (140–160 car.), `<link rel="canonical">` limpio (sin `?lang=es-CO`), un único `<h1>` y JSON-LD válido.

## 6. Registro de cambios
| Fecha | Cambio | Motivo |
|---|---|---|
| 2026-12-28 | Creación inicial alineada con `DESIGN.md` y `PRODUCT.md` | Cumplimiento §4.15 previo a optimización SEO |
| 2026-12-28 | Actualización de H1 en Home (`/`), `/herramientas` y `/casos` | Alinear HTML estático e i18n con búsquedas reales de GSC |
