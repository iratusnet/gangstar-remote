# Instruções de Integração - Transmissão de Câmera e Microfone

## Status da Integração

A integração de permissões de câmera e microfone foi implementada no arquivo `MainActivity.java`. O código agora:

1. ✅ Solicita permissões de câmera e microfone ao abrir o APK
2. ✅ Inicia captura de áudio automaticamente após concessão de permissões
3. ✅ Registra o dispositivo no servidor web
4. ✅ Transmite frames de áudio para o servidor

## Arquivos Modificados

### 1. **AndroidManifest.xml**
Adicionadas as permissões:
- `android.permission.CAMERA`
- `android.permission.RECORD_AUDIO`
- `android.permission.MODIFY_AUDIO_SETTINGS`

### 2. **MainActivity.java**
Adicionados os seguintes métodos:
- `initializeMediaStream()` - Inicializa o gerenciador de mídia
- `connectToWebServer()` - Conecta ao servidor web
- `registerDeviceOnServer()` - Registra o dispositivo
- `sendAudioToServer()` - Envia frames de áudio
- `getServerUrl()` - Obtém URL do servidor
- `getDeviceId()` - Obtém ID único do dispositivo
- `onRequestPermissionsResult()` - Trata resposta de permissões

### 3. **Arquivos Novos Criados**

#### Java (Android)
- `PermissionManager.java` - Gerencia permissões em tempo de execução
- `MediaStreamManager.java` - Captura e transmite áudio/vídeo

#### Python (Backend)
- `media_stream_handler.py` - Gerencia streams de mídia
- `websocket_stream.py` - Suporte a WebSocket (opcional)

#### JavaScript (Frontend)
- `static/media_stream_client.js` - Cliente WebSocket para web
- `templates/media_streams.html` - Painel de visualização

#### Documentação
- `MEDIA_STREAM_SETUP.md` - Guia de configuração
- `WEBRTC_IMPLEMENTATION.md` - Detalhes técnicos

## Como Funciona

### Fluxo de Execução

```
1. APK Aberto
   ↓
2. onCreate() chamado
   ↓
3. PermissionManager solicita permissões
   ↓
4. Usuário aceita permissões
   ↓
5. initializeMediaStream() chamado
   ↓
6. MediaStreamManager inicia captura de áudio
   ↓
7. connectToWebServer() registra dispositivo
   ↓
8. sendAudioToServer() envia frames continuamente
   ↓
9. Painel web recebe e exibe dados
```

## Configuração do Servidor

### 1. Instalar Dependências

```bash
pip install flask
pip install flask-socketio  # Opcional, para WebSocket
pip install python-socketio
pip install python-engineio
```

### 2. Executar o Servidor

```bash
python app.py
```

O servidor estará disponível em `http://localhost:5000`

### 3. Acessar o Painel

1. Faça login no site
2. Clique em "Transmissão de Mídia" no menu lateral
3. Veja os dispositivos conectados

## Configuração no Dispositivo

### Alterar URL do Servidor

Para alterar a URL do servidor (padrão: localhost:5000), edite o método `getServerUrl()` em `MainActivity.java`:

```java
private String getServerUrl() {
    try {
        android.content.SharedPreferences prefs = getSharedPreferences("media_stream_config", Context.MODE_PRIVATE);
        return prefs.getString("server_url", "http://SEU_IP:5000");  // Alterar aqui
    } catch (Exception e) {
        return "http://SEU_IP:5000";
    }
}
```

Substitua `SEU_IP` pelo IP do seu servidor.

## Troubleshooting

### Problema: Permissões não são solicitadas

**Solução:**
1. Verifique se o Android é versão 6.0 ou superior
2. Verifique o AndroidManifest.xml
3. Limpe o cache: `adb shell pm clear com.android.system.qspaas`
4. Reinstale o APK

### Problema: Dispositivo não aparece no painel

**Solução:**
1. Verifique se o servidor está rodando
2. Verifique a URL do servidor em `getServerUrl()`
3. Verifique a conexão de internet do dispositivo
4. Verifique os logs: `adb logcat | grep MediaStream`

### Problema: Conexão recusada

**Solução:**
1. Verifique se o servidor está na mesma rede
2. Use o IP da máquina em vez de localhost
3. Verifique firewall/proxy
4. Teste com: `curl http://SEU_IP:5000/`

## Logs

Para visualizar logs do APK:

```bash
adb logcat | grep MediaStream
```

Exemplos de logs esperados:

```
I/MediaStream: Stream iniciado
I/MediaStream: Registro: 200
I/MediaStream: Frame de áudio enviado
```

## Próximas Etapas

### Curto Prazo
- [ ] Testar com múltiplos dispositivos
- [ ] Otimizar taxa de envio de frames
- [ ] Implementar reconexão automática

### Médio Prazo
- [ ] Adicionar suporte a vídeo (Camera2 API)
- [ ] Compressão de áudio (Opus/AAC)
- [ ] Gravação de streams
- [ ] Interface de controle no painel

### Longo Prazo
- [ ] WebRTC para melhor performance
- [ ] Criptografia end-to-end
- [ ] Suporte a múltiplas câmeras
- [ ] Filtros e processamento de imagem

## Segurança

### Recomendações

1. **Use HTTPS em produção**
   - Configure SSL/TLS no servidor
   - Use WSS para WebSocket

2. **Autenticação**
   - Implemente token de autenticação
   - Valide device_id no servidor

3. **Rate Limiting**
   - Limite frames por segundo
   - Implemente throttling

4. **Validação de Dados**
   - Valide tamanho de frames
   - Sanitize device_id

## Referências

- [Android Permissions](https://developer.android.com/training/permissions)
- [Android AudioRecord](https://developer.android.com/reference/android/media/AudioRecord)
- [Android Camera2](https://developer.android.com/reference/android/hardware/camera2)
- [Flask Documentation](https://flask.palletsprojects.com/)
- [WebRTC Specification](https://www.w3.org/TR/webrtc/)

## Suporte

Para problemas ou dúvidas:

1. Verifique os logs: `adb logcat | grep MediaStream`
2. Consulte a documentação em `MEDIA_STREAM_SETUP.md`
3. Verifique `WEBRTC_IMPLEMENTATION.md` para detalhes técnicos

## Changelog

### v1.0 (2026-06-05)
- ✅ Implementação inicial de permissões
- ✅ Captura de áudio via AudioRecord
- ✅ Transmissão para servidor web
- ✅ Painel de visualização
- ✅ Documentação completa

### v1.1 (Planejado)
- [ ] Suporte a vídeo
- [ ] Compressão de áudio
- [ ] WebRTC
- [ ] Gravação de streams
