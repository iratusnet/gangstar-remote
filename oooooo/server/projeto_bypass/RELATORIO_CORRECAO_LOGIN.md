# Correção do problema de login intermitente

## Resumo

Foi corrigido o problema em que, após o servidor ficar ativo por algum tempo, usuários passavam a receber a mensagem **"Incorreto"** no login mesmo informando credenciais corretas.

## Causa raiz identificada

O sistema usa o arquivo `apk_dropper/data.json` como banco local de usuários, histórico e sessões. Esse arquivo era lido e gravado por várias rotas e também por threads de processamento sem uma proteção global de concorrência. Além disso, a gravação era feita diretamente sobre o arquivo final.

Quando duas requisições ou uma thread de background gravavam ao mesmo tempo, havia risco de o JSON ficar parcialmente escrito, inválido ou sobrescrito por uma versão antiga. A função `load_data()` anterior capturava qualquer erro de leitura e retornava uma estrutura vazia de usuários. Com isso, o endpoint `/login` não encontrava mais o usuário e respondia **"Incorreto"**, embora o login e a senha estivessem certos.

## Correções aplicadas

A correção foi feita no arquivo `app.py`, sem alterar a lógica de build do aplicativo. Foram aplicadas as seguintes mudanças:

| Área | Correção aplicada |
|---|---|
| Persistência do `data.json` | Adicionada trava global reentrante com `threading.RLock()` para proteger leitura e gravação. |
| Escrita do banco | Substituída a gravação direta por escrita atômica com arquivo temporário, `fsync()` e `os.replace()`. |
| Recuperação de falhas | Criado backup automático em `apk_dropper/data.json.bak` contendo o último JSON íntegro. |
| Leitura com erro | Se `data.json` estiver corrompido, o sistema tenta restaurar automaticamente a partir de `data.json.bak`. |
| Sessões ativas | Operações de registrar, remover, limpar e checar sessões agora rodam protegidas pela mesma trava. |
| Heartbeat | A atualização de `last_seen` deixou de gravar no disco em toda requisição e passou a gravar no mínimo a cada 30 segundos. |

## Validação realizada

Foram executados testes locais para confirmar que:

1. O `app.py` compila sem erro de sintaxe.
2. O `apk_dropper/data.json` permanece como JSON válido.
3. O login funciona com credenciais corretas.
4. Quando o `data.json` é propositalmente corrompido, o sistema recupera os usuários a partir do backup e o login volta a funcionar.

## Como usar

Substitua sua pasta atual pela versão corrigida ou, se preferir, copie apenas o arquivo `app.py` corrigido para seu projeto atual. Depois reinicie o servidor normalmente:

```bash
python3 app.py
```

Se estiver no Windows, use o mesmo procedimento que já utiliza com `start.bat`.

## Observação operacional

Para reduzir ainda mais problemas em produção, recomenda-se não deixar múltiplas instâncias do servidor apontando para o mesmo `apk_dropper/data.json`. Esta correção protege concorrência dentro do mesmo processo do Flask, mas dois processos separados gravando no mesmo JSON ainda não são o cenário ideal. Para produção com muitos usuários simultâneos, o ideal seria migrar esse armazenamento para SQLite ou outro banco transacional.
