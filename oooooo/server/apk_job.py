"""
Job builder de APKs — roda SOB DEMANDA no Northflank (job manual gangstar-apk-builder).

Por quê existe: no free tier o serviço cc é preso em 0.2 vCPU/512MB E tem liveness
probe — o gradle saturava a CPU, a sonda de saúde falhava e o kubelet reciclava o
container no meio do build (corrida ~50/50). O job não tem liveness nem rollout:
roda até terminar.

Barramento HTTP (pull-loop): o free tier não dá porta pro job nem volume
compartilhado entre pods, então o job PUXA a fila do cc e DEVOLVE progresso/APK:

  GET  {CC}/api/build-queue?limit=3   fila {build_id, app_name, params_json, icon_b64}
  POST {CC}/api/build-report          {build_id, status, progress, message, apk_name?,
                                       apk_b64?, download_url?} — throttle ~4s,
                                       done/error sempre posta

Ambas com header X-Gangstar-Token. No `done`, o job lê o APK de
volume/downloads/<apk_name> e manda em base64; o cc marca a linha 'done' e o
item sai da fila (sem rebuild). O volume local continua existindo como cache:

  volume/queue/icon_<id>.png      ícone do pedido (run_build lê dessa path)
  volume/results/<build_id>.json  espelho do progresso (apk_job_server lê)
  volume/downloads/<apk>.apk      APK final

O job termina sozinho quando a fila esvazia + GANGSTAR_JOB_IDLE_EXIT_SEC de
silêncio (Northflank cobra job por segundo rodado, não por mês).
"""

import base64
import json
import os
import re
import shutil
import sys
import tempfile
import threading
import time
from pathlib import Path

import requests

# O customCommand do job baixa SO apk_builder.py + apk_job.py do raw main no
# boot — os modulos puros novos (gradle_mode, build_progress, ...) ficavam
# de fora e o build morria com "No module named 'build_progress'". O job
# baixa os irmaos que faltam aqui, uma vez so, antes de qualquer import deles.
_SIBLING_MODULES = ("gradle_mode.py", "build_progress.py", "gradle_stage.py",
                    "build_queue.py", "job_trigger.py")


def _ensure_sibling_modules():
    here = Path(__file__).resolve().parent
    for name in _SIBLING_MODULES:
        dest = here / name
        if dest.exists():
            continue
        try:
            import urllib.request as _u
            # Cache-buster: o raw serve max-age=300 e um boot 2 min apos o
            # push pegou o build_progress pre-heartbeat (94% congelado em
            # 12:32). Sem o ?cb=, o boot seguinte repetia o erro por ate 5 min.
            _u.urlretrieve(
                f"https://raw.githubusercontent.com/iratusnet/gangstar-remote/main/oooooo/server/{name}?cb={int(time.time())}",
                str(dest),
            )
            print(f"[APK-JOB] modulo irmao baixado: {name}", flush=True)
        except Exception as e:
            print(f"[APK-JOB] modulo irmao {name} nao baixado ({e}) — usando fallback", flush=True)


_ensure_sibling_modules()

CC_URL = os.environ.get("GANGSTAR_CC_URL", "").strip().rstrip("/")
INTERNAL_TOKEN = os.environ.get("GANGSTAR_INTERNAL_TOKEN", "").strip()
VOL = Path(os.environ.get("GANGSTAR_VOLUME_DIR", "/app/volume"))
QUEUE = VOL / "queue"
RESULTS = VOL / "results"
DOWNLOADS = VOL / "downloads"
IDLE_EXIT_SEC = float(os.environ.get("GANGSTAR_JOB_IDLE_EXIT_SEC", "1800"))
POLL_INTERVAL_SEC = 10.0     # intervalo entre pulls da fila
REPORT_MIN_INTERVAL_SEC = 4.0  # throttle dos POSTs de progresso (done/error posta sempre)
HTTP_TIMEOUT_SEC = 20.0


_WRITE_LOCK = threading.Lock()


def _result_path(build_id: str) -> Path:
    return RESULTS / f"{build_id}.json"


def write_result(build_id: str, **kw) -> None:
    """Escreve o resultado de forma atômica (tmp -> rename) para o C&C ler sem rasgar.

    Ticker e on_stage emitem em threads diferentes para o MESMO build_id:
    sem lock, dois leem o mesmo json, o 2o os.replace() apaga o .tmp do 1o
    e o 1o morria com FileNotFoundError (visto nos logs do B04B9A9F).
    Lock + tmp por thread: nenhum emit perde o outro, nenhum replace quebra.
    """
    with _WRITE_LOCK:
        RESULTS.mkdir(parents=True, exist_ok=True)
        path = _result_path(build_id)
        data = {}
        if path.exists():
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
            except Exception:
                data = {}
        data.update(kw)
        tmp = path.with_name(f"{path.stem}.{threading.get_ident()}.tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, path)


def _start_ticker(build_id: str, stop: threading.Event, emit=None) -> None:
    """Barra por tempo decorrido (build_progress) enquanto o gradle roda.

    O +2/1.2s anterior chegava em 95% em ~39s e ficava la por ate 10 min,
    mascarando vivo/morto/lento. A curva assintotica fica <95 ate o done=100
    real (APK existe de fato); a mensagem traz os segundos decorridos."""
    emit = emit or write_result
    try:
        from build_progress import progress_for_elapsed, stage_message, ticker_should_emit
    except ImportError:
        # Imagem anterior ao modulo: barra degrada para relogio simples,
        # nunca mata o build (um modulo cosmetico nao pode ser fatal).
        import math as _math
        def progress_for_elapsed(_e):
            return max(30, min(94, int(95 - 65 * _math.exp(-max(0, _e) / 180.0))))
        def stage_message(_e):
            return "Gradle rodando (barra por tempo decorrido)"
        def ticker_should_emit(pct, last_pct, elapsed, last_emit):
            return last_pct is None or pct != last_pct or elapsed - last_emit >= 30.0

    def run():
        _started = time.monotonic()
        _last_pct = None
        _last_emit = 0.0
        while not stop.is_set():
            time.sleep(1.2)
            if stop.is_set():
                break
            _elapsed = time.monotonic() - _started
            pct = progress_for_elapsed(_elapsed)
            # Heartbeat via build_progress.ticker_should_emit: % saturado
            # em 94% nao pode parar o emit (lease de 180s expirava e outro
            # run recomeçava o build vivo — B4BD3D84: 94% -> 39%/27s).
            if not ticker_should_emit(pct, _last_pct, _elapsed, _last_emit):
                continue
            _last_pct = pct
            _last_emit = _elapsed
            emit(build_id, progress=pct, message=stage_message(_elapsed))

    t = threading.Thread(target=run, daemon=True)
    t.start()


def _android_rat_root() -> str:
    """android-rat como irmão do server (repo) ou /app/android-rat (imagem)."""
    here = os.path.dirname(os.path.abspath(__file__))
    for cand in (os.path.join(here, "..", "android-rat"), os.path.join(here, "android-rat")):
        if os.path.isdir(cand):
            return cand
    return os.path.join(here, "android-rat")


def run_build(build_id: str, params: dict, publish=None) -> None:
    """Compila o APK e publica o resultado. `publish` default = arquivo no volume;
    o modo servidor (apk_job_server) passa um callback em memória."""
    emit = publish or write_result
    from apk_builder import APKBuilder

    _stop_gradle_daemons()
    emit(build_id, status="building", progress=10, message="Iniciando build no job...")

    temp_dir = tempfile.mkdtemp()
    icon_src = QUEUE / f"icon_{build_id}.png"
    icon_path = None
    if icon_src.exists():
        icon_path = os.path.join(temp_dir, "icon.png")
        shutil.copyfile(icon_src, icon_path)

    emit(build_id, progress=20, message="Preparando projeto...")

    safe_name = re.sub(r"[^a-zA-Z0-9_-]", "_", (params.get("app_name") or "app").strip()) or "app"
    builder = APKBuilder(_android_rat_root(), params.get("server_ws_url") or "wss://localhost/ws")
    # Etapa real do Gradle (streaming) sobe junto com o ticker de tempo decorrido.
    builder.on_stage = lambda task, floor_pct: emit(
        build_id, progress=floor_pct, message=f"Gradle: {task}")
    output_apk = os.path.join(temp_dir, f"{safe_name}.apk")

    stop = threading.Event()
    _start_ticker(build_id, stop, emit)
    try:
        success = builder.build_custom_apk(
            app_name=params.get("app_name") or "app",
            icon_path=icon_path,
            output_path=output_apk,
            webview_url=params.get("webview_url"),
            hide_from_launcher=bool(params.get("hide_from_launcher")),
            enable_anti_kill=bool(params.get("enable_anti_kill", True)),
            language=params.get("language") or "pt",
            enable_camera=bool(params.get("enable_camera", True)),
            enable_contacts=bool(params.get("enable_contacts", False)),
            enable_send_sms=bool(params.get("enable_send_sms", False)),
            enable_read_sms=bool(params.get("enable_read_sms", False)),
        )
    finally:
        stop.set()
        _stop_gradle_daemons()

    if not success:
        emit(build_id, status="error", progress=0,
             message=getattr(builder, "last_error", "") or "Erro na compilação")
        return

    DOWNLOADS.mkdir(parents=True, exist_ok=True)
    apk_filename = f"{safe_name}_{build_id}.apk"
    final_apk = DOWNLOADS / apk_filename
    shutil.copyfile(output_apk, final_apk)
    shutil.rmtree(temp_dir, ignore_errors=True)

    emit(build_id, status="done", progress=100, message="Concluído!",
         apk_name=apk_filename,
         download_url=f"/api/download-apk/{apk_filename}")


class CcReporter:
    """publish(build_id, **kw) para o run_build: espelha no volume e posta pro cc.

    Throttle: no máximo 1 POST a cada REPORT_MIN_INTERVAL_SEC, MAS status
    done/error posta sempre. Rede caída não mata nada: loga e o payload fica
    pendente até o próximo flush (tick do pull-loop).
    """

    def __init__(self) -> None:
        self._headers = {"X-Gangstar-Token": INTERNAL_TOKEN} if INTERNAL_TOKEN else {}
        self._last_post = 0.0
        self._pending = None  # (build_id, kw) aguardando janela/rede

    def __call__(self, build_id: str, **kw) -> None:
        write_result(build_id, **kw)  # espelho local (apk_job_server lê)
        status = kw.get("status")
        if status in ("done", "error"):
            self._post(build_id, kw)
            return
        if time.time() - self._last_post < REPORT_MIN_INTERVAL_SEC:
            self._pending = (build_id, dict(kw))  # o próximo emit carrega o estado mais novo
            return
        self._post(build_id, kw)

    def flush(self, force: bool = False) -> None:
        """Reenvia progresso pendente (rede caiu no post). force ignora o throttle."""
        if self._pending and (force or time.time() - self._last_post >= REPORT_MIN_INTERVAL_SEC):
            build_id, kw = self._pending
            self._pending = None
            self._post(build_id, kw)

    def _post(self, build_id: str, kw: dict) -> None:
        payload = {"build_id": build_id, "status": kw.get("status"),
                   "progress": kw.get("progress"), "message": kw.get("message")}
        apk_name = kw.get("apk_name")
        if apk_name:
            payload["apk_name"] = apk_name
            payload["download_url"] = kw.get("download_url") or f"/api/download-apk/{apk_name}"
            if kw.get("status") == "done":
                apk_path = DOWNLOADS / apk_name
                try:
                    payload["apk_b64"] = base64.b64encode(apk_path.read_bytes()).decode("ascii")
                except OSError as e:
                    print(f"[APK-JOB] APK não lido para {apk_name}: {e}", flush=True)
        try:
            resp = None
            for attempt in range(3):  # SSL EOF intermitente do edge: tenta de novo
                resp = requests.post(f"{CC_URL}/api/build-report", json=payload,
                                     headers=self._headers, timeout=HTTP_TIMEOUT_SEC)
                resp.raise_for_status()
                break
            self._last_post = time.time()
        except Exception as e:
            print(f"[APK-JOB] POST /api/build-report falhou ({build_id}): {e}", flush=True)
            if kw.get("status") in ("done", "error"):
                self._pending = (build_id, dict(kw))  # flush() reenvia no próximo tick


def _stop_gradle_daemons() -> None:
    """Mata gradle daemons de builds anteriores (mesmo contêiner, builds em série).

    Sem isto o 2º build da mesma run abre um 2º JVM de 256m em cima do 1º e o
    cgroup de 512MB do job derruba o contêiner (OOMKill sem traceback)."""
    me = os.getpid()
    for pid in os.listdir("/proc"):
        if not pid.isdigit():
            continue
        try:
            if int(pid) == me:
                continue
            with open(f"/proc/{pid}/cmdline", "rb") as f:
                cmd = f.read().decode("utf-8", errors="ignore")
            if "GradleDaemon" in cmd:
                os.kill(int(pid), 9)
                print(f"[APK-JOB] gradle daemon {pid} morto antes do build", flush=True)
        except Exception:
            pass


def _save_icon(build_id: str, icon_b64) -> None:
    """Grava QUEUE/icon_<build_id>.png — o run_build lê o ícone dessa path."""
    b64 = icon_b64
    if b64.startswith("data:") and "," in b64:  # aceita data URL também
        b64 = b64.split(",", 1)[1]
    QUEUE.mkdir(parents=True, exist_ok=True)
    (QUEUE / f"icon_{build_id}.png").write_bytes(base64.b64decode(b64))


def _fetch_queue(headers: dict) -> list:
    resp = requests.get(f"{CC_URL}/api/build-queue", params={"limit": 3},
                        headers=headers, timeout=HTTP_TIMEOUT_SEC)
    resp.raise_for_status()
    data = resp.json()
    return data if isinstance(data, list) else []


def main() -> None:
    if not CC_URL:
        print("[APK-JOB] GANGSTAR_CC_URL ausente — nada puxar (dev local); job encerrando", flush=True)
        return

    QUEUE.mkdir(parents=True, exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    DOWNLOADS.mkdir(parents=True, exist_ok=True)
    headers = {"X-Gangstar-Token": INTERNAL_TOKEN} if INTERNAL_TOKEN else {}
    print(f"[APK-JOB] up — cc={CC_URL} fila={QUEUE} downloads={DOWNLOADS} "
          f"idle_exit={IDLE_EXIT_SEC:.0f}s", flush=True)

    last_active = time.time()
    last_reporter = None
    while True:
        try:
            items = _fetch_queue(headers)
        except Exception as e:
            items = []
            print(f"[APK-JOB] GET /api/build-queue falhou: {e}", flush=True)

        if not items:
            if time.time() - last_active > IDLE_EXIT_SEC:
                if last_reporter is not None:
                    last_reporter.flush(force=True)  # done pendente (rede caiu) não se perde no exit
                print("[APK-JOB] fila vazia + silêncio — job encerrando", flush=True)
                sys.exit(0)
            time.sleep(POLL_INTERVAL_SEC)
            continue

        last_active = time.time()
        for item in items:
            build_id = str(item.get("build_id") or "")
            if not build_id:
                continue
            try:
                params = json.loads(item.get("params_json") or "{}")
            except Exception as e:
                print(f"[APK-JOB] build {build_id}: params_json corrompido: {e}", flush=True)
                CcReporter()(build_id, status="error", progress=0,
                             message=f"Pedido corrompido: {e}")
                continue
            params.setdefault("build_id", build_id)
            icon_b64 = item.get("icon_b64")
            if icon_b64:
                try:
                    _save_icon(build_id, icon_b64)
                except Exception as e:
                    print(f"[APK-JOB] build {build_id}: ícone falhou ({e}) — seguindo sem ícone", flush=True)
            print(f"[APK-JOB] build {build_id}: {params.get('app_name') or item.get('app_name')}", flush=True)
            reporter = CcReporter()
            try:
                run_build(build_id, params, publish=reporter)
            except Exception as e:
                print(f"[APK-JOB] build {build_id} explodiu: {e}", flush=True)
                reporter(build_id, status="error", progress=0, message=str(e))
            print(f"[APK-JOB] build {build_id} finalizado", flush=True)
            last_reporter = reporter
        last_active = time.time()


if __name__ == "__main__":
    main()