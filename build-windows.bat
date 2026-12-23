@echo off
setlocal EnableExtensions
title NOVA SCREEN - Compilacion real para Windows (Setup + Portable)
cd /d "%~dp0"
color 0F

set "LOG=%CD%\build-windows.log"
set "SETUP_EXE=%CD%\release\NOVA SCREEN Setup.exe"
set "PORTABLE_EXE=%CD%\release\NOVA SCREEN Portable.exe"
set "CSC_IDENTITY_AUTO_DISCOVERY=false"
set "npm_config_loglevel=info"
set "npm_config_progress=true"
set "DEBUG=electron-builder"

echo =================================================================
echo   NOVA SCREEN - Instalador NSIS y version Portable (.EXE)
echo   Progreso en vivo (registro completo: build-windows.log)
echo =================================================================
echo.
echo [%TIME%] Inicio de compilacion > "%LOG%"
echo [%TIME%] Carpeta de trabajo: %CD% >> "%LOG%"

echo %CD% | findstr /I "\\AppData\\Local\\Temp\\" >nul
if not errorlevel 1 (
  echo [ERROR] Abriste este archivo dentro del ZIP sin extraerlo.
  echo SOLUCION: Haz clic derecho en el ZIP, pulsa "Extraer todo",
  echo abre la carpeta extraida y vuelve a ejecutar "build-windows.bat".
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] No se encontro Node.js en este equipo.
  echo SOLUCION 1: Instala Node.js 22 LTS (o 20.19+) desde https://nodejs.org (solo para compilar).
  echo SOLUCION 2: Sube esta carpeta a GitHub y ejecuta "Build Windows Installer".
  pause
  exit /b 1
)

if not exist "package.json" (
  echo [ERROR] No se encontro package.json en esta carpeta.
  pause
  exit /b 1
)

if not exist "public\assets\nova-screen-icon.ico" (
  echo [ERROR] Falta el icono oficial public\assets\nova-screen-icon.ico
  pause
  exit /b 1
)

echo [1/6] Instalando dependencias base...
echo [%TIME%] [1/6] npm.cmd install >> "%LOG%"
call npm.cmd install --no-audit --no-fund
if errorlevel 1 (
  set "ERR_STEP=[1/6] npm install"
  set "ERR_FIX=Revisa tu conexion a internet o un proxy/antivirus que bloquee npm."
  goto :err
)

echo.
echo [2/6] Integrando FFmpeg y FFprobe internos (ffmpeg-static + ffprobe-static)...
echo [%TIME%] [2/6] ffmpeg-static ffprobe-static >> "%LOG%"
call npm.cmd install --save-exact ffmpeg-static ffprobe-static --no-audit --no-fund
if errorlevel 1 (
  set "ERR_STEP=[2/6] Instalacion de FFmpeg / FFprobe"
  set "ERR_FIX=Verifica tu conexion a internet y espacio en disco (minimo 2 GB libres)."
  goto :err
)

echo.
echo [3/6] Instalando Electron y electron-builder localmente...
echo [%TIME%] [3/6] electron electron-builder >> "%LOG%"
call npm.cmd install -D electron electron-builder --no-audit --no-fund
if errorlevel 1 (
  set "ERR_STEP=[3/6] Instalacion de Electron"
  set "ERR_FIX=Verifica conexion a GitHub/npm y espacio en disco."
  goto :err
)

echo.
echo [4/6] Compilando interfaz de NOVA SCREEN (Vite)...
echo [%TIME%] [4/6] npm.cmd run build >> "%LOG%"
call npm.cmd run build
if errorlevel 1 (
  set "ERR_STEP=[4/6] Compilacion Vite"
  set "ERR_FIX=Revisa el mensaje anterior o vuelve a extraer el ZIP completo."
  goto :err
)

if not exist "dist\index.html" (
  set "ERR_STEP=[4/6] Falta dist\index.html"
  set "ERR_FIX=La compilacion no genero dist\index.html."
  goto :err
)

echo.
echo [5/6] Empaquetando NOVA SCREEN Setup.exe y Portable.exe (sin NPX)...
echo [%TIME%] [5/6] electron-builder.cmd --win --x64 --publish never >> "%LOG%"
if not exist "node_modules\.bin\electron-builder.cmd" (
  set "ERR_STEP=[5/6] Falta electron-builder.cmd"
  set "ERR_FIX=Reintenta el paso [3/6]."
  goto :err
)

if exist "release" rmdir /s /q "release" >nul 2>nul
call "node_modules\.bin\electron-builder.cmd" --win --x64 --config electron-builder.json --publish never
if errorlevel 1 (
  echo.
  echo [AVISO] Reintentando empaquetado sin firma de ejecutable (evita error winCodeSign)...
  call "node_modules\.bin\electron-builder.cmd" --win --x64 --config electron-builder.json --publish never --config.win.signAndEditExecutable=false
  if errorlevel 1 (
    set "ERR_STEP=[5/6] Electron Builder"
    set "ERR_FIX=Activa el 'Modo de desarrollador' en Configuracion de Windows y verifica que el antivirus no bloquee 7za/makensis."
    goto :err
  )
)

echo.
echo [6/6] Verificando integridad real (tamano y cabecera PE MZ) de ambos EXE...
powershell -NoProfile -Command "foreach($p in @('%SETUP_EXE%','%PORTABLE_EXE%')){ if(!(Test-Path -LiteralPath $p)){ Write-Host ('[ERROR] Falta: ' + $p); exit 2 }; $f=Get-Item -LiteralPath $p; if($f.Length -lt 40000000){ Write-Host ('[ERROR] Tamano invalido: ' + $p + ' (' + $f.Length + ' bytes)'); exit 3 }; $b=[System.IO.File]::ReadAllBytes($f.FullName)[0..1]; if($b[0] -ne 0x4D -or $b[1] -ne 0x5A){ Write-Host ('[ERROR] Cabecera PE invalida: ' + $p); exit 4 }; Write-Host ('[OK] ' + $f.Name + ' (' + [math]::Round($f.Length/1MB,2) + ' MB)') }"
if errorlevel 1 (
  set "ERR_STEP=[6/6] Verificacion PE de Setup/Portable"
  set "ERR_FIX=Alguno de los ejecutables no se genero correctamente. Revisa %LOG%."
  goto :err
)

echo [%TIME%] COMPLETADO: Setup.exe + Portable.exe >> "%LOG%"
echo.
echo =================================================================
echo   LISTO! Archivos verificados en la carpeta release\:
echo   - NOVA SCREEN Setup.exe    (instalador con accesos directos)
echo   - NOVA SCREEN Portable.exe (version portable sin instalar)
echo =================================================================
if exist "release" start "" explorer.exe "release"
pause
exit /b 0

:err
echo [%TIME%] FALLO en %ERR_STEP% >> "%LOG%"
echo.
echo =================================================================
echo   ERROR - NO SE COMPLETO LA COMPILACION
echo   Paso fallido : %ERR_STEP%
echo   Solucion     : %ERR_FIX%
echo   Registro     : %LOG%
echo =================================================================
pause
exit /b 1
