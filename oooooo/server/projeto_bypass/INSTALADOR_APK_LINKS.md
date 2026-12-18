# Instalador APK com Link Limpo, Logo e HTML Personalizado

Esta versão do painel inclui a aba **Instalador APK**, criada para enviar arquivos `.apk`, gerar um link público e exibir uma página de download/instalação personalizável. O fluxo foi atualizado para gerar um **slug aleatório limpo** e exibir no campo de cópia um caminho no formato `/i/<codigo>`, sem incluir IP local na URL copiada.

> O link inicia o fluxo normal de download/instalação no Android. A confirmação final continua dependendo do sistema operacional e das permissões do aparelho.

| Recurso | Como funciona |
|---|---|
| Link aleatório | Cada APK recebe um código público aleatório, sem nome do arquivo, usuário ou IP. |
| Link sem IP para copiar | O campo **Link limpo para copiar** mostra `/i/<codigo>`, evitando copiar `localhost`, IP privado ou IP do servidor. |
| Botão abrir | O botão **Abrir link de instalação** usa o caminho limpo no próprio domínio onde o painel estiver hospedado. |
| Logo personalizada | O upload **Logo da página de download** substitui a logo/ícone padrão na página pública. |
| HTML personalizado | O textarea **HTML personalizado da página de download** permite trocar completamente o HTML da página pública daquele link. |
| Compatibilidade | Links antigos continuam funcionando, pois o sistema usa o token antigo como slug quando o registro ainda não possui `slug`. |

## Como gerar um link APK

No painel, acesse **Instalador APK** e preencha o **nome do aplicativo**. Em seguida, envie o arquivo `.apk` desejado. Opcionalmente, envie uma logo nos formatos `PNG`, `JPG`, `JPEG`, `WEBP` ou `GIF`, escolha uma cor principal, informe título, descrição e texto do botão.

Ao clicar em **Enviar APK e gerar link**, o sistema salvará o APK, criará o registro persistente e retornará um link limpo semelhante a:

```text
/i/a1b2c3d4e5f6a7b8
```

Se o site estiver publicado em um domínio, o cliente deverá acessar esse caminho usando o domínio do site, por exemplo:

```text
https://seudominio.com/i/a1b2c3d4e5f6a7b8
```

## Personalização do HTML da página pública

O campo de HTML personalizado aceita uma página completa ou um bloco HTML. Para que o download funcione corretamente, inclua um link ou redirecionamento apontando para o placeholder `{{download_url}}`. O sistema substitui os placeholders abaixo quando a página pública é renderizada.

| Placeholder | Valor inserido |
|---|---|
| `{{app_name}}` | Nome do aplicativo cadastrado no formulário. |
| `{{title}}` | Título da página de download. |
| `{{description}}` | Descrição pública da página. |
| `{{button_text}}` | Texto do botão de instalação/download. |
| `{{download_url}}` | Caminho direto para baixar o APK. |
| `{{logo_url}}` | Caminho público da logo enviada, quando houver. |
| `{{logo_html}}` | Tag `<img>` da logo enviada ou bloco visual padrão quando não houver logo. |
| `{{accent_color}}` | Cor principal selecionada no formulário. |

### Exemplo de HTML personalizado

```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{title}}</title>
  <meta http-equiv="refresh" content="2;url={{download_url}}">
  <style>
    body { margin:0; min-height:100vh; display:grid; place-items:center; font-family:Arial,sans-serif; background:#080f23; color:#fff; }
    .card { width:min(92vw,460px); padding:28px; border-radius:22px; background:#111a35; text-align:center; }
    .btn { display:inline-block; margin-top:16px; padding:14px 20px; border-radius:12px; background:{{accent_color}}; color:#00111a; font-weight:800; text-decoration:none; }
    .logo-img { width:90px; height:90px; border-radius:24px; object-fit:cover; }
  </style>
</head>
<body>
  <main class="card">
    {{logo_html}}
    <h1>{{app_name}}</h1>
    <p>{{description}}</p>
    <a class="btn" href="{{download_url}}">{{button_text}}</a>
  </main>
</body>
</html>
```

## Permissões

| Perfil | Permissão |
|---|---|
| Operador | Cria links próprios, visualiza os próprios links e pode desativá-los. |
| Admin | Visualiza e gerencia os próprios links e os links dos operadores da sua equipe. |
| Owner | Visualiza e gerencia todos os links do sistema. |

## Rotas principais

| Rota | Método | Finalidade |
|---|---:|---|
| `/apk-links` | GET | Lista os links visíveis para o usuário logado. |
| `/apk-links` | POST | Recebe APK, logo opcional, campos visuais e cria o link público. |
| `/apk-links/<slug>` | DELETE | Desativa um link de instalação. |
| `/i/<slug>` | GET | Página pública personalizada do APK. |
| `/i/<slug>/logo` | GET | Logo pública do APK, quando configurada. |
| `/i/<slug>/download` | GET | Download público do APK. |

## Arquivos alterados

| Arquivo | Alteração principal |
|---|---|
| `app.py` | Adição de slug limpo, pasta de logos, campos de landing page, rota de logo e renderização de HTML customizado. |
| `templates/index.html` | Novos campos na aba Instalador APK e atualização da listagem para copiar o caminho limpo sem IP. |

## Validações realizadas

Foram executadas validações de sintaxe no backend Flask, checagem JavaScript com Node.js, teste automatizado do fluxo padrão e teste automatizado com HTML/logo personalizados. Os testes confirmaram criação de link, página pública, exibição da logo, download do APK e desativação do link.
