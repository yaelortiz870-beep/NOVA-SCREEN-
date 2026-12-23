import JSZip from 'jszip';
import type { AppSettings } from '../types';
import { triggerDownload } from './storage';

// Real source files imported via Vite ?raw so the dynamic ZIP is complete & npx-free.
// NOTE: Do NOT import dotfiles (like .github/workflows/*.yml) or public/* files via ?raw,
// because Vite/GitHub uploads may omit or isolate dotfiles and break `npm run build:win`.
import rawMainCjs from '../../electron/main.cjs?raw';
import rawPreloadCjs from '../../electron/preload.cjs?raw';
import rawBuilderJson from '../../electron-builder.json?raw';
import rawBuildBat from '../../build-windows.bat?raw';
import rawOpenBat from '../../Abrir-NOVA-SCREEN.bat?raw';
import rawReadmeWin from '../../README-WINDOWS.md?raw';
import rawPackageJson from '../../package.json?raw';
import rawTsConfig from '../../tsconfig.json?raw';
import rawViteConfig from '../../vite.config.ts?raw';
import rawIndexHtml from '../../index.html?raw';

import rawIndexCss from '../index.css?raw';
import rawMainTsx from '../main.tsx?raw';
import rawTypesTs from '../types.ts?raw';
import rawElectronDts from '../types/electron.d.ts?raw';
import rawI18nTs from '../i18n.ts?raw';
import rawStorageTs from './storage.ts?raw';
import rawRecorderTs from './recorder.ts?raw';
import rawSegmenterTs from './personSegmenter.ts?raw';

import rawNovaLogo from '../components/NovaLogo.tsx?raw';
import rawToggleSwitch from '../components/ToggleSwitch.tsx?raw';
import rawCustomRegion from '../components/CustomRegionModal.tsx?raw';
import rawWebcamStudio from '../components/WebcamStudioModal.tsx?raw';
import rawWebcamOverlay from '../components/WebcamFloatingOverlay.tsx?raw';
import rawDesktopPicker from '../components/DesktopSourcePickerModal.tsx?raw';
import rawRecorderDeck from '../components/RecorderDeck.tsx?raw';
import rawFloatingBar from '../components/FloatingBar.tsx?raw';
import rawHistoryPanel from '../components/HistoryPanel.tsx?raw';
import rawPlaybackModal from '../components/PlaybackModal.tsx?raw';
import rawVideoEditor from '../components/VideoEditor.tsx?raw';
import rawSettingsView from '../components/SettingsView.tsx?raw';
import rawExportModal from '../components/ProjectExportModal.tsx?raw';
import rawAppTsx from '../App.tsx?raw';

// Embedded copy of public/assets/nova-screen-icon.svg (avoids fragile public/* ?raw import in Vite)
const NOVA_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="novaGrad" x1="64" y1="64" x2="448" y2="448" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#22FF88"/>
      <stop offset="100%" stop-color="#00D4C8"/>
    </linearGradient>
    <radialGradient id="novaBg" cx="50%" cy="35%" r="70%">
      <stop offset="0%" stop-color="#142026"/>
      <stop offset="100%" stop-color="#05080B"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#novaBg)"/>
  <rect x="20" y="20" width="472" height="472" rx="96" stroke="url(#novaGrad)" stroke-width="6" stroke-opacity="0.35"/>
  <path d="M128 192V148C128 136.954 136.954 128 148 128H192" stroke="url(#novaGrad)" stroke-width="24" stroke-linecap="round"/>
  <path d="M320 128H364C375.046 128 384 136.954 384 148V192" stroke="url(#novaGrad)" stroke-width="24" stroke-linecap="round"/>
  <path d="M384 320V364C384 375.046 375.046 384 364 384H320" stroke="url(#novaGrad)" stroke-width="24" stroke-linecap="round"/>
  <path d="M192 384H148C136.954 384 128 375.046 128 364V320" stroke="url(#novaGrad)" stroke-width="24" stroke-linecap="round"/>
  <circle cx="256" cy="256" r="82" stroke="#FFFFFF" stroke-width="18" stroke-opacity="0.92"/>
  <circle cx="256" cy="256" r="42" fill="url(#novaGrad)"/>
</svg>
`;

// Embedded copy of .github/workflows/build-windows.yml so Vite never depends on an external YAML dotfile.
// Exported ZIPs still include .github/workflows/build-windows.yml verbatim.
const BUILD_WINDOWS_WORKFLOW_YML = `name: Build Windows Installer (NOVA SCREEN Setup.exe + Portable.exe)

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

env:
  CSC_IDENTITY_AUTO_DISCOVERY: 'false'
  DEBUG: 'electron-builder'

jobs:
  build-windows:
    runs-on: windows-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js 22 (required by Vite 8)
        uses: actions/setup-node@v4
        with:
          node-version: 22

      - name: Verify repository root and required files
        shell: pwsh
        run: |
          Write-Host "Working directory: $(Get-Location)"
          $required = @(
            "package.json",
            "electron-builder.json",
            "vite.config.ts",
            "index.html",
            "electron/main.cjs",
            "electron/preload.cjs",
            "public/assets/nova-screen-icon.ico",
            "public/assets/nova-screen-icon.png"
          )
          foreach ($f in $required) {
            if (!(Test-Path -LiteralPath $f)) {
              throw "Missing required project file at repository root: $f"
            }
          }
          node -v
          npm.cmd -v

      - name: Install dependencies
        run: npm.cmd install --no-audit --no-fund --loglevel=info

      - name: Install bundled FFmpeg & FFprobe binaries for Windows
        run: npm.cmd install --save-exact ffmpeg-static ffprobe-static --no-audit --no-fund --loglevel=info

      - name: Verify bundled ffmpeg.exe & ffprobe.exe exist
        shell: pwsh
        run: |
          $ff = node -e "console.log(require('ffmpeg-static') || '')"
          $fp = node -e "console.log(require('ffprobe-static').path || '')"
          if (!$ff -or !(Test-Path -LiteralPath $ff)) { throw "Missing bundled ffmpeg.exe at: $ff" }
          if (!$fp -or !(Test-Path -LiteralPath $fp)) { throw "Missing bundled ffprobe.exe at: $fp" }
          Write-Host "Found ffmpeg: $ff"
          Write-Host "Found ffprobe: $fp"
          & $ff -version | Select-Object -First 1
          & $fp -version | Select-Object -First 1

      - name: Install Electron & electron-builder locally
        run: npm.cmd install -D electron electron-builder --no-audit --no-fund --loglevel=info

      - name: Type-check and build renderer bundle
        shell: pwsh
        run: |
          npm.cmd run lint
          npm.cmd run build
          if (!(Test-Path -LiteralPath "dist/index.html")) {
            throw "Vite build did not produce dist/index.html"
          }

      - name: Build Windows NSIS Setup.exe & Portable.exe (without NPX)
        shell: cmd
        run: |
          call node_modules\\.bin\\electron-builder.cmd --win --x64 --config electron-builder.json --publish never
          if errorlevel 1 (
            echo [WARN] Retrying without executable signing/editing...
            call node_modules\\.bin\\electron-builder.cmd --win --x64 --config electron-builder.json --publish never --config.win.signAndEditExecutable=false
            if errorlevel 1 exit /b 1
          )

      - name: Verify Setup.exe and Portable.exe exist, size is valid, and PE header is valid
        shell: pwsh
        run: |
          foreach ($exe in @("release/NOVA SCREEN Setup.exe", "release/NOVA SCREEN Portable.exe")) {
            if (!(Test-Path -LiteralPath $exe)) { throw "Missing executable: $exe" }
            $item = Get-Item -LiteralPath $exe
            $mb = [math]::Round($item.Length / 1MB, 2)
            if ($item.Length -lt 40000000) { throw "$exe too small: $mb MB" }
            $bytes = [System.IO.File]::ReadAllBytes($item.FullName)
            if ($bytes[0] -ne 0x4D -or $bytes[1] -ne 0x5A) { throw "$exe invalid PE MZ header" }
            Write-Host "Verified valid Windows executable: $exe ($mb MB)"
          }

      - name: Upload NOVA SCREEN Setup.exe & Portable.exe
        uses: actions/upload-artifact@v4
        with:
          name: NOVA-SCREEN-Windows-EXE-and-Portable
          path: |
            release/NOVA SCREEN Setup.exe
            release/NOVA SCREEN Portable.exe
          if-no-files-found: error
`;

export function downloadNovaIconSvg(): void {
  const blob = new Blob([NOVA_ICON_SVG], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, 'nova-screen-icon.svg');
}

export async function downloadProjectBundleZip(settings: AppSettings): Promise<void> {
  const zip = new JSZip();

  // Root configs & Windows packaging scripts (no npx)
  zip.file('package.json', rawPackageJson);
  zip.file('tsconfig.json', rawTsConfig);
  zip.file('vite.config.ts', rawViteConfig);
  zip.file('index.html', rawIndexHtml);
  zip.file('electron-builder.json', rawBuilderJson);
  zip.file('build-windows.bat', rawBuildBat);
  zip.file('Abrir-NOVA-SCREEN.bat', rawOpenBat);
  zip.file('README-WINDOWS.md', rawReadmeWin);
  zip.file('.github/workflows/build-windows.yml', BUILD_WINDOWS_WORKFLOW_YML);

  // Electron Windows desktop main & preload
  zip.file('electron/main.cjs', rawMainCjs);
  zip.file('electron/preload.cjs', rawPreloadCjs);

  // Official vector & raster icons + saved configuration
  zip.file('public/assets/nova-screen-icon.svg', NOVA_ICON_SVG);
  zip.file(
    'config/nova-settings.json',
    JSON.stringify({ app: 'NOVA SCREEN', exportedAt: new Date().toISOString(), settings }, null, 2)
  );

  // Full live React/TypeScript source code
  zip.file('src/index.css', rawIndexCss);
  zip.file('src/main.tsx', rawMainTsx);
  zip.file('src/App.tsx', rawAppTsx);
  zip.file('src/types.ts', rawTypesTs);
  zip.file('src/types/electron.d.ts', rawElectronDts);
  zip.file('src/i18n.ts', rawI18nTs);
  zip.file('src/lib/storage.ts', rawStorageTs);
  zip.file('src/lib/recorder.ts', rawRecorderTs);
  zip.file('src/lib/personSegmenter.ts', rawSegmenterTs);

  zip.file('src/components/NovaLogo.tsx', rawNovaLogo);
  zip.file('src/components/ToggleSwitch.tsx', rawToggleSwitch);
  zip.file('src/components/CustomRegionModal.tsx', rawCustomRegion);
  zip.file('src/components/WebcamStudioModal.tsx', rawWebcamStudio);
  zip.file('src/components/WebcamFloatingOverlay.tsx', rawWebcamOverlay);
  zip.file('src/components/DesktopSourcePickerModal.tsx', rawDesktopPicker);
  zip.file('src/components/RecorderDeck.tsx', rawRecorderDeck);
  zip.file('src/components/FloatingBar.tsx', rawFloatingBar);
  zip.file('src/components/HistoryPanel.tsx', rawHistoryPanel);
  zip.file('src/components/PlaybackModal.tsx', rawPlaybackModal);
  zip.file('src/components/VideoEditor.tsx', rawVideoEditor);
  zip.file('src/components/SettingsView.tsx', rawSettingsView);
  zip.file('src/components/ProjectExportModal.tsx', rawExportModal);

  // Include binary Windows ICO/PNG icons & studio background JPGs
  const binaryPaths: Array<{ url: string; dest: string }> = [
    { url: './assets/nova-screen-icon.ico', dest: 'public/assets/nova-screen-icon.ico' },
    { url: './assets/nova-screen-icon.png', dest: 'public/assets/nova-screen-icon.png' },
    {
      url: './src/assets/images/bg_studio_dark_1797888005472.jpg',
      dest: 'src/assets/images/bg_studio_dark_1797888005472.jpg',
    },
    {
      url: './src/assets/images/bg_minimal_desk_1797888005736.jpg',
      dest: 'src/assets/images/bg_minimal_desk_1797888005736.jpg',
    },
    {
      url: './src/assets/images/bg_abstract_nova_1797888006322.jpg',
      dest: 'src/assets/images/bg_abstract_nova_1797888006322.jpg',
    },
  ];

  await Promise.all(
    binaryPaths.map(async ({ url, dest }) => {
      try {
        const res = await fetch(url);
        if (res.ok) {
          const buf = await res.arrayBuffer();
          zip.file(dest, buf);
        }
      } catch {
        // skip if unavailable in preview
      }
    })
  );

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(zipBlob, 'NOVA-SCREEN-Windows-Complete.zip');
}
