# NOVA SCREEN — Informe de auditoría técnica

Fecha: 22 de diciembre de 2026

## Alcance y resultado

Se inspeccionó el ZIP original `NOVA-SCREEN-Windows-Complete.zip` y se aplicaron correcciones conservadoras sobre ese mismo proyecto. No se creó una aplicación nueva ni se reemplazó la arquitectura.

**Resultado general: proyecto fuente estructurado y corregido parcialmente; todavía NO certificado como aplicación Windows funcional.** La captura real de pantalla, audio, cámara, guardado físico y empaquetado Windows requieren ejecución en Electron/Windows y no se deben considerar aprobados por esta auditoría estática.

## Inventario

- ZIP original: 60 archivos; 7,424,019 bytes descomprimidos.
- El test de integridad `unzip -t` terminó con `No errors detected in compressed data`.
- Arquitectura detectada: React 19 + TypeScript + Vite 8; Electron CommonJS en `electron/main.cjs` y `electron/preload.cjs`.
- Componentes principales: `RecorderDeck`, `DesktopSourcePickerModal`, `FloatingBar`, `PlaybackModal`, `HistoryPanel`, `SettingsView`, `WebcamStudioModal`, `VideoEditor`.
- Persistencia local: IndexedDB para grabaciones y localStorage para preferencias.
- Empaquetado: `electron-builder.json`, NSIS x64 y Portable x64.
- Automatización: `.github/workflows/build-windows.yml` ya existía; se añadió una validación TypeScript antes del build.

## Problemas encontrados y correcciones

1. **Permisos Chromium demasiado permisivos.** Los handlers de permisos aprobaban todos los permisos debido a una condición `|| true` y un `return true` incondicional. Se corrigió para permitir solo permisos de medios/captura y los permisos explícitos usados por la app.
2. **Guardado físico silencioso.** Si IPC fallaba al guardar el vídeo en la carpeta de Windows, el error se ocultaba y la interfaz podía mostrar un mensaje genérico de guardado. Ahora se muestra claramente si solo quedó la copia del historial y no se guardó el archivo físico.
3. **Grabación vacía.** Se podía continuar con un Blob de cero bytes. Ahora se rechaza como resultado vacío y no se presenta como grabación válida.
4. **Errores de MediaRecorder.** No había un manejador explícito `onerror`. Se añadió limpieza de recursos y notificación visible del error.
5. **Audio no disponible.** Los fallos de micrófono se ignoraban y la ausencia de pista de audio del sistema podía pasar desapercibida. Ahora se muestra una advertencia cuando Windows no entrega esas pistas.
6. **Validación del archivo IPC.** El proceso principal ahora comprueba que el payload de vídeo sea un buffer válido y no esté vacío antes de escribirlo.
7. **Controles de demostración.** Se retiraron de la interfaz los botones que generaban un clip sintético de muestra en Historial y Editor, junto con su generador y textos asociados. La acción principal de captura real sigue siendo REC.
8. **Identidad del paquete.** Se cambió el nombre npm genérico `react-example` a `nova-screen` y la versión `0.0.0` a `1.0.0`.
9. **Workflow de Windows.** Se añadió `npm run lint` antes de compilar el renderer, para que GitHub Actions no dependa solo de que Vite transpile los archivos.

## Funciones verificadas mediante inspección de código

- `desktopCapturer.getSources({ types: ['screen', 'window'] })` está implementado en el proceso principal y se expone por IPC/preload.
- El selector de fuentes solicita las pantallas y ventanas, muestra miniaturas y permite actualizar la lista.
- La selección se envía al proceso principal con `nova:set-pending-source`.
- `session.setDisplayMediaRequestHandler` conecta la fuente elegida con `getDisplayMedia`; en Windows solicita audio loopback cuando `request.audioRequested` lo pide.
- Hay ruta alternativa Electron `getUserMedia` con `chromeMediaSource` y `chromeMediaSourceId`.
- `MediaRecorder` recibe el flujo final, agrega fragmentos y al detenerse construye el Blob.
- El IPC `nova:save-recording` escribe el archivo en disco y puede intentar conversión WebM a MP4 si FFmpeg está disponible.
- La captura PNG usa un flujo independiente y `nova:save-screenshot`.
- La cámara usa `getUserMedia`; el vídeo de cámara puede componerse en un canvas y mezclarse con la captura antes de grabar.
- Los fondos (desenfoque, color, degradado, imagen y segmentación) están implementados en el compositor. La segmentación MediaPipe descarga WASM/modelo desde CDN, por lo que depende de Internet salvo que esos recursos se empaqueten localmente.
- Existe vista de reproducción posterior con nombre, duración, tamaño, reproducción, abrir ubicación, volver a grabar y acceso al editor.
- El reproductor consulta la copia Blob de IndexedDB, que procede de los mismos datos capturados que se envían a disco; no vuelve a abrir el archivo desde su ruta física.
- Historial y preferencias se guardan localmente.
- La barra flotante, configuración, cámara, micrófono, audio del sistema y editor están presentes en el código.

## Pruebas ejecutadas realmente en este entorno

| Prueba | Resultado | Alcance |
|---|---|---|
| Integridad del ZIP original (`unzip -t`) | APROBADA | Comprueba la estructura comprimida, no la ejecución de la app. |
| Sintaxis Node de `electron/main.cjs` | APROBADA | `node --check`. |
| Sintaxis Node de `electron/preload.cjs` | APROBADA | `node --check`. |
| JSON de `package.json` y `electron-builder.json` | APROBADA | Parseo JSON. |
| Sintaxis TS/TSX | APROBADA | Se analizaron 21 archivos con `transpileModule`; no es type-check completo. |
| TypeScript completo (`tsc --noEmit`) | BLOQUEADA | Falta `vite/client` porque las dependencias no pudieron instalarse. |
| Instalación npm | NO COMPLETADA | `npm install --no-audit --no-fund` excedió el tiempo disponible. |
| Build Vite | NO EJECUTADO | Requiere dependencias instaladas. La carpeta `dist/` incluida es la compilación que venía en el ZIP original y no contiene las correcciones de esta auditoría; el workflow debe regenerarla. |
| Electron ejecutándose | NO EJECUTADO | No se inició la app en este entorno. |
| Captura de pantalla real | PENDIENTE | No se autorizó/ejecutó una captura real del escritorio. |
| Captura de audio loopback y micrófono | PENDIENTE | Requiere Electron y dispositivos Windows reales. |
| Guardado de vídeo en disco y reproducción | PENDIENTE | Requiere ejecución real y comprobar el archivo generado. |
| Instalador NSIS y Portable x64 | PENDIENTE | Requiere runner/PC Windows. |

## Pendiente de probar en Windows 10/11

1. Instalar con `NOVA SCREEN Setup.exe`, comprobar accesos directos, menú Inicio y desinstalador.
2. Enumerar monitores y ventanas con el selector nativo.
3. Grabar pantalla completa y una ventana; detener desde REC y desde la barra flotante.
4. Comprobar vídeo guardado en `Videos\NOVA SCREEN`, tamaño mayor que cero y reproducción.
5. Comprobar audio del sistema (WASAPI loopback) y micrófono por separado y mezclados.
6. Probar captura PNG independiente.
7. Probar webcam, fondos y segmentación; comprobar el comportamiento sin Internet.
8. Probar historial después de cerrar y volver a abrir la app.
9. Comprobar edición y exportación de una grabación real.
10. Revisar `nova-startup.log` si alguna función falla.

## Notas técnicas

- `npm run build` es el build Vite; Vite no sustituye el chequeo TypeScript. El workflow ahora ejecuta `npm run lint` antes del build.
- El workflow instala Electron/electron-builder y FFmpeg/FFprobe durante el trabajo de Windows. El ZIP no contiene un instalador `.exe` generado. Como no se pudo instalar npm aquí, `dist/` conserva el bundle anterior; no ejecutar el Electron local sin recompilar primero con `npm run build`.
- `MediaRecorder` puede elegir WebM si el runtime no soporta MP4 nativo. La conversión MP4 depende de FFmpeg; si falla, debe conservarse el WebM.
- `SettingsView` contiene una opción de restaurar preferencias por defecto; no es un botón RESET de grabación. El panel REC conserva REC/STOP y captura PNG separada.
- No se han cambiado proyectos de Firebase, cuentas, ni datos externos.

## Cómo generar el instalador

1. Sube el contenido completo de este ZIP a un repositorio GitHub (rama `main` o `master`).
2. Abre **Actions** y ejecuta **Build Windows Installer (NOVA SCREEN Setup.exe + Portable.exe)**.
3. Espera a que el workflow termine correctamente y descarga el artefacto `NOVA-SCREEN-Windows-EXE-and-Portable`.
4. Antes de distribuirlo, realiza las pruebas Windows 10/11 enumeradas arriba.

**No declarar grabación, audio, cámara ni compatibilidad Windows como probados hasta completar esas pruebas en Windows.**
