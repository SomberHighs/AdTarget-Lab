import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { packager } from '@electron/packager';

const root = path.resolve(import.meta.dirname, '..');
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const PACKAGE_ENTRIES = ['/dist', '/electron', '/package.json'];

if (!existsSync(path.join(root, 'dist', 'index.html'))) {
  throw new Error('dist/index.html is missing. Run "npm run build" first.');
}
if (!existsSync(path.join(root, 'build', 'icon.ico'))) {
  throw new Error('build/icon.ico is missing. Run "npm run make:icon" first.');
}
const unitySource = path.join(root, 'unity', 'AdTargetTestGame');
if (!existsSync(unitySource)) {
  throw new Error('unity/AdTargetTestGame is missing.');
}

const outDir = path.join(root, 'release');
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

const electronVersion = pkg.devDependencies.electron.replace(/^[^\d]*/, '');

console.log(`Packaging AdTargetLab ${pkg.version} for Windows x64 with Electron ${electronVersion}...`);

const appPaths = await packager({
  dir: root,
  out: outDir,
  name: 'AdTargetLab',
  executableName: 'AdTargetLab',
  platform: 'win32',
  arch: 'x64',
  electronVersion,
  overwrite: true,
  asar: true,
  icon: path.join(root, 'build', 'icon.ico'),
  appVersion: pkg.version,
  appCopyright: 'Copyright (c) 2026 AdTarget Lab',
  win32metadata: {
    CompanyName: 'AdTarget Lab',
    FileDescription: 'AdTarget Lab - simulated ad targeting workbench',
    ProductName: 'AdTarget Lab',
    InternalName: 'AdTargetLab',
    OriginalFilename: 'AdTargetLab.exe',
    'requested-execution-level': 'asInvoker',
  },
  // Vite bundles the renderer and the main process uses only Electron and Node
  // built-ins. Copy only the built renderer, the Electron shell, and the app
  // manifest so source, tests, screenshots, and config stay out of the app.
  ignore: (file) => {
    if (!file) return false;
    return !PACKAGE_ENTRIES.some((entry) => file === entry || file.startsWith(`${entry}/`));
  },
});

const appDir = appPaths[0];
if (!appDir) throw new Error('Packager did not return an application folder.');

const unityFolderName = 'AdTarget-Unity-Test-Game';
const unityOutDir = path.join(outDir, unityFolderName);
await cp(unitySource, unityOutDir, { recursive: true });

const readme = `AdTarget Lab ${pkg.version} - Windows x64
==========================================

HOW TO RUN
1. Extract this whole folder from the zip file.
2. Open AdTargetLab.exe.

Do not move AdTargetLab.exe out of its folder. It needs the files next to it
(resources, locales, DLLs).

FIRST START
The app opens with simulated traffic already running. Use the pause button in
the top bar to freeze traffic, then use the Live Simulator to send single
requests. All data and settings stay on this device in the app profile folder.
No account, no external network connection, and no real user data are used.

UNITY TEST GAME
The zip also contains AdTarget-Unity-Test-Game next to this folder. Start
AdTargetLab.exe, then open that Unity project in Unity 2022.3 LTS or newer and
press Play. The game sends ad requests to the app over http://127.0.0.1:4317.
Game requests appear in Live Simulator with a Unity tag, in Overview, and in
Analytics. Unity requests keep the full auction; the live signal holdout applies
to automatic traffic only. The bridge listens on localhost only. Set
ADTARGET_BRIDGE_PORT before starting the app to use another port. See the Unity
project README for details.

WINDOWS WARNING
This build is not code-signed. Windows SmartScreen can show "Windows protected
your PC". Choose "More info" then "Run anyway" if you trust this file.

REQUIREMENTS
Windows 10 or Windows 11, 64-bit. About 300 MB of free disk space.

WHAT IS INSIDE
- Overview: live market health, the three signal gates, and live holdout lift.
- Live Simulator: pick a player, send an ad request, inspect every bid.
- Advertisers: budgets, bids, targeting rules, and pause switches.
- Model Lab: click model metrics, input switches, retrain, signal study.
- Analytics: funnel, momentum, performance by signal, advertiser table.
`;

await writeFile(path.join(appDir, 'WINDOWS-README.txt'), readme, 'utf8');

const exePath = path.join(appDir, 'AdTargetLab.exe');
if (!existsSync(exePath)) throw new Error(`Expected executable not found: ${exePath}`);

const folderName = path.basename(appDir);
const zipName = `AdTarget-Lab-${pkg.version}-Windows-x64.zip`;
const zipPath = path.join(outDir, zipName);
const zipFolders = [folderName, unityFolderName];
await rm(zipPath, { force: true });

function zipWithPython() {
  const script = `
import os, sys, zipfile
root, out = sys.argv[1], sys.argv[2]
folders = sys.argv[3:]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for folder in folders:
        for base, dirs, files in os.walk(os.path.join(root, folder)):
            for name in files:
                full = os.path.join(base, name)
                arc = os.path.relpath(full, root)
                z.write(full, arc)
`;
  const res = spawnSync('python3', ['-c', script, outDir, zipPath, ...zipFolders], { stdio: 'inherit' });
  if (res.status !== 0) throw new Error('Python zip fallback failed.');
}

const zipProbe = spawnSync('zip', ['-v'], { stdio: 'ignore' });
if (zipProbe.status === 0) {
  const res = spawnSync('zip', ['-r', '-q', zipPath, ...zipFolders], { cwd: outDir, stdio: 'inherit' });
  if (res.status !== 0) zipWithPython();
} else {
  zipWithPython();
}

const exeStat = await stat(exePath);
const zipStat = await stat(zipPath);
const asarPath = path.join(appDir, 'resources', 'app.asar');
const asarStat = existsSync(asarPath) ? await stat(asarPath) : null;

console.log('');
console.log(`App folder : ${appDir}`);
console.log(`Unity game : ${unityOutDir}`);
console.log(`Executable : ${exePath} (${(exeStat.size / 1024 / 1024).toFixed(1)} MB)`);
if (asarStat) console.log(`app.asar   : ${(asarStat.size / 1024 / 1024).toFixed(2)} MB`);
console.log(`Zip file   : ${zipPath} (${(zipStat.size / 1024 / 1024).toFixed(1)} MB)`);
console.log('');
console.log('The Windows executable was built on Linux. Run it on Windows to test the window.');
