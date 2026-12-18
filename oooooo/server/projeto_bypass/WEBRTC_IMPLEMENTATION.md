# Implementação de WebRTC para Transmissão de Câmera e Microfone

## Visão Geral

Este documento descreve a implementação de WebRTC (Web Real-Time Communication) para transmissão de câmera e microfone em tempo real entre o APK Android e o painel web.

## Arquitetura

```
┌─────────────────────────────────────────────────────────────┐
│                    Dispositivo Android                       │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  MainActivity + PermissionManager + MediaStreamManager   │
│  │  - Captura câmera (Camera2 API)                         │
│  │  - Captura áudio (AudioRecord)                          │
│  │  - Envia via HTTP/WebSocket                             │
│  └──────────────────────────────────────────────────────┘   │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       │ HTTP POST / WebSocket
                       │
┌──────────────────────▼──────────────────────────────────────┐
│              Servidor Web (Flask/Python)                     │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  media_stream_handler.py                             │   │
│  │  - Recebe frames de câmera/microfone                 │   │
│  │  - Armazena em memória (buffer circular)             │   │
│  │  - Gerencia conexões de dispositivos                 │   │
│  └──────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  websocket_stream.py                                 │   │
│  │  - Gerencia conexões WebSocket                       │   │
│  │  - Transmite frames em tempo real                    │   │
│  │  - Suporta múltiplos clientes por dispositivo        │   │
│  └──────────────────────────────────────────────────────┘   │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       │ WebSocket / HTTP
                       │
┌──────────────────────▼──────────────────────────────────────┐
│              Painel Web (JavaScript)                         │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  media_stream_client.js                              │   │
│  │  - Conecta via WebSocket                             │   │
│  │  - Recebe frames de câmera/microfone                 │   │
│  │  - Renderiza em tempo real                           │   │
│  └──────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  media_streams.html                                  │   │
│  │  - Interface de visualização                         │   │
│  │  - Estatísticas em tempo real                        │   │
│  │  - Controle de dispositivos                          │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## Fluxo de Dados

### 1. Inicialização
```
APK Instalado
    ↓
Solicita Permissões (Câmera + Microfone)
    ↓
Usuário Aceita
    ↓
MainActivity Inicia Captura
    ↓
Registra no Servidor (/stream/register)
    ↓
Servidor Cria Entrada em media_stream_handler
```

### 2. Transmissão de Áudio
```
AudioRecord Captura PCM
    ↓
MediaStreamManager Processa
    ↓
Codifica em Base64
    ↓
Envia via POST (/stream/audio)
    ↓
Servidor Recebe
    ↓
media_stream_handler.process_audio_frame()
    ↓
WebSocket Transmite para Clientes
    ↓
Painel Web Renderiza
```

### 3. Transmissão de Vídeo
```
Camera2 API Captura Frame
    ↓
MediaStreamManager Processa
    ↓
Codifica em Base64 (JPEG/H.264)
    ↓
Envia via POST (/stream/video)
    ↓
Servidor Recebe
    ↓
media_stream_handler.process_video_frame()
    ↓
WebSocket Transmite para Clientes
    ↓
Painel Web Renderiza em <video>
```

## Componentes Principais

### Backend

#### media_stream_handler.py
- **Responsabilidade**: Gerenciar estado de streams
- **Métodos Principais**:
  - `register_stream()` - Registra novo dispositivo
  - `process_audio_frame()` - Processa áudio
  - `process_video_frame()` - Processa vídeo
  - `get_active_streams()` - Lista streams ativos
  - `get_statistics()` - Retorna estatísticas

#### websocket_stream.py
- **Responsabilidade**: Gerenciar conexões WebSocket
- **Métodos Principais**:
  - `setup_websocket()` - Configura Socket.IO
  - `broadcast_audio_frame()` - Transmite áudio
  - `broadcast_video_frame()` - Transmite vídeo
  - `handle_register_stream()` - Registra conexão

#### app.py (Rotas)
- `/stream/register` - POST: Registra dispositivo
- `/stream/audio` - POST: Recebe áudio
- `/stream/video` - POST: Recebe vídeo
- `/stream/status` - GET: Status dos streams
- `/stream/disconnect` - POST: Desconecta dispositivo
- `/streams` - GET: Página web

### Frontend (Android)

#### PermissionManager.java
- Gerencia permissões de câmera e microfone
- Suporta Android 6.0+ (Runtime Permissions)
- Callbacks para sucesso/falha

#### MediaStreamManager.java
- Captura áudio via AudioRecord
- Envia frames para servidor
- Gerencia conexão HTTP/WebSocket

### Frontend (Web)

#### media_stream_client.js
- Cliente WebSocket/HTTP
- Gerencia conexão com servidor
- Recebe e processa frames
- Sistema de eventos

#### media_streams.html
- Interface de visualização
- Dashboard com estatísticas
- Controle de dispositivos

## Protocolo de Comunicação

### Registro de Stream
```json
POST /stream/register
{
  "device_id": "uuid-12345",
  "device_type": "mobile"
}

Response:
{
  "success": true,
  "device_id": "uuid-12345",
  "message": "Dispositivo registrado"
}
```

### Envio de Áudio
```json
POST /stream/audio
{
  "device_id": "uuid-12345",
  "data": "base64-encoded-pcm-data"
}

Response:
{
  "success": true
}
```

### Envio de Vídeo
```json
POST /stream/video
{
  "device_id": "uuid-12345",
  "data": "base64-encoded-video-data"
}

Response:
{
  "success": true
}
```

### WebSocket - Áudio
```json
{
  "type": "audio_frame",
  "device_id": "uuid-12345",
  "data": "base64-encoded-pcm-data",
  "timestamp": "2026-06-05T10:30:00"
}
```

### WebSocket - Vídeo
```json
{
  "type": "video_frame",
  "device_id": "uuid-12345",
  "data": "base64-encoded-video-data",
  "timestamp": "2026-06-05T10:30:00"
}
```

## Especificações de Áudio

- **Formato**: PCM 16-bit
- **Taxa de Amostragem**: 44.1 kHz
- **Canais**: Mono (1)
- **Tamanho do Buffer**: 4096 bytes
- **Taxa de Quadros**: ~10 fps (4410 amostras/frame)

## Especificações de Vídeo

- **Formato**: JPEG ou H.264 (configurável)
- **Resolução**: 640x480 (recomendado)
- **Taxa de Quadros**: 15-30 fps (configurável)
- **Bitrate**: 500-2000 kbps (adaptativo)

## Segurança

### Autenticação
- Todas as rotas requerem sessão ativa
- Device IDs são gerados aleatoriamente
- Validação de ownership de streams

### Criptografia
- Use HTTPS em produção
- WebSocket Secure (WSS)
- Não há criptografia end-to-end (implementar se necessário)

### Validação
- Validação de device_id
- Verificação de tamanho de dados
- Rate limiting (implementar se necessário)

## Performance

### Otimizações
- Buffer circular para limitar uso de memória
- Compressão de dados (Base64)
- Transmissão assíncrona
- Conexão persistente via WebSocket

### Limitações Atuais
- Sem compressão de vídeo (alto uso de banda)
- Sem adaptação de bitrate
- Sem sincronização áudio/vídeo
- Latência pode ser alta em conexões lentas

## Instalação de Dependências

```bash
# Backend
pip install flask
pip install flask-socketio
pip install python-socketio
pip install python-engineio

# Frontend (já incluído no HTML)
# - Socket.IO client (via CDN)
```

## Configuração

### Habilitar WebSocket
```python
from websocket_stream import setup_websocket

socketio = setup_websocket(app)
socketio.run(app, host='0.0.0.0', port=5000)
```

### Desabilitar WebSocket (usar apenas HTTP)
- WebSocket é opcional
- Se não instalado, usa apenas HTTP POST
- Funcionalidade reduzida mas ainda operacional

## Próximas Melhorias

1. **Compressão de Vídeo**
   - H.264 ou VP8
   - Reduz uso de banda em 90%

2. **Sincronização Áudio/Vídeo**
   - Timestamps precisos
   - Buffer de sincronização

3. **Adaptação de Bitrate**
   - Detecta qualidade de conexão
   - Ajusta resolução/fps automaticamente

4. **Gravação de Streams**
   - Armazena em arquivo
   - Reprodução posterior

5. **Filtros e Processamento**
   - Blur de fundo
   - Detecção de movimento
   - Reconhecimento facial

6. **Suporte a Múltiplas Câmeras**
   - Câmera frontal/traseira
   - Seleção dinâmica

## Troubleshooting

### Conexão WebSocket não funciona
1. Verifique se flask-socketio está instalado
2. Verifique firewall/proxy
3. Tente usar HTTP POST como fallback

### Latência alta
1. Reduza taxa de quadros (fps)
2. Reduza resolução de vídeo
3. Verifique qualidade de conexão

### Uso alto de memória
1. Reduza tamanho do buffer
2. Implemente limpeza periódica
3. Use compressão de vídeo

## Referências

- [Flask-SocketIO Documentation](https://flask-socketio.readthedocs.io/)
- [Android Camera2 API](https://developer.android.com/reference/android/hardware/camera2)
- [Android AudioRecord](https://developer.android.com/reference/android/media/AudioRecord)
- [WebRTC Specification](https://www.w3.org/TR/webrtc/)
