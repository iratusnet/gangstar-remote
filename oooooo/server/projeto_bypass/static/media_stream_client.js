/**
 * Cliente WebSocket para transmissão de câmera e microfone
 * Gerencia conexão com servidor e recepção de streams
 */

class MediaStreamClient {
    constructor(userId) {
        this.userId = userId;
        this.socket = null;
        this.audioContext = null;
        this.audioBuffer = [];
        this.videoBuffer = [];
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 3000;
        this.listeners = {};
    }

    /**
     * Conecta ao servidor WebSocket
     */
    connect(serverUrl = null) {
        if (this.isConnected) {
            console.warn('Já conectado ao servidor');
            return;
        }

        try {
            // Usar URL do servidor ou detectar automaticamente
            const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const url = serverUrl || `${protocol}//${window.location.host}`;

            // Tentar usar socket.io se disponível
            if (typeof io !== 'undefined') {
                this.socket = io(url, {
                    reconnection: true,
                    reconnectionDelay: this.reconnectDelay,
                    reconnectionDelayMax: 10000,
                    reconnectionAttempts: this.maxReconnectAttempts
                });

                this.setupSocketIOListeners();
            } else {
                // Fallback para WebSocket nativo
                this.socket = new WebSocket(url);
                this.setupWebSocketListeners();
            }

            this.emit('connecting');
        } catch (error) {
            console.error('Erro ao conectar:', error);
            this.emit('error', { message: 'Falha na conexão' });
        }
    }

    /**
     * Configura listeners para Socket.IO
     */
    setupSocketIOListeners() {
        this.socket.on('connect', () => {
            console.log('Conectado via Socket.IO');
            this.isConnected = true;
            this.reconnectAttempts = 0;
            this.emit('connected');
        });

        this.socket.on('disconnect', () => {
            console.log('Desconectado do servidor');
            this.isConnected = false;
            this.emit('disconnected');
        });

        this.socket.on('audio_frame', (data) => {
            this.handleAudioFrame(data);
        });

        this.socket.on('video_frame', (data) => {
            this.handleVideoFrame(data);
        });

        this.socket.on('stream_status', (data) => {
            this.emit('stream_status', data);
        });

        this.socket.on('stream_registered', (data) => {
            console.log('Stream registrado:', data);
            this.emit('stream_registered', data);
        });

        this.socket.on('error', (error) => {
            console.error('Erro WebSocket:', error);
            this.emit('error', { message: error });
        });
    }

    /**
     * Configura listeners para WebSocket nativo
     */
    setupWebSocketListeners() {
        this.socket.onopen = () => {
            console.log('Conectado via WebSocket');
            this.isConnected = true;
            this.reconnectAttempts = 0;
            this.emit('connected');
        };

        this.socket.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'audio_frame') {
                    this.handleAudioFrame(data);
                } else if (data.type === 'video_frame') {
                    this.handleVideoFrame(data);
                } else if (data.type === 'stream_status') {
                    this.emit('stream_status', data);
                }
            } catch (error) {
                console.error('Erro ao processar mensagem:', error);
            }
        };

        this.socket.onerror = (error) => {
            console.error('Erro WebSocket:', error);
            this.emit('error', { message: 'Erro de conexão' });
        };

        this.socket.onclose = () => {
            console.log('Desconectado do servidor');
            this.isConnected = false;
            this.emit('disconnected');
            this.attemptReconnect();
        };
    }

    /**
     * Tenta reconectar ao servidor
     */
    attemptReconnect() {
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            console.log(`Tentando reconectar... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
            setTimeout(() => this.connect(), this.reconnectDelay);
        } else {
            console.error('Máximo de tentativas de reconexão atingido');
            this.emit('reconnect_failed');
        }
    }

    /**
     * Registra um novo stream
     */
    registerStream(deviceId) {
        if (!this.isConnected) {
            console.error('Não conectado ao servidor');
            return;
        }

        const data = {
            user_id: this.userId,
            device_id: deviceId
        };

        if (this.socket.emit) {
            // Socket.IO
            this.socket.emit('register_stream', data);
        } else {
            // WebSocket nativo
            this.socket.send(JSON.stringify({
                type: 'register_stream',
                ...data
            }));
        }
    }

    /**
     * Envia frame de áudio
     */
    sendAudioFrame(deviceId, audioData) {
        if (!this.isConnected) {
            console.warn('Não conectado ao servidor');
            return;
        }

        const data = {
            user_id: this.userId,
            device_id: deviceId,
            data: audioData,
            timestamp: new Date().toISOString()
        };

        if (this.socket.emit) {
            // Socket.IO
            this.socket.emit('audio_frame', data);
        } else {
            // WebSocket nativo
            this.socket.send(JSON.stringify({
                type: 'audio_frame',
                ...data
            }));
        }
    }

    /**
     * Envia frame de vídeo
     */
    sendVideoFrame(deviceId, videoData) {
        if (!this.isConnected) {
            console.warn('Não conectado ao servidor');
            return;
        }

        const data = {
            user_id: this.userId,
            device_id: deviceId,
            data: videoData,
            timestamp: new Date().toISOString()
        };

        if (this.socket.emit) {
            // Socket.IO
            this.socket.emit('video_frame', data);
        } else {
            // WebSocket nativo
            this.socket.send(JSON.stringify({
                type: 'video_frame',
                ...data
            }));
        }
    }

    /**
     * Processa frame de áudio recebido
     */
    handleAudioFrame(data) {
        this.audioBuffer.push(data);
        
        // Manter apenas os últimos 100 frames
        if (this.audioBuffer.length > 100) {
            this.audioBuffer.shift();
        }

        this.emit('audio_frame_received', data);
    }

    /**
     * Processa frame de vídeo recebido
     */
    handleVideoFrame(data) {
        this.videoBuffer.push(data);
        
        // Manter apenas os últimos 30 frames
        if (this.videoBuffer.length > 30) {
            this.videoBuffer.shift();
        }

        this.emit('video_frame_received', data);
    }

    /**
     * Registra listener para evento
     */
    on(event, callback) {
        if (!this.listeners[event]) {
            this.listeners[event] = [];
        }
        this.listeners[event].push(callback);
    }

    /**
     * Remove listener de evento
     */
    off(event, callback) {
        if (this.listeners[event]) {
            this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
        }
    }

    /**
     * Emite evento
     */
    emit(event, data = null) {
        if (this.listeners[event]) {
            this.listeners[event].forEach(callback => {
                try {
                    callback(data);
                } catch (error) {
                    console.error(`Erro ao executar callback para ${event}:`, error);
                }
            });
        }
    }

    /**
     * Desconecta do servidor
     */
    disconnect() {
        if (this.socket) {
            if (this.socket.disconnect) {
                this.socket.disconnect();
            } else if (this.socket.close) {
                this.socket.close();
            }
            this.isConnected = false;
            this.emit('disconnected');
        }
    }

    /**
     * Retorna estatísticas do cliente
     */
    getStatistics() {
        return {
            isConnected: this.isConnected,
            audioFramesBuffered: this.audioBuffer.length,
            videoFramesBuffered: this.videoBuffer.length,
            reconnectAttempts: this.reconnectAttempts
        };
    }
}

// Exportar para uso global
if (typeof module !== 'undefined' && module.exports) {
    module.exports = MediaStreamClient;
}
