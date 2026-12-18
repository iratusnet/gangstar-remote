# Interface Play Store — Documentação das Alterações

## O que foi adicionado

### 1. Novo método `J_play()` no smali (MainActivity.smali)

Um novo método foi adicionado ao `MainActivity.smali` que constrói uma interface visual idêntica à tela da Play Store quando está baixando um segundo APK. A interface inclui:

- **Cabeçalho "Google Play"** com cor verde oficial (#01875F)
- **Linha divisória** entre seções
- **Linha de informações do app**: ícone do app (dinâmico), nome do app e "Google LLC" como publisher
- **Seção de download**: label "Baixando...", barra de progresso verde animada e texto de detalhe
- **Rodapé**: "✓ Google Play Protect verificado"
- Todos os campos dinâmicos (`b`, `c`, `f`, `g`, `d`, `e`) são preenchidos corretamente para compatibilidade com os demais métodos do APK

### 2. Lógica de seleção no `onCreate`

O método `onCreate` foi modificado para ler o arquivo `assets/interface_style.txt` e escolher qual interface exibir:

- Se o arquivo contiver `"playstore"` → chama `J_play()` (interface Play Store)
- Se contiver `"default"` ou qualquer outro valor → chama `J()` (interface original)
- Se o arquivo não existir ou houver erro → fallback para `J()` (interface original)

### 3. Arquivo de flag `assets/interface_style.txt`

Arquivo de texto simples nos assets do dropper que controla qual interface é exibida. Valor padrão: `"default"`.

### 4. Backend (`app.py`)

- `APK_INTERFACE_DEFAULTS`: adicionado campo `"interface_style": "default"`
- `normalize_interface_config()`: valida e normaliza o campo `interface_style` (aceita apenas `"default"` ou `"playstore"`)
- `apply_interface_config()`: grava o arquivo `assets/interface_style.txt` com o valor escolhido pelo usuário

### 5. Frontend (`templates/index.html`)

#### Seletor de Interface (novo componente)
Adicionado acima do editor de campos, com dois cards clicáveis:
- **Interface Padrão**: preview miniatura do layout original com card centralizado
- **Interface Play Store**: preview miniatura da tela Play Store com cabeçalho verde, linha de app e barra de download

#### Preview ao vivo no telefone
O preview do telefone agora alterna entre dois modos:
- Modo padrão (`apkPhoneScreen`): exibe o card original com todas as customizações de cor/texto
- Modo Play Store (`apkPhoneScreenPlaystore`): exibe a tela Play Store com nome do app, ícone, barra de progresso animada e rodapé

#### JavaScript
- `getApkInterfaceStyle()`: lê qual radio button está selecionado
- `getApkInterfaceConfig()`: agora inclui o campo `interface_style`
- `updateApkInterfacePreview()`: alterna entre os dois previews conforme o estilo selecionado
- Event listeners nos radio buttons para atualizar o preview ao vivo e destacar o card selecionado

## Compatibilidade

- **Funcionalidade original 100% preservada**: o método `J()` original não foi modificado
- **Fallback seguro**: se o arquivo de flag não existir, o APK usa a interface original
- **Todos os campos dinâmicos mantidos**: `b`, `c`, `f`, `g`, `d`, `e` são inicializados em ambos os métodos
- **O método `N()` é chamado em ambos os casos**: a animação da barra de progresso funciona normalmente em ambas as interfaces
