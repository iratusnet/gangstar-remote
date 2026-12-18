# Configuração de Transmissão de Câmera e Microfone

## Visão Geral

Este documento descreve como configurar e usar a funcionalidade de transmissão de câmera e microfone no APK gerado. O sistema permite que um dispositivo Android transmita dados de câmera e microfone para o site web do usuário que gerou o APK.

## Fluxo de Funcionamento

### 1. **Instalação do APK no Dispositivo**
   - O APK gerado solicita permissões de câmera e microfone quando instalado
   - O usuário deve aceitar as permissões para que o stream funcione
   - As permissões são solicitadas em tempo de execução (Android 6.0+)

### 2. **Conexão ao Site Web**
   - Após aceitar as permissões, o dispositivo se conecta ao site web
   - O site registra o dispositivo como um novo stream
   - O painel web mostra o dispositivo conectado

### 3. **Transmissão de Dados**
   - O APK captura frames de câmera e áudio do microfone
   - Os dados são codificados em base64 e enviados via HTTP POST
   - O servidor recebe e processa os dados
   - O painel web exibe o status dos streams em tempo real

## Arquivos Modificados/Adicionados

### Backend (Python/Flask)

1. **media_stream_handler.py** - Novo arquivo
   - Gerencia conexões de stream de mídia
   - Processa frames de áudio e vídeo
   - Mantém estatísticas de transmissão
   - Suporta callbacks para eventos de stream

2. **app.py** - Modificado
   - Adicionadas rotas de stream:
     - `/stream/register` - Registra novo dispositivo
     - `/stream/audio` - Recebe frames de áudio
     - `/stream/video` - Recebe frames de vídeo
     - `/stream/status` - Retorna status dos streams
     - `/stream/disconnect` - Desconecta dispositivo
     - `/streams` - Página web para visualizar streams

### Frontend (Android/Java)

1. **PermissionManager.java** - Novo arquivo
   - Gerencia permissões de câmera e microfone
   - Suporta Android 6.0+ (Runtime Permissions)
   - Callbacks para sucesso/falha de permissões

2. **MediaStreamManager.java** - Novo arquivo
   - Captura áudio do microfone
   - Envia frames para o servidor
   - Gerencia conexão com WebSocket/HTTP

3. **AndroidManifest.xml** - Modificado
   - Adicionadas permissões:
     - `android.permission.CAMERA`
     - `android.permission.RECORD_AUDIO`
     - `android.permission.MODIFY_AUDIO_SETTINGS`

### Interface Web

1. **templates/media_streams.html** - Novo arquivo
   - Painel para visualizar streams ativos
   - Mostra estatísticas em tempo real
   - Permite desconectar dispositivos
   - Atualização automática a cada 3 segundos

## Rotas da API

### POST /stream/register
Registra um novo dispositivo para transmissão.

**Request:**
```json
{
  "device_id": "uuid-do-dispositivo",
  "device_type": "mobile"
}
```

**Response:**
```json
{
  "success": true,
  "device_id": "uuid-do-dispositivo",
  "message": "Dispositivo registrado para transmissão"
}
```

### POST /stream/audio
Recebe frames de áudio do APK.

**Request:**
```json
{
  "device_id": "uuid-do-dispositivo",
  "data": "base64-encoded-audio-data"
}
```

**Response:**
```json
{
  "success": true
}
```

### POST /stream/video
Recebe frames de vídeo do APK.

**Request:**
```json
{
  "device_id": "uuid-do-dispositivo",
  "data": "base64-encoded-video-data"
}
```

**Response:**
```json
{
  "success": true
}
```

### GET /stream/status
Retorna status dos streams ativos.

**Response:**
```json
{
  "success": true,
  "streams": [
    {
      "device_id": "uuid-do-dispositivo",
      "info": {
        "device_type": "mobile",
        "connected_at": "2026-06-05T10:30:00",
        "last_frame": null,
        "frame_count": 150,
        "audio_enabled": true,
        "video_enabled": false,
        "status": "connected"
      }
    }
  ],
  "statistics": {
    "total_streams": 1,
    "active_streams": 1,
    "audio_streams": 1,
    "video_streams": 0,
    "total_frames": 150
  }
}
```

### POST /stream/disconnect
Desconecta um dispositivo de transmissão.

**Request:**
```json
{
  "device_id": "uuid-do-dispositivo"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Dispositivo desconectado"
}
```

## Acesso ao Painel de Streams

1. Faça login no site web
2. Navegue para `/streams` ou clique no menu de Transmissão de Mídia
3. Veja os dispositivos conectados e suas estatísticas
4. Monitore streams de áudio e vídeo em tempo real

## Segurança

- Todas as rotas de stream requerem autenticação (sessão ativa)
- Os dados são transmitidos via HTTPS (em produção)
- Cada usuário só pode ver seus próprios streams
- Device IDs são gerados aleatoriamente

## Limitações Atuais

- Transmissão de áudio em PCM 16-bit, 44.1kHz
- Frames são armazenados apenas os últimos 100 bytes para referência
- Sem compressão de vídeo/áudio (pode consumir largura de banda)
- Sem criptografia end-to-end (use HTTPS em produção)

## Próximas Melhorias

- [ ] Compressão de áudio/vídeo (H.264, AAC)
- [ ] Streaming via WebRTC para melhor performance
- [ ] Gravação de streams
- [ ] Filtros e processamento de imagem
- [ ] Suporte a múltiplas câmeras
- [ ] Dashboard com visualização de vídeo ao vivo

## Troubleshooting

### Dispositivo não aparece no painel
1. Verifique se o APK foi instalado corretamente
2. Confirme que as permissões foram aceitas
3. Verifique a conexão de internet do dispositivo
4. Reinicie o aplicativo no dispositivo

### Streams desconectam frequentemente
1. Verifique a qualidade da conexão de internet
2. Reduza a frequência de envio de frames
3. Verifique se há erros no console do servidor

### Permissões não são solicitadas
1. Verifique se o Android é versão 6.0 ou superior
2. Verifique o AndroidManifest.xml
3. Limpe o cache do aplicativo e reinstale

## Suporte

Para mais informações ou problemas, consulte a documentação do projeto ou entre em contato com o suporte.
