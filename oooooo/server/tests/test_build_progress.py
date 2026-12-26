"""Testes do progresso honesto — trava o furo do ticker +2/1.2s chegar no teto em 39s.

Rodar:  python -m unittest discover -s tests -v   (a partir de oooooo/server/)
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from build_progress import (  # noqa: E402
    progress_for_elapsed,
    scale_progress,
    stage_message,
)


class TestProgressForElapsed(unittest.TestCase):
    def test_inicio_e_30(self):
        self.assertEqual(progress_for_elapsed(0), 30)
        self.assertEqual(progress_for_elapsed(-10), 30)

    def test_nunca_bate_95_antes_do_done(self):
        # O furo: +2/1.2s chegava em 95 em ~39s e ficava la por 10 min.
        for elapsed in (39, 120, 300, 600, 3600):
            self.assertLess(progress_for_elapsed(elapsed), 95)

    def test_sobe_devagarinho_apos_1min(self):
        # Em 60s deve estar longe do teto (antes: ja estaria em 95).
        self.assertLess(progress_for_elapsed(60), 60)

    def test_monotonico_e_limitado(self):
        prev = 30
        for elapsed in range(0, 601, 10):
            pct = progress_for_elapsed(elapsed)
            self.assertGreaterEqual(pct, prev)
            self.assertGreaterEqual(pct, 30)
            self.assertLess(pct, 95)
            prev = pct


class TestScaleAndMessage(unittest.TestCase):
    def test_scale_visual_30_88(self):
        self.assertEqual(scale_progress(30, start_pct=30, max_pct=88), 30)
        self.assertLess(scale_progress(94, start_pct=30, max_pct=88), 88)

    def test_scale_padrao_e_identidade(self):
        self.assertEqual(scale_progress(71), 71)

    def test_mensagem_tem_tempo_decorrido_e_nao_inventa_etapa(self):
        msg = stage_message(245)
        self.assertIn("4min 05s", msg)
        self.assertIn("tempo decorrido", msg)
        self.assertNotIn("Assinando", msg)


if __name__ == "__main__":
    unittest.main()
