"""Decisao offline/online do Gradle — um lugar so, puro e testavel.

Historico: esta logica vivia espalhada em 4 if/elif dentro de
APKBuilder._compile_apk (marker do plugin, jar do AGP, seed recem-feito,
limiar de disco 600/800/1200 MB). Cada commit corrigia o buraco deixado pelo
anterior ("marker sem metadata furava o --offline em 3s") porque nao havia
um teste travando a regra. Aqui a regra e uma funcao pura: fatos entram,
decisao + motivo saem. O chamador so coleta os fatos do filesystem/disco.

Regra (na ordem):
  1. cache sem marker do plugin  -> online (nada resolvido ainda)
  2. marker sem jar do AGP 8.2.0 -> online (cache incompleto)
  3. marker sem metadata-2.x     -> online (seed copiou so files-2.1)
  4. seed recem-feito            -> online (1 build online completa o cache)
  5. disco livre < 1200 MB       -> online (disk guard pode derrubar caches/
                                    no meio; baixar o AGP ~30 MB e mais barato
                                    que furar no plugin)
  6. senao                       -> offline (cache completo e folgado)
"""

# Limiar unico, nomeado. Antes: 600 / 800 / 1200 MB espalhados em
# _ensure_disk_space e _compile_apk sem relacao entre si.
OFFLINE_MIN_FREE_MB = 1200

# Assinaturas de "plugin nao resolveu" no output do Gradle. Comparacao em
# minusculas: o texto do Gradle varia ("was not found", "could not resolve
# plugin artifact", "No cached version available for offline mode").
_PLUGIN_RESOLUTION_SIGNATURES = (
    "no cached version available for offline mode",
    "was not found",
    "could not resolve plugin artifact",
    "plugin [id:",
)


def is_plugin_resolution_error(output: str) -> bool:
    """True se o erro do Gradle e resolucao de plugin (AGP), nao compilacao.

    Usado pelo retry: so nesse caso vale refazer sem --offline. Erro de
    codigo/dex/ENOSPC tem outro retry (heap) e nao deve virar online.
    """
    if not output:
        return False
    text = output.lower()
    return any(sig in text for sig in _PLUGIN_RESOLUTION_SIGNATURES)


def decide_gradle_offline(
    *,
    has_plugin_marker: bool,
    has_agp_jar: bool,
    has_metadata: bool,
    seeded_now: bool,
    free_mb: float,
) -> tuple[bool, str]:
    """Retorna (use_offline, motivo). Motivo e logavel: o painel/prova
    seguinte precisa saber POR QUE foi online/offline, nao adivinhar."""
    if not has_plugin_marker:
        return False, "Cache vazio (sem marker do plugin) — build online"
    if not has_agp_jar:
        return False, "Marker sem jar do AGP 8.2.0 — build online"
    if not has_metadata:
        return False, "Marker sem metadata-2.x — build online"
    if seeded_now:
        return False, "Seed recém-feito — build online (sem --offline)"
    if free_mb < OFFLINE_MIN_FREE_MB:
        return False, f"Disco < {OFFLINE_MIN_FREE_MB} MB — build online (sem --offline)"
    return True, "Cache completo e disco folgado — build offline"
