"""Testes da etapa real do Gradle — trava o parser usado no streaming.

Rodar:  python -m unittest discover -s tests -v   (a partir de oooooo/server/)
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from gradle_stage import (  # noqa: E402
    is_build_failed,
    is_build_successful,
    is_retryable_daemon_error,
    parse_gradle_task,
    stage_floor,
    stage_from_line,
)


class TestParseGradleTask(unittest.TestCase):
    def test_task_real(self):
        self.assertEqual(parse_gradle_task("> Task :app:compileReleaseKotlin"), ":app:compileReleaseKotlin")
        self.assertEqual(parse_gradle_task("  > Task :app:dexRelease UP-TO-DATE"), ":app:dexRelease")

    def test_linha_sem_task(self):
        self.assertIsNone(parse_gradle_task("Daemon will be stopped at the end of the build"))
        self.assertIsNone(parse_gradle_task(""))
        self.assertIsNone(parse_gradle_task(None))

    def test_pisos_crescentes_por_fase(self):
        self.assertLess(stage_floor(":app:preBuild"), stage_floor(":app:processReleaseResources"))
        self.assertLess(stage_floor(":app:processReleaseResources"), stage_floor(":app:dexRelease"))
        self.assertLess(stage_floor(":app:dexRelease"), stage_floor(":app:packageRelease"))
        self.assertLess(stage_floor(":app:packageRelease"), stage_floor(":app:signRelease"))

    def test_piso_nunca_95(self):
        for task in (":app:signRelease", ":app:assembleRelease", ":app:dexRelease", ":x:qualquer"):
            self.assertLess(stage_floor(task), 95)
            self.assertGreaterEqual(stage_floor(task), 30)

    def test_task_desconhecida_e_30(self):
        self.assertEqual(stage_floor(":app:algumaTaskNova"), 30)

    def test_stage_from_line(self):
        self.assertEqual(stage_from_line("> Task :app:signRelease"), (":app:signRelease", 88))
        self.assertIsNone(stage_from_line("BUILD SUCCESSFUL in 2m 31s"))

    def test_retry_daemon_connection_exception(self):
        # 82772CB0: "Could not receive a message from the daemon" nao tinha
        # "daemon disappeared" e morria numa tentativa so. Agora retry.
        self.assertTrue(is_retryable_daemon_error(
            "org.gradle.launcher.daemon.client.DaemonConnectionException: "
            "Could not receive a message from the daemon."))
        self.assertTrue(is_retryable_daemon_error("daemon disappeared"))
        self.assertTrue(is_retryable_daemon_error("java.lang.OutOfMemoryError"))
        self.assertTrue(is_retryable_daemon_error("java.io.IOException: No space left on device"))
        self.assertFalse(is_retryable_daemon_error("Plugin [id: 'com.android.application'] was not found"))
        self.assertFalse(is_retryable_daemon_error(""))
        self.assertFalse(is_retryable_daemon_error(None))

    def test_build_successful_failed(self):
        self.assertTrue(is_build_successful("BUILD SUCCESSFUL in 2m 31s"))
        self.assertFalse(is_build_successful("> Task :app:assembleRelease"))
        self.assertTrue(is_build_failed("BUILD FAILED in 3s"))
        self.assertFalse(is_build_failed(""))


if __name__ == "__main__":
    unittest.main()
