# Guia de Depuração - Permissões de Câmera e Microfone

## Problema Resolvido

O problema anterior era que o código Java modificado não estava sendo incluído no processo de compilação do APK. Agora, implementei um **injetor automático de permissões** que funciona durante o build do APK.

## Como Funciona Agora

1. **Durante o Build do APK:**
   - O arquivo `permission_injector.py` é automaticamente chamado
   - Modifica o `AndroidManifest.xml` para garantir as permissões
   - Injeta código Smali no `MainActivity.smali` para solicitar permissões em tempo de execução
   - Cria o arquivo `PermissionHelper.smali` com a lógica de permissões

2. **Ao Abrir o APK:**
   - O app verifica se tem permissões de câmera e microfone
   - Se não tiver, solicita automaticamente
   - Após concessão, inicia a transmissão para o servidor web

## Verificando se Está Funcionando

### 1. Verificar Logs do Build

Ao gerar um novo APK, procure por estas mensagens no console:

```
[PermissionInjector] Iniciando injeção de permissões...
[PermissionInjector] Adicionada permissão: android.permission.CAMERA
[PermissionInjector] Adicionada permissão: android.permission.RECORD_AUDIO
[PermissionInjector] Código de permissões injetado no MainActivity.smali
[PermissionInjector] PermissionHelper.smali criado
[PermissionInjector] Injeção de permissões concluída
```

Se não vir essas mensagens, o injetor pode não estar funcionando.

### 2. Verificar o APK Gerado

Após gerar o APK, descompacte-o e verifique:

```bash
# Descompactar APK
unzip seu_apk.apk -d seu_apk_descompactado

# Verificar permissões no AndroidManifest.xml
grep "permission.CAMERA\|permission.RECORD_AUDIO" seu_apk_descompactado/AndroidManifest.xml

# Verificar se PermissionHelper.smali foi criado
ls seu_apk_descompactado/smali/com/android/system/qspaas/PermissionHelper.smali
```

### 3. Testar no Dispositivo

1. Instale o APK no dispositivo
2. Abra o app
3. Você deve ver um pop-up pedindo permissão de câmera
4. Depois outro pedindo permissão de microfone
5. Aceite ambas

Se não vir os pop-ups, veja a seção de troubleshooting abaixo.

### 4. Verificar Logs no Dispositivo

```bash
# Conectar via ADB
adb shell

# Ver logs do app
logcat | grep -i "permission\|mediastream"
```

Você deve ver logs como:

```
I/MediaStream: Permissões já concedidas
I/MediaStream: Stream iniciado
I/MediaStream: Registro: 200
```

## Troubleshooting

### Problema 1: Permissões ainda não aparecem

**Causa:** O injetor pode não estar sendo chamado durante o build.

**Solução:**

1. Verifique se o arquivo `permission_injector.py` existe no diretório raiz
2. Verifique se a importação está no `app.py`:
   ```python
   from permission_injector import apply_permission_injection
   ```
3. Verifique se a chamada está no código de build:
   ```python
   apply_permission_injection(dropper_work)
   ```

### Problema 2: Erro ao injetar permissões

**Causa:** Problema na leitura/escrita de arquivos durante o build.

**Solução:**

1. Verifique permissões de arquivo
2. Verifique se há espaço em disco
3. Tente limpar o cache:
   ```bash
   rm -rf uploads/* outputs/*
   ```

### Problema 3: APK compila mas permissões não funcionam

**Causa:** Possível erro no código Smali injetado.

**Solução:**

1. Verifique o arquivo `MainActivity.smali` no APK descompactado
2. Procure por `PermissionHelper` e `requestPermissions`
3. Se não encontrar, o injetor não funcionou

### Problema 4: App força fechamento ao abrir

**Causa:** Erro no código Smali injetado causando crash.

**Solução:**

1. Verifique os logs do crash:
   ```bash
   adb logcat | grep -i "crash\|exception"
   ```
2. Se o erro for relacionado a `PermissionHelper`, o Smali pode ter erro de sintaxe
3. Tente regenerar o APK

## Verificação Manual

Se o injetor não estiver funcionando, você pode fazer a injeção manual:

### 1. Descompactar o APK

```bash
java -jar apktool.jar d seu_apk.apk -o seu_apk_descompactado
```

### 2. Verificar AndroidManifest.xml

Procure por estas linhas:

```xml
<uses-permission android:name="android.permission.CAMERA"/>
<uses-permission android:name="android.permission.RECORD_AUDIO"/>
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS"/>
```

Se não estiverem, adicione manualmente.

### 3. Verificar MainActivity.smali

Procure por `PermissionHelper` e `requestPermissions`. Se não encontrar, o injetor não funcionou.

### 4. Recompactar o APK

```bash
java -jar apktool.jar b seu_apk_descompactado -o seu_apk_novo.apk
java -jar signer.jar --apks seu_apk_novo.apk --out output_dir
```

## Logs Esperados

### No Console do Build

```
[PermissionInjector] Iniciando injeção de permissões...
[PermissionInjector] Adicionada permissão: android.permission.CAMERA
[PermissionInjector] Adicionada permissão: android.permission.RECORD_AUDIO
[PermissionInjector] Adicionada permissão: android.permission.MODIFY_AUDIO_SETTINGS
[PermissionInjector] Código de permissões injetado no MainActivity.smali
[PermissionInjector] PermissionHelper.smali criado em ...
[PermissionInjector] Injeção de permissões concluída
```

### No Dispositivo (adb logcat)

```
I/MediaStream: Permissões já concedidas
I/MediaStream: Stream iniciado
I/MediaStream: Registro: 200
```

## Próximas Etapas

1. Gere um novo APK com o sistema atualizado
2. Instale no dispositivo
3. Abra e verifique se as permissões aparecem
4. Se aparecerem, aceite-as
5. Verifique se o dispositivo aparece no painel web

## Suporte

Se ainda tiver problemas:

1. Verifique todos os logs acima
2. Consulte `INSTRUCOES_INTEGRACAO.md` para mais detalhes
3. Verifique `CONFIGURACAO_SERVIDOR.md` para configurar a URL do servidor

## Changelog

### v2.0 (2026-06-05)
- ✅ Implementação de injetor automático de permissões
- ✅ Injeção no AndroidManifest.xml
- ✅ Injeção no código Smali
- ✅ Criação automática de PermissionHelper.smali
- ✅ Integração com app.py

### v1.0 (Anterior)
- ❌ Tentativa de modificação direta do Java (não funcionou)
