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
# Toolchain Android na imagem (JDK 17 + SDK 34 + Gradle pré-aquecido):
#   o "APK Rápido" (build v1/visual/studio via gradlew) passa a rodar DENTRO
#   do contêiner — antes era python:3.12-slim puro, sem java/SDK, e todo
#   build morria em ~3s com "Erro na compilação".
#   O pre-warm roda assembleRelease uma vez no build da imagem para gravar
#   a distribuição do Gradle + dependências (AGP, AndroidX, OkHttp...) no
#   cache da camada; os builds reais não dependem de rede para baixar nada.
# ============================================================
# python:3.12-slim "cru" virou trixie (sem openjdk-17 no apt) — bookworm pinado
# tem JDK 17 exato que AGP 8.2 / Gradle 8.2 querem (e o que o local.properties do repo já cita).
FROM python:3.12-slim-bookworm

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    GANGSTAR_HOST=0.0.0.0

WORKDIR /app

# ── Toolchain Android: JDK 17 (AGP 8.2 exige) + unzip/curl p/ sdkmanager ────
# build-essential (gcc) + python3-dev: C-extensions do pip (evdev, vindo do
# pynput) precisam compilar a wheel — sem gcc o pip install morria ~40s no
# "Failed building wheel for evdev" (6 builds seguidos apos o 710cce4)
RUN apt-get update \
    && apt-get install -y --no-install-recommends openjdk-17-jdk-headless unzip curl build-essential python3-dev \
    && rm -rf /var/lib/apt/lists/*

ENV JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 \
    ANDROID_HOME=/opt/android-sdk \
    ANDROID_SDK_ROOT=/opt/android-sdk \
    PATH=/opt/android-sdk/cmdline-tools/latest/bin:/opt/android-sdk/platform-tools:$PATH

# ── Android SDK: cmdline-tools + platform-tools + platform 34 + build-tools ─
RUN mkdir -p "$ANDROID_HOME/cmdline-tools" \
    && curl -sSL https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip -o /tmp/cmdtools.zip \
    && unzip -q /tmp/cmdtools.zip -d "$ANDROID_HOME/cmdline-tools" \
    && mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest" \
    && rm /tmp/cmdtools.zip \
    && yes | sdkmanager --licenses > /dev/null 2>&1 \
    && sdkmanager "platform-tools" "platforms;android-34" "build-tools;34.0.0" > /dev/null \
    && rm -rf "$ANDROID_HOME/.downloadIntermediates" "$ANDROID_HOME/.temp"

# deps primeiro (cache de camada)
COPY oooooo/server/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# código do servidor + painel buildado (web-dist) + fonte do app android
COPY oooooo/server/ ./
COPY oooooo/android-rat/ ./android-rat/
# token NF na raiz do repo — sem ele o _trigger_apk_job caia pro in-process
# (o fallback sobe os parents do main.py e achava /_nf_token.txt, que não existe)
COPY _nf_token.txt ./_nf_token.txt

# ── Pre-warm do Gradle: distribuição + AGP + AndroidX no cache da imagem ────
# local.properties do repo aponta para Windows morto; ANDROID_HOME/JAVA_HOME
# via ENV cobrem o gradle. O APK do pre-warm é descartado (o que fica é o cache).
RUN rm -f android-rat/local.properties \
    && sed -i '/^org\.gradle\.java\.home/d' android-rat/gradle.properties \
    && chmod +x android-rat/gradlew \
    && cd android-rat \
    && ./gradlew assembleRelease \
        -PhydraSkipParanoid=true \
        --no-daemon --no-build-cache --no-configuration-cache \
        -Dorg.gradle.jvmargs=-Xmx1536m \
        --stacktrace \
    && rm -rf app/build .gradle build \
    && echo "GRADLE PRE-WARM OK"

EXPOSE 7771 8088

# supervisor: watchdog em background + loop que religa o main.py (crash ou kill do watchdog)
CMD ["sh", "-c", "python watchdog.py & while true; do python main.py; sleep 3; done"]