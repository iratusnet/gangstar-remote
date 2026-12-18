# Configuração da URL do Servidor no APK

## Problema

O APK gerado precisa saber para qual servidor enviar os dados de câmera e microfone. Por padrão, está configurado para `http://localhost:5000`, mas isso só funciona se o servidor estiver na mesma máquina.

## Solução

Existem 3 formas de configurar a URL do servidor:

### Opção 1: Alterar no Código-Fonte (Recomendado)

1. Abra o arquivo `java_sources/com/android/system/qspaas/MainActivity.java`

2. Localize o método `getServerUrl()`:

```java
private String getServerUrl() {
    try {
        android.content.SharedPreferences prefs = getSharedPreferences("media_stream_config", Context.MODE_PRIVATE);
        return prefs.getString("server_url", "http://localhost:5000");  // ← Altere aqui
    } catch (Exception e) {
        return "http://localhost:5000";  // ← E aqui também
    }
}
```

3. Substitua `http://localhost:5000` pela URL do seu servidor:

```java
// Exemplo 1: IP local na rede
return prefs.getString("server_url", "http://192.168.1.100:5000");

// Exemplo 2: Domínio externo
return prefs.getString("server_url", "https://seu-dominio.com");

// Exemplo 3: IP com porta customizada
return prefs.getString("server_url", "http://seu-ip:8080");
```

4. Recompile o APK com o build system

### Opção 2: Usar SharedPreferences (Dinâmico)

O código já suporta alterar a URL em tempo de execução via `SharedPreferences`.

Para alterar a URL programaticamente:

```java
// Em qualquer lugar do código
android.content.SharedPreferences prefs = getSharedPreferences("media_stream_config", Context.MODE_PRIVATE);
prefs.edit().putString("server_url", "http://novo-ip:5000").apply();
```

### Opção 3: Arquivo de Configuração

Crie um arquivo `assets/server_config.txt` com a URL:

```
http://seu-ip:5000
```

Depois modifique `getServerUrl()` para ler deste arquivo:

```java
private String getServerUrl() {
    try {
        BufferedReader reader = new BufferedReader(
            new InputStreamReader(getAssets().open("server_config.txt"))
        );
        String url = reader.readLine();
        reader.close();
        return url != null ? url : "http://localhost:5000";
    } catch (Exception e) {
        return "http://localhost:5000";
    }
}
```

## Descobrir o IP do Servidor

### No Windows

1. Abra o Prompt de Comando
2. Digite: `ipconfig`
3. Procure por "IPv4 Address" (ex: 192.168.1.100)

### No Linux/Mac

1. Abra o Terminal
2. Digite: `ifconfig` ou `ip addr`
3. Procure pelo IP da interface de rede (ex: 192.168.1.100)

### Teste de Conectividade

Do dispositivo Android, abra o navegador e teste:

```
http://seu-ip:5000
```

Se conseguir acessar, a URL está correta.

## Exemplos de Configuração

### Cenário 1: Servidor Local (Desenvolvimento)

**URL:** `http://localhost:5000`

```java
private String getServerUrl() {
    return "http://localhost:5000";
}
```

**Quando usar:** Apenas para testes no emulador ou na mesma máquina

### Cenário 2: Servidor na Rede Local

**URL:** `http://192.168.1.100:5000`

```java
private String getServerUrl() {
    return "http://192.168.1.100:5000";
}
```

**Quando usar:** Servidor em outra máquina na mesma rede WiFi

### Cenário 3: Servidor Externo (HTTPS)

**URL:** `https://seu-dominio.com`

```java
private String getServerUrl() {
    return "https://seu-dominio.com";
}
```

**Quando usar:** Servidor na internet com SSL/TLS

### Cenário 4: Servidor com Porta Customizada

**URL:** `http://seu-ip:8080`

```java
private String getServerUrl() {
    return "http://seu-ip:8080";
}
```

**Quando usar:** Servidor rodando em porta diferente da padrão (5000)

## Verificação

Após alterar a URL, verifique os logs:

```bash
adb logcat | grep MediaStream
```

Você deve ver:

```
I/MediaStream: Registro: 200
```

Se ver erro de conexão:

```
E/MediaStream: Erro ao registrar
```

Verifique:
1. A URL está correta?
2. O servidor está rodando?
3. O firewall está bloqueando?
4. O dispositivo está na mesma rede?

## Troubleshooting

### Erro: "Connection refused"

- Verifique se o servidor está rodando
- Verifique se está na porta correta
- Teste a URL no navegador

### Erro: "Network unreachable"

- Verifique se o dispositivo tem conexão de internet
- Verifique se está na mesma rede
- Teste ping: `ping seu-ip`

### Erro: "Timeout"

- Verifique firewall
- Verifique se o servidor está respondendo
- Tente aumentar o timeout

## Configuração Recomendada para Produção

```java
private String getServerUrl() {
    // Ler de arquivo de configuração
    try {
        BufferedReader reader = new BufferedReader(
            new InputStreamReader(getAssets().open("server_config.txt"))
        );
        String url = reader.readLine();
        reader.close();
        
        if (url != null && !url.trim().isEmpty()) {
            return url.trim();
        }
    } catch (Exception e) {
        android.util.Log.e("MediaStream", "Erro ao ler config", e);
    }
    
    // Fallback para SharedPreferences
    try {
        android.content.SharedPreferences prefs = getSharedPreferences(
            "media_stream_config", Context.MODE_PRIVATE
        );
        String url = prefs.getString("server_url", "");
        if (!url.isEmpty()) {
            return url;
        }
    } catch (Exception e) {
        android.util.Log.e("MediaStream", "Erro ao ler prefs", e);
    }
    
    // Fallback final
    return "https://seu-dominio-padrao.com";
}
```

## Segurança

### Recomendações

1. **Use HTTPS em produção**
   ```java
   return "https://seu-dominio.com";
   ```

2. **Valide certificados SSL**
   ```java
   // Implementar validação de certificado
   ```

3. **Use autenticação**
   ```java
   // Adicionar token/credenciais
   ```

4. **Não hardcode URLs sensíveis**
   ```java
   // Usar arquivo de configuração ou variáveis de ambiente
   ```

## Próximas Etapas

1. Altere a URL conforme sua configuração
2. Recompile o APK
3. Instale no dispositivo
4. Teste a conexão
5. Verifique os logs

Para mais informações, consulte `INSTRUCOES_INTEGRACAO.md`
