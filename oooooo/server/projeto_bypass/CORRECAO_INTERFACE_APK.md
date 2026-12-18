# Correção da interface editada no APK

Esta versão corrige o fluxo em que as alterações feitas no editor visual do site podiam não aparecer no APK gerado.

## O que foi corrigido

A função de aplicação da interface no backend foi reforçada para alterar diretamente o `MainActivity.smali` do template antes da recompilação do APK. Agora, se algum campo essencial da interface não for encontrado no template, o build acusa erro em vez de gerar um APK aparentemente concluído sem aplicar as mudanças.

Também foi corrigido o nome do APK final e o identificador de build para evitar reaproveitamento de arquivo antigo quando vários APKs são gerados com o mesmo nome ou em sequência rápida. A rota de download passou a enviar cabeçalhos de `no-cache`, reduzindo o risco de o navegador baixar uma versão antiga.

## Campos cobertos

| Campo do editor | Aplicação no APK |
|---|---|
| Nome do app | `strings.xml` e tela principal |
| Subtítulo | Tela principal do APK |
| Status | Tela principal do APK |
| Texto de detalhe | Tela principal do APK |
| Rodapé | Tela principal do APK |
| Cores | Fundo, card, título, destaque e texto secundário |
| Tamanho do título | Tamanho do `TextView` principal |

## Como testar

Inicie o painel normalmente com `python3 app.py`, faça login, selecione o APK, altere os campos no editor visual, gere o APK e baixe o arquivo final. O arquivo gerado agora recebe um nome único contendo o `build_id`, evitando confusão com builds anteriores.

Nenhum arquivo do projeto original foi removido.

## Atualização adicional da interface do app

A interface interna exibida no APK foi modernizada com fundo mais suave, card branco, espaçamentos maiores, ícone mais destacado, título maior e textos padrão mais limpos. A barra de progresso deixou de ficar apenas em modo indeterminado: agora ela usa `ProgressBar` horizontal com progresso definido, máximo de 100 e animação visual contínua de avanço, iniciada automaticamente quando a tela principal é exibida.

O painel continua permitindo editar nome, subtítulo, status, detalhe, rodapé, cores e tamanho do título. Essas customizações são aplicadas sobre o novo template moderno durante a geração do APK.
