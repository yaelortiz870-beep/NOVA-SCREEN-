# NOVA SCREEN — Aplicación de escritorio para Windows 10/11 (x64)

Este repositorio conserva la interfaz React/Vite y la integración Electron del proyecto. GitHub Actions compila dos archivos para Windows x64: el instalador NSIS y la aplicación portable.

## Requisitos para compilar en GitHub

No necesitas instalar Node.js, Electron ni herramientas de programación en tu computadora. GitHub Actions utiliza un servidor Windows y Node.js 22.16.0. La versión instalada de NOVA SCREEN funciona como aplicación de escritorio independiente.

## Subir el proyecto a GitHub

1. Descarga y descomprime el ZIP completo.
2. Crea un repositorio en GitHub.
3. Sube la carpeta `NOVA-SCREEN-Windows-Complete (1)` completa a la raíz del repositorio, conservando ese nombre exacto. La ruta esperada debe ser `NOVA-SCREEN-Windows-Complete (1)/package.json`.
4. Confirma los cambios en la rama `main`.

## Iniciar la compilación

1. Entra al repositorio y abre **Actions**.
2. Selecciona **Build NOVA SCREEN for Windows**.
3. Pulsa **Run workflow** y confirma la ejecución en la rama `main`.
4. También se inicia automáticamente cuando se actualiza `main`.

El workflow instala las dependencias, compila Vite y ejecuta Electron Builder en `windows-latest`. Comprueba que ambos ejecutables existan antes de publicarlos.

## Descargar los ejecutables

Cuando la ejecución termine correctamente:

1. Abre la ejecución completada dentro de **Actions**.
2. Busca la sección **Artifacts**.
3. Descarga **NOVA-SCREEN-Windows-x64** y descomprímelo.
4. Encontrarás:
   - `NOVA SCREEN Setup.exe`: instalador normal, permite elegir la carpeta y crea accesos directos en Escritorio y menú Inicio.
   - `NOVA SCREEN Portable.exe`: ejecutable portable, no requiere instalación.

La desinstalación NSIS no elimina automáticamente los datos personales guardados en el perfil del usuario.

## Desarrollo local (opcional)

Con Node.js 22.16.0 o compatible instalado:

```bash
npm install
npm run dev
npm run electron:dev
npm run build
npm run build:win
```

`npm run electron:dev` inicia Vite y Electron conjuntamente. `npm run build:win` genera ambos destinos x64 dentro de `release/`.

## Funciones y permisos

Se conserva la API `window.novaDesktop` del preload y sus canales IPC. La ventana mantiene `contextIsolation: true` y `nodeIntegration: false`. Los permisos del renderer se limitan a medios, captura de pantalla, pantalla completa y bloqueo del puntero; cualquier permiso no incluido se rechaza. La captura de audio loopback depende del soporte de Electron y Windows.

## Comprobaciones

El workflow comprueba la presencia de `package.json`, `package-lock.json`, `electron/main.cjs`, `electron/preload.cjs`, el icono, `dist/index.html` y los dos EXE. La compilación real de Windows y la ejecución funcional de cámara, micrófono, audio loopback, grabación, bandeja y atajos deben validarse en el runner Windows y en equipos Windows 10/11.
