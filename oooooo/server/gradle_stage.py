"""Etapa real do Gradle a partir da linha de saida — puro e testavel.

O build rodava com subprocess.run(capture_output=True): o painel so via
a barra inventada ate o fim. Com Popen em streaming, cada linha
``> Task :app:compileReleaseKotlin`` vira uma etapa real (task + % piso).
O % aqui e PISO da etapa (nunca 95+: done=100 so quando o APK existe);
a curva de tempo decorrido (build_progress) segue como teto de seguranca.
"""

import re

_TASK_RE = re.compile(r"^> Task\s+(:[\w:.-]+)")

# (palavra-chave na task, piso %). Ordem importa: do mais especifico ao mais geral.
_STAGE_FLOORS = (
    ("signRelease", 88),
    ("packageRelease", 84),
    ("dex", 72),
    ("compileReleaseKotlin", 58),
    ("compileReleaseJavaWithJavac", 58),
    ("processReleaseResources", 45),
    ("mergeReleaseResources", 42),
    ("mergeReleaseJavaResource", 40),
    ("generateReleaseBuildConfig", 32),
    ("preBuild", 30),
    ("assembleRelease", 88),
)


def parse_gradle_task(line: str) -> str | None:
    """Retorna a task (ex.: ':app:dexRelease') da linha ou None."""
    if not line:
        return None
    m = _TASK_RE.match(line.strip())
    return m.group(1) if m else None


def stage_floor(task: str) -> int:
    """Piso de % para a task (30..88). Task desconhecida: 30 (so comeca)."""
    if not task:
        return 30
    for keyword, floor in _STAGE_FLOORS:
        if keyword in task:
            return floor
    return 30


def stage_from_line(line: str) -> tuple[str, int] | None:
    """(task, piso %) para uma linha do Gradle, ou None se nao for task."""
    task = parse_gradle_task(line)
    if task is None:
        return None
    return task, stage_floor(task)


def is_build_successful(line: str) -> bool:
    return bool(line and "BUILD SUCCESSFUL" in line)


def is_build_failed(line: str) -> bool:
    return bool(line and "BUILD FAILED" in line)


# Falhas transitorias do daemon: valem uma retry com heap maior e daemon
# orfao morto antes. "daemon disappeared" sozinho deixava escapar o
# DaemonConnectionException ("Could not receive a message from the
# daemon") e o build 82772CB0 morria numa tentativa so, aos 161s.
_RETRYABLE_DAEMON_MARKERS = (
    "daemon disappeared",
    "DaemonConnectionException",
    "Could not receive a message from the daemon",
    "OutOfMemoryError",
    "No space left",
)


def is_retryable_daemon_error(out: str) -> bool:
    """True se a saida do Gradle pede uma segunda tentativa (daemon/OOM/ENOSPC)."""
    return bool(out) and any(marker in out for marker in _RETRYABLE_DAEMON_MARKERS)
