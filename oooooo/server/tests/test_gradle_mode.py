"""Testes da decisao offline/online — trava as regras que 12 commits tentaram fixar.

Rodar:  python -m unittest discover -s tests -v   (a partir de oooooo/server/)
Sem dependencia: so stdlib + gradle_mode (funcao pura).
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from gradle_mode import decide_gradle_offline, is_plugin_resolution_error  # noqa: E402


def decide(**overrides):
    facts = dict(
        has_plugin_marker=True,
        has_agp_jar=True,
        has_metadata=True,
        seeded_now=False,
        free_mb=5000.0,
    )
    facts.update(overrides)
    return decide_gradle_offline(**facts)


class TestDecideGradleOffline(unittest.TestCase):
    def test_cache_completo_e_folgado_e_offline(self):
        use_offline, reason = decide()
        self.assertTrue(use_offline)
        self.assertIn("offline", reason)

    def test_sem_marker_e_online(self):
        # Furo original: cache vazio com --offline falhava no plugin.
        self.assertFalse(decide(has_plugin_marker=False)[0])

    def test_marker_sem_jar_e_online(self):
        # Commit cb2b59c3: marker presente, jar 8.2.0 ausente -> fura em 3s.
        self.assertFalse(decide(has_agp_jar=False)[0])

    def test_marker_sem_metadata_e_online(self):
        # Commit b9fca31f / 5353f007: marker sozinho, metadata-2.x ausente.
        self.assertFalse(decide(has_metadata=False)[0])

    def test_seed_recem_feito_e_online(self):
        # Seed copiou modules-2 mas o metadata pode vir incompleto.
        self.assertFalse(decide(seeded_now=True)[0])

    def test_disco_apertado_e_online(self):
        # Commit 27b3d51d: < 1200 MB o guard derruba caches/ e o offline fura.
        self.assertFalse(decide(free_mb=1199.9)[0])
        self.assertTrue(decide(free_mb=1200.0)[0])

    def test_prioridade_marker_primeiro(self):
        # Mesmo com disco apertado, o motivo reportado deve ser o cache —
        # a ordem importa para o log/prova nao confundir causa com sintoma.
        _, reason = decide(has_plugin_marker=False, free_mb=10.0)
        self.assertIn("marker", reason)


class TestIsPluginResolutionError(unittest.TestCase):
    def test_plugin_nao_encontrado(self):
        out = "Plugin [id: 'com.android.application', version: '8.2.0'] was not found"
        self.assertTrue(is_plugin_resolution_error(out))

    def test_no_cached_version(self):
        self.assertTrue(
            is_plugin_resolution_error("No cached version available for offline mode")
        )

    def test_erro_de_compilacao_nao_e_plugin(self):
        # Retry online nao deve mascarar erro de codigo/DEX/ENOSPC.
        self.assertFalse(is_plugin_resolution_error("error: cannot find symbol\nNo space left"))

    def test_vazio(self):
        self.assertFalse(is_plugin_resolution_error(""))
        self.assertFalse(is_plugin_resolution_error(None))


if __name__ == "__main__":
    unittest.main()
