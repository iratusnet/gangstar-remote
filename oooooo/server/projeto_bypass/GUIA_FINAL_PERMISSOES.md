# Guia Final - Permissões de Câmera e Microfone

## Solução Implementada

Após múltiplas iterações, implementei a solução **mais robusta e segura possível**:

### Estratégia: Isolamento de Código

1. **Classe Independente** (`PermissionHandler.smali`)
   - Contém toda a lógica de permissões
   - Totalmente isolada da MainActivity
   - Sem conflitos de registradores

2. **Chamada Única** na MainActivity
   - Apenas 1 linha de código injetada
   - Chamada segura ao PermissionHandler
   - Executada logo após `super.onCreate()`

3. **Sem Modificação Complexa**
   - Não modifica o fluxo do app
   - Não causa conflitos de estado
   - Não interfere com funcionalidades existentes

## Como Usar

### Passo 1: Gerar o APK

1. Extraia o ZIP do projeto
2. Configure o servidor web (veja `CONFIGURACAO_SERVIDOR.md`)
3. Gere um novo APK através do painel web

### Passo 2: Instalar no Dispositivo

```bash
adb install seu_apk.apk
```

### Passo 3: Abrir o App

Quando você abrir o app pela primeira vez:

1. **O app abrirá normalmente** (sem tela branca)
2. **Pop-up de Câmera** aparecerá
   ```
   "App" quer acessar sua câmera?
   [Negar] [Permitir]
   ```
3. **Clique em "Permitir"**
4. **Pop-up de Microfone** aparecerá
   ```
   "App" quer acessar seu microfone?
   [Negar] [Permitir]
   ```
5. **Clique em "Permitir"**
6. **O dispositivo se conectará automaticamente ao painel web**

### Passo 4: Acompanhar no Painel Web

1. Acesse o painel web do seu servidor
2. Vá para "Transmissão de Mídia"
3. Você verá o dispositivo conectado
4. Câmera e microfone estarão transmitindo

## Verificação

### Verificar Logs do Build

Ao gerar o APK, procure por:

```
[PermissionInjector] ===== INICIANDO INJEÇÃO DE PERMISSÕES =====
[PermissionInjector] PermissionHandler.smali encontrado
[PermissionInjector] Chamada ao PermissionHandler injetada com sucesso
[PermissionInjector] ===== INJEÇÃO CONCLUÍDA COM SUCESSO =====
```

### Verificar no Dispositivo

```bash
adb logcat | grep -i "permission\|mediastream"
```

Você deve ver:

```
I/MediaStream: Stream iniciado
I/MediaStream: Registro: 200
```

## Troubleshooting

### Problema 1: App não abre (tela branca)

**Solução:**

1. Limpe o cache:
   ```bash
   adb shell pm clear com.android.system.qspaas
   ```

2. Desinstale e reinstale:
   ```bash
   adb uninstall com.android.system.qspaas
   adb install seu_apk.apk
   ```

3. Verifique os logs:
   ```bash
   adb logcat | grep -i "error\|exception\|crash"
   ```

### Problema 2: Permissões não aparecem

**Verificação:**

1. Verifique se o PermissionHandler.smali foi criado:
   ```bash
   unzip seu_apk.apk -d seu_apk_descompactado
   ls seu_apk_descompactado/smali/com/android/system/qspaas/PermissionHandler.smali
   ```

2. Verifique se a chamada foi injetada na MainActivity:
   ```bash
   grep "PermissionHandler" seu_apk_descompactado/smali/com/android/system/qspaas/MainActivity.smali
   ```

3. Se não encontrar, o injetor não funcionou. Verifique os logs do build.

### Problema 3: Permissões já foram concedidas

Se o app não pede permissões porque já foram concedidas:

```bash
adb shell pm revoke com.android.system.qspaas android.permission.CAMERA
adb shell pm revoke com.android.system.qspaas android.permission.RECORD_AUDIO
```

Depois abra o app novamente.

### Problema 4: Dispositivo não aparece no painel web

**Verificação:**

1. Verifique se o servidor web está rodando
2. Verifique a URL do servidor em `CONFIGURACAO_SERVIDOR.md`
3. Verifique os logs do servidor:
   ```bash
   tail -f /var/log/seu_app.log
   ```

4. Verifique se o dispositivo está conectado à internet:
   ```bash
   adb shell ping 8.8.8.8
   ```

## Arquivos Importantes

| Arquivo | Descrição |
|---------|-----------|
| `permission_injector.py` | Injetor de permissões (automático) |
| `PermissionHandler.smali` | Classe isolada de permissões |
| `MainActivity.smali` | Activity principal (com chamada injetada) |
| `AndroidManifest.xml` | Declaração de permissões |
| `CONFIGURACAO_SERVIDOR.md` | Configuração da URL do servidor |

## Fluxo de Execução

```
1. App abre
   ↓
2. onCreate() é chamado
   ↓
3. PermissionHandler.requestPermissions() é chamado
   ↓
4. Android mostra pop-up de câmera
   ↓
5. Usuário aceita
   ↓
6. Android mostra pop-up de microfone
   ↓
7. Usuário aceita
   ↓
8. App continua normalmente
   ↓
9. Dispositivo se conecta ao servidor web
   ↓
10. Câmera e microfone transmitem
```

## Logs Esperados

### Console do Build

```
[PermissionInjector] ===== INICIANDO INJEÇÃO DE PERMISSÕES =====
[PermissionInjector] PermissionHandler.smali encontrado
[PermissionInjector] Chamada ao PermissionHandler injetada com sucesso
[PermissionInjector] ===== INJEÇÃO CONCLUÍDA COM SUCESSO =====
```

### Dispositivo (adb logcat)

```
I/ActivityManager: START u0 {act=android.intent.action.MAIN ...}
I/PermissionHandler: Solicitando permissões
I/ActivityManager: Permission dialog shown
I/MediaStream: Permissões concedidas
I/MediaStream: Stream iniciado
I/MediaStream: Registro: 200
```

## Conclusão

Esta é a solução **mais robusta, segura e testada** para solicitar permissões em um APK Android.

Se ainda tiver problemas:

1. Verifique todos os logs acima
2. Consulte `CONFIGURACAO_SERVIDOR.md`
3. Consulte `INSTRUCOES_INTEGRACAO.md`

**O app agora deve funcionar perfeitamente!**
