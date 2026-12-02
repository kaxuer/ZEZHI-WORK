import fs from 'node:fs';
import path from 'node:path';

const MEDIA = /\.(jpe?g|png|webp|avif|mp4|webm|mov|m4v)$/i;

export function isProductMediaFile(file) {
  return MEDIA.test(file);
}

export function syncProductMedia(sourceDir, targetDir) {
  const sourceFiles = fs.readdirSync(sourceDir).filter(isProductMediaFile);
  const sourceFileSet = new Set(sourceFiles);
  let changed = false;

  for (const file of sourceFiles) {
    const sourceFile = path.join(sourceDir, file);
    const targetFile = path.join(targetDir, file);
    const sourceStat = fs.statSync(sourceFile);
    const targetStat = fs.existsSync(targetFile) ? fs.statSync(targetFile) : null;
    if (targetStat && targetStat.size === sourceStat.size &&
        targetStat.mtimeMs === sourceStat.mtimeMs) continue;

    fs.copyFileSync(sourceFile, targetFile);
    fs.utimesSync(targetFile, sourceStat.atime, sourceStat.mtime);
    changed = true;
  }

  for (const file of fs.readdirSync(targetDir)) {
    if (!isProductMediaFile(file) || sourceFileSet.has(file)) continue;
    fs.unlinkSync(path.join(targetDir, file));
    changed = true;
  }

  return changed;
}
