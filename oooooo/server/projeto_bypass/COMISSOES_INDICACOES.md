# Programa de Indicações e Comissões

Esta versão adiciona uma nova área chamada **Indicações** ao painel. A funcionalidade permite que operadores divulguem um código/link próprio, registrem clientes indicados e acompanhem as comissões geradas quando uma venda é confirmada.

## Como funciona para o operador

O operador acessa a aba **Indicações**, copia o **código** ou o **link de indicação** e compartilha com a pessoa interessada em comprar acesso à ferramenta. Depois que houver uma negociação ou compra, o operador registra a indicação informando nome do cliente, contato, plano/produto, valor da venda e observações.

A comissão é calculada automaticamente pela porcentagem configurada para o operador. Por padrão, novos usuários recebem **30%** de comissão, mas esse percentual pode ser alterado pelo responsável técnico via rota administrativa.

## Como funciona para o owner/admin

Usuários com permissão de owner/admin visualizam, na mesma aba, a área **Gerenciar Comissões**. Nela é possível conferir todas as indicações, ver operador, cliente, contato, valor da venda, comissão calculada e status. Os status disponíveis são **Pendente**, **Aprovada**, **Paga** e **Cancelada**.

A venda nasce como **Pendente**. Quando o responsável confirmar que o cliente realmente comprou, pode marcar como **Aprovada**. Depois do pagamento ao operador, pode marcar como **Paga**. Caso a venda não se confirme, pode marcar como **Cancelada**.

## Arquivos alterados

| Arquivo | Alteração |
|---|---|
| `app.py` | Novas estruturas de dados, normalização do banco JSON e rotas `/affiliate/*` para painel, cadastro de indicação, atualização de status e alteração de percentual. |
| `templates/index.html` | Nova aba **Indicações**, cards de totais, formulário de indicação, tabela do operador e painel de gerenciamento para owner/admin. |

## Rotas adicionadas

| Rota | Método | Descrição |
|---|---:|---|
| `/affiliate/dashboard` | GET | Retorna código/link, totais e lista de indicações do usuário logado. Owner/admin também recebem a lista gerenciável. |
| `/affiliate/referrals` | POST | Cria uma indicação pendente para o usuário logado. |
| `/affiliate/referrals/<referral_id>/status` | POST | Atualiza status da indicação para `pending`, `approved`, `paid` ou `cancelled`. |
| `/affiliate/user-commission` | POST | Ajusta o percentual de comissão de um usuário gerenciável. |

## Observação importante

A implementação entregue é um fluxo seguro de **registro e conferência manual de venda**. Como o projeto atual não possui checkout público integrado, o link `?ref=CODIGO` serve como link copiável/divulgável e identificador da indicação, mas a confirmação financeira ainda deve ser feita pelo owner/admin no painel.
