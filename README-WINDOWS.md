# NOVA SCREEN — Proyecto de escritorio Windows

Este ZIP contiene el proyecto original React/Vite + Electron. No incluye un instalador `.exe` ya compilado. La carpeta `dist/` que viene incluida es la del ZIP original; las correcciones de esta auditoría están en `src/` y deben compilarse antes de ejecutar localmente.

## Generar instalador Windows x64

### GitHub Actions
1. Extrae el ZIP.
2. Sube todos los archivos y carpetas a un repositorio GitHub en la rama `main` o `master`.
3. Abre **Actions** → **Build Windows Installer (NOVA SCREEN Setup.exe + Portable.exe)** → **Run workflow**.
4. Descarga el artefacto `NOVA-SCREEN-Windows-EXE-and-Portable` cuando el workflow termine correctamente.

El workflow instala las dependencias, valida TypeScript, compila Vite e intenta generar el instalador NSIS y la versión portable para Windows x64.

### En un PC Windows
1. Instala Node.js 20 o posterior.
2. Extrae el ZIP completo con **Extraer todo**.
3. Ejecuta `build-windows.bat`.
4. Los archivos generados estarán en `release\`.

## Importante

La captura real de pantalla, audio del sistema, micrófono, cámara, guardado de archivos, instalación y desinstalación todavía deben probarse en Windows 10/11. Consulta `INFORME-AUDITORIA.md` para conocer qué comprobaciones se ejecutaron realmente y cuáles siguen pendientes.
