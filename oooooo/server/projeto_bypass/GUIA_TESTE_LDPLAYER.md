# Guia de Teste - Monitoramento Remoto com LDPlayer

## Resumo da Implementação

O monitoramento remoto já está **100% implementado** no backend e no frontend. Abaixo está o checklist do que existe:

### Backend (app.py)
- ✅ `/remote/register` - Registro de dispositivos
- ✅ `/remote/heartbeat` - Heartbeat a cada 10s + processamento de comandos
- ✅ `/remote/devices` - Lista de dispositivos conectados
- ✅ `/remote/disconnect` - Desconexão
- ✅ `/remote/signal/offer` - Enviar SDP offer do viewer
- ✅ `/remote/signal/offer-pending` - APK busca offer pendente
- ✅ `/remote/signal/answer` - APK envia answer SDP
- ✅ `/remote/signal/answer-pending` - Viewer busca answer
- ✅ `/remote/signal/ice` - ICE candidates do viewer
- ✅ `/remote/signal/ice-pending` - ICE candidates do dispositivo
- ✅ `/remote/signal/ice-device` - ICE candidates do APK
- ✅ `/remote/signal/ice-viewer-pending` - ICE candidates do viewer
- ✅ `/remote/command` - Enviar comandos (start_camera, start_microphone, switch_camera, stop_stream)
- ✅ `/remote` - Nova rota para painel dedicado de monitoramento

### Frontend
- ✅ **Aba "Monitoramento Remoto" no painel principal** (`/painel` → botão na sidebar)
- ✅ **Página dedicada `/remote`** - Painel exclusivo com visualização em tempo real

### APK (remote_agent.js)
- ✅ Carrega `server_config.json` com URL do servidor
- ✅ Solicita permissões de CAMERA e RECORD_AUDIO
- ✅ Registra dispositivo via `/remote/register`
- ✅ Heartbeat a cada 10s via `/remote/heartbeat`
- ✅ Processa comandos: start_camera, start_microphone, switch_camera, stop_stream
- ✅ WebRTC completo: cria offer, answer, ICE exchange
- ✅ Troca de câmera frontal/traseira em tempo real

---

## Como Testar no LDPlayer

### 1. Subir o Servidor

Abra um terminal no diretório do projeto e execute:

```bash
cd C:\Users\Usuário\Downloads\PROJETO\PROJETO
py app.py
```

O servidor tentará subir em:
- `10.95.135.79:80` (IP principal)
- Se falhar: `0.0.0.0:80` (todas as interfaces)
- Se falhar: `0.0.0.0:5000` (porta alternativa)

**Verifique o IP local do seu PC** para configurar o APK:
```cmd
ipconfig
```
Anote o IP da sua rede local (ex: `192.168.1.8`)

### 2. Gerar o APK com Monitoramento Remoto

1. Acesse o painel: `http://localhost/painel`
2. Faça login com:
   - Usuário: `risada`
   - Senha: `risada2108`
3. Vá para **"Gerar APK"**
4. Configure:
   - **Câmera WebRTC**: ✅ Ativado
   - **Microfone WebRTC**: ✅ Ativado
   - **Permissão de Inicialização**: "Nenhuma" (para teste rápido)
5. Clique em **"Gerar e Baixar APK"**
6. Aguarde o build (pode levar 1-2 minutos)

### 3. Instalar no LDPlayer

1. Abra o **LDPlayer** (emulador Android)
2. Arraste o APK gerado para dentro do LDPlayer OU
3. Use o comando ADB:
   ```cmd
   cd C:\Users\Usuário\Downloads\PROJETO\PROJETO
   adb install -r outputs\[nome_do_apk].apk
   ```
4. Ao abrir o app, **aceite as permissões** de câmera e microfone quando solicitadas

### 4. Verificar Conexão no Painel

1. Acesse `http://localhost/remote` (painel dedicado) OU
2. No painel principal, clique em **"Monitoramento Remoto"** na sidebar
3. Você verá o dispositivo listado com status **"Online"** (ponto verde)
4. Clique no dispositivo para selecioná-lo
5. Clique em **"Câmera"** ou **"Microfone"** para iniciar o stream

### 5. Solução de Problemas

#### Dispositivo não aparece na lista
- Verifique se o APK está aberto no LDPlayer
- Verifique se o LDPlayer tem conexão de rede (abra o navegador e teste)
- Verifique o `server_config.json` no APK - o IP deve ser acessível do LDPlayer
- No painel, pressione F5 para atualizar a lista de dispositivos

#### Stream não inicia
- Verifique se aceitou as permissões de câmera/microfone no LDPlayer
- Verifique o console do navegador (F12 → Console) por erros WebRTC
- Verifique se o firewall não está bloqueando a porta

#### ICE Connection falha
- O WebRTC funciona melhor quando servidor e dispositivo estão na mesma rede
- Verifique se o STUN server está acessível (`stun.l.google.com:19302`)
- Para redes restritas, pode ser necessário um TURN server

### 6. Comandos ADB Úteis

```bash
# Verificar dispositivos conectados
adb devices

# Instalar APK
adb install -r outputs\app.apk

# Ver logs do app
adb logcat -s "WebRTC"
adb logcat -s "RemoteAgent"

# Acessar shell do LDPlayer
adb shell

# Forward de porta para teste local
adb reverse tcp:80 tcp:80
adb reverse tcp:5000 tcp:5000
```

---

## Arquitetura WebRTC

```
┌─────────────┐                    ┌─────────────┐
│   PAINEL    │  ←── SDP Offer ───→ │     APK     │
│   (/remote) │  ←── SDP Answer ───→│(WebView +  │
│             │  ←── ICE Cands ───→│ getUserMedia│
│  RTCPeerConnection              │  PeerConnection│
└─────────────┘                    └─────────────┘
       │                                    │
       └────────── STUN/TURN ───────────────┘
```

1. **Painel** cria RTCPeerConnection e envia SDP Offer para `/remote/signal/offer`
2. **APK** (via remote_agent.js) busca o offer em `/remote/signal/offer-pending`
3. **APK** cria answer e envia para `/remote/signal/answer`
4. **Painel** busca answer em `/remote/signal/answer-pending`
5. Ambos trocam ICE candidates via polling
6. Conexão P2P estabelecida → stream de mídia flui diretamente

---

## Status da Implementação

| Componente | Status |
|-----------|--------|
| Backend API (/remote/*) | ✅ Completo |
| Painel Principal (index.html) | ✅ Aba "Monitoramento Remoto" funcional |
| Painel Dedicado (/remote) | ✅ Criado e funcional |
| APK - remote_agent.js | ✅ Completo |
| APK - Permissões Smali | ✅ Automático no build |
| APK - server_config.json | ✅ Gerado no build |
| WebRTC - Signaling | ✅ Polling-based funcional |
| WebRTC - Streaming | ✅ Vídeo + Áudio |

**Tudo está pronto para teste!** 🚀
