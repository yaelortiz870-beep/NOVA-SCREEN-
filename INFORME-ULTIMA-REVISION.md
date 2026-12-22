# NOVA SCREEN — Informe de última revisión técnica

Fecha: 22 de diciembre de 2026

## Resumen

Se revisó el ZIP de proyecto existente y se corrigió un hallazgo adicional sin reconstruir la aplicación ni cambiar su diseño: en Electron, la vista previa posterior a la grabación ahora solicita el archivo guardado físicamente al proceso principal mediante IPC. El proceso principal solo permite leer rutas registradas como grabaciones de NOVA SCREEN o ubicadas dentro de la carpeta de grabaciones configurada. Si el archivo no existe o no puede leerse, la interfaz muestra el error y no presenta silenciosamente el Blob de IndexedDB como si fuera el archivo físico.

**No se certifica todavía la grabación real ni la compatibilidad Windows:** este entorno no tiene dependencias npm instaladas ni Electron/Windows para ejecutar captura de pantalla, audio, cámara o el empaquetador.

## Cambios realizados en esta última revisión

1. `electron/main.cjs`: al guardar una grabación se registra su ruta final en la configuración local; se añadió `nova:read-recording-file`, que verifica la ruta, existencia, tamaño y devuelve el contenido del archivo guardado para reproducirlo.
2. `electron/preload.cjs`: se expuso el método `readRecordingFile` por IPC.
3. `src/types/electron.d.ts`: se tipó el nuevo método del puente seguro.
4. `src/components/PlaybackModal.tsx`: en Electron y cuando existe `diskPath`, la vista previa carga el archivo físico; si falla, muestra el error. IndexedDB queda como vía para el modo web/no escritorio, no como sustituto silencioso del archivo de Windows.
5. `.github/workflows/build-windows.yml`: se actualizó el runner a Node.js 22, compatible con las versiones actuales de Vite 8 y los tipos Node requeridos por el proyecto.

No se eliminaron secciones ni se modificó el diseño.

## Pruebas aprobadas en este entorno

| Prueba | Resultado | Evidencia/alcance |
|---|---|---|
| Integridad del ZIP recibido | APROBADA | `unzip -t` terminó sin errores. |
| Sintaxis Node de `electron/main.cjs` | APROBADA | `node --check`. |
| Sintaxis Node de `electron/preload.cjs` | APROBADA | `node --check`. |
| Parseo de `package.json` | APROBADA | `python -m json.tool`. |
| Parseo de `electron-builder.json` | APROBADA | `python -m json.tool`. |
| Sintaxis TS/TSX | APROBADA PARCIAL | Se puede transpilar sintácticamente con TypeScript `transpileModule`; no equivale a type-check. |
| Revisión de cableado de captura | APROBADA POR INSPECCIÓN | Código enlaza `desktopCapturer`, IPC, `getDisplayMedia`, `MediaRecorder` y escritura física. No prueba hardware/runtime. |
| Revisión de fondos de cámara | APROBADA POR INSPECCIÓN | El compositor dibuja fondos/segmentación en canvas que se incluye en el stream grabado cuando `includeInRecording` está activo. |
| Workflow y objetivos de empaquetado | APROBADA POR INSPECCIÓN | Workflow instala Electron/electron-builder y FFmpeg/FFprobe, ejecuta lint/build y solicita NSIS x64 + portable x64; verifica presencia y cabecera MZ. |
| ZIP final actualizado | APROBADA | Verificado con `unzip -t` después de crear el paquete. |

## Pruebas pendientes / no aprobadas

| Prueba | Estado | Motivo |
|---|---|---|
| `npm run lint` / TypeScript completo | PENDIENTE | `tsc --noEmit` no pudo resolver `vite/client` porque no se instalaron dependencias. |
| `npm run build` / Vite | PENDIENTE | Requiere dependencias instaladas. El `dist/` del ZIP es un artefacto anterior y no se declara actualizado. |
| REC iniciar/detener grabación real | PENDIENTE | No se ejecutó Electron en un escritorio con pantalla real. |
| Guardado físico en carpeta Windows | PENDIENTE | El código escribe por IPC, pero no se generó un archivo real en Windows durante esta sesión. |
| Reproducción del archivo físico | PENDIENTE | Se corrigió el camino de código; falta probarlo con un archivo real guardado en Windows. |
| Cámara y micrófono | PENDIENTE | Requiere cámara y micrófono reales y permisos Windows. |
| Audio del sistema / loopback | PENDIENTE | Requiere Electron en Windows y una fuente con audio. |
| Selector de pantallas y ventanas | PENDIENTE | `desktopCapturer.getSources` e IPC están conectados en código; falta probar con monitores/ventanas reales. |
| Fondos y eliminación de fondo en vídeo | PENDIENTE | El compositor está conectado al canvas grabado; MediaPipe descarga WASM/modelo desde CDN y depende de Internet. Falta validar la salida visual real. |
| GitHub Actions generando `NOVA SCREEN Setup.exe` y `NOVA SCREEN Portable.exe` | PENDIENTE | No se ejecutó el workflow en GitHub Actions. El YAML y `electron-builder.json` se revisaron estáticamente. |
| Instalación/desinstalación en Windows 10/11 | PENDIENTE | Requiere PC Windows real. |

## Nota sobre instalación de dependencias

Se intentó `npm install --no-audit --no-fund --prefer-offline`, pero excedió el límite de tiempo del entorno. El TypeScript global pudo iniciarse, pero `tsc --noEmit` se detuvo porque no existe `vite/client` sin las dependencias del proyecto. Por tanto, no se declara aprobado el chequeo completo ni la compilación Vite.

## Cómo probar el instalador

1. Extraer el ZIP final y subir todos los archivos a un repositorio GitHub en `main` o `master`.
2. Abrir **Actions** y ejecutar **Build Windows Installer (NOVA SCREEN Setup.exe + Portable.exe)**.
3. Confirmar que el job termine en verde y descargar `NOVA-SCREEN-Windows-EXE-and-Portable`.
4. En Windows 10/11, instalar `NOVA SCREEN Setup.exe`, iniciar REC, grabar una pantalla/ventana con micrófono y audio del sistema, detener y comprobar que el vídeo exista en la carpeta, que la vista previa lo reproduzca, y que el historial siga disponible tras reiniciar.
5. Probar la cámara con fondo original, desenfoque, imagen propia y segmentación con Internet disponible.

**Conclusión:** el ZIP fuente está revisado, la vista previa de escritorio se corrigió para leer el archivo físico y el pipeline está preparado por configuración. El producto no está certificado como funcional en Windows hasta ejecutar el workflow y completar las pruebas de hardware y reproducción indicadas.
