import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const releaseDir = path.join(rootDir, 'release');

function addDirToZip(zip, baseDir, currentDir = baseDir) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    const relPath = path.relative(baseDir, fullPath).split(path.sep).join('/');

    // Extra safeguard: never bundle aistudio assets
    if (relPath === 'assets/aistudio' || relPath.startsWith('assets/aistudio/')) {
      continue;
    }

    if (entry.isDirectory()) {
      addDirToZip(zip, baseDir, fullPath);
    } else if (entry.isFile()) {
      zip.file(relPath, fs.readFileSync(fullPath));
    }
  }
}

async function bundleOmniSD() {
  if (!fs.existsSync(distDir)) {
    throw new Error('dist/ directory not found. Run "vite build" first.');
  }

  const manifestPath = path.join(distDir, 'manifest.webapp');
  if (!fs.existsSync(manifestPath)) {
    throw new Error('dist/manifest.webapp not found.');
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const origin = manifest.origin || 'app://toy-foosball.kaios.app';
  const cleanOrigin = origin.replace(/\/+$/, '');
  const manifestURL = `${cleanOrigin}/manifest.webapp`;

  // 1. Create application.zip from dist/
  const appZip = new JSZip();
  addDirToZip(appZip, distDir);
  const appZipBuffer = await appZip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  // 2. Create outer OmniSD package zip containing application.zip, update.webapp, and metadata.json
  const omniZip = new JSZip();
  omniZip.file('application.zip', appZipBuffer);
  omniZip.file('update.webapp', '');
  omniZip.file(
    'metadata.json',
    JSON.stringify({
      version: 1,
      manifestURL,
    })
  );

  const omniBuffer = await omniZip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  fs.mkdirSync(releaseDir, { recursive: true });
  const outFile = path.join(releaseDir, 'toy-foosball-omnisd.zip');
  fs.writeFileSync(outFile, omniBuffer);

  console.log(`OmniSD bundle created: ${path.relative(rootDir, outFile)} (${omniBuffer.length} bytes)`);
}

bundleOmniSD().catch((err) => {
  console.error(err);
  process.exit(1);
});
