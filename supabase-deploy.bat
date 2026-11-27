@echo off
setlocal
title TuneApp - Deploy das Edge Functions (Supabase)

REM Mapeia caminhos de rede UNC (ex: \\NAS\...) para uma letra temporaria.
REM O npx NAO funciona direto num diretorio UNC do PowerShell (erro ERR_INVALID_URL).
pushd "%~dp0" >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Nao foi possivel acessar a pasta do projeto.
    pause
    exit /b 1
)

set PROJECT_REF=cbwuifpivwhpwnhysvni

where node >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Node.js nao encontrado. Instale em https://nodejs.org/ e tente novamente.
    popd
    pause
    exit /b 1
)

echo.
echo === 1/3  Login no Supabase (abre o navegador; cole o codigo se pedido) ===
if defined SUPABASE_ACCESS_TOKEN (
    echo Usando SUPABASE_ACCESS_TOKEN do ambiente.
) else (
    call npx --yes supabase login
    if errorlevel 1 goto :fail
)

REM A CLI exige um projeto local inicializado (supabase\config.*) antes do link/deploy.
if not exist "supabase\config.toml" if not exist "supabase\config.jsonc" if not exist "supabase\config.json" (
    echo Inicializando configuracao local do Supabase...
    call npx --yes supabase init
    if errorlevel 1 goto :fail
)

echo.
echo === 2/3  Vinculando ao projeto %PROJECT_REF% ===
echo (Se pedir a senha do banco, pode deixar em branco: o deploy nao usa.)
call npx --yes supabase link --project-ref %PROJECT_REF%
if errorlevel 1 goto :fail

echo.
echo === 3/3  Publicando Edge Functions ===
REM --no-verify-jwt: visitantes anonimos nao possuem JWT de usuario ao chamar as funcoes.
REM --use-api: empacota no servidor, sem precisar do Docker.
call npx --yes supabase functions deploy match-create --no-verify-jwt --use-api
if errorlevel 1 goto :fail
call npx --yes supabase functions deploy music-sync --no-verify-jwt --use-api
if errorlevel 1 goto :fail

echo.
echo [OK] Edge Functions publicadas: match-create e music-sync.
popd
pause
endlocal
exit /b 0

:fail
echo.
echo [ERRO] Falha na etapa acima. Veja a mensagem e tente novamente.
popd
pause
endlocal
exit /b 1
