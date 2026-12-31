<!-- GENERADO desde la guia maestra Vibe Forge V1.32 | No editar a mano | Regenerar: sync-reglas-proyecto.ps1 -->
# GUÍA RESUMEN — Vibe Forge V1.32

> Versión completa y fuente de verdad: `Guia Programacion de Proyectos.md` (V1.32).
> Este resumen es para trabajar sin quemar contexto (§0.21). Ante duda o conflicto, manda la guía.

## Identidad y stack
- Agencia **Make It Easy**. Arquitecto: Daniel (Vibrand). Equipo: Cristian y Luis.
- Stack base: **Next.js 14+ (App Router) + TypeScript estricto + Tailwind + Supabase JS Client + Framer Motion + Zod**.
- Runtime: **Node ≥ 24.22.1** (o LTS `^22.23.4`). Otros perfiles (Django, workers, n8n): guía §0.11 (A–H).
- Arquitectura por capas: `src/data` → `src/logic` → `src/ui`. **La UI nunca toca la DB.**

## Reglas que no se negocian
1. **Contexto antes de código:** `AGENTS.md` + `_SESIONES/00_ESTADO_ACTUAL.md` + blueprint. Declarar: *Contexto recuperado / Voy a / No tocaré*.
2. **Código limpio:** sin `any`, sin `console.log`, sin TODOs sin resolver, sin secretos hardcodeados.
3. **Seguridad:** Zod en todo input externo; auth 401; autorización 403; rate limiting; webhooks con HMAC-SHA256; RLS si es Supabase.
4. **Feedback Loop COMPLETO (§4.13):** se ejecuta **SIEMPRE y COMPLETO** en cada cambio: `npm run check` (lint + typecheck + tests + build) + detector si hay UI + SEO si es web + seguridad si hay endpoints + **E2E de navegador Playwright en cada feature con UI (§4.16)** + rendimiento §4.14 (si es web: bytes antes/después) + plan actualizado (§0.7) + GitHub actualizado (§4.10). Ninguna puerta se omite por cambio pequeño; si no aplica, `N/A: motivo` en `_SESIONES`/PR. Máximo 3 iteraciones; evidencia completa en PR y `_SESIONES`.
5. **Autoaprendizaje (§0.20):** todo error o mejora deja regla + test/verificación antes de cerrar. Si se repite dos veces, el fallo es de la guía.
6. **Sesiones (§0.12) y plan (§0.7):** al cerrar, archivo de sesión + `00_ESTADO_ACTUAL` + `_INDICE`, con `## Aprendizajes`, y `_BLUEPRINT/PLAN_DE_TRABAJO.md` actualizado SIEMPRE (estados, ajustes, cabecera `Actualizado:` y fila en `## Bitácora de cambios`).
7. **Diseño (solo perfiles con UI):** Impeccable obligatorio; `PRODUCT.md` + `STYLE_GUIDE.md` + `DESIGN.md`; `npx impeccable detect src/` en 0 findings.
8. **GitHub:** ramas `feature/`, `bugfix/`, `chore/`, `hotfix/`; Conventional Commits; nunca a `main` sin PR.

- **Rendimiento web (§4.14):** obligatorio con UI pública. Protocolo de 7 pasos (baseline → inventario de bytes → descargas duplicadas → imágenes → transporte → dispositivo del visitante → origen/CDN); sin medición antes/después (bytes por viewport en ≥3 corridas, mismos scripts y rutas) no hay entrega. Detalle en guía §4.14.

- **Guía de estilo web (§4.15):** obligatoria con UI. Antes de diseñar o modificar cualquier sitio, crear o cargar `STYLE_GUIDE.md` en la raíz del proyecto (plantilla: `_TEMPLATES/STYLE_GUIDE.md`). Tokens, tipografía, paleta, componentes, fotos, voz, accesibilidad y checklist; se complementa con `PRODUCT.md` + `DESIGN.md` (§4.11).

- **Plan de trabajo (§0.7/§0.12):** `_BLUEPRINT/PLAN_DE_TRABAJO.md` es documento vivo obligatorio; se actualiza en cada cambio/ajuste/cierre (nunca como sugerencia). `cerrar-sesion.ps1` actualiza cabecera y bitácora; `verificar-reglas.ps1 -Proyectos` falla si falta o está desactualizado.
- **GitHub siempre actualizado (§4.10):** cada cambio/ajuste/cierre se commitea y sube en la misma sesión (rama + PR en proyectos; nunca `main` directo). Repo guía: `sync-guia-proyectos.ps1` y `origin/main..HEAD = 0`; sin cambios locales ni commits pendientes.
- **Pruebas de navegador (§4.16):** obligatorias en cada feature nueva/modificada con UI; Playwright en `tests/e2e/` con `npm run test:e2e` (happy path + error/edge, estados, responsive; bug primero reproduce y deja regresión). Evidencia: comando, specs, `N passed`, trace/screenshot.
- **Feedback Loop completo siempre (§4.13/§21):** todas las puertas aplicables se ejecutan en cada entrega; las no aplicables se justifican `N/A: motivo`. Prohibido declarar listo con una puerta omitida o sin evidencia.
- **Plan en GitHub del proyecto (§0.7/§4.10):** `_BLUEPRINT/PLAN_DE_TRABAJO.md` actualizado SIEMPRE se commitea y pushea al repo GitHub del proyecto en la misma sesión (rama/PR; nunca `main` directo); verificar `git status --short -- _BLUEPRINT/PLAN_DE_TRABAJO.md` vacío y `git log origin/<rama>..HEAD -- _BLUEPRINT/PLAN_DE_TRABAJO.md` vacío. `verificar-reglas.ps1 -Proyectos` falla si queda sin commit o sin push.

- **Guía como RAG local (§0.21/§0.23):** cargar siempre `~/.agents/guia/GUIA_MAPA.md` y consultar solo la sección exacta con `node ~/.agents/bin/guia-tool.mjs section <id>` o `search "<tema>" --top 3` (texto original verbatim; sin red ni API). Prohibido leer la guía completa en tarea normal y citar reglas sin consultar su `§`. Si la búsqueda no convence o se edita la guía: abrir la sección/guía completa. El índice se regenera con `sync-guia-proyectos.ps1` y `verificar-reglas.ps1` valida versión/SHA.

- **Mantenimiento de MCPs/skills/versiones (§0.24):** cada sesión y al menos semanalmente ejecutar `~/.agents/bin/verificar-versiones.ps1`; MCPs obligatorios (`context-mode`, `engram`, `rea`, `hostinger`, `linear` si aplica), CLIs, skills, guía/RAG, backup y GitHub. Hostinger MCP global `https://mcp.hostinger.com` en todas las herramientas (OpenCode, Codex, Claude Code, Cursor, VS Code, Copilot CLI, Antigravity/Gemini plugin); actualizar parches/minor compatibles con backup y verificación; mayores requieren aprobación.

- **Agentes en VPS (§0.25, V1.31):** replicación mínima AUTORIZADA con `~/.agents/bin/vps/replicar-agente-vps.sh` (Node 24 aislado, context-mode 2.2.25, engram 3.9.1 con DB propia, reglas, guía/RAG, MCP en OpenCode). Sin REA, sin Linear, sin proyectos clonados. en el VPS solo existe lo instalado/clonado allí (sin sesiones, repos, MCPs, skills ni AGENTS del PC). NO clonar proyectos en VPS sin autorización explícita del usuario; si se autoriza, registrar ruta/rama en `_SESIONES` y `PLAN_DE_TRABAJO.md`. Stack de la app sí va en VPS según despliegue; stack del agente solo mínimo autorizado. No builds pesados en el VPS de producción compartido; nunca secretos/tokens en chat/repo/`_SESIONES` y rotar credenciales filtradas (`oc_sk_...`).

- **MCP y sincronización (§0.26, V1.32):** activos por defecto `context-mode`, `engram`, `hostinger`; `rea` y `linear` apagados y ocultos (se reactivan solo por orden). Al VPS solo se sincroniza lo portable (sin DB en caliente, tokens ni proyectos).

## Lectura eficiente (guía §0.21)
- **N0** reglas globales (auto) · **N1** `AGENTS.md` del proyecto (auto) · **N2** este resumen · **N3** solo las secciones de la tarea · **N4** guía completa solo en onboarding o cambio MAJOR.
- **Prohibido** releer lo que ya está en contexto o recargar la guía completa tras una compactación.
- Matriz tarea → secciones: UI §4.11/§4.13 · datos §6.1 · lógica §6.2 · deploy §0.9 · agentes §0.14 · memoria §0.15 · REA §0.18 · sesiones §0.12 · autoaprendizaje §0.20 · stack §0.11 · rendimiento web §4.14 · guía de estilo web §4.15.
- Réplicas que comparten Redis/DB consumen las mismas colas: retirar de inmediato o aislar. Auditar variables de comportamiento (OUTBOUND_MODE…) en cada deploy.

## Dónde está cada cosa
- `_BLUEPRINT/`: PRD, SCHEMA, STACK_DECISIONES (incluye *Registro de aprendizaje técnico*), ROADMAP, PLAN_DE_TRABAJO.
- `_CONTEXTO/`: CONVENCIONES, PROMPT_INICIO, este resumen.
- `_SESIONES/`: estado + bitácora. Memoria indexada: Engram (`mem_save` / `mem_search`) y `ctx_search`.
- Reglas por herramienta: `AGENTS.md` (fuente) y espejos generados (`CLAUDE.md`, `GEMINI.md`, `.cursor/`, `.windsurf/`, `copilot-instructions.md`).

## Comandos
- Gates: `npm run check` (o `make check` en Python).
- Verificar reglas: `~/.agents/bin/verificar-reglas.ps1 -Opcionales -Proyectos`
- Verificar loop: `~/.agents/bin/verificar-loop.ps1 -ProjectPath <ruta>`
- Reparar proyecto: `~/.agents/bin/sync-reglas-proyecto.ps1 -ProjectPath <ruta> -Repair -Opcionales`
- Backup guía: `~/.agents/bin/backup-guia.ps1` · Sync + push: `~/.agents/bin/sync-guia-proyectos.ps1`
