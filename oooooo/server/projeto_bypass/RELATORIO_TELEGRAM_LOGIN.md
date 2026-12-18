# Relatório de alteração — abertura automática do Telegram

Foi ajustado o fluxo público de **Criar acesso com desconto** para que, após a criação bem-sucedida do pedido de login, o sistema tente abrir automaticamente o aplicativo Telegram do usuário **diretamente no perfil do administrador** (`risadinhaxx7`) com a mensagem da solicitação já preenchida.

## Arquivos alterados

| Arquivo | Alteração realizada |
|---|---|
| `app.py` | Inclusão do campo `telegram_deep_link` usando o esquema `tg://resolve?domain=risadinhaxx7&text=...`, garantindo que o chat abra diretamente com o usuário correto. |
| `templates/index.html` | Inclusão da função `openTelegramAccessRequest` e ajuste no envio do formulário para reservar uma janela no clique do usuário, reduzindo bloqueios de popup, e redirecioná-la para o Telegram assim que a ordem for criada. |

## Comportamento implementado

Ao submeter o formulário de criação de acesso, o sistema cria o pedido normalmente. Em seguida, abre o Telegram automaticamente com a mensagem padrão contendo os dados da ordem, do usuário solicitado, contato do cliente, código do indicador e status. Caso o aplicativo não abra no dispositivo, a tela exibe um botão de fallback para abrir o Telegram novamente pela versão web/compartilhamento.

## Validação realizada

Foi executada validação de sintaxe do backend com `python3 -m py_compile app.py` e um teste local da rota `/request-access`, confirmando retorno `201`, `success=True`, presença de `telegram_deep_link` iniciado por `tg://msg_url?` e manutenção do link `https://t.me/share/url`.
