"""Invariantes entre os modulos puros — o que um senior trava antes de deploy.

Cada regra nasceu de um commit diferente (cache, lease, trigger, progresso,
etapa). Estes testes garantem que os numeros nao voltam a se contradizer
num commit futuro sem teste.
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from build_progress import CEILING_PCT, START_PCT, progress_for_elapsed  # noqa: E402
from build_queue import LEASE_SEC  # noqa: E402
from gradle_stage import stage_floor  # noqa: E402
from job_trigger import DEDUPE_WINDOW_SEC, FAILED, classify_trigger_response  # noqa: E402


class TestCrossModuleInvariants(unittest.TestCase):
    def test_teto_de_progresso_menor_que_done(self):
        # done=100 so com APK real; nenhum ticker/etapa pode chegar la antes.
        self.assertLess(CEILING_PCT, 100)
        self.assertLess(progress_for_elapsed(3600), 100)
        self.assertLess(stage_floor(":app:signRelease"), 100)

    def test_piso_de_etapa_abaixo_do_teto_da_curva(self):
        # Se uma etapa passasse de 95, a barra voltaria pra tras ao trocar
        # do piso para a curva de tempo decorrido.
        for task in (":app:preBuild", ":app:dexRelease", ":app:signRelease", ":app:assembleRelease"):
            self.assertLessEqual(stage_floor(task), CEILING_PCT - 1)

    def test_lease_maior_que_dedupe_e_report(self):
        # Heartbeat ~4s renova; dedupe 60s nao pode vencer a lease de 180s
        # ou o sweep re-POSTaria run ainda valido.
        self.assertGreater(LEASE_SEC, DEDUPE_WINDOW_SEC)
        self.assertGreater(LEASE_SEC, 4 * 10)

    def test_409_nunca_e_failed(self):
        # Regra central do dono unico: 409 anexa, so failed cai pro in-process.
        self.assertNotEqual(classify_trigger_response(409), FAILED)
        self.assertEqual(classify_trigger_response(None), FAILED)

    def test_curva_comeca_no_piso(self):
        self.assertEqual(progress_for_elapsed(0), START_PCT)


if __name__ == "__main__":
    unittest.main()
