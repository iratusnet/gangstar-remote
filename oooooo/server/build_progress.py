"""Progresso honesto do build — um lugar so, puro e testavel.

Antes: ``pct += 2`` a cada 1.2s em main.py e apk_job.py. A barra chegava
nos 95% em ~39s e ficava la "Finalizando..." por ate 10 min, o que fazia
probe/e2e reportarem "preso em 88%/30%" sem dizer se o Gradle estava vivo,
morto ou so lento. % por relogio puro mente etapa.

Agora o % e funcao do TEMPO DECORRIDO (o Gradle roda com output capturado,
sem progresso por tarefa), com curva assintotica: sobe rapido no inicio,
desacelera e nunca atinge 95 antes do done de verdade (done=100 so quando
o APK existe). A mensagem carrega os segundos decorridos para o painel
distinguir "trabalhando ha 4 min" de "travado".

Curva: pct = 95 - 65 * exp(-elapsed / 180)
  elapsed 0s    -> 30%
  elapsed 60s   -> ~49%
  elapsed 180s  -> ~71%
  elapsed 600s  -> ~93%  (timeout do Gradle: ainda < 95)
"""

import math

START_PCT = 30
CEILING_PCT = 95  # teto assintotico: done real e 100, nunca o ticker
_TAU_SEC = 180.0


def progress_for_elapsed(elapsed_sec: float) -> int:
    """% inteiro para o tempo decorrido. Monotonico, 30 <= pct < 95."""
    if elapsed_sec <= 0:
        return START_PCT
    pct = CEILING_PCT - (CEILING_PCT - START_PCT) * math.exp(-elapsed_sec / _TAU_SEC)
    return max(START_PCT, min(CEILING_PCT - 1, int(pct)))


def scale_progress(pct: int, start_pct: int = START_PCT, max_pct: int = CEILING_PCT) -> int:
    """Reescala a curva 30..95 para [start_pct, max_pct] (build visual usa 30..88)."""
    if max_pct == CEILING_PCT and start_pct == START_PCT:
        return pct
    span = CEILING_PCT - START_PCT
    if span <= 0:
        return pct
    scaled = start_pct + (pct - START_PCT) * (max_pct - start_pct) / span
    return max(start_pct, min(max_pct - 1 if max_pct < CEILING_PCT else max_pct, int(scaled)))


def stage_message(elapsed_sec: float) -> str:
    """Mensagem honesta: tempo decorrido, nao etapa inventada do Gradle."""
    mins, secs = divmod(int(max(0, elapsed_sec)), 60)
    tempo = f"{mins}min {secs:02d}s" if mins else f"{secs}s"
    return f"Gradle rodando ha {tempo} (sem progresso por tarefa — % e tempo decorrido, nao etapa)"
