@echo off
setlocal
title TuneApp - Guess That Tune

REM Mapeia automaticamente caminhos de rede UNC (ex: \\NAS\...) para uma letra temporaria
pushd "%~dp0" >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Nao foi possivel acessar a pasta do projeto.
    pause
    exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Node.js nao encontrado. Instale em https://nodejs.org/ e tente novamente.
    popd
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo Instalando dependencias pela primeira vez...
    call npm install
    if errorlevel 1 (
        echo [ERRO] Falha ao instalar dependencias.
        popd
        pause
        exit /b 1
    )
)

echo.
echo Iniciando TuneApp em http://localhost:5173 ...
echo Para encerrar, pressione Ctrl+C ou feche esta janela.
echo.

call npm start

popd
endlocal
