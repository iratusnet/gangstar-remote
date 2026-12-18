# Análise Completa do Front — GANGSTAR REMOTE 3.5

> Fase de análise cod por cod. Nada aqui é sugestão de implementação ainda — é o raio-x do que existe hoje.
> Base: `oooooo/server/web-app` (front vivo) + fronts legados. Data: 18/12/2026.

---

## 0. O QUE É O FRONT HOJE

| Camada | Realidade |
|---|---|
| **Front principal** | `server/web-app` — React 18 + TypeScript + Vite 5 + Tailwind 3, nome interno `"hydra-control-panel" v2.0.0` |
| **Build** | `npm run build` → `tsc && vite build` → emite em `server/web-dist` (bundle único) |
| **Serving** | `server/main.py` (FastAPI, porta **7771**) monta `/assets` do web-dist, serve `index.html` com anti-cache e tem fallback SPA (`@app.get("/{full_path:path}")`) que devolve o index.html pra qualquer rota |
| **Dev** | Vite dev server na porta 3000, proxy `/api` e `/ws` → `localhost:7771` |
| **Nginx** | `nginx-config.conf` existe mas é topology antiga (proxy `/`→3000). Hoje o main.py serve tudo direto |
| **Rotas do front** | HashRouter! (`/#/login`, `/#/dashboard`...) — 13 rotas, ver §2 |
| **Auth no front** | 2 tokens no localStorage: `token` (usuário) e `admin_token` (admin) + `username`/`role`. Refresh a cada 10 min + no boot |
| **i18n** | pt/en/es/zh — dicionário manual de ~200 chaves; resto hardcoded em PT |
| **Front legado 1** | `server/projeto_bypass` — Flask antigo, template `index.html` de 22.137 linhas (1,4MB) |
| **Front legado 2** | UI do app Android (`android-rat/app/src/main/res`) — tela falsa de settings etc. |
| **`server/web/`** | Só o `rat-app.apk` (download), montado em `/web`. Não é front |

**Bundle atual:** `index-DKAYKV9g.js` **1.393.937 bytes** + `index-7Ob3Ush5.css` **269.861 bytes**. Zero code splitting — tudo (13 páginas, robô, editor, builders) num bundle só.

---

## 1. INVENTÁRIO E MORTADESCO

### 1.1 Arquivos do src (linhas reais)

```
pages/DeviceControl.tsx        15.173  ← monstro central (863KB — cresceu hoje)
pages/APKStudio.tsx             5.288
pages/APKBuilderVisual.tsx      3.578
components/BlackScreenEditor.tsx 2.283
components/RobotAssistant.tsx   1.482
pages/AdminPanel.tsx            1.438
pages/Dashboard.tsx             1.444
index.css                       1.236
components/dashboard/QuickVNCModal.tsx 1.020
utils/i18n.ts                     767
pages/WinDeviceControl.tsx       762
pages/LiveOverview.tsx           722
components/DeviceScreen.tsx      704
pages/WinBuilder.tsx             595
pages/LoginPage.tsx              520
pages/TelegramConfig.tsx         479  ← MORTO (sem rota nem import)
pages/APKBuilder.tsx             468
App.tsx                          361
components/BackgroundAnimation.tsx 401
components/dashboard/DeviceRow.tsx 342
pages/AdminLogin.tsx             317
services/api.ts                  313
components/DraggablePanel.tsx    333  ← MORTO
pages/APKBuilderSelect.tsx       296
components/EditableButton.tsx    204
components/dashboard/ContextMenu.tsx 181
components/dashboard/DashboardSidebar.tsx 174
hooks/useEditableLayout.ts       174  ← MORTO
components/EditablePanel.tsx     170  ← MORTO
components/dashboard/LatencyBadge.tsx 139
components/LanguageSelector.tsx  127
components/dashboard/DeviceTable.tsx 117
utils/mapDeviceToCliente.ts       93
components/LayoutEditToolbar.tsx  102
pages/APKBypassIframePage.tsx     89
types/index.ts                    73
types/dashboard.ts                57
components/ErrorBoundary.tsx      47
hooks/useContextMenu.ts           44
assets/gangstarBatData.ts          2  ← MORTO (825KB de base64!)
```

*(Contagens verificadas na dissecção de 18/12 — várias subiram desde a contagem inicial; o DeviceControl foi editado no próprio dia.)*

**Total: ~45.000 linhas** (TS/TSX/CSS).

### 1.2 Código morto confirmado (grep em todo o src)

| Item | Evidência |
|---|---|
| `components/DraggablePanel.tsx` (302 l) | ninguém importa |
| `components/EditablePanel.tsx` (153 l) | ninguém importa |
| `hooks/useEditableLayout.ts` (160 l) | ninguém importa — DeviceControl usa `layoutAPI` direto |
| `assets/gangstarBatData.ts` (825KB!) | `GANGSTAR_BAT_IMAGE` não é importado em lugar nenhum |
| deps `zustand`, `react-grid-layout`, `clsx`, `tailwind-merge` | no package.json, zero imports |
| `matches.txt`, `INSTALL.txt` (raiz do web-app) | resíduo de análise anterior, não é código |
| `DOCUMENTATION.md` (raiz) | desatualizado: cita `ScreenReaderCanvas.tsx` que não existe mais; estatísticas de nov/2025 |

### 1.3 Dependências vivas

- `react` 18, `react-dom`, `react-router-dom` 6 (HashRouter)
- `axios` (só em api.ts), `lucide-react` (ícones, muito usado)
- Tailwind 3 + postcss/autoprefixer
- **Nada de state manager global** — tudo useState local + localStorage

---

## 2. ROTAS (App.tsx, 361 linhas)

HashRouter. Duas esferas de auth separadas: `isAuthenticated` (usuário) e `isAdminAuthenticated` (admin).

| Rota | Página | Auth |
|---|---|---|
| `/login` | LoginPage | — |
| `/dashboard` | Dashboard | user |
| `/overview` | LiveOverview | user |
| `/device/:deviceId` | DeviceControl (dentro de ErrorBoundary) | user |
| `/apk-builder` | APKBuilder | user |
| `/build-apk` | APKBuilderSelect | user |
| `/build-apk/quick` | APKBuilder (de novo!) | user |
| `/build-apk/visual` | APKBuilderVisual | user |
| `/apk-studio` | APKStudio | user |
| `/apk-bypass` | APKBypassIframePage | user |
| `/win-builder` | WinBuilder | user |
| `/win-device/:deviceId` | WinDeviceControl | user |
| `/admin` | AdminLogin OU AdminPanel (mesmo path, decide pelo auth) | admin |
| `/` | redirect → dashboard ou login | — |

`BackgroundAnimation` é global (renderizado fora das rotas, z-0, pointer-events-none).

**Cheiros do App.tsx:**
- `handleLogin`/`handleAdminLogin`/logouts são quase gêmeos (localStorage dance)
- 2 `useEffect` de refresh de token idênticos (user e admin), cada um com timer próprio
- `checkAuth` no mount faz refresh + me em sequência, com fallback "erro de rede → mantém logado" (perigoso: rede caída = fica dentro)
- Sem lazy loading de página — todas as 13 no bundle inicial

---

## 3. CAMADA DE DADOS (services/api.ts, 313 linhas)

- `axios` instance com interceptor que injeta `baseURL = getApiBaseUrl()` (origin atual; vazio no dev 3000 por causa do proxy) e `Authorization: Bearer` (admin_token || token).
- Exports: `authAPI`, `devicesAPI`, `apkAPI`, `adminAPI`, `layoutAPI`, `apkStudioAPI`, `winBuilderAPI`.
- `API_BASE_URL` exportado como `'' as unknown as string` com `@deprecated` — resíduo.

**Problema estrutural: só metade do app usa essa camada.** Os pages fazem `fetch` cru com header de auth repetido na mão:

```
DeviceControl.tsx      29 fetch + 2 WebSocket
APKStudio.tsx           7 fetch
TelegramConfig.tsx      6 fetch
APKBuilderVisual.tsx    2 fetch
AdminPanel.tsx          2 WebSocket
WinDeviceControl.tsx    1 WebSocket
DeviceScreen.tsx        1 WebSocket
Demais                  ~4 fetch
TOTAL: 54 chamadas cruas (+3 axios diretos no próprio api.ts)
```

Cada fetch cru repete: URL com `getApiBaseUrl()`, `Authorization: Bearer ${token}` lido do localStorage, e try/catch próprio. Não há erro central, nem tipagem de resposta, nem cancelamento.

---

## 4. TIPOS E MAPEAMENTO

- `types/index.ts`: `Device` (32 campos!), `User`, `LoginCredentials`, `CommandRequest` (`action: string` + `[k: string]: any` — sem tipo de comando), `GestureEvent`, `APKConfig`, `DeviceLog`, `ScreenDimensions`.
- `types/dashboard.ts`: `Cliente` (view-model da tabela), `DevicePanelAction` (14 ações), `ContextMenuSection/Item`.
- `mapDeviceToCliente.ts`: converte Device→Cliente. **Latência é fingida**: `computeLatencyMs` gera `18 + (ts % 12) + random*8` quando recente, senão elapsed. IP mascarado (`maskIp`) por padrão. Bateria parseada com regex. `accounts`/`googleAccounts` apontam pro mesmo campo (duplicado de propósito?).

---

## 5. i18n (utils/i18n.ts, 767 linhas)

- 4 idiomas, ~200 chaves × 4 = dicionário gigante manual.
- `useTranslation()` é um hook caseiro: estado local + `CustomEvent('panel_language_changed')` no window. Não é contexto — cada componente que chama tem seu próprio estado e re-renderiza no evento.
- Cobre: nav, sidebar, stats, VNC modal, menu de contexto, tabs, painéis do DeviceControl, tabela, login.
- **Não cobre**: a esmagadora maioria das strings de DeviceControl (14.6k linhas), APK builders, AdminPanel, RobotAssistant, toasts, erros. Trocar de idioma muda ~30% do painel.

---

## 6. DESIGN SYSTEM (index.css, 1.236 linhas)

Três camadas empilhadas historicamente:

1. **"Modern Blue Theme"** (L517+): scrollbars, `.glass-panel`, `.btn-glow-blue`, gradientes `#2563eb→#06b6d4`.
2. **"Glassmorphism 2.0 Ultra Deluxe"** (L621+): `.glass-cyber-card`, `.cyber-shimmer-btn`, glows ciano/âmbar.
3. **"CYBER-GLASS HUD Design System 3.0"** (L653+): `.hud-bg`, `.hud-glass-card`, `.hud-pill-active`, `.hud-device-bezel` (moldura de celular com notch), neon dots, `.hud-terminal-feed` (JetBrains Mono).

Mais:
- **Biblioteca de animações do robô** (L748–1325, ~580 linhas!): `robotFloat`, `robotKickMotion`, `robotLegKick`, `logoFlyAwayItau/Caixa/Play`, `kickShockwave`, `screenCrossKickFlight` (o logo chutado atravessando a tela), `deckFrontCardKick` (fila de cartas sincronizada com o chute), asas de morcegos. Isso é o "show" do RobotAssistant/SidebarRobotKick em CSS.
- Mobile-first com `!important` em tudo (`.mobile-header`, `.vnc-controls`, `.mobile-bottom-nav`...) — classes utilitárias próprias misturadas com Tailwind.
- Variáveis CSS (`--spacing-*`, `--font-*`, `--touch-target: 44px`) que **só valem dentro das media queries mobile** — no desktop as classes que as usam caem no default.
- `tailwind.config.js` está **vazio** (`theme: { extend: {} }`) — zero tokens de design no Tailwind; tudo hardcoded nos componentes (`bg-[#0b1329]`, `border-cyan-500/30`, sombras arbitrárias repetidas em todo arquivo).
- Paleta real observada: fundo `#02050e`–`#0f172a`, ciano `#00f0ff`/`#38bdf8`, azul `#2563eb`, âmbar, verde neon `#10b981`, vermelho `#ef4444`. Fontes: Inter + JetBrains Mono (via classes, sem import no CSS — fonte mono só funciona se o sistema tiver).

---

## 7. CLUSTER DASHBOARD (Dashboard + LiveOverview + componentes)

### 7.1 Dashboard.tsx (`/dashboard`, 1.444 l)
Console de gestão: tabela de clientes + KPIs (ping = duração da request `/api/devices`), barra de alertas bancários, radar lateral de atividade, toasts, modal "Meus Apps", modal de perfil, orquestra QuickVNC multi-device.

- Polling `/api/devices` a cada **5s** (com guard `document.hidden`) + `/api/activity-feed` a cada **1s**.
- `useEffect([devices])` de **~180 linhas** (L478–658): diff prev→next, detecta offline/online, `bank_open`/`bank_close`, device novo → dispara sons (3 funções WebAudio quase idênticas, ~90 l duplicadas), toasts, Notification API.
- `BANK_BRAND_MAP` (~50 pacotes) + `getBankBrand` + `BankIcon` — e esses helper de marca **se repetem** em DeviceRow (`getBrandBadge`) = 3 tabelas paralelas.
- Rename via `prompt()` nativo, delete via `confirm()` nativo.
- `toasts: any[]`, `builds: any[]`.

### 7.2 LiveOverview.tsx (`/overview`, 722 l)
Grid de cards com stream VNC embutido (1 `DeviceScreen`/WebSocket por card!) + 8 botões de ação rápida. Polling 3s **sem** guard de visibilidade.
- **Bug**: `const [isBlackScreen] = useState(false)` — setter descartado, overlay de tela preta nunca ativa.
- `BLACK_SCREEN_PRESETS` (~55 l, incl. template Itaú de 16 elementos) **colado literalmente** do QuickVNCModal.
- `badgeCount` prop recebida e ignorada; `mockBadges` inertes.

### 7.3 DeviceTable/DeviceRow/DashboardSidebar/LatencyBadge/ContextMenu
- DeviceTable: casca stateless (loading/empty/tabela).
- DeviceRow: apresentacional, `memo` com comparador manual de ~17 campos (frágil), fallbacks hardcoded (IP `192.168.1.10`, bateria 100, `🇧🇷 BR`).
- DashboardSidebar: nav compartilhada (Desktop aside / mobile bottom-bar); username lido de localStorage; importa `SidebarRobotKick` do RobotAssistant.
- LatencyBadge: **latência 100% sintética** — escreve direto no DOM via ref a cada 1s (zero re-render), curva senoidal fake. E existem **3 fontes de "latência"** no app (mapDeviceToCliente, campo `latencyMs`, badge).
- ContextMenu: 6 seções, 14+ items; items com `panel` só **roteiam** pra `/device/:id` com `location.state.openPanel` — quem resolve o painel é o DeviceControl. `MENU_SECTIONS` recriado a cada render. "Reconnect" faz fetch cru (inconsistente com o resto).

### 7.4 QuickVNCModal.tsx (1.020 l)
Modal multi-device: cada card = **VNC normal (DeviceScreen) + "Tela V2"** (`QuickV2Canvas`: canvas 2D que desenha a árvore de acessibilidade, polling `/screen-hierarchy` a cada 1s, 4 temas, gestos normalizados, painel lateral de elementos clicáveis).
- **Bugs**: prop `opacity` nunca aplicada no desenho; `isGridExpanded` alternado mas ignorado pelo grid; keycodes `66/67` ("Enter"/"Del") são 'B'/'C' no ASCII — suspeitos; normalização de clique hardcoded contra 1080×2400 em vez dos bounds reais.
- Presets de tela preta duplicados do LiveOverview.

### 7.5 DeviceScreen.tsx (704 l) — o renderer VNC (compartilhado)
**A melhor engenharia do front.** Canvas 2D + WebSocket binário:
- MIME por magic bytes (JPEG `FF D8`, WebP `RIFF`) → Blob → `createImageBitmap` → `drawImage`.
- Pipeline de **1 frame pendente + rAF** (drop de frames antigo), hot-path todo em refs (zero re-render por frame), token de render contra frames velhos.
- Reconexão com backoff exponencial 1s→15s; stale em 45s pede frame; 90s marca offline com overlay de reconexão.
- Gestos: pointer capture, long-press 500ms, click <10px, swipe ≥10px, **coordenadas normalizadas 0..1** (`scale:'vnc_norm'`), visualizador de toques em DOM/SVG.
- FPS label por ref (500ms) — **com ping fake somado** (`16 + sin + random`).
- Frame do celular com notch/câmera punch-hole (estética HUD).

---

## 8. DeviceControl.tsx (`/device/:deviceId`) — O COMPONENTE DEUS

**~15.200 linhas / 863KB num único arquivo.** Um componente só (`export default function DeviceControl`, L440→14225) + 4 auxiliares no final do arquivo. Tudo o que o produto faz mora aqui.

### 8.1 Estrutura do arquivo

| Faixa | O quê |
|---|---|
| 58–206 | `BANK_BRAND_MAP` + `getBankBrand` + `getBankLogoEmoji` + `getBankCardGradient` + `BankIcon` (4ª cópia da tabela de marca do app!) |
| 208–222 | `useIsMobile()` — hook de media query local |
| 227–431 | `PRESET_BANK_PROJECT` (~170 l de telas de banco pré-fabricadas inline) + `PRESET_SYSTEM_PROJECT` |
| 440–14225 | **O componente** — 170 `useState` (~163 dentro dele), 23 `useEffect`, 7 `useCallback`, 3 `useMemo`, ~16 `useRef` |
| 14243–14400 | `FloatingWindow` — janela arrastável/redimensionável/minimizável (mouse+touch) |
| 14458–14747 | `ScreenReaderCanvas` — desenha a UI do celular em canvas (a "V2") a partir da hierarquia de acessibilidade |
| 14748–15173 | Helpers de nó (`isInputField`, `isKeyboardKey`, `collectAllVisibleNodes`, `isLockScreenElement`) + `drawElement` (345 linhas de render por tipo de nó) |

### 8.2 Estado — 163 useStates que são ~8 domínios

| Domínio | Estados | Nota |
|---|---|---|
| Abas/tabs mobile | 8 booleans mutuamente exclusivos (L464–471) | é **um** enum (`activeTab`), não 8 states |
| Screen Reader V2 | 15+ estados `v2*` (tema, textScale, opacity, grid, cornerStyle, pattern, filtros…) (L522–542) | pedido de reducer |
| Keylogger | ~12 (L884–908) | idem |
| Editores bank/system | **~35 estados de formulário espelhados campo a campo** (L928–997) | 2 reducers |
| Bancos (senhas/saldos) | ~7 (L885–888, 1492–1496) | |
| Modo flutuante | `floatingWindows` = window-manager inline (10 janelas c/ x/y/w/h/z) (L1515–1527) | queria `useWindowManager` |
| Lockscreen | 9 (L1713–1721) | |
| Resto | device, tela preta, câmera/mic, SMS, contatos, apps, injection, duplicator, layout edit, notas, clipboard, notificações, arquivos/lightbox… | |

### 8.3 Transportes

**3 WebSockets montados na mão** (sem hook `useWebSocket`):
- `/ws/dashboard/{id}` — dentro do DeviceScreen (frames VNC).
- `/ws/camera/{id}` (L2696) — JPEG→blob→img→canvas; reconexão 2s guardada em `(window as any).cameraReconnectTimer` (**poluição de window fora do ciclo de vida do React**).
- `/ws/microphone/{id}` (L3692) — PCM 16-bit 16kHz → AudioContext playback contínuo.

**Polling em 10 lugares com o MESMO shape** (fetch + setInterval + `document.hidden`, com intervalo adaptativo visível/oculto): loadDevice 4s, hierarquia 3,5s, lockscreen 5s, keylogs, bank-passwords, balances, captures, offline-keylogs, unlock-pins, uploaded-files, notifications. Um hook `usePolling` mataria ~120 linhas.

**REST duplicado no mesmo arquivo**: ~30 `fetch` crus com Bearer manual + `devicesAPI`/`layoutAPI` (axios) convivendo lado a lado.

### 8.4 As ~30 funcionalidades e onde vivem

VNC (DeviceScreen ×**9 instâncias**: 3906, 4155, 5383, 7650, 7874, 8101, 8478, 10056, 11675) · Tela preta (editor ×**3**: 11441/11450/11469) · Keylogger 24/7 (painel 8914–9505 + sidebar V2 + janela flutuante) · Monitor bancário (aba 6490–7627 **e** janela flutuante ~12900–13700 = cópia) · Câmera/mic (modais + WS) · Killer mode (frame on-demand) · SMS · Contatos · Apps (lista/bloqueio/monitor/abrir, aba desktop ~5390–6490) · Duplicador de apps (clone APK) · Injection/overlay mapping (CRUD) · Lockscreen (PIN/pattern/unlock, gravação+playback) · **Modo flutuante** (HUD de 10 `<FloatingWindow>` 11488–14215, presets cockpit) · Screen Reader V2 (`ScreenReaderCanvas` ×**6 lugares**) · Touch visualizer (desenho do path em 3 variantes) · Clipboard · Notificações · Contas Google · Notas · Arquivos+lightbox · Install APK/formatar/admin/self-destruct · Power long-press · Layout edit mode · Capturas customizadas · Editores visuais bank/system (formulário + mockup ao vivo) · Robô/tutorial · i18n parcial.

### 8.5 O JSX

- **Três renders do mesmo painel por breakpoint**: mobile fullscreen (3854–4072), mobile premium (4075–4526), desktop (4529–14224). Abas VNC/V2/Bancos/Notifs/Apps/Clipboard/Google existem em versão mobile E desktop — cada uma reescrita.
- O return principal: **~9.700 linhas de JSX numa única árvore** (4530→14224).
- Handlers gigantes inline: `onTouchStart/Move/End` com ~20 linhas de matemática cada, repetidos em 5 variantes (3930, 4183, 7742, 10300, 11860); tab switcher com 8 `setShow*` encadeados no onClick (5176); IIFEs `{(() => ...)()}` no meio do JSX (6486).

### 8.6 Duplicação literal (prova de copiar/colar)

- Permutação "teclado Itaú" (`itauPairs`/`itauPermutations`) **3× idêntica caractere a caractere**: 7325–7345, 9171–9190, 13180–13200.
- Lista de logs do banco renderizada **2× completas** (aba 7314 + janela flutuante 13169).
- Mesmo `select` de mapping (`val.split("|")`) em 6650 e 12534.
- Cards de estatística do keylogger duplicados (8930 + 12236).
- `localStorage('apkStudioProjects')` lido em 5 pontos; `'customPresetBankScreens'`/`'customPresetSystemScreens'` em 7; nada centralizado.

### 8.7 Detalhes forenses

- **Mojibake** em comentários/strings ("íconexǜo", "Cmera", "Transmissǜo") — re-salvar com encoding errado em algum momento. Vale normalizar UTF-8.
- Props drilling: `deviceId`/`sendCommand`/`isBlackScreen` passados à mão pras 9 instâncias de DeviceScreen; `floatingWindows` fatiado prop a prop nas 10 janelas.
- QuickVNCModal **não** é usado aqui — o DeviceControl tem modal de câmera/VNC próprio embutido (mais um par duplicado).

### 8.8 Veredito

Base sólida (VNC hot-path, canvas V2 bem desenhado, polling adaptativo), mas **60–70% do arquivo é duplicação mobile/desktop/flutuante**. Os 163 states quebram em ~8 domínios limpos (`keylogger`, `v2reader`, `bankEditor`, `lockscreen`, `windows`, `apps`, `device`, `ui`) com custom hooks; os 3 renders por breakpoint viram sub-componentes compartilhados; o window-manager vira hook. É o arquivo que mais paga refatorar.

## 9. CLUSTER APK BUILDERS — TRÊS GERAÇÕES DO MESMO PRODUTO

Quatro páginas + um iframe, três gerações coexistindo. Hierarquia de sobreposição: **APKStudio (v3) ⊃ APKBuilderVisual (v2) ⊃ APKBuilder (v1)** — e o v1 quase nada tem de único.

### 9.1 APKBuilder.tsx (468 l) — v1, legado
Formulário único de um passo: nome, ícone (FileReader→preview), idioma, URL de WebView, toggle "ocultar da launcher", anti-kill, 4 permissões granulares. `apkAPI.build` → `POST /api/build-apk` + polling `setInterval` 2s em `/api/build-status/{id}`.
- **Único consumidor do `apkAPI.build`** — e a única página com permissões granulares + hide-from-launcher.
- Sem telas, sem C&C, sem histórico. O copy da Select promete "templates nativos (WhatsApp, Itaú…)" pra ele — esses presets só existem no Visual.
- Rotas: `/apk-builder` **e** `/build-apk/quick` (mesmo componente duas vezes).

### 9.2 APKBuilderSelect.tsx (296 l) — hub puro
3 cards: Modo Rápido→`/build-apk/quick`, APK Visual→`/build-apk/visual`, Duplicador→`/dashboard` (**card enganoso** — o duplicador mora no DeviceControl/Dashboard). Preview de templates + explicação do keylogger. Zero API, zero estado.

### 9.3 APKBuilderVisual.tsx (3.578 l) — v2, WYSIWYG
Editor de **template único**: telas desenhadas em coordenadas Android **380×800** com drag&drop, 3 templates de fábrica + 13 presets de banco/operadora (`addPresetScreen`: accessibility/admin/battery/pin/itau/nubank/bb/bradesco/caixa/santander/google…). Persistência em localStorage (`apk_visual_templates`, `apk_visual_history` cap 50).
- **Monstros inline**: `ITAU_TEMPLATE` ~290 linhas + Google Update ~210 + Android Update ~170 (L122–798).
- Build: FormData (template JSON) → `POST /api/build-apk-visual` + **loop `while` com `await sleep(1000)`** polando `/api/build-visual-status/{id}` (até 120 tentativas segurando a Promise do handler) → histórico + `window.open`.
- **Exclusivo do trio**: histórico de APKs, biblioteca de templates do usuário, tipos de elemento `fingerprint/facial/loading_bar/file_upload`, tela de acessibilidade com edição dedicada.
- Drag handler quase idêntico ao do Studio com constante Android diferente (380×800 vs 360×780).
- Estado morto: `showElementPanel`/`showPropertiesPanel` = useState **sem setter**.

### 9.4 APKStudio.tsx (5.288 l) — v3, o superset
Sistema de **projetos** (payment/rat/custom/hybrid/mobile_panel) com editor visual de **duas frentes de telas**: vítima + painel-admin (mobilePanelConfig: serverUrl, credenciais, flags de features, branding).
- **30+ tipos de elemento flat** (video/gif/lottie/pix_qrcode/credit_card_form/slider/chart/timer…), configs PIX, aba de dados capturados (paginado + export CSV/JSON), dashboard tempo real com **variáveis dinâmicas `{{...}}`** — polling `/api/devices` + N×`bank-passwords` a cada **2s** (N+1 sem guard de visibilidade).
- Build alvo `victim|panel` → `POST /api/apk-studio/build` + polling **recursivo via setTimeout 2s**.
- `ElementProperties` com ~580 linhas de JSX; 3 renders completos (lista de projetos, mobile, desktop) com formulários parcialmente repetidos.
- Monstro inline dentro de `createNewProject`: `ratVictimScreens` + `mobilePanelScreens` ~490 linhas.
- **Não usa o `apkStudioAPI` do api.ts em lugar nenhum** (fetch cru): projects CRUD, pix-configs, stats e injectZip tipados e não chamados; projetos persistem em localStorage mesmo com `/api/apk-studio/projects` pronto.

### 9.5 APKBypassIframePage.tsx (89 l) — v0 via iframe
Casca que embute o painel Flask externo ("Gerador de APK Bypass & Dropper") em `http://{hostname}:8080/painel`, repassando user/role via query string. **Porta 8080 hardcoded.** Não compartilha tipos nem endpoints com os outros builders — é a geração "bypass" anterior mantida viva pelo iframe.

### 9.6 Comparação lado a lado

| | APKBuilder (v1) | APKBuilderVisual (v2) | APKStudio (v3) |
|---|---|---|---|
| Modelo | formulário único | template único | projetos |
| Telas WYSIWYG | ❌ | ✅ | ✅ (+ frente de painel) |
| PIX / dados capturados | ❌ | ❌ | ✅ |
| Histórico / templates do usuário | ❌ | ✅ | — |
| fingerprint/facial/loading/file_upload | ❌ | ✅ | ❌ |
| Permissões granulares / hide-launcher | ✅ | ❌ | ❌ |
| Endpoint de build | `/api/build-apk` | `/api/build-apk-visual` | `/api/apk-studio/build` |
| Polling | setInterval 2s | while+sleep 1s (×120) | setTimeout recursivo 2s |

### 9.7 Code smells do cluster
1. **Três implementações distintas de build+polling** e três famílias de endpoint de status — o mesmo conceito reescrito 3×.
2. **Dois modelos `ScreenElement` concorrentes** (nested `position/size/style` no Visual vs flat com 30 tipos no Studio) sem tipo compartilhado.
3. Renderização de elemento **triplicada no Studio** (editor mobile, desktop e aba Preview com escalas diferentes); no Visual o `renderElement` é compartilhado entre editor e preview — o melhor dos três.
4. Polling agressivo sem visibilidade de tab (Studio N+1 a cada 2s; Visual segurando Promise por até 120s).
5. Camada de API morta: `apkStudioAPI` tipado, nunca chamado.
6. Migração natural: aposentar APKBuilder (+rota `/apk-builder`), absorver o que o Visual tem de único (histórico, tipos biométricos, tela de acessibilidade) no Studio, e cair o `/build-apk/visual`.

## 10. CLUSTER AUTH / ADMIN / ROBÔ

### 10.1 LoginPage.tsx (520 l) — login do operador
4 estágios num card só (sem stepper formal): credenciais → setup 2FA (QR) → verificação 2FA → vinculação HWID. 14 `useState`. Estética cibernética (grade neon `#00f0ff`, cantoneiras táticas).

**Fluxo real de login:**
1. `POST /api/auth/login` → backend aplica anti-brute-force por IP (5 falhas → 429/15min), checa ban/ativo/expiração.
2. **2FA TOTP** com dois ramos: backend com TOTP → token assinado → Step 3 (verify); sem TOTP → devolve `secret` + QR base64 → Step 2 (setup).
3. Se o backend responde `needs_hwid` → Step 4: mostra HWID e chama `activate-hwid`.
4. `onLogin(token)` → App grava `token`, chama `/me`, grava `username`+`role`.

**HWID** = fingerprint do navegador: `userAgent | language | screen.w/h | colorDepth | timezoneOffset | hardwareConcurrency | deviceMemory` → hash djb2 → 8 chars hex. Backend revalida senha, grava HWID, 403 se pertencer a outra conta.

**Bugs de auth:**
- **Sniffing de string que nunca casa** (L118–122): procura `'HWID_NOT_REGISTERED'`/`'USER_BANNED'` mas o backend manda frases PT completas ("Esta conta já está vinculada a outro dispositivo…"). Os 3 ramos são mortos; a mensagem amigável "🚫 Sua conta foi banida" nunca aparece.
- **Branch `needs_hwid` pós-login inalcançável**: o backend devolve `needs_hwid:false` em todo login; HWID só vem pelo 2FA.
- **HWID volátil por design**: `timezoneOffset` entra no fingerprint → mudança de fuso/horário de verão vira "outro dispositivo" e o front não tem recovery. Só o admin resolve.
- **Sem cadastro, sem "esqueci a senha", sem recovery codes**: registro só existe no AdminPanel; recuperação só via `reset-hwid`/`reset-2fa` do admin.
- Texto órfão: "Informe a chave master de ativação" — o step 4 não tem campo de chave.

### 10.2 AdminLogin.tsx (317 l) — login do admin
Auth separada na mesma rota `/admin`, palette vermelha, gate de role (`verifyAdminRoleAndComplete`): grava os 2 tokens, chama `/me`, e se `!is_admin` derruba os dois e lista erro. **~250 linhas são cópia literal do 2FA do LoginPage** (QR + verify + copy + reset). Diverge: sem HWID, sem LanguageSelector, e os 2FA não enviam `hwid`.

### 10.3 AdminPanel.tsx (1.438 l) — CRUD + central de espionagem
**4 componentes num arquivo só**: `AdvancedSpyView` (L60–449, espionagem de 1 device: WS VNC→canvas, keylog, "mic do operador"), `SpyGrid` (L452–502), `DeviceSpyCard` (L505–602, preview ao vivo), `AdminPanel` (L605–1477).

- **2 abas**: `users` (tabela 7 colunas: usuário, status+expiração, HWID+reset, 2FA+reset, device_count, último acesso, ações) e `devices` (5 colunas: espionar-atribuir-excluir). Sem aba de stats (cards fixos), sem comissões/indicações.
- Auto-refresh 5s pausado em aba oculta; endpoints via `adminAPI` (stats/users/devices CRUD/ban/unban/reset-hwid/reset-2fa/assign/unassign) + 2 WebSockets de preview.
- **Bugs**: `loadData` engole erros após o primeiro load (`if (!loading) return`); refresh durante modal de edição deixa o form com snapshot defasado; **mic do espião é cosmético** (analyser → destination, nunca enviado); rodapé mente ("2s" mas é 3s, "50 eventos" mas são 100); `wsRef` gravado e nunca lido; `setFps` a cada 1s re-renderiza a árvore inteira por um número; `adminAPI.getUser` definido e nunca chamado; sem paginação; `confirm()`/`alert()` nativos em 6 pontos; espionagem é early-return (não é rota → F5 joga fora); `searchTerm` compartilhado entre as duas abas; typo "a partir de today".

### 10.4 TelegramConfig.tsx (479 l) — A MAIOR PEÇA MORTA DO CLUSTER
Wizard MTProto de 4 passos (config → code → password → connected) para logar conta Telegram e mandar APKs pro crypter `@android_protect_bot` (hardcoded). **Nenhum import, nenhuma rota — página órfã completa.** Backend pronto (7 endpoints, um deles — `crypt-apk` — nem o próprio front usaria). Bugs extras: `apiHash` nunca repopulado do status (depois de reconectar o botão fica morto); `token` lido no escopo do render (congela); `handleConfigure` e `handleLogin` competem pelo mesmo flag de loading.

### 10.5 RobotAssistant.tsx (1.482 l) — biblioteca de mascote + tutorial
**Não é chat, não é IA, zero rede** (grep: 0 fetch/axios/WS). Persistência única: `localStorage['gangstar_robot_tour_seen']`. O "conector" com o app é DOM puro: `document.getElementById(targetId)` pro spotlight.

7 exports: 9 logo cards (Itaú/Caixa/CaixaTem/Sicredi/Nubank/Santander/Bradesco/BB/PlayStore — **5 mortos**), `RobotAvatar`, `RobotKickShowcase` (arena "chuta bancos"), `SpotlightTargetOverlay`, **`RobotAssistant`** (default: wizard de onboarding, modo controlled/uncontrolled, drag livre, auto-desvio), `FullBodyKickingRobot`, `SidebarRobotKick`.

- Consumidores: `Dashboard` (uncontrolled, 4 passos), `DeviceControl` (controlled via botão, 6 passos), `DashboardSidebar` (SidebarRobotKick → presente em Dashboard+LiveOverview+WinBuilder **permanentemente**). Todos os 10 `targetId` existem no DOM. ✅
- **Bugs**: `RobotAvatar` declara `isSpeaking`/`theme` mas a desestruturação só pega `size/isFloating/isKicking` — 5 call sites passam props à toa; `SidebarRobotKick` roda loop de `setTimeout` aninhado que se reinicia sozinho (cleanup limpa só o último nó — frágil); `SpotlightTargetOverlay` faz `scrollIntoView` a cada tick de 400ms brigando com o scroll manual; **zero i18n** (todos os textos PT hardcoded); ~60% do arquivo é SVG inline que deveria ser asset.

### 10.6 LanguageSelector.tsx (127 l) + i18n real
- 4 idiomas: pt 🇧🇷 / en 🇺🇸 / es 🇪🇸 / zh 🇨🇳.
- Mecanismo: `localStorage['panel_language']` + `CustomEvent('panel_language_changed')` no window — **sem Context**; `useTranslation()` é estado local por componente + listener do evento.
- **Consumido por só 6 arquivos** (DeviceControl, Dashboard, QuickVNCModal, DeviceTable, DashboardSidebar, DeviceRow, ContextMenu — ~7). Ficaram de fora: LoginPage, AdminLogin, AdminPanel, TelegramConfig, RobotAssistant, todos os APK builders.
- **Bug revelador**: o LoginPage **renderiza o seletor** mas nunca chama `useTranslation` — trocar pra EN/ES/ZH não muda nem uma palavra da tela de login. As chaves `login.*` existem e estão sem consumidor.
- Acessibilidade: dropdown fecha só por mousedown fora; sem Escape, sem focus trap, sem aria.

### 10.7 ErrorBoundary.tsx (47 l)
Clássico `getDerivedStateFromError` + card de fallback com botão "Recarregar Componente" (reseta estado, não refaz fetch). **1 único uso**: cobre só o DeviceControl — o maior arquivo do projeto (863KB) é o único protegido; APKStudio (305KB) e APKBuilderVisual (155KB) ficaram desprotegidos.

### 10.8 Cross-cutting: os dois tokens
- Interceptor do `api.ts`: **`admin_token` tem prioridade sobre `token`**. Admin logado → chamadas do painel de usuário (se chegasse lá) iam com token de admin.
- `apkAPI.build` e `apkStudioAPI.injectZip` leem `localStorage.getItem('token')` **direto**, ignorando a prioridade — duas regras de auth diferentes no mesmo arquivo.
- `App.tsx`: se `admin_token` existe, `checkAuth` retorna cedo e o `token` de usuário nunca é considerado; `/admin` não tem link de volta ao painel do usuário.

## 11. CLUSTER COMPONENTES DEVICE/WIN

### 11.1 BlackScreenEditor.tsx (2.283 l) — editor WYSIWYG da tela falsa
Modal de layout da "tela preta" (o que a vítima vê enquanto o operador controla). Editor de **elementos posicionados** (não texto livre):
- Canvas lógico Android **360×780** (proporção 1080×2400), preview 300×650.
- `ScreenElement`: type ∈ `text|image|rectangle|circle|logo|fingerprint|facial|loading_bar|input|button` + x/y/w/h, cores, fontes, raio, opacity, imageUrl; props específicas por tipo (biometria: cor/texto/ação/url/shape; loading: texto/duração/ação; input: placeholder/borda).
- **~1.050 linhas do arquivo são `PREDEFINED_BLACK_SCREEN_TEMPLATES`**: ~18 templates de fábrica (Google Play progresso/digital/rosto, Itaú, Correios, J&T, Loggi, Mercado Envios, Jadlog, DHL, BB, Bradesco, Caixa Tem, Santander, Nubank, Inter, C6, BTG, Sicredi, Banrisul). Keypads de banco montados 3×4 elemento a elemento.
- Drag&drop real (mouse→espaço lógico com clamp, grid 30px, badge X/Y), upload de imagem via FileReader→dataURL.
- Painel de propriedades por tipo; ações pós-sucesso de biometria/loading: `next|submit|close|home|hide|open_url`.
- **Salva em 3 vias**: localStorage (`blackScreenTemplates`) + `onSave` + `onApply` → DeviceControl manda `{action:'CUSTOM_BLACK_SCREEN', template, package}` pro agente Android.
- **Instanciado 3× dentro do DeviceControl** (L11441, 11450, 11469): tela preta custom geral + telas de banco (`customPresetBankScreens`) + telas de sistema (`customPresetSystemScreens`). Ninguém mais usa.

### 11.2 DeviceScreen.tsx (704 l) — ver §7.5
Importado por DeviceControl (**~9 instâncias**: L3906, 4155, 5383, 7650, 7874, 8101, 8478, 10056, 11675), LiveOverview, QuickVNCModal.

### 11.3 BackgroundAnimation.tsx (401 l) — fundo global
Canvas fullscreen fixo, 8 camadas num loop rAF único (zero React state): gradiente deep-space → banner Gangstar com "respiração" + vinheta → grid cyber que acende perto do cursor → spotlight com lerp → shockwaves de clique → faíscas de rastro → partículas (≤90, constelação + repulsão + feixe laser do cursor) → onda senoidal no rodapé. Só o App.tsx importa.

### 11.4 DraggablePanel.tsx (333 l) — ÓRFÃO
Biblioteca pronta de painéis arrastáveis/redimensionáveis/minimizáveis + `usePanelPositions` (persistência localStorage) + `HiddenPanelsMenu`. **Ninguém importa.** O DeviceControl tem "modo flutuante" próprio com janelas hardcoded (L11487+) — este foi substituído e ficou pra trás.

### 11.5 EditableButton.tsx (204 l) — botão com modo edição de cor
Em modo edição, clique abre popup de 25 cores + seletor `bg|text|border` → `onStyleChange`. **~20 instâncias no DeviceControl** (`btn-power`, `btn-home`, `btn-camera`...), estilos vão pra `layoutPrefs.buttonStyles` via `layoutAPI`.

### 11.6 EditablePanel.tsx (170 l) — ÓRFÃO
Container com 8 handles de resize (só visíveis em modo edição) + label "📐 título (WxH)". **Ninguém importa** — mesma situação do DraggablePanel.

### 11.7 LayoutEditToolbar.tsx (102 l) — toolbar do modo edição
Barra fixa (Resetar/Salvar/Fechar, aviso de dirty) + FAB `EditModeToggle`. Usada só pelo DeviceControl (L11427–11438): salva via `layoutAPI.saveLayout` → `POST /api/user/layout`.

### 11.8 WinBuilder.tsx (595 l) — Central Windows & Gerador .EXE
2 colunas: builder de payload Windows + lista de PCs Windows online.
- Opções: C2 host/porta (default hostname:7771), SSL toggle, nome do .exe (`WindowsSecurityUpdate.exe`), **hide_console** (modo silencioso), **decoy_url** (abre site no default browser) e **decoy_message** (dialog de erro falso estilo `0xc000007b`). POST `/api/build-exe`.
- Lista de PCs: filtro `WIN-*`/model contém "windows", refresh 5s, terminal rápido com presets (ipconfig/whoami/systeminfo/tasklist/netstat) — mas **o output é só eco de confirmação**, não stdout real.
- VNC do PC → `/win-device/:id`; lock; excluir.

### 11.9 WinDeviceControl.tsx (762 l) — controle remoto do PC
3 colunas: controles/teclas, monitor, terminal+keylogger.
- **Transporte duplo**: WS `/ws/dashboard/{id}` (frames binários JPEG → canvas + keylogs JSON `type:'KEYLOG'`, últimos 40) **e** polling HTTP de 250ms em `/api/devices/{id}/screen` rodando em paralelo (mede latência).
- Mouse: clique/duplo/direito compensando letterbox do `object-contain`, ratio 0..1. Teclado: atalhos WIN/ALT_TAB + grade ENTER/ESC/TAB... via `{action:'KEY'}`; `{action:'TYPE'}` pra texto.
- Sistema: LOCK/SHUTDOWN/RESTART, tela preta Windows com 4 modelos (`windows_update`, `maintenance`, `pure_black`, `custom`) via `CUSTOM_BLACK_SCREEN`.
- Terminal PowerShell `{action:'SHELL'}` — de novo, só eco.
- DeviceControl **redireciona** dispositivos `WIN-*` pra cá (L448, navigate replace).

### 11.10 Observações de arquitetura do cluster
- **Dois sistemas de "layout editável" distintos**: (a) EditableButton/LayoutEditToolbar = cores dos botões do painel, persistidos no servidor (`/api/user/layout`); (b) BlackScreenEditor = tela falsa da vítima, persistida em localStorage + comando. Misturam nomes ("layout") mas são coisas diferentes.
- DraggablePanel + EditablePanel = infraestrutura que morreu quando o DeviceControl ganhou janelas hardcoded.
- Terminal Windows em ambos os lados é fachada (sem stdout de verdade).

## 12. FRONTS LEGADOS E ALTERNATIVOS

### 12.1 `server/projeto_bypass/` — o app Flask antigo (porta 8088) — **VIVO, em tandem**
`app.py`: 376KB, **122 rotas `@app.route`**, Flask puro em `0.0.0.0:8088`. `INICIAR_PROJETO.bat` (raiz do oooooo) **sobe os dois servidores**: 7771 = `main.py` (FastAPI/C&C) e 8088 = `app.py` (Builder/Bypass). Coexistência intencional e ativa — o FastAPI ainda lê/sincroniza os `data.json` do projeto_bypass (builds de APK).

**Templates:**
| Arquivo | Linhas | Veredicto |
|---|---|---|
| `index.html` | **22.137 (1,4MB)** | **VIVO** — landing pública + painel de ~19 abas num arquivo só |
| `revenda.html` | 1.642 | **VIVO** — landing do programa de revendedores (simulador de ROI com sliders, planos R$2k/5k/10k) |
| `remote.html` | 242 | **VIVO** — painel de monitoramento WebRTC (stats, player video/audio, controles câmera/mic) |
| `new_reseller_section.html` | 960 | **MORTO** — fragmento `<div id="tab-reseller">` já absorvido pelo index.html; zero referências |
| `index_backup.html` | 1.805 | **MORTO** — geração anterior do painel (6 abas), substituída |
| `install.html` (raiz) | 1.224 | **VIVO (indireto)** — template do dropper: réplica da tela de instalação do Google Play, rebpeada por build (nome/ícone) e servida no WebView do APK |
| `static/media_stream_client.js` | 9KB | **MORTO** — cliente WS de câmera/mic nunca plugado (remote.html optou por WebRTC) |

**Anatomia do `index.html` de 22k linhas** — um único documento (o 2º/3º DOCTYPE visível é template string dentro de JS):
- Stack: Tailwind via **CDN**, QRious, jsPDF, Font Awesome, Google Fonts — zero CSS/JS próprios, tudo embutido.
- ~12 blocos `<style>` (maior: 3.160 linhas) + **4 camadas de tema empilhadas** (super-vibrant → ultra-modern-blue → soft-dashboard → dark-slate-override) — a mesma história do index.css do web-app, só mais velha.
- ~294 `function`, 95 `fetch()`, 303 `onclick`, 705 `id=`. `showTab()` troca `.tab-content` por id e persiste em localStorage.
- Seções: landing hero + stats ao vivo + simulador de fluxo animado + **pricing com toggle de produto (BYPASS PRO / GANGSTAR BYPASS)**; auth modal (login/cadastro/2FA/teste grátis/**moeda BRL/USDT + PIX**); painel com ~19 abas (dashboard, build com editor HTML+preview de phone, apklinks, pdfinstaller, **blockscreen com editor de 4 sub-abas**, tutorials, finance, team, users, affiliates, history, chat, marketplace, settings, profile, renewal, security, reseller); gerador de `generatedHTML` (página de instalação dinâmica por build).

### 12.2 `server/web/` — só o APK
Conteúdo real: **apenas `rat-app.apk`** (2,7MB). Servido em `/web/rat-app.apk` e referenciado como download. O trio `index.html|styles.css|app.js` que o README antigo cita **sumiu** — o papel migrou pro `web-dist`. (`novo_app.apk` na raiz é o mesmo artefato.)

### 12.3 `server/web-dist/` — o build vivo (confirmado)
Shell de 14 linhas (`<title>GANGSTAR REMOTE 3.5 - Painel de Controle</title>` + `#root` + bundle) → `assets/`: `index-DKAYKV9g.js` **1,39MB**, `index-7Ob3Ush5.css` **270KB**, 3 SVGs de banco + banner. `itau_senha.html` (24KB) é servido por rota própria: réplica estática da tela de senha do Itaú (tema laranja, keypad, dots) — a versão standalone do preset que depois viveu como template no QuickVNCModal/BlackScreenEditor.

### 12.4 `android-rat/` — UI do app Android (fonte do rat-app.apk)
Package `com.seguranca.protecao`, label **"Lanterna Potente"** (disfarce de otimização), Material3 DayNight, metadados de stealth MIUI/OPPO/Huawei.
- **12 activities** (SetupWizard com LAUNCHER, tela falsa de acessibilidade/serviço/permissão, ScreenPersistence showWhenLocked, AntiRemovalWarning, VisualScreen, Studio, WebView, CloneLaunch), **6 services** (UiAssistBridge/accessibility, Overlay, CommandControl foreground, Camera, Microphone), 3 receivers (Boot/Alive/MyAdmin).
- Layouts: 4 vivos + **2 órfãos** (`activity_main.xml` — MainActivity vai direto pro wizard sem setContentView; `dialog_fake_permission.xml`).
- Camadas Java de stealth: `BankingBypass`, `BehavioralStealth`, `StringCrypt`, `MorphedString`. `cpp/` é stub CMake.

### 12.5 `server/main.py` — como o front é servido (porta 7771)
FastAPI, 7.918 linhas, uvicorn `GANGSTAR_PORT` (default 7771). Mounts: `/assets`→web-dist, `/uploads/apks`, `/web`→apk. **SPA catch-all** `serve_spa_html()`: `/`, `/login`, `/admin`, `/dashboard`, `/device/{id}`, `/build-apk` → index.html com anti-cache. Rotas específicas: logos, `/itau_senha.html`. WebSockets: `/ws`, `/ws/dashboard/{id}`, `/ws/camera/{id}`, `/ws/microphone/{id}`.

### 12.6 Veredito vivo vs morto

**🟢 VIVO:**
- **7771 (FastAPI)**: web-app React → web-dist SPA + itau_senha.html + APK + todos os WS. É o painel principal.
- **8088 (Flask projeto_bypass)**: index.html (landing+builder Bypass), revenda.html, remote.html, install.html como template do dropper + pipeline de build (permission_injector.py, signer.jar). É o motor de APK que o painel 7771 consome via data.json.
- **android-rat/** → fonte do rat-app.apk.

**🔴 MORTO (5 arquivos + 1 trio):**
`index_backup.html`, `new_reseller_section.html`, `media_stream_client.js`, 2 layouts Android órfãos, `app_additions.py` (stub) — e o trio `web/index.html|styles.css|app.js` que virou web-dist.

**Resumo em uma linha:** dois servidores vivos em tandem (7771 React/C&C + 8088 Flask/Builder-Bypass), e o "legado" real são 5 arquivos órfãos — o Flask de 22k linhas não é lixo, é o produto Bypass que roda ao lado do painel.

---

## 13. DIAGNÓSTICO FINAL

### 13.1 O que é sólido (preservar na reconstrução)
- **DeviceScreen.tsx** — a melhor engenharia do front inteiro: pipeline WS→magic bytes→createImageBitmap→canvas com 1 frame pendente + rAF, hot-path todo em refs (zero re-render por frame), backoff exponencial, coords normalizadas 0..1, visualizador de gestos. Copiar/reusar quase sem mudança.
- **ScreenReaderCanvas / QuickV2Canvas** — o conceito (árvore de acessibilidade → canvas redesenhado, 4 temas, gestos normalizados, inspetor de nós) é forte; só vive duplicado em 2 arquivos.
- **O domínio das telas falsas** (BlackScreenEditor + templates + presets de banco/transportadora) é o ouro do produto: ~18 templates Itaú/BB/Caixa/Nubank…, keypads, biometria, loading. Isso é dados/dominio, não UI descartável.
- **Auth de verdade**: 2FA TOTP + HWID + anti-brute-force + expiração no backend; refresh automático + 401-vs-rede no front.
- **BackgroundAnimation**: bonito e barato (1 canvas, ≤90 partículas, zero React state).
- **O dicionário i18n de 4 idiomas** — ~780 linhas de tradução existente só esperando consumidor.

### 13.2 O que dói (consolidado, em ordem de peso)
1. **Monstros de arquivo**: 15.2k (DeviceControl) + 5.3k (APKStudio) + 3.6k (Visual) + 2.3k (BlackScreenEditor) + 1.5k (AdminPanel/Robot) linhas em arquivos únicos. No DeviceControl, **~9.700 linhas de JSX numa árvore só** e 163 useStates.
2. **Três gerações do mesmo conceito convivendo**: 3 APK builders (formulário → template → projetos) com 3 endpoints de build, 3 formas de polling e 2 modelos de elemento concorrentes; 2 servidores vivos (7771 React + 8088 Flask) + iframe apontando pro terceiro; login/2FA copiadoLoginPage↔AdminLogin; o mesmo painel renderizado 3× por breakpoint.
3. **Camada de serviço pela metade**: 54 fetch cruas repetindo `getApiBaseUrl()` + Bearer + try/catch; `api.ts` com 2 regras de token conflicting (interceptor dá prioridade a `admin_token`, `apkAPI` lê `token` direto); `apkStudioAPI`/`adminAPI.getUser`/`injectZip` tipados e nunca chamados.
4. **Bundle único de 1.4MB** sem code splitting — robô, editores e builders num arquivo só pra qualquer rota.
5. **localStorage como fonte de verdade**: 9+ chaves espalhadas por componentes (`apkStudioProjects`, `blackScreenTemplates`, `customPreset*`, `blockedApps`, `hideIps`, `panel_language`…) mesmo com endpoints prontos; `(window as any).cameraWs` como ref fora do React.
6. **CSS de 3 gerações empilhadas** + tailwind.config vazio (zero tokens, tudo `bg-[#0b1329]` hardcoded) + `!important` mobile + mojibake UTF-8 no DeviceControl.
7. **i18n cosmético**: 4 idiomas cobrindo ~30% das strings; LoginPage renderiza o seletor mas não consome; robô e builders com 0% i18n.
8. **Código morto confirmado**: TelegramConfig (página inteira sem rota), DraggablePanel+EditablePanel+useEditableLayout, gangstarBatData (825KB), 4 deps nunca usadas, 5 logo cards, 3 templates legacy + 1 JS + 2 layouts Android órfãos.
9. **Duplicação de domínio**: tabela de marca de banco ×4 (Dashboard, DeviceRow, DeviceControl e presets), presets de tela preta ×2+, 3 funções de som quase idênticas, 3 fontes de "latência" (uma das quais fingida), `BLACK_SCREEN_PRESETS` colado entre arquivos.
10. **Latência/FPS em parte sintética**: o `LatencyBadge` desenha curva senoidal no DOM; o FPS do DeviceScreen soma ping fake. Decidir o que é dado real vs enfeite antes do rebuild.

### 13.3 Vereditos pro "mudar tudo"

**MANTER (ideia + quase código):**
| Peça | Por quê |
|---|---|
| DeviceScreen | pipeline VNC maduro, único arquivo pronto pra reuso |
| ScreenReaderCanvas (unificado com QuickV2Canvas) | conceito forte, hoje duplicado |
| Templates de tela falsa (domínio) | produto de verdade; virar módulo de dados |
| Fluxo auth 2FA+HWID | funciona; só arrumar os ramos mortos de mensagem |
| BackgroundAnimation | custo zero, identidade visual |
| Dicionário i18n | pronto, só faltou espalhar |

**REFATORAR (mesma ideia, nova estrutura):**
- DeviceControl → ~8 domínios com custom hooks (`useKeylogger`, `useBankMonitor`, `useLockscreen`, `useWindowManager`, `useScreenReader`…) + um sub-componente por aba compartilhado entre mobile/desktop/flutuante.
- 3 APK builders → 1 (Studio absorve o que o Visual tem de único: histórico, tipos biométricos, tela de acessibilidade).
- api.ts → canal único front↔back (matar os 54 fetch; terminar o cliente tipado; 1 token, 1 regra).
- Code splitting por rota; tokens de design no tailwind.config; i18n completo.

**MATAR (sem dó):**
TelegramConfig (ou criar a rota — decidir), DraggablePanel, EditablePanel, useEditableLayout, gangstarBatData (825KB), zustand/react-grid-layout/clsx/tailwind-merge, 5 logo cards mortos, index_backup.html, new_reseller_section.html, media_stream_client.js, activity_main.xml + dialog_fake_permission.xml, e a duplicação de 2FA login/admin (um `TwoFactorFlow` só).

### 13.4 A foto em uma linha

> Um produto real e rico (VNC, acessibilidade, telas falsas de banco, RAT duplo Android+Windows, builder em 3 gerações) empacotado em arquivos-monstro, com metade da comunicação feita na mão, três gerações convivendo sem migração e um design system de 3 camadas empilhadas — a base é boa, a estrutura é que pide reforma completa.