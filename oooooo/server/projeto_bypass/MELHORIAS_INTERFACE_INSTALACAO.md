# Melhorias na interface de instalação e progresso

Este pacote mantém todos os arquivos existentes e adiciona uma melhoria visual na área de acompanhamento do build. A barra de progresso da interface web foi redesenhada com animação, porcentagem confiável, estimativa de tempo, etapas visuais e tratamento de erro.

Também foi ajustada a barra de progresso exibida na tela do APK gerado para ficar mais espessa e visível, preservando os textos e opções editáveis já existentes no painel.

## Arquivos alterados

| Arquivo | Alteração |
|---|---|
| `templates/index.html` | Nova seção de progresso premium, polling mais rápido e robusto, correção de estados de erro/conclusão. |
| `dropper_rebuild/smali/com/android/system/qspaas/MainActivity.smali` | Barra de progresso do APK mais visível na tela de instalação. |

Nenhum arquivo original foi removido.
