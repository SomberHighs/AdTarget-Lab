import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const root = path.resolve(import.meta.dirname, '..');
const svg = await readFile(path.join(root, 'build', 'icon.svg'));

const render = (size) =>
  sharp(svg, { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

await mkdir(path.join(root, 'build'), { recursive: true });
await mkdir(path.join(root, 'electron'), { recursive: true });

const large = await render(512);
await writeFile(path.join(root, 'build', 'icon.png'), large);
await writeFile(path.join(root, 'electron', 'icon.png'), large);

const icoSizes = [256, 128, 64, 48, 32, 24, 16];
const icoBuffers = await Promise.all(icoSizes.map((size) => render(size)));
const ico = await pngToIco(icoBuffers);
await writeFile(path.join(root, 'build', 'icon.ico'), ico);

console.log(`Wrote build/icon.png (512), electron/icon.png (512), build/icon.ico (${icoSizes.join('/')})`);
