# ============================================================
# GANGSTAR REMOTE 3.5 — imagem monólito (C&C + Bypass)
#
# NO NORTHFLANK: dois serviços da MESMA imagem/repo:
#   gangstar-cc       start: python main.py                                  porta 7771
#   gangstar-bypass   start: sh -c "cd projeto_bypass && python app.py"      porta 8088
#
# VOLUME (persistência): monte um volume em /app/db no serviço cc e
# configure DATABASE_URL=sqlite:////app/db/gangstar_local.db; no bypass,
# monte em /app/projeto_bypass/apk_dropper (data.json).
#
# O que NÃO roda dentro desta imagem (sem JDK/Android SDK):
#   - builds gradle dos APKs (v1/visual/studio)  → buildar no PC
#   - .exe do WinBuilder (PyInstaller)           → buildar no PC uma vez
# ============================================================
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    GANGSTAR_HOST=0.0.0.0

WORKDIR /app

# deps primeiro (cache de camada)
COPY oooooo/server/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# código do servidor + painel buildado (web-dist) + fonte do app android
COPY oooooo/server/ ./
COPY oooooo/android-rat/ ./android-rat/

EXPOSE 7771 8088

# supervisor: watchdog em background + loop que religa o main.py (crash ou kill do watchdog)
CMD ["sh", "-c", "python watchdog.py & while true; do python main.py; sleep 3; done"]