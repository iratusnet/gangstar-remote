"""Configuracao central Gangastar Remote — VPS (PostgreSQL + URLs publicas)."""
from __future__ import annotations

import os
from pathlib import Path

_SERVER_DIR = Path(__file__).resolve().parent

def _get_fallback_public_url() -> str:
    try:
        import urllib.request
        with urllib.request.urlopen("https://api.ipify.org", timeout=3) as resp:
            ip = resp.read().decode("utf-8").strip()
            if ip:
                return f"http://{ip}:7771"
    except Exception:
        pass
    return "http://127.0.0.1:7771"

DEFAULT_PUBLIC_URL = _get_fallback_public_url()
DEFAULT_DATABASE_URL = "sqlite:///gangstar_local.db"


def _load_env_file(path: Path, overwrite: bool = True) -> None:
    """Carrega .env — insere valores no ambiente."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, val = line.partition("=")
        k = key.strip()
        v = val.strip().strip('"').strip("'")
        if overwrite or k not in os.environ:
            os.environ[k] = v


def bootstrap() -> None:
    """Carrega .env.vps e .env como fallback — mas a ENV do runtime (Northflank/VPS) sempre vence.

    Antes o .env entrava com overwrite=True e esmagava a env do runtime: na produção,
    DATABASE_URL/SERVER_URL do serviço eram substituídos pelos valores da VPS morta
    (o APK gerado apontava o C&C para um host que não existia mais).
    """
    _load_env_file(_SERVER_DIR / ".env.vps", overwrite=False)
    _load_env_file(_SERVER_DIR / ".env", overwrite=False)
    os.environ.setdefault("DATABASE_URL", DEFAULT_DATABASE_URL)
    os.environ.setdefault("SERVER_URL", DEFAULT_PUBLIC_URL)
    os.environ.setdefault("GANGSTAR_PROFILE", "vps")


bootstrap()


def public_base_url() -> str:
    return os.environ.get("SERVER_URL", DEFAULT_PUBLIC_URL).rstrip("/")


def public_http_url() -> str:
    url = public_base_url()
    if url.startswith("ws://"):
        return "http://" + url[5:].split("/")[0]
    if url.startswith("wss://"):
        return "https://" + url[6:].split("/")[0]
    return url


def public_ws_url(extra_query: str = "") -> str:
    raw = os.environ.get("SERVER_WS_URL", "").strip()
    if raw:
        base = raw.rstrip("/")
        if not base.endswith("/ws"):
            base += "/ws"
    else:
        http = public_http_url()
        if http.startswith("https://"):
            base = http.replace("https://", "wss://", 1) + "/ws"
        else:
            base = http.replace("http://", "ws://", 1) + "/ws"

    if extra_query:
        sep = "&" if "?" in base else "?"
        return f"{base}{sep}{extra_query.lstrip('?')}"
    return base


def database_url() -> str:
    return os.environ.get("DATABASE_URL", DEFAULT_DATABASE_URL)
