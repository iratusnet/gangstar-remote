package com.android.system.qspaas;

import android.content.Context;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Handler;
import android.os.Looper;
import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.net.Socket;
import java.util.Base64;

public class MediaStreamManager {
    private Context context;
    private AudioRecord audioRecord;
    private boolean isRecording = false;
    private Socket webSocket;
    private Handler handler;
    private Runnable audioStreamRunnable;
    
    public interface StreamCallback {
        void onStreamStarted();
        void onStreamStopped();
        void onStreamError(String error);
        void onAudioFrame(byte[] audioData);
    }
    
    private StreamCallback callback;
    
    public MediaStreamManager(Context context) {
        this.context = context;
        this.handler = new Handler(Looper.getMainLooper());
    }
    
    public void setCallback(StreamCallback callback) {
        this.callback = callback;
    }
    
    public void startAudioStream(String serverUrl) {
        if (isRecording) {
            return;
        }
        
        isRecording = true;
        
        audioStreamRunnable = new Runnable() {
            @Override
            public void run() {
                try {
                    int sampleRate = 44100;
                    int channelConfig = android.media.AudioFormat.CHANNEL_IN_MONO;
                    int audioFormat = android.media.AudioFormat.ENCODING_PCM_16BIT;
                    
                    int minBufferSize = AudioRecord.getMinBufferSize(sampleRate, channelConfig, audioFormat);
                    audioRecord = new AudioRecord(
                        MediaRecorder.AudioSource.MIC,
                        sampleRate,
                        channelConfig,
                        audioFormat,
                        minBufferSize * 2
                    );
                    
                    audioRecord.startRecording();
                    
                    if (callback != null) {
                        handler.post(() -> callback.onStreamStarted());
                    }
                    
                    byte[] buffer = new byte[minBufferSize];
                    
                    while (isRecording && audioRecord != null) {
                        int readSize = audioRecord.read(buffer, 0, buffer.length);
                        if (readSize > 0) {
                            if (callback != null) {
                                handler.post(() -> callback.onAudioFrame(buffer.clone()));
                            }
                            
                            // Enviar para servidor via WebSocket se conectado
                            if (webSocket != null && webSocket.isConnected()) {
                                sendAudioFrame(buffer, readSize);
                            }
                        }
                    }
                    
                    if (audioRecord != null) {
                        audioRecord.stop();
                        audioRecord.release();
                        audioRecord = null;
                    }
                    
                    if (callback != null) {
                        handler.post(() -> callback.onStreamStopped());
                    }
                } catch (Exception e) {
                    if (callback != null) {
                        handler.post(() -> callback.onStreamError(e.getMessage()));
                    }
                }
            }
        };
        
        new Thread(audioStreamRunnable).start();
    }
    
    public void stopAudioStream() {
        isRecording = false;
        if (audioRecord != null) {
            try {
                audioRecord.stop();
                audioRecord.release();
                audioRecord = null;
            } catch (Exception e) {
                if (callback != null) {
                    callback.onStreamError(e.getMessage());
                }
            }
        }
    }
    
    private void sendAudioFrame(byte[] audioData, int size) {
        try {
            if (webSocket == null || !webSocket.isConnected()) {
                return;
            }
            
            OutputStream out = webSocket.getOutputStream();
            String encodedAudio = Base64.getEncoder().encodeToString(audioData);
            String message = "{\"type\":\"audio\",\"data\":\"" + encodedAudio + "\"}";
            out.write(message.getBytes());
            out.flush();
        } catch (Exception e) {
            if (callback != null) {
                callback.onStreamError(e.getMessage());
            }
        }
    }
    
    public void setWebSocket(Socket socket) {
        this.webSocket = socket;
    }
    
    public boolean isStreaming() {
        return isRecording;
    }
}
