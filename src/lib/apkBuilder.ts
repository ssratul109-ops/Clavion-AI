import JSZip from 'jszip';

export interface AndroidApkKitOptions {
  appUrl: string;
  packageId?: string;
  appName?: string;
  shortName?: string;
}

export function sanitizeAndroidPackageId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '');
  if (!cleaned || !cleaned.includes('.')) {
    return 'ai.clavion.twa';
  }
  const parts = cleaned.split('.').map((seg) => (/^[a-z]/.test(seg) ? seg : `a${seg}`));
  return parts.join('.').slice(0, 80);
}

export function normalizePublicHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    return parsed.origin;
  } catch {
    return trimmed;
  }
}

export function isAiStudioPrivatePreviewHost(rawUrl: string): boolean {
  try {
    const host = new URL(normalizePublicHttpsUrl(rawUrl)).hostname;
    return /ais-(?:dev|pre)-.*\.run\.app$/i.test(host) || host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

export function buildPwabuilderUrl(appUrl: string): string {
  const origin = normalizePublicHttpsUrl(appUrl) || 'https://clavion.app';
  return `https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(origin)}`;
}

async function fetchBinaryAsset(path: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

export async function downloadAndroidApkKitZip(options: AndroidApkKitOptions): Promise<void> {
  const origin = normalizePublicHttpsUrl(options.appUrl) || window.location.origin;
  const host = (() => {
    try {
      return new URL(origin).host;
    } catch {
      return 'clavion.app';
    }
  })();

  const packageId = sanitizeAndroidPackageId(options.packageId || 'ai.clavion.twa');
  const appName = (options.appName || 'Clavion AI').trim();
  const shortName = (options.shortName || 'Clavion').trim().slice(0, 12);

  const zip = new JSZip();

  const twaManifest = {
    packageId,
    host,
    name: appName,
    launcherName: shortName,
    display: 'standalone',
    themeColor: '#121214',
    themeColorDark: '#121214',
    navigationColor: '#121214',
    navigationColorDark: '#121214',
    navigationDividerColor: '#1E293B',
    navigationDividerColorDark: '#1E293B',
    backgroundColor: '#121214',
    enableNotifications: true,
    startUrl: '/',
    iconUrl: `${origin}/pwa-512x512.png`,
    maskableIconUrl: `${origin}/pwa-maskable-512x512.png`,
    monochromeIconUrl: `${origin}/pwa-192x192.png`,
    splashScreenFadeOutDuration: 300,
    signingKey: {
      path: './android.keystore',
      alias: 'clavion',
    },
    appVersionName: '1.0.0',
    appVersionCode: 1,
    shortcuts: [
      {
        name: 'New Chat',
        shortName: 'Chat',
        url: `${origin}/`,
        chosenIconUrl: `${origin}/pwa-192x192.png`,
      },
      {
        name: 'Web Research',
        shortName: 'Research',
        url: `${origin}/?mode=research`,
        chosenIconUrl: `${origin}/pwa-192x192.png`,
      },
      {
        name: 'Live Studio',
        shortName: 'Live',
        url: `${origin}/?studio=1`,
        chosenIconUrl: `${origin}/pwa-192x192.png`,
      },
    ],
    generatorApp: 'clavion-apk-kit',
    webManifestUrl: `${origin}/manifest.webmanifest`,
    fallbackType: 'customtabs',
    features: {},
    alphaDependencies: { enabled: false },
    enableSiteSettingsShortcut: true,
    isChromeOSOnly: false,
    isMetaQuest: false,
    minSdkVersion: 23,
    orientation: 'default',
  };

  const assetLinks = [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: packageId,
        sha256_cert_fingerprints: [
          'REPLACE_WITH_SHA256_FROM_KEYTOOL_OR_PWABUILDER',
        ],
      },
    },
  ];

  const buildScript = `#!/usr/bin/env bash
set -euo pipefail

echo "=== Clavion AI Android APK Builder (Bubblewrap TWA) ==="
echo "Target Host: ${origin}"
echo "Package ID : ${packageId}"

if ! command -v npx >/dev/null 2>&1; then
  echo "Error: Node.js / npx is required. Install Node 18+ first."
  exit 1
fi

if [ ! -f "./app/build.gradle" ]; then
  echo "Initializing Android TWA project from ${origin}/manifest.webmanifest ..."
  npx --yes @bubblewrap/cli init --manifest="${origin}/manifest.webmanifest"
fi

echo "Updating & Building signed release APK..."
npx --yes @bubblewrap/cli update
npx --yes @bubblewrap/cli build

echo ""
echo "APK built! Look for app-release-signed.apk in this directory."
echo "Install on connected phone via: adb install -r app-release-signed.apk"
`;

  const readmeText = `CLAVION AI — ANDROID .APK DOWNLOAD & PHONE INSTALL GUIDE
==================================================================

Target Public App URL: ${origin}
Android Package ID   : ${packageId}

OPTION A — EASIEST WAY (NO CODING / NO ANDROID STUDIO NEEDED):
1. Deploy/Publish Clavion publicly so "${origin}/manifest.webmanifest" opens WITHOUT a Google login gate.
2. Open: https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(origin)}
3. Click "Package for Stores" -> "Android" -> "Generate Package".
4. Download the generated ZIP file — inside it you will find "Clavion.apk" (signed APK) AND "assetlinks.json".
5. Send the ".apk" file to your Android phone (WhatsApp / Telegram / Google Drive / USB), tap it, allow "Install unknown apps", and install!
6. Optional (to hide the tiny Chrome address bar inside the APK):
   Set environment variables ANDROID_TWA_PACKAGE_NAME="${packageId}" and ANDROID_TWA_SHA256="<fingerprint from PWABuilder readme>" on your Clavion server so /.well-known/assetlinks.json verifies automatically.

OPTION B — BUILD LOCALLY WITH BUBBLEWRAP CLI:
1. Extract this ZIP on any PC with Node.js + Java JDK 17 + Android SDK installed.
2. Run: chmod +x build-apk.sh && ./build-apk.sh
3. Transfer "app-release-signed.apk" to any Android phone and install.
`;

  zip.file('twa-manifest.json', JSON.stringify(twaManifest, null, 2));
  zip.file('.well-known/assetlinks.json', JSON.stringify(assetLinks, null, 2));
  zip.file('build-apk.sh', buildScript);
  zip.file('README-APK-GUIDE.txt', readmeText);

  const [icon192, icon512, iconMaskable] = await Promise.all([
    fetchBinaryAsset('/pwa-192x192.png'),
    fetchBinaryAsset('/pwa-512x512.png'),
    fetchBinaryAsset('/pwa-maskable-512x512.png'),
  ]);

  if (icon192) zip.file('icons/pwa-192x192.png', icon192);
  if (icon512) zip.file('icons/pwa-512x512.png', icon512);
  if (iconMaskable) zip.file('icons/pwa-maskable-512x512.png', iconMaskable);

  const blob = await zip.generateAsync({ type: 'blob' });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = 'clavion-android-apk-kit.zip';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
}
