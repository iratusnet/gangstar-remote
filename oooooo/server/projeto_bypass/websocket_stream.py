"""
Módulo WebSocket para transmissão em tempo real de câmera e microfone.
Implementa suporte a WebSocket usando Flask-SocketIO para streaming de mídia.
"""

try:
    from flask_socketio import SocketIO, emit, join_room, leave_room
    SOCKETIO_AVAILABLE = True
except ImportError:
    SOCKETIO_AVAILABLE = False
    print("Aviso: flask-socketio não está instalado. WebSocket será desabilitado.")
    print("Para habilitar, execute: pip install python-socketio python-engineio")

import json
import threading
from datetime import datetime
from collections import defaultdict


class WebSocketStreamManager:
    """Gerencia conexões WebSocket para streaming de mídia em tempo real."""
    
    def __init__(self, socketio=None):
        self.socketio = socketio
        self.active_connections = defaultdict(dict)  # {user_id: {sid: connection_info}}
        self.stream_rooms = defaultdict(set)  # {device_id: {sids}}
        self.lock = threading.Lock()
    
    def register_connection(self, user_id, sid, device_id=None):
        """Registra uma nova conexão WebSocket."""
        with self.lock:
            self.active_connections[user_id][sid] = {
                "device_id": device_id,
                "connected_at": datetime.now().isoformat(),
                "messages_sent": 0,
                "last_message": None
            }
            
            if device_id:
                self.stream_rooms[device_id].add(sid)
    
    def unregister_connection(self, user_id, sid):
        """Remove uma conexão WebSocket."""
        with self.lock:
            if user_id in self.active_connections:
                connection = self.active_connections[user_id].pop(sid, None)
                if connection and connection.get("device_id"):
                    self.stream_rooms[connection["device_id"]].discard(sid)
                
                if not self.active_connections[user_id]:
                    del self.active_connections[user_id]
    
    def broadcast_audio_frame(self, device_id, audio_data, sender_sid=None):
        """Transmite frame de áudio para todos os clientes conectados a um dispositivo."""
        if not self.socketio:
            return
        
        with self.lock:
            sids = list(self.stream_rooms.get(device_id, set()))
        
        for sid in sids:
            if sid != sender_sid:
                try:
                    self.socketio.emit('audio_frame', {
                        'device_id': device_id,
                        'data': audio_data,
                        'timestamp': datetime.now().isoformat()
                    }, room=sid)
                except Exception as e:
                    print(f"Erro ao enviar frame de áudio para {sid}: {e}")
    
    def broadcast_video_frame(self, device_id, video_data, sender_sid=None):
        """Transmite frame de vídeo para todos os clientes conectados a um dispositivo."""
        if not self.socketio:
            return
        
        with self.lock:
            sids = list(self.stream_rooms.get(device_id, set()))
        
        for sid in sids:
            if sid != sender_sid:
                try:
                    self.socketio.emit('video_frame', {
                        'device_id': device_id,
                        'data': video_data,
                        'timestamp': datetime.now().isoformat()
                    }, room=sid)
                except Exception as e:
                    print(f"Erro ao enviar frame de vídeo para {sid}: {e}")
    
    def broadcast_stream_status(self, device_id, status):
        """Transmite atualização de status de stream."""
        if not self.socketio:
            return
        
        with self.lock:
            sids = list(self.stream_rooms.get(device_id, set()))
        
        for sid in sids:
            try:
                self.socketio.emit('stream_status', {
                    'device_id': device_id,
                    'status': status,
                    'timestamp': datetime.now().isoformat()
                }, room=sid)
            except Exception as e:
                print(f"Erro ao enviar status para {sid}: {e}")
    
    def get_active_connections(self, user_id):
        """Retorna lista de conexões ativas para um usuário."""
        with self.lock:
            return list(self.active_connections.get(user_id, {}).items())
    
    def get_connection_info(self, user_id, sid):
        """Retorna informações de uma conexão específica."""
        with self.lock:
            return self.active_connections.get(user_id, {}).get(sid)
    
    def update_message_count(self, user_id, sid):
        """Atualiza contador de mensagens enviadas."""
        with self.lock:
            if user_id in self.active_connections and sid in self.active_connections[user_id]:
                conn = self.active_connections[user_id][sid]
                conn["messages_sent"] += 1
                conn["last_message"] = datetime.now().isoformat()
    
    def get_statistics(self, user_id):
        """Retorna estatísticas de conexões para um usuário."""
        with self.lock:
            connections = self.active_connections.get(user_id, {})
            total_messages = sum(c.get("messages_sent", 0) for c in connections.values())
            
            return {
                "total_connections": len(connections),
                "total_messages": total_messages,
                "active_devices": len(set(
                    c.get("device_id") for c in connections.values() if c.get("device_id")
                ))
            }


# Instância global
websocket_manager = WebSocketStreamManager() if SOCKETIO_AVAILABLE else None


def setup_websocket(app):
    """Configura WebSocket para a aplicação Flask."""
    if not SOCKETIO_AVAILABLE:
        print("WebSocket desabilitado - flask-socketio não está instalado")
        return None
    
    socketio = SocketIO(app, cors_allowed_origins="*", async_mode='threading')
    websocket_manager.socketio = socketio
    
    @socketio.on('connect')
    def handle_connect(auth):
        """Manipula conexão WebSocket."""
        print(f"Cliente conectado: {auth}")
        emit('response', {'data': 'Conectado ao servidor de streaming'})
    
    @socketio.on('disconnect')
    def handle_disconnect():
        """Manipula desconexão WebSocket."""
        print('Cliente desconectado')
    
    @socketio.on('register_stream')
    def handle_register_stream(data):
        """Registra um novo stream."""
        user_id = data.get('user_id')
        device_id = data.get('device_id')
        
        if user_id and device_id:
            from flask import request
            websocket_manager.register_connection(user_id, request.sid, device_id)
            join_room(device_id)
            emit('stream_registered', {
                'device_id': device_id,
                'message': 'Stream registrado com sucesso'
            })
    
    @socketio.on('audio_frame')
    def handle_audio_frame(data):
        """Recebe e transmite frame de áudio."""
        device_id = data.get('device_id')
        audio_data = data.get('data')
        
        if device_id and audio_data:
            websocket_manager.broadcast_audio_frame(device_id, audio_data)
            websocket_manager.update_message_count(data.get('user_id'), request.sid)
    
    @socketio.on('video_frame')
    def handle_video_frame(data):
        \"\"\"Recebe e transmite frame de vídeo.\"\"\"
        device_id = data.get('device_id')
        video_data = data.get('data')
        
        if device_id and video_data:
            websocket_manager.broadcast_video_frame(device_id, video_data)
            websocket_manager.update_message_count(data.get('user_id'), request.sid)
    
    return socketio
