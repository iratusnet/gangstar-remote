# Relatório de Otimização e Troca de Senha

Este pacote contém a versão ajustada do projeto, com foco em **redução de travamentos no site**, preservação das funcionalidades existentes e inclusão de uma nova área visual em **Meu Perfil** para o usuário trocar a própria senha.

## Principais melhorias aplicadas

| Área | Alteração realizada | Benefício esperado |
|---|---|---|
| Animação de partículas | Substituído o loop contínuo em `requestAnimationFrame` por animação CSS com menos partículas | Reduz uso de CPU/GPU e deixa a página mais leve |
| Efeito de mouse nos cards | O cálculo deixou de percorrer todos os cards a cada movimento do mouse e passou a afetar apenas o card sob o cursor | Diminui travamentos em máquinas mais fracas |
| Verificação de sessão | Removida verificação duplicada/agressiva de 5 segundos e mantido monitoramento mais leve | Menos requisições ao servidor e menor carga no navegador |
| Script inicial | Corrigido carregamento do Tailwind, removendo código inline redundante dentro de um `script src` | Estrutura HTML mais limpa e previsível |
| Perfil do usuário | Adicionado cartão **Segurança da Conta** com campos de senha atual, nova senha e confirmação | Usuário consegue alterar a própria senha pelo perfil |
| Backend | Criada rota `/user/change-password` com validação da sessão, senha atual, confirmação e tamanho mínimo | Troca de senha funcional e validada no servidor |

## Como usar a nova função

Após fazer login, abra a aba **Meu Perfil**. Na parte inferior do cartão do perfil existe a seção **Segurança da Conta**. O usuário deve informar a senha atual, digitar a nova senha e confirmar. Se tudo estiver correto, a senha será atualizada imediatamente.

## Validações realizadas

Foram executadas validações locais de sintaxe em `app.py` e no JavaScript inline do template. Também foi feito teste automatizado da rota `/user/change-password` cobrindo senha atual incorreta, confirmação divergente e alteração bem-sucedida. A página inicial também foi acessada localmente e retornou HTTP 200.

## Arquivos principais modificados

| Arquivo | Motivo |
|---|---|
| `app.py` | Inclusão da rota de troca de senha do próprio usuário |
| `templates/index.html` | Otimizações de frontend, nova seção visual no perfil e funções JavaScript da troca de senha |

Nenhuma funcionalidade existente foi removida intencionalmente. As alterações foram feitas para preservar o comportamento atual e reduzir carga visual/requisições repetidas.
