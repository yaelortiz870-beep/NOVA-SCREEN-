@echo off
setlocal
title NOVA SCREEN - Compilador de Instalador Windows (.EXE)
cd /d "%~dp0"

echo =========================================================
echo   NOVA SCREEN - Generador de instalador Windows (.EXE)
echo =========================================================
echo.
echo NOTA: Este script se usa UNA sola vez para compilar el
echo archivo "NOVA SCREEN Setup.exe" independiente. Una vez
echo generado, el instalador .exe funciona en cualquier PC
echo con Windows SIN instalar Node.js ni escribir comandos.
echo.

echo %CD% | findstr /I "\\AppData\\Local\\Temp\\" >nul
if not errorlevel 1 (
  echo [AVISO] Parece que abriste este archivo dentro del ZIP sin extraer.
  echo Haz clic derecho en el ZIP, elige "Extraer todo" y vuelve a ejecutarlo.
  echo.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Para compilar el .EXE por primera vez se necesita Node.js 20+.
  echo Descargalo desde: https://nodejs.org
  echo.
  echo Alternativa sin instalar Node.js: sube esta carpeta a GitHub y
  echo ejecuta la accion "Build Windows Installer" para descargar el .EXE.
  echo.
  pause
  exit /b 1
)

if not exist "package.json" (
  echo [ERROR] No se encontro package.json en esta carpeta.
  pause
  exit /b 1
)

echo [1/4] Instalando dependencias del proyecto...
call npm.cmd install --no-audit --no-fund
if errorlevel 1 goto :err

echo [2/3] Compilando interfaz de NOVA SCREEN...
call npm.cmd run build
if errorlevel 1 goto :err

echo [3/3] Empaquetando instalador y version portable (sin NPX)...
if not exist "node_modules\.bin\electron-builder.cmd" (
  echo [ERROR] No se encontro electron-builder en node_modules\.bin\
  goto :err
)
call "node_modules\.bin\electron-builder.cmd" --win --x64 --config electron-builder.json
if errorlevel 1 goto :err

echo.
echo =========================================================
echo   LISTO! Instalador generado en:
echo   release\NOVA SCREEN Setup.exe
 echo   release\NOVA SCREEN Portable.exe
echo =========================================================
if exist "release" start "" explorer.exe "release"
pause
exit /b 0

:err
echo.
echo Ocurrio un error durante la compilacion. Revisa el mensaje anterior.
pause
exit /b 1
