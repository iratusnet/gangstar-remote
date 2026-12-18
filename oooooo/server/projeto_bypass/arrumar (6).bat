@echo off
chcp 65001 > nul
cd /d "%~dp0"
echo ====================================================
echo    INICIALIZADOR BYPASS SBOM V5 (COMPLETO)
echo ====================================================

:: Verifica se o apktool.jar existe, se nao, baixa
if not exist "apktool.jar" (
    echo [!] Baixando Apktool...
    powershell -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; (New-Object System.Net.WebClient).DownloadFile('https://github.com/iBotPeaches/Apktool/releases/download/v2.9.3/apktool_2.9.3.jar', 'apktool.jar')"
)

:: Define o arquivo a ser rodado
set APP=app_corrigido_v5.py
if not exist "%APP%" set APP=app_corrigido_v4.py
if not exist "%APP%" set APP=app.py

echo [OK] Iniciando com: %APP%
python -m pip install flask werkzeug --quiet
python %APP%
pause
