@echo off
setlocal
title BOREAL - Local AI Studio
cd /d "%~dp0" || exit /b 1
if /i "%PROCESSOR_ARCHITECTURE%" NEQ "AMD64" (
  echo Boreal necesita Windows x64. Usa la consola de 64 bits.
  goto error
)
if not exist "src\instalar.mjs" (
  echo Extrae el ZIP completo antes de iniciar Boreal.
  goto error
)
if not exist "runtime\node.exe" (
  echo [Boreal] Descargando y verificando Node.js 26.14.0...
  "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; [IO.Directory]::CreateDirectory((Join-Path $PWD 'runtime')) | Out-Null; $tmp=Join-Path $PWD ('runtime\'+[guid]::NewGuid()+'.part'); try { & $env:SystemRoot\System32\curl.exe --proto '=https' --proto-redir '=https' -fSL --retry 2 --connect-timeout 20 -o $tmp 'https://nodejs.org/dist/v26.14.0/win-x64/node.exe'; if($LASTEXITCODE -ne 0){throw 'Descarga interrumpida'}; $stream=[IO.File]::OpenRead($tmp); try{$hash=[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($stream)).Replace('-','')}finally{$stream.Dispose()}; if($hash -ne '14c768f33959dd5678c37be4d8c31784f6821dedd3b7fe49831858d6d1345623'){throw 'No se pudo verificar Node.js. Revisa la conexion y vuelve a intentar.'}; [IO.File]::Move($tmp,(Join-Path $PWD 'runtime\node.exe')) } finally { if(Test-Path -LiteralPath $tmp){Remove-Item -LiteralPath $tmp} }"
  if errorlevel 1 goto error
)
"runtime\node.exe" src\instalar.mjs %*
if errorlevel 1 goto error
if /i "%~1"=="--solo-instalar" exit /b 0
"runtime\node.exe" src\servidor.mjs %*
if not errorlevel 1 exit /b 0
:error
echo No se pudo iniciar Boreal. Consulta la seccion de problemas del README.md.
if not defined BOREAL_TEST pause
exit /b 1
