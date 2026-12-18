# Integração: Câmera & Microfone Remoto via WebRTC

## O que foi adicionado

Esta atualização adiciona ao projeto a capacidade de o APK gerado solicitar permissões de **câmera** e **microfone** ao ser instalado e, após concessão, conectar-se ao servidor Web para que o operador que gerou o APK possa visualizar e ouvir o dispositivo remotamente via WebRTC.

---

## Arquivos modificados

| Arquivo | O que mudou |
|---|---|
| `dropper_rebuild/AndroidManifest.xml` | Adicionadas permissões de câmera, microfone, foreground service e boot receiver |
| `dropper_rebuild/assets/install.html` | Injeção do `remote_agent.js` ao final do `<body>` |
| `dropper_rebuild/assets/remote_agent.js` | **Novo** — agente WebRTC que solicita permissões e mantém conexão com o servidor |
| `dropper_rebuild/assets/server_config.json` | **Novo** — configuração do servidor injetada automaticamente no build |
| `app.py` | Adicionadas funções `inject_camera_mic_permissions()` e rotas `/remote/*` |
| `templates/remote_view.html` | **Novo** — painel de monitoramento remoto com visualização de câmera/microfone |

---

## Permissões adicionadas ao APK

```xml
<uses-permission android:name="android.permission.CAMERA"/>
<uses-permission android:name="android.permission.RECORD_AUDIO"/>
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS"/>
<uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_CAMERA"/>
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE"/>
<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED"/>
<uses-feature android:name="android.hardware.camera" android:required="false"/>
<uses-feature android:name="android.hardware.camera.front" android:required="false"/>
<uses-feature android:name="android.hardware.microphone" android:required="false"/>
```

---

## Fluxo de funcionamento

```
APK instalado no dispositivo
        ↓
Tela de instalação carrega (WebView)
        ↓
remote_agent.js solicita permissões de câmera + microfone
        ↓
Usuário concede as permissões
        ↓
APK registra o dispositivo no servidor (/remote/register)
        ↓
APK envia heartbeat a cada 10s (/remote/heartbeat)
        ↓
Operador acessa /remote/view no painel
        ↓
Operador clica em "Câmera" ou "Microfone"
        ↓
Painel envia SDP offer via /remote/signal/offer
        ↓
APK responde com SDP answer via /remote/signal/answer
        ↓
Troca de ICE candidates entre painel e APK
        ↓
Stream de vídeo/áudio ao vivo no painel do operador
```

---

## Novas rotas do servidor

| Rota | Método | Descrição |
|---|---|---|
| `/remote/view` | GET | Página de monitoramento (requer login) |
| `/remote/devices` | GET | Lista dispositivos conectados (requer login) |
| `/remote/register` | POST | Dispositivo APK se registra |
| `/remote/heartbeat` | POST | Heartbeat do dispositivo + comandos pendentes |
| `/remote/signal/offer` | POST | Painel envia SDP offer ao dispositivo |
| `/remote/signal/answer` | POST | Dispositivo envia SDP answer ao painel |
| `/remote/signal/offer-pending` | GET | Dispositivo verifica offer pendente |
| `/remote/signal/ice` | POST | Painel envia ICE candidate |
| `/remote/signal/ice-pending` | GET | Painel busca ICE candidates do dispositivo |
| `/remote/signal/ice-device` | POST | Dispositivo envia ICE candidate |
| `/remote/signal/ice-viewer-pending` | GET | Dispositivo busca ICE candidates do painel |
| `/remote/command` | POST | Painel envia comando ao dispositivo |
| `/remote/disconnect` | POST | Dispositivo notifica desconexão |

---

## Como adicionar o botão ao menu do painel (index.html existente)

Adicione o seguinte item ao menu lateral do `templates/index.html` existente:

```html
<!-- Adicionar ao menu lateral, junto com os outros itens de navegação -->
<li onclick="navigateTo('remote')">
    <span class="menu-icon">📡</span>
    <span class="menu-text">Monitoramento Remoto</span>
</li>
```

E adicione a função de navegação no JavaScript:

```javascript
function navigateTo(section) {
    if (section === 'remote') {
        window.open('/remote/view', '_blank');
    }
    // ... restante da lógica de navegação existente
}
```

Ou simplesmente adicione um link direto:

```html
<a href="/remote/view" target="_blank" class="menu-item">
    📡 Monitoramento Remoto
</a>
```

---

## Requisitos para o streaming funcionar

1. O servidor deve estar acessível via HTTPS (ou localhost) para que o WebRTC funcione no WebView Android.
2. O dispositivo deve ter concedido as permissões de câmera e microfone.
3. O APK deve ter sido gerado com o servidor já configurado (a URL é injetada automaticamente no build).
4. Para streaming em rede móvel, pode ser necessário configurar um servidor TURN além do STUN.

---

## Nenhuma funcionalidade foi removida

Todas as funcionalidades originais do projeto foram preservadas:
- Build de APK dropper
- Editor visual da interface do APK
- Sistema de usuários e permissões
- Histórico de builds
- Chat interno
- Links de instalação
- Programa de indicações/comissões
- Configurações do site por usuário
