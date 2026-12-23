import JSZip from 'jszip';
import type { AppSettings } from '../types';
import { triggerDownload } from './storage';

// Real source files imported via Vite ?raw so the fallback dynamic ZIP is also complete & npx-free
import rawMainCjs from '../../electron/main.cjs?raw';
import rawPreloadCjs from '../../electron/preload.cjs?raw';
import rawBuilderJson from '../../electron-builder.json?raw';
import rawBuildBat from '../../build-windows.bat?raw';
import rawOpenBat from '../../Abrir-NOVA-SCREEN.bat?raw';
import rawReadmeWin from '../../README-WINDOWS.md?raw';
const rawWorkflowYml = "name: Build Windows Installer (NOVA SCREEN Setup.exe + Portable.exe)\n\non:\n  workflow_dispatch:\n  push:\n    branches: [ main, master ]\n\nenv:\n  CSC_IDENTITY_AUTO_DISCOVERY: 'false'\n  DEBUG: 'electron-builder'\n\njobs:\n  build-windows:\n    runs-on: windows-latest\n    steps:\n      - name: Checkout repository\n        uses: actions/checkout@v4\n\n      - name: Setup Node.js\n        uses: actions/setup-node@v4\n        with:\n          node-version: 22\n\n      - name: Verify official Windows icons exist\n        shell: pwsh\n        run: |\n          if (!(Test-Path \"public/assets/nova-screen-icon.ico\")) { throw \"Missing nova-screen-icon.ico\" }\n          if (!(Test-Path \"public/assets/nova-screen-icon.png\")) { throw \"Missing nova-screen-icon.png\" }\n\n      - name: Install dependencies\n        run: npm.cmd install --no-audit --no-fund --loglevel=info\n\n      - name: Install bundled FFmpeg & FFprobe binaries for Windows\n        run: npm.cmd install --save-exact ffmpeg-static ffprobe-static --no-audit --no-fund --loglevel=info\n\n      - name: Verify bundled ffmpeg.exe & ffprobe.exe exist\n        shell: pwsh\n        run: |\n          $ff = \"node_modules/ffmpeg-static/ffmpeg.exe\"\n          $fp = \"node_modules/ffprobe-static/bin/win32/x64/ffprobe.exe\"\n          if (!(Test-Path $ff)) { throw \"Missing bundled ffmpeg.exe at $ff\" }\n          if (!(Test-Path $fp)) { throw \"Missing bundled ffprobe.exe at $fp\" }\n          & $ff -version | Select-Object -First 1\n          & $fp -version | Select-Object -First 1\n\n      - name: Install Electron & electron-builder locally\n        run: npm.cmd install -D electron electron-builder --no-audit --no-fund --loglevel=info\n\n      - name: TypeScript validation\n        run: npm.cmd run lint\n\n      - name: Build renderer bundle\n        run: npm.cmd run build\n\n      - name: Build Windows NSIS Setup.exe & Portable.exe (without NPX)\n        shell: cmd\n        run: node_modules\\.bin\\electron-builder.cmd --win --x64 --config electron-builder.json --publish never\n\n      - name: Verify Setup.exe and Portable.exe exist, size is valid, and PE header is valid\n        shell: pwsh\n        run: |\n          foreach ($exe in @(\"release/NOVA SCREEN Setup.exe\", \"release/NOVA SCREEN Portable.exe\")) {\n            if (!(Test-Path -LiteralPath $exe)) { throw \"Missing executable: $exe\" }\n            $item = Get-Item -LiteralPath $exe\n            $mb = [math]::Round($item.Length / 1MB, 2)\n            if ($item.Length -lt 40000000) { throw \"$exe too small: $mb MB\" }\n            $bytes = [System.IO.File]::ReadAllBytes($item.FullName)\n            if ($bytes[0] -ne 0x4D -or $bytes[1] -ne 0x5A) { throw \"$exe invalid PE MZ header\" }\n            Write-Host \"Verified valid Windows executable: $exe ($mb MB)\"\n          }\n\n      - name: Upload NOVA SCREEN Setup.exe & Portable.exe\n        uses: actions/upload-artifact@v4\n        with:\n          name: NOVA-SCREEN-Windows-EXE-and-Portable\n          path: |\n            release/NOVA SCREEN Setup.exe\n            release/NOVA SCREEN Portable.exe\n          if-no-files-found: error\n";
import rawPackageJson from '../../package.json?raw';
import rawTsConfig from '../../tsconfig.json?raw';
import rawViteConfig from '../../vite.config.ts?raw';
import rawIndexHtml from '../../index.html?raw';
import rawIconSvg from '../../public/assets/nova-screen-icon.svg?raw';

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

export function downloadNovaIconSvg(): void {
  const blob = new Blob([rawIconSvg], { type: 'image/svg+xml;charset=utf-8' });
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
  zip.file('.github/workflows/build-windows.yml', rawWorkflowYml);

  // Electron Windows desktop main & preload
  zip.file('electron/main.cjs', rawMainCjs);
  zip.file('electron/preload.cjs', rawPreloadCjs);

  // Official vector & raster icons + saved configuration
  zip.file('public/assets/nova-screen-icon.svg', rawIconSvg);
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
