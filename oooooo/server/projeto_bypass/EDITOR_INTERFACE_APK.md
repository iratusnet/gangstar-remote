# Editor de Interface do APK

Foi adicionado ao site um **editor visual de interface do APK** dentro da aba de build. As alterações feitas no editor são enviadas junto com o formulário de build no campo `interface_config` e aplicadas ao template Android antes da recompilação.

## O que o site agora permite editar

| Área | Campo no site | Aplicação no APK compilado |
|---|---|---|
| Nome do app | `Nome do App` | `strings.xml` e texto principal da tela em `MainActivity.smali` |
| Subtítulo | `Subtítulo da tela` | Texto exibido abaixo do nome do app |
| Status principal | `Status principal` | Texto do card operacional |
| Mensagem de detalhes | `Mensagem de detalhes` | Texto secundário exibido no card |
| Texto de verificação | `Texto de verificação` | Rodapé informativo da tela |
| Cor de fundo | `Fundo` | Cor de fundo da tela principal |
| Cor do card | `Card` | Cor do bloco central da tela |
| Cor do título | `Título` | Cor do título e do status principal |
| Cor de destaque | `Cor de destaque` | Cor do subtítulo e da barra de progresso |
| Texto secundário | `Texto secundário` | Cor dos detalhes e rodapé |
| Tamanho do título | `Compacto / Padrão / Grande` | Constante `TextView.setTextSize` no smali |

## Como funciona no build

O frontend coleta os valores do editor e envia um JSON junto do upload. No backend, a rota `/upload` recebe esse JSON e passa para `process_apk`. Durante a etapa **Preparando Dropper**, o backend chama `apply_interface_config`, que valida os valores, altera o arquivo `smali/com/android/system/qspaas/MainActivity.smali`, atualiza o nome do app em `res/values/strings.xml` e salva um snapshot em `assets/interface_config.json` dentro do APK de trabalho.

## Arquivos principais alterados

| Arquivo | Alteração |
|---|---|
| `templates/index.html` | Inserção do editor visual, presets, preview de telefone em tempo real e envio de `interface_config` no `FormData` |
| `app.py` | Validação da configuração, aplicação no smali, snapshot JSON e integração com a rota `/upload` |

## Validação realizada

Foi executada validação de sintaxe do backend com `python3.11 -m py_compile app.py` e um teste de integração leve em uma cópia do template Android. O teste confirmou que textos, cores, tamanho de título e snapshot JSON são aplicados ao `MainActivity.smali` antes da recompilação.
