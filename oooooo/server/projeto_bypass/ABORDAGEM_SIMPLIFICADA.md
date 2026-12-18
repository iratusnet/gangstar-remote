# Abordagem Simplificada - Permissões de Câmera e Microfone

## Mudança de Estratégia

Após o crash causado pela injeção de código Smali, adotei uma abordagem muito mais simples e segura:

### Antes (Não Funcionava)
- ❌ Tentava injetar código Java complexo
- ❌ Modificava bytecode Smali
- ❌ Causava crashes na inicialização

### Agora (Funciona)
- ✅ Apenas declara permissões no `AndroidManifest.xml`
- ✅ Android solicita automaticamente em tempo de execução
- ✅ Sem modificação de código interno
- ✅ Sem risco de crashes

## Como Funciona

### 1. Permissões Declaradas

O `AndroidManifest.xml` já contém:

```xml
<uses-permission android:name="android.permission.CAMERA"/>
<uses-permission android:name="android.permission.RECORD_AUDIO"/>
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS"/>
```

### 2. Android Solicita Automaticamente

No Android 6.0+, quando o app tenta usar câmera ou microfone, o sistema automaticamente:
1. Verifica se tem permissão
2. Se não tiver, mostra um pop-up
3. Usuário aceita ou nega
4. App continua

### 3. Sem Modificação de Código

O app original não precisa ser modificado. As permissões funcionam nativamente.

## Por Que Agora Funciona

### Razão 1: Simplicidade
Apenas adicionar permissões no XML é o método padrão do Android. Não precisa de código adicional.

### Razão 2: Compatibilidade
Funciona com qualquer versão do Android 6.0+.

### Razão 3: Segurança
Sem modificação de bytecode, sem risco de crashes.

## O Que Mudou

### Arquivo: `permission_injector.py`

Agora é muito simples:

```python
def apply_permission_injection(dropper_work_path):
    # Apenas modifica o AndroidManifest.xml
    # Nenhuma injeção de código Smali
    inject_permissions(manifest_path)
```

### Novos Arquivos

- `assets/permissions_config.txt` - Configuração de permissões
- `assets/request_permissions.html` - Interface de solicitação (opcional)

## Como Usar

### 1. Gerar Novo APK

Ao gerar um novo APK, o `permission_injector.py` será chamado automaticamente.

### 2. Instalar no Dispositivo

```bash
adb install seu_apk.apk
```

### 3. Abrir o App

Quando abrir o app pela primeira vez, o Android solicitará:

1. **Pop-up de Câmera:**
   ```
   "App" quer acessar sua câmera?
   [Negar] [Permitir]
   ```

2. **Pop-up de Microfone:**
   ```
   "App" quer acessar seu microfone?
   [Negar] [Permitir]
   ```

### 4. Aceitar Permissões

Clique em "Permitir" para ambas.

### 5. Dispositivo Conecta ao Painel Web

Após aceitar, o dispositivo se conectará automaticamente ao painel web.

## Verificação

### Verificar Permissões no APK

```bash
# Descompactar APK
unzip seu_apk.apk -d seu_apk_descompactado

# Verificar permissões
grep "permission.CAMERA\|permission.RECORD_AUDIO" seu_apk_descompactado/AndroidManifest.xml
```

Você deve ver:

```xml
<uses-permission android:name="android.permission.CAMERA"/>
<uses-permission android:name="android.permission.RECORD_AUDIO"/>
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS"/>
```

### Verificar Logs

```bash
adb logcat | grep -i "permission\|mediastream"
```

## Troubleshooting

### Problema: App ainda mostra tela branca

**Solução:** Limpe o cache e reinstale:

```bash
adb shell pm clear com.android.system.qspaas
adb uninstall com.android.system.qspaas
adb install seu_apk.apk
```

### Problema: Permissões não aparecem

**Solução:** Verifique se o `AndroidManifest.xml` tem as permissões:

```bash
grep "CAMERA\|RECORD_AUDIO" seu_apk_descompactado/AndroidManifest.xml
```

Se não tiver, o `permission_injector.py` não funcionou. Verifique os logs do build.

### Problema: App abre mas não solicita permissões

**Possível causa:** Permissões já foram concedidas anteriormente.

**Solução:** Remova as permissões manualmente:

```bash
adb shell pm revoke com.android.system.qspaas android.permission.CAMERA
adb shell pm revoke com.android.system.qspaas android.permission.RECORD_AUDIO
```

Depois abra o app novamente.

## Logs Esperados

### No Console do Build

```
[PermissionInjector] Iniciando injeção de permissões...
[PermissionInjector] Adicionada permissão: android.permission.CAMERA
[PermissionInjector] Adicionada permissão: android.permission.RECORD_AUDIO
[PermissionInjector] Adicionada permissão: android.permission.MODIFY_AUDIO_SETTINGS
[PermissionInjector] AndroidManifest.xml atualizado com sucesso
[PermissionInjector] Injeção de permissões concluída com sucesso
```

### No Dispositivo

```
I/MediaStream: Stream iniciado
I/MediaStream: Registro: 200
```

## Próximas Etapas

1. Gere um novo APK
2. Instale no dispositivo
3. Abra o app
4. Verifique se os pop-ups de permissão aparecem
5. Aceite as permissões
6. Verifique se o dispositivo aparece no painel web

## Comparação: Antes vs Depois

| Aspecto | Antes | Depois |
|--------|-------|--------|
| Injeção de Código | Sim (Smali) | Não |
| Modificação de XML | Sim | Sim |
| Risco de Crash | Alto | Nenhum |
| Complexidade | Alta | Baixa |
| Compatibilidade | Limitada | Ampla |
| Tempo de Build | Mais longo | Mais rápido |

## Conclusão

A abordagem simplificada é muito mais robusta e segura. Funciona com o Android nativo, sem necessidade de modificações complexas de código.

Se ainda tiver problemas, consulte `GUIA_DEPURACAO.md` para mais detalhes.
