# Gangstar Remote - Painel de Controle Profissional (v2.1)

Este projeto foi atualizado com correções críticas no sistema de build e hierarquia completa de usuários.

## 🚀 Como Colocar no Ar (Instalação)

1. **Extraia o ZIP** em sua máquina ou servidor.
2. **Instale as dependências**:
   ```bash
   pip install -r requirements.txt
   ```
3. **Certifique-se de ter o Java instalado** (necessário para o Apktool):
   ```bash
   java -version
   ```
4. **Inicie o servidor**:
   ```bash
   python app.py
   ```

## 🛠️ Como Aplicar Modificações e Manter no Ar

Sempre que você fizer uma alteração no código (`app.py`) ou nos templates (`index.html`), siga estes passos para garantir que as mudanças entrem no ar corretamente:

1. **Pare o servidor atual**:
   - Se estiver rodando no terminal, use `CTRL+C`.
   - Se estiver em background (Linux), use: `fuser -k 5000/tcp`.

2. **Limpe o cache do Apktool** (Importante se houver erro de build):
   - O sistema agora faz isso automaticamente em caso de erro, mas você pode forçar apagando a pasta `uploads` e `outputs`.

3. **Reinicie o servidor**:
   ```bash
   python app.py
   ```

## 👑 Hierarquia de Acesso

- **Dono (risadinhaxx7@@):** Acesso total. Gerencia ADMs e vê todos os builds.
- **ADM:** Gerencia apenas sua própria equipe de operadores.
- **Operador:** Realiza builds e vê apenas seu histórico.

## 📁 Estrutura de Pastas

- `app.py`: Cérebro do sistema (Lógica e Rotas).
- `templates/index.html`: Interface Ultra-Premium.
- `apk_dropper/data.json`: Banco de dados de usuários e histórico.
- `dropper_rebuild/`: Template base para os novos APKs.

---
**Acesso Inicial:**
- **User:** risadinhaxx7@@
- **Pass:** risadinhaxx7@@
