"""
Módulo para gerenciar transmissão de câmera e microfone via WebSocket.
Funciona em conjunto com o APK para receber e processar streams de mídia.
"""

import json
import threading
import base64
from datetime import datetime
from collections import defaultdict

class MediaStreamHandler:
    """Gerencia conexões de stream de mídia de clientes APK."""
    
    def __init__(self):
        self.active_streams = {}  # {user_id: {device_id: stream_info}}
        self.stream_callbacks = defaultdict(list)  # {user_id: [callbacks]}
        self.lock = threading.Lock()
    
    def register_stream(self, user_id, device_id, device_type="mobile"):
        """Registra um novo stream de dispositivo."""
        with self.lock:
            if user_id not in self.active_streams:
                self.active_streams[user_id] = {}
            
            self.active_streams[user_id][device_id] = {
                "device_type": device_type,
                "connected_at": datetime.now().isoformat(),
                "last_frame": None,
                "frame_count": 0,
                "audio_enabled": False,
                "video_enabled": False,
                "status": "connected"
            }
    
    def unregister_stream(self, user_id, device_id):
        """Remove um stream de dispositivo."""
        with self.lock:
            if user_id in self.active_streams:
                self.active_streams[user_id].pop(device_id, None)
                if not self.active_streams[user_id]:
                    del self.active_streams[user_id]
    
    def process_audio_frame(self, user_id, device_id, audio_data):
        """Processa frame de áudio recebido do APK."""
        with self.lock:
            if user_id in self.active_streams and device_id in self.active_streams[user_id]:
                stream = self.active_streams[user_id][device_id]
                stream["audio_enabled"] = True
                stream["last_frame"] = {
                    "type": "audio",
                    "timestamp": datetime.now().isoformat(),
                    "data": audio_data[:100]  # Armazena apenas primeiros 100 bytes
                }
                stream["frame_count"] += 1
        
        # Executar callbacks
        self._trigger_callbacks(user_id, "audio", {
            "device_id": device_id,
            "data": audio_data
        })
    
    def process_video_frame(self, user_id, device_id, video_data):
        """Processa frame de vídeo recebido do APK."""
        with self.lock:
            if user_id in self.active_streams and device_id in self.active_streams[user_id]:
                stream = self.active_streams[user_id][device_id]
                stream["video_enabled"] = True
                stream["last_frame"] = {
                    "type": "video",
                    "timestamp": datetime.now().isoformat(),
                    "data": video_data[:100]  # Armazena apenas primeiros 100 bytes
                }
                stream["frame_count"] += 1
        
        # Executar callbacks
        self._trigger_callbacks(user_id, "video", {
            "device_id": device_id,
            "data": video_data
        })
    
    def get_active_streams(self, user_id):
        """Retorna lista de streams ativos para um usuário."""
        with self.lock:
            if user_id not in self.active_streams:
                return []
            
            return [
                {
                    "device_id": device_id,
                    "info": stream_info
                }
                for device_id, stream_info in self.active_streams[user_id].items()
            ]
    
    def get_stream_status(self, user_id, device_id):
        """Retorna status de um stream específico."""
        with self.lock:
            if user_id in self.active_streams and device_id in self.active_streams[user_id]:
                return self.active_streams[user_id][device_id]
        return None
    
    def add_callback(self, user_id, callback):
        """Adiciona callback para receber eventos de stream."""
        self.stream_callbacks[user_id].append(callback)
    
    def remove_callback(self, user_id, callback):
        """Remove callback."""
        if user_id in self.stream_callbacks:
            self.stream_callbacks[user_id] = [
                cb for cb in self.stream_callbacks[user_id] if cb != callback
            ]
    
    def _trigger_callbacks(self, user_id, event_type, data):
        """Executa callbacks registrados para um usuário."""
        callbacks = self.stream_callbacks.get(user_id, [])
        for callback in callbacks:
            try:
                callback({
                    "type": event_type,
                    "timestamp": datetime.now().isoformat(),
                    "data": data
                })
            except Exception as e:
                print(f"Erro ao executar callback: {e}")
    
    def get_statistics(self, user_id):
        """Retorna estatísticas de streams para um usuário."""
        with self.lock:
            if user_id not in self.active_streams:
                return {
                    "total_streams": 0,
                    "active_streams": 0,
                    "audio_streams": 0,
                    "video_streams": 0
                }
            
            streams = self.active_streams[user_id]
            audio_count = sum(1 for s in streams.values() if s.get("audio_enabled"))
            video_count = sum(1 for s in streams.values() if s.get("video_enabled"))
            
            return {
                "total_streams": len(streams),
                "active_streams": sum(1 for s in streams.values() if s.get("status") == "connected"),
                "audio_streams": audio_count,
                "video_streams": video_count,
                "total_frames": sum(s.get("frame_count", 0) for s in streams.values())
            }


# Instância global
media_stream_handler = MediaStreamHandler()
