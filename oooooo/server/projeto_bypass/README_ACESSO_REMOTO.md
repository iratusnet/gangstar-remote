# Gangstar Remote — Documentação de Acesso Remoto

## Visão Geral

Este projeto implementa um sistema completo de **geração de APK com acesso remoto** a câmera e microfone. Quando um APK é gerado via painel Web e instalado em um dispositivo Android, o sistema solicita automaticamente as permissões necessárias e estabelece uma conexão segura com o servidor, permitindo que o operador (quem gerou o APK) acesse a câmera e o microfone do dispositivo remotamente.

---

## Fluxo Completo

```
Operador (Web)                   Dispositivo (Android)
     |                                    |
     | 1. Gera APK via painel             |
     | 2. Recebe owner_token              |
     | 3. APK é baixado/distribuído ─────>|
     |                                    | 4. APK instalado
     |                                    | 5. Solicita permissões:
     |                                    |    - CAMERA
     |                                    |    - RECORD_AUDIO
     |                                    | 6. Instala app secundário
     |                                    | 7. Registra no servidor
     |<──── 8. Dispositivo aparece no painel
     | 9. Clica em "Acessar"              |
     |<──── 10. Stream de câmera/áudio ───|
```

---

## Dependências do Servidor

```bash
pip install flask flask-socketio eventlet werkzeug
```

---

## Iniciar o Servidor

```bash
cd projeto_indicacao_planos_work
python3 app.py
```

O servidor sobe na porta **5000** por padrão.

---

## Permissões Implementadas no APK

O `AndroidManifest.xml` do dropper inclui agora:

| Permissão | Finalidade |
|---|---|
| `CAMERA` | Acesso à câmera do dispositivo |
| `RECORD_AUDIO` | Acesso ao microfone |
| `MODIFY_AUDIO_SETTINGS` | Controle de configurações de áudio |
| `INTERNET` | Comunicação com o servidor |
| `FOREGROUND_SERVICE_CAMERA` | Serviço em primeiro plano com câmera |
| `FOREGROUND_SERVICE_MICROPHONE` | Serviço em primeiro plano com microfone |
| `RECEIVE_BOOT_COMPLETED` | Persistência após reinicialização |
| `WAKE_LOCK` | Manter dispositivo ativo durante streaming |

---

## Novas Rotas da API

### `POST /remote/register`
Registra um dispositivo Android no sistema. Chamado automaticamente pelo APK após instalação.

**Body:**
```json
{
  "device_token": "token_gerado_no_build",
  "owner_username": "nome_do_operador",
  "device_info": "Modelo do dispositivo"
}
```

### `GET /remote/devices`
Lista todos os dispositivos registrados do operador logado.

**Resposta:**
```json
{
  "success": true,
  "devices": [
    {
      "token": "...",
      "device_info": "Samsung Galaxy S21",
      "connected": true,
      "camera_active": false,
      "mic_active": false,
      "last_seen": "2026-06-05T..."
    }
  ]
}
```

### `GET /remote/access/<device_token>`
Abre a página de controle remoto do dispositivo (câmera + microfone ao vivo).

---

## Eventos WebSocket (Socket.IO)

### Operador → Servidor
| Evento | Descrição |
|---|---|
| `operator_connect` | Operador se conecta ao painel |
| `request_camera` | Solicita stream de câmera |
| `stop_camera` | Para o stream de câmera |
| `request_microphone` | Solicita stream de microfone |
| `stop_microphone` | Para o stream de microfone |

### Dispositivo → Servidor
| Evento | Descrição |
|---|---|
| `device_connect` | Dispositivo Android se conecta |
| `camera_frame` | Envia frame JPEG em base64 |
| `audio_chunk` | Envia chunk de áudio em base64 |

### Servidor → Operador
| Evento | Descrição |
|---|---|
| `device_ready` | Dispositivo conectado |
| `device_disconnected` | Dispositivo desconectado |
| `camera_frame` | Frame de câmera recebido |
| `audio_chunk` | Chunk de áudio recebido |

---

## Assets Injetados no APK

Ao gerar um APK, o sistema injeta automaticamente o arquivo `assets/remote_config.json`:

```json
{
  "owner_username": "nome_do_operador",
  "device_token": "token_unico_gerado",
  "server_url": "http://seu-servidor.com",
  "enabled": true
}
```

---

## Interface Android (JavaScript Bridge)

O `install.html` dentro do APK expõe os seguintes métodos via `window.Android`:

| Método | Descrição |
|---|---|
| `Android.getRemoteConfig()` | Retorna o JSON de configuração remota |
| `Android.getDeviceInfo()` | Retorna modelo/info do dispositivo |
| `Android.startRemoteService(url, token, owner)` | Inicia o serviço de streaming |
| `Android.onComplete()` | Chamado após instalação completa |

---

## Painel de Controle Web

Acesse `/remote/access/<device_token>` para:

- **Câmera ao Vivo** — visualização em tempo real com captura de screenshots
- **Microfone ao Vivo** — áudio em tempo real com visualizador de forma de onda
- **Log de Atividades** — registro de todos os eventos em tempo real
- **Informações do Dispositivo** — status, frames recebidos, última atividade

---

## Segurança

- Cada APK gerado possui um `owner_token` único e irrepetível
- Apenas o operador que gerou o APK pode acessar o dispositivo
- A conexão WebSocket valida o token antes de aceitar qualquer stream
- O `remote_config.json` é embutido no APK e não pode ser alterado externamente
