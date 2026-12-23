# NOVA SCREEN — Empaquetado completo para Windows (Setup.exe + Portable.exe + FFmpeg/FFprobe)

## Correcciones incluidas para evitar cierres inmediatos
1. **Rutas inicializadas dentro de `app.whenReady()`**: se eliminaron las llamadas a `app.getPath()` al nivel raíz en `electron/main.cjs` que podían fallar antes de iniciar Electron en Windows (por ejemplo, carpetas `Videos` redirigidas a OneDrive).
2. **Manejo global de errores visibles**: `uncaughtException`, `unhandledRejection`, `child-process-gone`, `did-fail-load` y `render-process-gone` ahora muestran un cuadro de error o pantalla de recuperación en español y escriben el detalle en `nova-startup.log`, en lugar de cerrar la ventana silenciosamente.
3. **Icono real fuera de `app.asar`**: `extraResources` copia `nova-screen-icon.ico` y `nova-screen-icon.png` a `resources/assets/` para que la ventana, barra de tareas, Alt+Tab y bandeja de Windows muestren siempre el icono oficial.
4. **FFmpeg y FFprobe integrados sin instalaciones externas**: `electron-builder.json` desempaqueta `ffmpeg-static` y `ffprobe-static` (`asarUnpack`) y `electron/main.cjs` los usa para convertir automáticamente grabaciones WebM a **MP4 real (H.264/AAC, `+faststart`)** y consultar metadatos con FFprobe. Si la conversión fallara, se conserva el `.webm` original para no perder nunca la grabación.
5. **Sin `npx` en ningún script** y con dos objetivos de salida para Windows x64:
   - **`release\NOVA SCREEN Setup.exe`** (instalador NSIS con menú Inicio, acceso directo de escritorio y desinstalador).
   - **`release\NOVA SCREEN Portable.exe`** (ejecutable portable sin instalación).

## Cómo generar los dos ejecutables reales
### Opción 1 — En la nube con GitHub Actions (`windows-latest`)
1. Sube el contenido de esta carpeta a un repositorio de GitHub.
2. Abre **Actions** → **`Build Windows Installer (NOVA SCREEN Setup.exe + Portable.exe)`** → **Run workflow**.
3. Al finalizar, descarga el artefacto **`NOVA-SCREEN-Windows-EXE-and-Portable`** (ya incluye FFmpeg y FFprobe internos; no hace falta Node.js ni FFmpeg en el PC del usuario final).

### Opción 2 — Una sola vez en tu PC con Windows
1. Haz clic derecho en el ZIP → **Extraer todo**.
2. Ejecuta **`build-windows.bat`** (requiere Node.js 20+ únicamente para compilar). Muestra los pasos `[1/6]` a `[6/6]` en vivo, guarda `build-windows.log` y verifica tamaño (`> 40 MB`) y cabecera PE (`MZ`) de ambos `.exe`.

## Pruebas pendientes en Windows físico
Las pruebas de instalación NSIS, creación de acceso directo en el escritorio, menú Inicio, desinstalación, ejecución de `ffmpeg.exe`/`ffprobe.exe` dentro de `app.asar.unpacked`, captura WASAPI loopback y reapertura del `.exe` solo pueden ejecutarse en un equipo o runner con Windows 10/11 real.
