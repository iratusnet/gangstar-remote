"""Testes da lease da fila — trava o furo do created_at (45 min) e da stampede.

Rodar:  python -m unittest discover -s tests -v   (a partir de oooooo/server/)
"""
import os
import sys
import unittest
from datetime import datetime, timedelta

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from build_queue import LEASE_SEC, claim_priority, is_claimable, lease_until_from  # noqa: E402

NOW = datetime(2026, 12, 26, 3, 0, 0)


def claimable(**overrides):
    facts = dict(
        status="building",
        progress=30,
        lease_until=NOW + timedelta(seconds=60),  # vivo: heartbeat recente
        created_at=NOW - timedelta(minutes=50),  # nasceu há 50 min (caso do furo)
        now=NOW,
    )
    facts.update(overrides)
    return is_claimable(**facts)


class TestLease(unittest.TestCase):
    def test_queued_sempre_claimavel(self):
        self.assertTrue(claimable(status="queued", lease_until=None))

    def test_build_vivo_com_50min_nao_e_roubado(self):
        # O furo do created_at: >45 min NÃO pode re-agarrar build com lease viva.
        self.assertFalse(claimable())

    def test_lease_vencida_re_agarra(self):
        self.assertTrue(claimable(lease_until=NOW - timedelta(seconds=1)))

    def test_legado_sem_lease_so_apos_45min(self):
        self.assertFalse(claimable(lease_until=None, created_at=NOW - timedelta(minutes=10)))
        self.assertTrue(claimable(lease_until=None, created_at=NOW - timedelta(minutes=46)))

    def test_terminal_nunca_re_agarra(self):
        self.assertFalse(claimable(status="done", progress=100, lease_until=None))
        self.assertFalse(claimable(status="error", progress=0, lease_until=None))
        self.assertFalse(claimable(progress=100, lease_until=None))

    def test_queued_antes_de_reclaim(self):
        # Lanterna Potente (queued novo) não espera linha velha re-enfileirada.
        self.assertLess(claim_priority("queued"), claim_priority("building"))
        self.assertEqual(claim_priority("queued"), 0)
        self.assertEqual(claim_priority("building"), 1)

    def test_lease_until_dura_lease_sec(self):
        self.assertEqual(lease_until_from(NOW), NOW + timedelta(seconds=LEASE_SEC))
        self.assertEqual(LEASE_SEC, 180)


if __name__ == "__main__":
    unittest.main()
