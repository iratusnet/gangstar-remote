"""
Servidor HTTP do job de build (gangstar-apk-builder) — o "buildbox" do Gangstar.

Por quê: no free tier o cc é 0.2 vCPU/512MB COM liveness probe (o gradle saturava
a CPU, a sonda falhava, o kubelet reciclava o container no meio do build — corrida
~50/50) e o free tier só aceita 2 serviços. Job sob demanda é a saída: sem liveness
nem rollout, roda até terminar. Este servidor é o barramento cc <-> job:

  POST /build        {build_id, ...params, icon_b64}  -> aceita o pedido (202)
  GET  /status/<id>  progresso/resultado ao vivo      -> o cc espelha no painel
  GET  /apk/<name>   APK final (binário)              -> o cc salva e serve
  GET  /health       liveness leve

O job encerra sozinho quando a fila esvazia + IDLE_EXIT_SEC de silêncio
(Northflank cobra job por segundo rodado, não por mês).
"""

import base64
import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import apk_job

PORT = int(os.environ.get("GANGSTAR_BUILDBOX_PORT", "7771"))
IDLE_EXIT_SEC = float(os.environ.get("GANGSTAR_JOB_IDLE_EXIT_SEC", "90"))

RESULTS = {}          # {build_id: result dict}
APKS = {}             # {build_id: path}
_lock = threading.Lock()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):  # log enxuto
        print(f"[APK-BOX] {self.command} {self.path}", flush=True)

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/health", "/"):
            self._json(200, {"ok": True, "results": len(RESULTS)})
            return
        if path.startswith("/status/"):
            bid = path[len("/status/"):]
            with _lock:
                res = RESULTS.get(bid)
            if res is None:
                self._json(404, {"error": "build desconhecido"})
            else:
                self._json(200, res)
            return
        if path.startswith("/apk/"):
            name = path[len("/apk/"):]
            with _lock:
                hit = next((p for p in APKS.values() if os.path.basename(p) == name), None)
            if not hit or not os.path.exists(hit):
                self._json(404, {"error": "apk não encontrado"})
                return
            size = os.path.getsize(hit)
            self.send_response(200)
            self.send_header("Content-Type", "application/vnd.android.package-archive")
            self.send_header("Content-Length", str(size))
            self.end_headers()
            with open(hit, "rb") as f:
                while True:
                    chunk = f.read(65536)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
            return
        self._json(404, {"error": "rota desconhecida"})

    def do_POST(self):
        if self.path.split("?")[0] != "/build":
            self._json(404, {"error": "rota desconhecida"})
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception as e:
            self._json(400, {"error": f"payload inválido: {e}"})
            return

        build_id = payload.get("build_id") or f"job-{int(time.time())}"
        icon_b64 = payload.pop("icon_b64", None)
        try:
            if icon_b64:
                os.makedirs(apk_job.QUEUE, exist_ok=True)
                (apk_job.QUEUE / f"icon_{build_id}.png").write_bytes(base64.b64decode(icon_b64))
            with _lock:
                RESULTS[build_id] = {"status": "building", "progress": 5, "message": "Aceito pelo buildbox..."}
            t = threading.Thread(target=_run, args=(build_id, payload), daemon=True)
            t.start()
            self._json(202, {"accepted": True, "build_id": build_id})
        except Exception as e:
            self._json(500, {"error": str(e)})

    server_version = "GangstarBuildbox/1.0"


def _run(build_id: str, params: dict) -> None:
    """Roda o build (mesmo pipeline do cc) e publica resultado/APK pro cc buscar."""
    params.setdefault("build_id", build_id)
    try:
        apk_job.run_build(build_id, params, publish=_publish)
    except Exception as e:
        _publish(build_id, status="error", progress=0, message=str(e))


def _publish(build_id: str, **kw) -> None:
    with _lock:
        cur = RESULTS.get(build_id) or {}
        cur.update(kw)
        RESULTS[build_id] = cur


def main() -> None:
    os.makedirs(apk_job.RESULTS, exist_ok=True)
    os.makedirs(apk_job.DOWNLOADS, exist_ok=True)
    srv = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print(f"[APK-BOX] buildbox up na porta {PORT}", flush=True)

    # Encerra sozinho quando não há builds recentes (job cobra por segundo).
    last_activity = time.time()
    while True:
        time.sleep(5)
        busy = any(
            (r.get("status") == "building")
            for r in list(RESULTS.values())
        )
        if busy:
            last_activity = time.time()
        elif time.time() - last_activity > IDLE_EXIT_SEC:
            print("[APK-BOX] idle — job encerrando", flush=True)
            return


if __name__ == "__main__":
    main()