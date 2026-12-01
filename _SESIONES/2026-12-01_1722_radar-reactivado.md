# Sesión 2026-12-01 17:22 — Radar caído en `crm.makeiteasycol.com` (404)

## Objetivo
Reactivar el CRM/Radar de Make It Easy en producción: `crm.makeiteasycol.com/radar` respondía 404.

## Diagnóstico (causa raíz)
- `https://crm.makeiteasycol.com/*` devolvía 404 de un Next.js con `basePath=/crm`.
- Nginx `/etc/nginx/sites-enabled/mie-crm` apuntaba **todo** a `127.0.0.1:3020`
  (contenedor `atiende-crm`, servido bajo `/crm`), no al Radar.
- PM2 ya **no tenía** el proceso `mie-crm` (:3011): la app estaba parada y sin `pm2 save`.
- Resultado: `/radar`, `/login` y `/api/radar/*` caían en la app nueva y devolvían 404;
  el webhook `/api/deploy` del workflow de GitHub tampoco llegaba a la app del Radar.

## Cambios aplicados (VPS 187.77.196.199)
| Qué | Antes | Ahora |
|---|---|---|
| PM2 | `mie-crm` detenido | `pm2 start ecosystem.config.js` + `pm2 save --force` (online, :3011) |
| Nginx `mie-crm` | `/` → :3020 | `/` y `/_next/static/` → :3011 (Radar) · `/crm` → :3020 (CRM nuevo) |
| Backup nginx | — | `/root/mie-crm.nginx.bak.202612012221` |
| Repo | `deploy/nginx-crm.conf` desactualizado | espejo exacto de la config viva |

Comandos:
```bash
ssh root@187.77.196.199
pm2 start /var/www/apps/mie-crm/ecosystem.config.js && pm2 save --force
nginx -t && systemctl reload nginx
```

## Verificación pública (2026-12-01 22:21 UTC)
| Ruta | Antes | Ahora |
|---|---|---|
| `/login` | 404 | **200** (build `AkiltqBJ5DF7A8ZiUvqlB`) |
| `/` | 404 | **307** → `/login` |
| `/radar` | 404 | **307** → `/login` (ruta existe, pide sesión) |
| `/api/radar/search`, `/api/radar/zones`, `/api/radar/config`, `/api/radar/leads` | 404 | **401** (auth requerida) |
| `/api/deploy` sin firma | 404 | **401** (webhook vivo) |
| `/_next/static/chunks/*.css|js` | — | **200** (assets del Radar) |
| `/crm`, `/crm/login` | 307 | 307 → SSO de Atiende (sin cambios) |

## Aprendizajes
- Cambiar el `proxy_pass` de un dominio sin comprobar el proceso detrás deja la app anterior
  huérfana (PM2 sin `mie-crm`) y convierte todas sus rutas en 404 del vecino.
- Dos apps Next.js en el mismo dominio exigen rutas separadas (`/crm` para la nueva) y `/_next`
  no se puede compartir: cada app tiene sus propios chunks.
- Tras cualquier `pm2 start` hay que hacer `pm2 save --force` o el próximo reboot lo pierde.

## Pendientes
- [ ] Probar el Radar autenticado (buscar Mazurén + Gimnasios, convertír en lead, cotización).
- [ ] `PAGESPEED_API_KEY` sigue vacía en `/var/www/apps/mie-crm/.env`.
- [ ] Revisar `crm.atiende.makeiteasycol.com`: el contenedor corre con `basePath=/crm`, por lo que
      la raíz de ese subdominio devuelve 404 (debe entrar por `/crm`).
- [ ] Añadir chequeo de uptime para `/radar` (307) y `/api/health` del Radar.
