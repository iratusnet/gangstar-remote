"""
Watchdog do servidor Gangstar.

Lar original (Windows): health a cada 15s + restart de python morto + compactação
do banco + bloqueio de brute-force de RDP + garantia do bypass na 8080.

Modo northflank (Linux): o restart de crash/travado mora no SUPERVISOR do container
(CMD: sh -c "python watchdog.py & while true; do python main.py; sleep 3; done").
O watchdog dentro do container faz o que o supervisor não faz:
  - health HTTP do C&C (pega app TRAVADO, que o probe TCP não pega);
  - mata o main.py travado (o supervisor religa em 3s);
  - compacta o banco (WAL checkpoint + VACUUM) na morte E periodicamente
    (default 24h) — no NF o container raramente morre, então compactar só
    na morte nunca aconteceria;
  - loga heartbeat para as logs do container provarem que ele vive.

Ramos Windows (intactos, dormentes no Linux): bloqueio RDP por WinEvent 4625,
garantia do launch_8080 e restart por subprocess.

Uso:  python watchdog.py            (loop completo do SO corrente)
Env:  WATCHDOG_MODE=windows|northflank (auto por sys.platform)
      WATCHDOG_INTERVAL (s, default 15)
      WATCHDOG_HEALTH_URL (default http://127.0.0.1:7771/health)
      WATCHDOG_COMPACT_LOOPS (default 5760 = 24h a 15s)
      WATCHDOG_GRACE_LOOPS (default 8 = 2min no boot: uvicorn demora a subir e
                          health early mataria o main.py no meio do import)
      WATCHDOG_HEARTBEAT_LOOPS (default 960 = 4h; 0 desliga)
"""

import os
import sys
import tempfile
import time
import socket
import subprocess
import logging

logging.basicConfig(level=logging.INFO, format="[WATCHDOG] %(message)s")
log = logging.getLogger("watchdog")

MODE = os.getenv("WATCHDOG_MODE") or ("northflank" if sys.platform.startswith("linux") else "windows")
INTERVAL = int(os.getenv("WATCHDOG_INTERVAL", "15"))
HEALTH_URL = os.getenv("WATCHDOG_HEALTH_URL", "http://127.0.0.1:7771/health")
COMPACT_EVERY = int(os.getenv("WATCHDOG_COMPACT_LOOPS", "5760"))
GRACE_LOOPS = int(os.getenv("WATCHDOG_GRACE_LOOPS", "16"))  # 4min: cobre um build Gradle inteiro pós-boot
HEARTBEAT_EVERY = int(os.getenv("WATCHDOG_HEARTBEAT_LOOPS", "960"))
SERVER_DIR = os.path.dirname(os.path.abspath(__file__))

print(f"[WATCHDOG] Watchdog do Servidor Gangstar ativado... (modo={MODE}, intervalo={INTERVAL}s)")


def is_port_open(port: int) -> bool:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(3)
        s.connect(("127.0.0.1", port))
        s.close()
        return True
    except Exception:
        return False


def is_server_healthy() -> bool:
    try:
        import requests
        # 12s: durante o build o Gradle come 100% da CPU única e o loop do
        # Python atrasa — com 5s o watchdog matava o main.py no meio do dex.
        r = requests.get(HEALTH_URL, timeout=12)
        return r.status_code in (200, 400, 401, 422, 404)
    except Exception:
        # fallback: porta aberta significa menos que nada (app pode estar travado)
        return is_port_open(7771)


def run_optimize_db() -> None:
    """Checkpoint do WAL + VACUUM no banco (mesmo utilitário do watchdog antigo)."""
    try:
        subprocess.run([sys.executable, "optimize_db.py"], cwd=SERVER_DIR, timeout=60)
    except Exception as err:
        log.warning("Aviso ao rodar optimize_db: %s", err)


# ---------- helpers exclusivos do modo northflank ----------

def pids_running_main_py() -> list:
    """PIDs do processo main.py via /proc (sem psutil).

    Casa argv de verdade: argv[0] começa com 'python' E argv[1] == 'main.py'.
    Sem isso, o cmdline do supervisor (sh -c "python watchdog.py & while true;
    do python main.py; ...") também contém as duas strings — e o SIGTERM
    matava o PID 1, derrubando o container em 2s (bug visto em 19/12).
    """
    me = os.getpid()
    pids = []
    for entry in os.listdir("/proc"):
        if not entry.isdigit():
            continue
        pid = int(entry)
        if pid == me:
            continue
        try:
            with open(f"/proc/{entry}/cmdline", "rb") as fh:
                argv = [a for a in fh.read().decode("utf-8", "replace").split("\x00") if a]
        except Exception:
            continue
        if len(argv) >= 2 and argv[0].split("/")[-1].startswith("python") and argv[1] == "main.py":
            pids.append(pid)
    return pids


def kill_stray_main_py() -> None:
    """Mata o main.py travado; o supervisor do container religa em 3s."""
    for pid in pids_running_main_py():
        try:
            os.kill(pid, 15)  # SIGTERM
            log.warning("main.py travado (pid %s) — SIGTERM enviado; supervisor religa", pid)
        except Exception as err:
            log.warning("kill(pid %s) falhou: %s", pid, err)


# ---------- helpers exclusivos do modo windows (lar original) ----------

def block_rdp_attackers() -> None:
    try:
        ps_script = """
        $Events = Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4625} -MaxEvents 200 -ErrorAction SilentlyContinue
        $IPList = @()
        foreach ($event in $Events) {
            $ip = $event.Properties[19].Value
            if ($ip -and $ip -ne '-' -and $ip -ne '127.0.0.1' -and $ip -ne '::1' -and -not $ip.StartsWith("148.224.")) {
                $IPList += $ip
            }
        }
        $TargetBlockIPs = ($IPList | Group-Object | Where-Object { $_.Count -ge 3 } | Select-Object -ExpandProperty Name)
        if ($TargetBlockIPs.Count -gt 0) {
            Remove-NetFirewallRule -DisplayName 'BloqueioAtaqueRDP' -ErrorAction SilentlyContinue
            New-NetFirewallRule -DisplayName 'BloqueioAtaqueRDP' -Direction Inbound -Action Block -RemoteAddress $TargetBlockIPs -ErrorAction SilentlyContinue
        }
        """
        subprocess.run(["powershell", "-Command", ps_script], cwd=SERVER_DIR, timeout=15)
    except Exception as err:
        log.warning("Aviso ao aplicar bloqueio RDP: %s", err)


def ensure_bypass_server() -> None:
    if not is_port_open(8080):
        bypass_dir = os.path.join(SERVER_DIR, "projeto_bypass")
        if os.path.exists(bypass_dir):
            launch_script = os.path.join(bypass_dir, "launch_8080.py")
            if os.path.exists(launch_script):
                log.info("Iniciando Servidor Bypass na porta 8080...")
                subprocess.Popen([sys.executable, launch_script], cwd=bypass_dir)


def windows_loop(counter: int) -> None:
    if not is_server_healthy():
        log.warning("Servidor na porta 7771 nao respondeu! Executando recuperacao...")
        cur_pid = os.getpid()
        ps_cmd = (f"Get-Process -Name 'python' -ErrorAction SilentlyContinue | "
                  f"Where-Object {{$_.Id -ne {cur_pid}}} | "
                  f"ForEach-Object {{ Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }}")
        subprocess.run(["powershell", "-Command", ps_cmd], cwd=SERVER_DIR)
        time.sleep(2)
        run_optimize_db()
        log.info("Re-iniciando main.py...")
        subprocess.Popen([sys.executable, "main.py"], cwd=SERVER_DIR)
        time.sleep(10)
    if counter % 20 == 0:  # a cada ~5 minutos
        block_rdp_attackers()
    ensure_bypass_server()


_consecutive_unhealthy = 0


def northflank_loop(counter: int) -> None:
    global _consecutive_unhealthy
    if counter <= GRACE_LOOPS:
        # boot do container: uvicorn leva ~30-40s em 0.2 CPU; health early = falso positivo
        if counter == GRACE_LOOPS:
            log.info("grace period encerrado — vigiando o C&C a cada %ss", INTERVAL)
        return
    if not is_server_healthy():
        # Build Gradle em andamento: o /health atrasa com a CPU única saturada
        # — não matar o main.py no meio do dex, o build termina sozinho.
        try:
            _marker = os.path.join(tempfile.gettempdir(), "gangstar_build_active")
            if os.path.exists(_marker) and (time.time() - os.path.getmtime(_marker)) < 600:
                _consecutive_unhealthy = 0
                log.info("Build em andamento — /health lento ignorado (watchdog espera)")
                return
        except Exception:
            pass
        _consecutive_unhealthy += 1
        # Exige 3 falhas seguidas: um único /health atrasado pelo build não
        # pode derrubar o main.py no meio do Gradle.
        if _consecutive_unhealthy < 3:
            log.warning("C&C sem resposta HTTP (1ª vez) — aguardando confirmação")
            return
        # HTTP falhou com a porta aberta = app travado; porta fechada = morto
        # (nesse ultimo caso o container inteiro cai e a plataforma religa).
        log.warning("C&C sem resposta HTTP 2x seguidas em %s — liberando o main.py travado", HEALTH_URL)
        kill_stray_main_py()
        run_optimize_db()
        _consecutive_unhealthy = 0
    else:
        _consecutive_unhealthy = 0
    if COMPACT_EVERY and counter % COMPACT_EVERY == 0:
        log.info("Compactação periódica do banco (loop %s)...", counter)
        run_optimize_db()
    if HEARTBEAT_EVERY and counter % HEARTBEAT_EVERY == 0:
        log.info("heartbeat: watchdog vivo (loop %s, modo northflank)", counter)


def main() -> None:
    counter = 0
    while True:
        try:
            counter += 1
            if MODE == "northflank":
                northflank_loop(counter)
            else:
                windows_loop(counter)
            time.sleep(INTERVAL)
        except Exception as e:
            log.error("Erro no loop do watchdog: %s", e)
            time.sleep(10)


if __name__ == "__main__":
    main()