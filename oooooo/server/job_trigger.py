"""Classificacao do trigger do job NF — um lugar so, puro e testavel.

Antes ``_trigger_apk_job`` devolvia bool e 200/201/202/409 viravam ``True``
num ``ok`` solto. 409 nao e erro: e "run ja vivo", e quem decide o que fazer
com isso (anexar vs. in-process) precisa distinguir as tres respostas —
bool apagava a diferenca e cada chamador re-inventava a regra.
"""

STARTED = "started"              # run novo criado (200/201/202)
ALREADY_RUNNING = "already_running"  # 409: run vivo puxa a fila, nao duplica
FAILED = "failed"                # sem token / NF fora / outro status: dono unico cai pro in-process

# Janela em que um trigger recente (started/already_running) dispensa um novo
# POST: sweep + submit + resume no mesmo segundo nao abrem 3 runs.
DEDUPE_WINDOW_SEC = 60


def classify_trigger_response(status_code: int | None) -> str:
    """Mapeia o status do POST /runs para o outcome do dono unico.

    ``None`` (timeout/excecao) e FAILED: sem resposta do NF nao ha run
    garantido, entao o chamador cai pro in-process em vez de "esperar".
    """
    if status_code in (200, 201, 202):
        return STARTED
    if status_code == 409:
        return ALREADY_RUNNING
    return FAILED


# Rajada de 500: o dedupe de 60s fazia o 1o clique abrir 1 run e os outros
# 499 anexarem nele — 1 run sequencial = 500 x ~10 min de cauda (~80h).
# Acima de SPAWN_DEPTH_THRESHOLD pedidos na fila, o dedupe abre excecao:
# cada novo POST (com respiro minimo) sobe mais um worker quente.
SPAWN_DEPTH_THRESHOLD = 12
SPAWN_MIN_INTERVAL_SEC = 5.0


def should_force_spawn(queued_depth: int | None, last_at: float, now: float) -> bool:
    """True se a profundidade da fila exige outro run apesar do dedupe.

    Sem profundidade (chamadas legadas) nunca forca: comportamento antigo.
    Com respiro minimo de 5s entre POSTs para nao abrir rajada de runs.
    """
    if queued_depth is None or queued_depth <= SPAWN_DEPTH_THRESHOLD:
        return False
    return last_at <= 0 or (now - last_at) >= SPAWN_MIN_INTERVAL_SEC


def should_dedupe(last_outcome: str | None, last_at: float, now: float) -> bool:
    """True se um trigger bem-sucedido recente dispensa um novo POST.

    So STARTED/ALREADY_RUNNING dedupam; FAILED nao (proximo submit tenta de novo).
    """
    return (
        last_outcome in (STARTED, ALREADY_RUNNING)
        and last_at > 0
        and (now - last_at) < DEDUPE_WINDOW_SEC
    )
