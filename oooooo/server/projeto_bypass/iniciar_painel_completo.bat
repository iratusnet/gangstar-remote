@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo =======================================================================
echo               ⚡ INICIANDO PAINEL COMPLETO GANGSTAR ⚡
echo =======================================================================
echo.

set "SCRIPT_DIR=%~dp0"
set "CNC_DIR=%SCRIPT_DIR%.."

:: 1. Liberar portas 7771 e 8088 se ocupadas (PowerShell forçado)
powershell -Command "Get-NetTCPConnection -LocalPort 7771 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1
powershell -Command "Get-NetTCPConnection -LocalPort 8088 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1


:: 3. Iniciar Servidor C&C na porta 7771 em janela minimizada/paralela
if exist "%CNC_DIR%\main.py" (
    echo [INFO] Iniciando Servidor C&C (FastAPI - Porta 7771)...
    start "Gangstar C&C Server (7771)" /D "%CNC_DIR%" python main.py
    echo [OK] Servidor C&C iniciado na porta 7771.
) else (
    echo [AVISO] Pasta do Servidor C&C não encontrada em %CNC_DIR%.
)

echo.
echo [INFO] Iniciando Painel Dropper/Builder (Flask - Porta 8088)...
echo.
echo =======================================================================
echo   🚀 SISTEMA INTEGRAÇÃO CONCLUÍDA!
echo   
echo   Painel Dropper & Builder: http://localhost:8088/login
echo   Painel C&C & Dispositivos: http://localhost:7771
echo.
echo   Dados de acesso padrão:
echo   - Usuário: risadinhaxx7@@
echo   - Senha:   risadinhaxx7@@
echo =======================================================================
echo.

python app.py
pause
