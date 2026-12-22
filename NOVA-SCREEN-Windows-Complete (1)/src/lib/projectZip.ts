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
import rawWorkflowYml from '../../.github/workflows/build-windows.yml?raw';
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
