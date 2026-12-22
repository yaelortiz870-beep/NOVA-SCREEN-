@echo off
setlocal
title NOVA SCREEN - Escritorio Windows
cd /d "%~dp0"

echo %CD% | findstr /I "\\AppData\\Local\\Temp\\" >nul
if not errorlevel 1 (
  echo [AVISO] Extrae primero el archivo ZIP completo ("Extraer todo") antes de abrir NOVA SCREEN.
  pause
  exit /b 1
)

if exist "release\NOVA SCREEN Setup.exe" (
  echo Abriendo el instalador oficial de NOVA SCREEN...
  start "" "release\NOVA SCREEN Setup.exe"
  exit /b 0
)

if exist "release\NOVA SCREEN Portable.exe" (
  echo Abriendo NOVA SCREEN Portable...
  start "" "release\NOVA SCREEN Portable.exe"
  exit /b 0
)

if exist "release\win-unpacked\NOVA SCREEN.exe" (
  echo Abriendo NOVA SCREEN...
  start "" "release\win-unpacked\NOVA SCREEN.exe"
  exit /b 0
)

if exist "node_modules\.bin\electron.cmd" (
  if exist "dist\index.html" (
    echo Abriendo NOVA SCREEN desde el entorno local...
    start "" "node_modules\.bin\electron.cmd" .
    exit /b 0
  )
)

echo.
echo Todavia no se ha generado el ejecutable de Windows en esta carpeta.
echo Para crear "NOVA SCREEN Setup.exe" y "NOVA SCREEN Portable.exe",
echo ejecuta "build-windows.bat" una sola vez o descarga el artefacto desde GitHub Actions.
echo.
pause
exit /b 1
