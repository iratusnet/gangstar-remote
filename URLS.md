# Mapa de URLs — Gangstar Remote 3.5

> Fonte da verdade das URLs, atualizada em 18/12/2026. README/DOCUMENTATION estão
> defasados (citam a VPS antiga); este arquivo vale mais.

## Produção atual — Northflank

| Onde | URL |
|---|---|
| Painel C&C (React) | https://cc7771--gangstar-cc--klnb722fkwmx.code.run/ |
| Login do operador | https://cc7771--gangstar-cc--klnb722fkwmx.code.run/#/login |
| Login do admin | https://cc7771--gangstar-cc--klnb722fkwmx.code.run/#/admin (porta na sidebar: botão ShieldCheck, desktop e mobile) |
| Gerador Bypass (iframe dentro do painel) | rota `/#/apk-bypass` do painel |
| Painel Bypass/Builder (Flask) | https://byp8088--gangstar-bypass--klnb722fkwmx.code.run/login |
| Painel Bypass direto | https://byp8088--gangstar-bypass--klnb722fkwmx.code.run/painel |
| Raiz do Bypass | `/` = 404 **por design** (esconde o painel dos clientes do APK) |
| Landing revenda | https://byp8088--gangstar-bypass--klnb722fkwmx.code.run/revenda |
| Crypter Telegram (wizard MTProto) | https://cc7771--gangstar-cc--klnb722fkwmx.code.run/#/telegram |
| Portal remote/WebRTC (Bypass) | https://byp8088--gangstar-bypass--klnb722fkwmx.code.run/remote |
| Viewer público de block screen | https://byp8088--gangstar-bypass--klnb722fkwmx.code.run/l/<screen_id> |
| Página pública de instalação (dropper) | https://byp8088--gangstar-bypass--klnb722fkwmx.code.run/meuspp/<token> e /i/<token> |
| APK de download (vítima) | https://cc7771--gangstar-cc--klnb722fkwmx.code.run/web/rat-app.apk |
| WebSocket dos dispositivos | `ws://cc7771--gangstar-cc--klnb722fkwmx.code.run/ws` (porta HTTP proxya WS) |

Credenciais: `admin` / `0101S` nos dois lados (o `INICIAR_PROJETO.bat` ecoa senha velha).

## Local (este PC)

| Onde | URL |
|---|---|
| Painel C&C | http://localhost:7771/ (rotas em `/#/...`) |
| Painel Bypass | http://localhost:8088/login |

## VPS antiga (Master da Web, 148.224.63.121)

- http://148.224.63.121:7771 e http://148.224.63.121:8088 — no último probe (18/12) a máquina
  respondia ping + porta 80, mas **7771/8088/3389 fechadas de fora**, e a cópia do projeto dela
  é anterior ao repo. Serviu de produção até o Northflank.

## Onde as URLs vivem no código

| Arquivo | O que crava |
|---|---|
| `server/.env` / `.env.vps` / `.env.vps.example` | `SERVER_URL`, `SERVER_WS_URL`, `BYPASS_URL` |
| `server/gangstar_env.py` | fallback de URL pública (api.ipify.org) |
| `android-rat/.../CommandControlService.java:57` | `SERVER_URL` hardcoded `ws://148.224.63.121:7771/ws` — rebuild do APK precisa do IP/domínio novo (`apk_builder._update_server_url`) |
| `web-app/src/pages/APKBypassIframePage.tsx` | runtime config (`__GANGSTAR_CONFIG__.bypass_url`) + fallback `:8088` |
| `web-app/src/App.tsx` | rotas do painel (inclui `/#/telegram`, que era página órfã até 18/12/2026) |
| `server/main.py` (`serve_spa_html`) | injeta `BYPASS_URL` do ambiente no index.html |
| `README.md` / `DOCUMENTATION.md` | **defasados** (37.148.132.138, postgres, `web/index.html`) |