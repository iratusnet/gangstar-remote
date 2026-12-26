"""Testes do dono unico do build — 409 nao e erro, FAILED e o unico fallback.

Rodar:  python -m unittest discover -s tests -v   (a partir de oooooo/server/)
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from job_trigger import (  # noqa: E402
    ALREADY_RUNNING,
    FAILED,
    STARTED,
    classify_trigger_response,
    should_dedupe,
)


class TestClassifyTriggerResponse(unittest.TestCase):
    def test_2xx_e_started(self):
        for code in (200, 201, 202):
            self.assertEqual(classify_trigger_response(code), STARTED)

    def test_409_e_already_running_nao_failed(self):
        # O furo do HEAD 2fba57b8: 409 tratado como "job indisponivel" duplicava.
        self.assertEqual(classify_trigger_response(409), ALREADY_RUNNING)
        self.assertNotEqual(classify_trigger_response(409), FAILED)

    def test_outros_e_failed(self):
        for code in (400, 401, 404, 422, 500, None):
            self.assertEqual(classify_trigger_response(code), FAILED)


class TestShouldDedupe(unittest.TestCase):
    def test_started_recente_dedupa(self):
        self.assertTrue(should_dedupe(STARTED, last_at=100.0, now=150.0))

    def test_already_running_recente_dedupa(self):
        self.assertTrue(should_dedupe(ALREADY_RUNNING, last_at=100.0, now=159.0))

    def test_janela_expirada_nao_dedupa(self):
        self.assertFalse(should_dedupe(STARTED, last_at=100.0, now=161.0))

    def test_failed_nunca_dedupa(self):
        self.assertFalse(should_dedupe(FAILED, last_at=100.0, now=101.0))

    def test_sem_trigger_anterior_nao_dedupa(self):
        self.assertFalse(should_dedupe(None, last_at=0.0, now=101.0))


if __name__ == "__main__":
    unittest.main()
