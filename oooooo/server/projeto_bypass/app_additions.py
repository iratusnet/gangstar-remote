# Este arquivo contém as novas rotas para o sistema de acesso remoto câmera/microfone.
# As rotas serão integradas ao app.py principal.

"""
NOVAS ROTAS A SEREM ADICIONADAS AO app.py:

1. /api/device/register   - APK registra dispositivo ao conectar
2. /api/device/heartbeat  - APK mantém conexão ativa
3. /api/device/disconnect - APK notifica desconexão
4. /api/devices           - Operador lista dispositivos conectados
5. /api/device/<token>/signal - Sinalização WebRTC (offer/answer/ice)
6. /api/device/<token>/command - Operador envia comandos ao dispositivo

ESTRUTURA DO DEVICE_SESSIONS (em memória):
{
  "token": {
    "device_id": str,
    "owner_username": str,  # quem gerou o APK
    "build_id": str,
    "device_info": {...},
    "permissions": {"camera": bool, "microphone": bool},
    "connected_at": datetime,
    "last_seen": datetime,
    "signals": [],  # fila de sinais WebRTC pendentes
    "commands": []  # fila de comandos pendentes
  }
}
"""
