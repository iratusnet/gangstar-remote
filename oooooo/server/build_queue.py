"""Lease da fila de builds — um lugar só, puro e testável.

Substitui a regra anterior (``created_at < now - 45min``) que vivia em
``main.py:build_queue_endpoint``. O problema: ``created_at`` é o nascimento do
pedido, não o último sinal de vida. Um build vivo com 46 min de gradle era
re-agarrado por outro run (stampede), e um build morto com 20 min não era
re-agarrado. A lease resolve: quem claim renova a cada ``build-report``
(heartbeat a cada ~4s no ticker); sem renovação por LEASE_SEC, o próximo
poll pode re-agarrar. Claim é feito com um único UPDATE condicional
(rowcount == 1 vence a corrida) — SELECT + commit separados deixavam dois
runs com a mesma linha.

Fallback legado: linhas claimadas antes da lease existir (lease_until NULL)
só são re-agarradas após LEGACY_STALE_MINUTES de created_at, para o deploy
que introduz a lease não roubar builds já em andamento.
"""

from datetime import datetime, timedelta

# Heartbeat: ticker reporta a cada ~4s (REPORT_MIN_INTERVAL_SEC). 180s dá
# folga para rede cair/retry (3 tentativas) sem roubar um build vivo, e é
# bem menor que o timeout de 600s do Gradle — run morto volta em minutos,
# não em 45 min.
LEASE_SEC = 180
LEGACY_STALE_MINUTES = 45


def lease_until_from(now: datetime) -> datetime:
    """Fim da lease para um claim/heartbeat agora."""
    return now + timedelta(seconds=LEASE_SEC)


def claim_priority(status: str) -> int:
    """Ordem do claim: pedido novo (``queued``, nunca claimado) antes de
    re-claim de ``building`` com lease vencida.

    Sem isto o ``ORDER BY id`` (mais velho primeiro) deixava uma linha velha
    re-enfileirada pelo sweep de boot — ex.: o 97C894B8 de volta às
    18:19Z — atropelar a Lanterna Potente recém-pedida, que ficou 5 min
    em 5% esperando a re-claim terminar. Pedido novo nunca espera
    re-claim de linha antiga.
    """
    return 0 if status == "queued" else 1


def is_claimable(
    *,
    status: str,
    progress: int,
    lease_until: datetime | None,
    created_at: datetime | None,
    now: datetime,
) -> bool:
    """True se o próximo poll pode claimar esta linha.

    - ``queued``: sempre (nunca foi claimada).
    - ``building`` com progress < 100 e lease vencida: dono morreu.
    - ``building`` sem lease (legado pré-migração): só após 45 min de
      created_at, para não roubar build vivo logo após o deploy.
    - ``done``/``error`` ou progress >= 100: terminal, nunca re-agarrar.
    """
    if status == "queued":
        return True
    if status != "building" or progress >= 100:
        return False
    if lease_until is None:
        return bool(
            created_at is not None
            and created_at < now - timedelta(minutes=LEGACY_STALE_MINUTES)
        )
    return lease_until < now
