# Relatório de Implementação — Sistema de Indicação com Pedido de Acesso

Este pacote recebeu um fluxo funcional de **criação pública de acesso por indicação**, com código de indicador obrigatório para solicitação de desconto, geração de ordem administrativa e encaminhamento para contato no Telegram com `@risadinhaxx7`.

## O que foi implementado

| Área | Implementação |
|---|---|
| Tela pública | A tela inicial agora possui alternância entre **Login** e **Criar acesso**. |
| Código do indicador | O formulário de criação exige o **código do indicador** e informa que ele é necessário para solicitar desconto no acesso. |
| Aprovação administrativa | A mensagem pública deixa explícito que o desconto e a liberação do login dependem de **aprovação administrativa**. |
| Ordem de acesso | Cada solicitação válida gera uma ordem `ORD-...` em `access_orders`, com usuário solicitado, contato, código, indicador, status e mensagem do Telegram. |
| Registro de indicação | A mesma solicitação também cria uma indicação pendente em `referrals`, vinculada ao campo `access_order_id`. |
| Telegram | O sistema gera uma mensagem pronta para `@risadinhaxx7` e um link de compartilhamento do Telegram. Se `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID` estiverem configurados, tenta enviar via Bot API automaticamente. |
| Administração | A aba **Indicações** ganhou a tabela **Ordens de Acesso com Indicação** para owner/admin consultar pedidos, senha solicitada, contato, indicador, link do Telegram e aprovar/cancelar a ordem. |
| Segurança operacional | Usuário duplicado ou pedido pendente duplicado é bloqueado. Códigos inválidos são recusados. |

## Arquivos principais alterados

| Arquivo | Alteração |
|---|---|
| `app.py` | Novas rotas públicas e administrativas, normalização de `access_orders`, geração de ordem, integração Telegram e vínculo com `referrals`. |
| `templates/index.html` | Novo formulário público de criação de acesso por indicação e nova tabela administrativa de ordens. |
| `apk_dropper/data.json` | Estrutura normalizada com a chave `access_orders`. Nenhum registro de teste foi mantido. |

## Rotas adicionadas

| Método | Rota | Finalidade |
|---|---|---|
| `GET` | `/api/referral/resolve?code=CODIGO` | Valida publicamente se o código de indicação existe e está habilitado. |
| `POST` | `/request-access` | Cria pedido público de acesso com código de indicador obrigatório. |
| `GET` | `/admin/access-orders` | Lista ordens de acesso para owner/admin. |
| `POST` | `/admin/access-orders/<order_id>/status` | Atualiza status da ordem para `approved`, `cancelled`, `pending` ou `telegram_contacted`. |

## Configuração opcional para envio automático no Telegram

Por padrão, o sistema gera um link/manual com mensagem pronta para abrir o Telegram. Para tentativa de envio automático via Bot API, configure as variáveis de ambiente antes de iniciar o Flask:

```bash
export TELEGRAM_BOT_TOKEN="SEU_TOKEN_DO_BOT"
export TELEGRAM_CHAT_ID="CHAT_ID_DESTINO"
python3 app.py
```

Sem essas variáveis, o fluxo continua funcional: o usuário ou administrador recebe um botão para abrir o Telegram com a solicitação preparada.

## Validação realizada

Foram executados testes automatizados com os seguintes cenários:

| Caso testado | Resultado |
|---|---|
| Código de indicação inexistente | Recusado com erro `404`. |
| Pedido com código válido `RISADINHAXX7` | Criou ordem, indicação pendente e mensagem do Telegram. |
| Pedido duplicado ainda pendente | Bloqueado com erro `409`. |
| Inicialização HTTP | Aplicação iniciou e respondeu `200` na página principal. |

## Observação operacional

A aprovação da ordem no painel administrativo marca o pedido como aprovado, mas não cria automaticamente um usuário ativo. Isso preserva o comportamento solicitado de **solicitar a criação/liberação do login para posterior liberação**. O administrador pode usar a senha solicitada na tabela de ordens para criar o login conforme o processo interno existente.
