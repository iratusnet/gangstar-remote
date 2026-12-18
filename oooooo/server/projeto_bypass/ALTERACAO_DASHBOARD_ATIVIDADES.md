# Alteração: Atividades de APKs no Dashboard

Foi adicionada ao Dashboard uma nova seção chamada **Atividades do Login**, exibindo os APKs gerados pelo usuário atualmente conectado.

## O que foi alterado

| Arquivo | Alteração |
|---|---|
| `app.py` | Criado o endpoint `/user/activities`, que retorna somente os builds do usuário logado e consolida eventos repetidos do mesmo `build_id`. |
| `app.py` | O histórico de build agora registra `username` e, quando o APK é concluído, também registra `output_file`. |
| `app.py` | A rota `/download/<build_id>` agora também consegue localizar APKs pelo histórico salvo em `apk_dropper/data.json`, permitindo download mesmo após reiniciar o servidor, desde que o arquivo exista na pasta `outputs`. |
| `templates/index.html` | Adicionado o card **Atividades do Login** dentro do Dashboard, com listagem de app, data, status, build ID e botão de baixar quando disponível. |
| `templates/index.html` | Adicionados estilos CSS e funções JavaScript para carregar e atualizar as atividades. |

## Validação realizada

Foram executadas validações de sintaxe do Python e testes internos com o cliente Flask para confirmar que a rota `/user/activities` responde corretamente e que a página principal renderiza com a nova seção.

---

# Alteração adicional: Editor visual do APK e idioma

A área **Configurar Build** recebeu um acabamento visual mais moderno no painel **Editor da Interface do APK**, preservando todos os campos e funcionalidades existentes.

## O que foi adicionado

| Arquivo | Alteração |
|---|---|
| `templates/index.html` | Novo visual premium para o editor do APK, com cabeçalho, destaque de preview ao vivo, cartões de campos, botões de preset mais bem acabados e nota informativa. |
| `templates/index.html` | Novo seletor **Idioma do APK gerado** com opções: Português do Brasil, Inglês, Espanhol, Francês, Hindi e Árabe. |
| `templates/index.html` | Ao trocar o idioma, os textos principais do APK são preenchidos automaticamente no idioma escolhido e continuam editáveis manualmente. |
| `app.py` | O backend agora aceita e valida o campo `language` dentro de `interface_config`, salvando essa informação no snapshot `assets/interface_config.json` do build. |

## Validação realizada

Foram executados testes internos para confirmar que o backend preserva idiomas válidos, rejeita idioma inválido voltando para `pt-BR`, que a página principal renderiza corretamente e que as funcionalidades anteriores do Dashboard continuam funcionando.


---

# Alteração adicional: saudação automática e Configurações do site por usuário

Foi adicionada ao Dashboard uma saudação automática que exibe **Bom dia**, **Boa tarde** ou **Boa noite** conforme o horário local do usuário após o login. A saudação aparece no topo do Dashboard com nome do usuário, horário local e ícone correspondente ao período do dia.

Também foi removido o botão antigo de **Tema** da barra superior e criada uma nova aba **Configurações**, posicionada acima de **Meu Perfil** no menu lateral. Nessa aba, cada usuário pode alterar individualmente a **cor principal do painel**, o **idioma da interface** e ativar/desativar o **modo compacto**. Essas preferências são salvas no backend por usuário através das rotas `/user/site-settings` em `GET` e `POST`, sem afetar o painel dos demais usuários.

Idiomas disponíveis nesta versão: **Português Brasil**, **Inglês**, **Espanhol** e **Francês**. A aplicação da preferência de idioma cobre os principais textos do menu, títulos de abas, saudação e tela de configurações, mantendo compatibilidade com o restante das funcionalidades existentes.

## Validação realizada

Foram executadas validações de sintaxe do backend, testes internos da API `/user/site-settings`, verificação de renderização dos novos elementos no HTML e validação de sintaxe do JavaScript responsável por carregar, salvar e aplicar as preferências individuais do usuário.

---

# Alteração adicional: editor do APK acompanhando a cor do site

A área **Editor da Interface do APK** foi atualizada visualmente para acompanhar automaticamente a cor principal escolhida pelo usuário em **Configurações do Site**. O painel agora usa `var(--main-color)` nos destaques, bordas, brilhos, botões, campos, ícones e estados de foco, mantendo todos os campos, presets, seleção de idioma, preview ao vivo e envio da configuração do APK preservados.

Também foi aplicado um layout mais organizado no editor, com cabeçalho destacado, cartões de campo mais claros, agrupamento visual dos presets e melhor acabamento nos controles, sem remoção de funcionalidades existentes.

## Validação realizada

Foram executadas validações de sintaxe do backend, verificação dos campos e funções do editor do APK, confirmação de que o CSS do editor usa a cor personalizada do site e validação de sintaxe do JavaScript das configurações do painel.


## Correção do idioma aplicado no APK gerado

Foi corrigido o fluxo de idioma da edição do APK. Agora o backend aplica os textos do idioma selecionado no site antes de gravar a configuração no `MainActivity.smali`, então selecionar Inglês, Espanhol, Francês, Hindi, Árabe ou Português passa a refletir no APK final. Também foi ajustado o comportamento dos presets visuais para respeitar o idioma atualmente selecionado. Textos personalizados manualmente pelo usuário continuam preservados.
