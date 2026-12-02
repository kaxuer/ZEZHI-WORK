import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SOURCE = process.env.DRIVE_PRODUCTS_DIR || 'C:\\Users\\XUXUG\\Desktop\\同步网站资料';
const COLLECTION = path.join(ROOT, 'collection');
const LOG_FILE = path.join(
  process.env.LOCALAPPDATA || process.env.TEMP || ROOT,
  'AetherJewels',
  'drive-sync.log'
);
const BRANCH = 'main';
const POLL_MS = 20_000;
const REQUIRED_STABLE_SCANS = 4;
const IMAGE = /\.(jpe?g|png|webp|avif)$/i;
const VIDEO = /\.(mp4|webm|mov|m4v)$/i;
let pendingPush = false;

function log(message) {
  const line = `${new Date().toISOString()} ${message}`;
  fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  fs.appendFileSync(LOG_FILE, `${line}\n`, 'utf8');
  console.log(line);
}

const runGit = (args, options = {}) => execFileSync('git', args, {
  cwd: ROOT,
  stdio: 'inherit',
  ...options
});

function productId(folderName) {
  const slug = folderName.replace(/[\\/]+/g, '-').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `product-${crypto.createHash('sha1').update(folderName).digest('hex').slice(0, 8)}`;
}

function categoryFromName(folderName) {
  if (/(戒指|ring)/i.test(folderName)) return 'rings';
  if (/(项链|吊坠|necklace|pendant)/i.test(folderName)) return 'necklaces';
  if (/(耳环|耳饰|earring)/i.test(folderName)) return 'earrings';
  if (/(手镯|手链|bracelet)/i.test(folderName)) return 'bracelets';
  return 'other';
}

function categoryFolder(folderName) {
  const key = folderName.trim().toLowerCase();
  const categories = {
    '戒指': 'rings',
    rings: 'rings',
    '项链': 'necklaces',
    necklaces: 'necklaces',
    '吊坠': 'necklaces',
    pendants: 'necklaces',
    '耳环': 'earrings',
    '耳饰': 'earrings',
    earrings: 'earrings',
    '手镯': 'bracelets',
    '手链': 'bracelets',
    bracelets: 'bracelets',
    '其他': 'other',
    '其它': 'other',
    other: 'other'
  };
  return categories[key] || null;
}

function defaultInfo(folderName, categoryHint) {
  const nameZh = folderName.replace(/^\d+\s*[-_.、]?\s*/, '').trim();
  const category = categoryHint || categoryFromName(folderName);
  const categoryName = {
    rings: 'Ring',
    necklaces: 'Necklace',
    earrings: 'Earrings',
    bracelets: 'Bracelet',
    other: 'Jewelry Piece'
  }[category];
  const englishParts = [];
  const knownTerms = [
    [/澳珀|澳宝/, 'Australian Opal'],
    [/欧泊|欧珀|蛋白石/, 'Opal'],
    [/中古|复古/, 'Vintage'],
    [/18\s*k/i, '18K'],
    [/黄金|金镶/, 'Gold']
  ];
  for (const [pattern, translation] of knownTerms) {
    if (pattern.test(nameZh)) englishParts.push(translation);
  }
  const englishWords = nameZh
    .replace(/[^\x00-\x7F]/g, ' ')
    .match(/[a-z]+/gi) || [];
  for (const word of englishWords) {
    if (/^(ring|rings|necklace|necklaces|earring|earrings|bracelet|bracelets)$/i.test(word)) continue;
    if (!englishParts.some(part => part.toLowerCase() === word.toLowerCase())) {
      englishParts.push(word.replace(/\b\w/g, char => char.toUpperCase()));
    }
  }
  if (!englishParts.some(part => part.toLowerCase() === categoryName.toLowerCase())) {
    englishParts.push(categoryName);
  }

  return {
    name_en: englishParts.join(' '),
    name_zh: nameZh,
    category,
    price: 'negotiated price',
    desc_en: 'Please contact us for details and availability.',
    desc_zh: '详情与库存情况请联系客服咨询。',
    material: '',
    origin: '',
    year: '',
    condition: '',
    featured: false
  };
}

function listProducts() {
  const products = [];
  const addProduct = (name, relativeName, source, categoryHint) => {
    if (!fs.readdirSync(source).some(file => IMAGE.test(file) || VIDEO.test(file))) return;
    products.push({
      name,
      source,
      categoryHint,
      id: productId(relativeName)
    });
  };

  for (const entry of fs.readdirSync(SOURCE, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const category = categoryFolder(entry.name);
    const folder = path.join(SOURCE, entry.name);
    if (!category) {
      addProduct(entry.name, entry.name, folder);
      continue;
    }

    for (const child of fs.readdirSync(folder, { withFileTypes: true })) {
      if (!child.isDirectory() || child.name.startsWith('.')) continue;
      addProduct(child.name, path.join(entry.name, child.name),
        path.join(folder, child.name), category);
    }
  }
  return products.sort((a, b) => a.id.localeCompare(b.id));
}

function fingerprint(sourceDir) {
  return fs.readdirSync(sourceDir).sort().map(file => {
    if (file !== 'info.json' && !IMAGE.test(file) && !VIDEO.test(file)) return '';
    const stat = fs.statSync(path.join(sourceDir, file));
    return `${file}:${stat.size}:${stat.mtimeMs}`;
  }).filter(Boolean).join('|');
}

function copyProduct(product) {
  const targetDir = path.join(COLLECTION, product.id);
  fs.mkdirSync(targetDir, { recursive: true });
  let changed = false;

  for (const file of fs.readdirSync(product.source)) {
    if (!IMAGE.test(file) && !VIDEO.test(file)) continue;
    const sourceFile = path.join(product.source, file);
    const targetFile = path.join(targetDir, file);
    const sourceStat = fs.statSync(sourceFile);
    const targetStat = fs.existsSync(targetFile) ? fs.statSync(targetFile) : null;
    if (targetStat && targetStat.size === sourceStat.size &&
        targetStat.mtimeMs === sourceStat.mtimeMs) continue;

    fs.copyFileSync(sourceFile, targetFile);
    fs.utimesSync(targetFile, sourceStat.atime, sourceStat.mtime);
    changed = true;
  }

  const infoPath = path.join(product.source, 'info.json');
  const targetInfoPath = path.join(targetDir, 'info.json');
  let info;
  if (fs.existsSync(infoPath)) {
    info = JSON.parse(fs.readFileSync(infoPath, 'utf8'));
    if (!info || typeof info !== 'object' || Array.isArray(info)) {
      throw new Error(`${infoPath} must contain a JSON object`);
    }
  } else if (fs.existsSync(targetInfoPath)) {
    info = JSON.parse(fs.readFileSync(targetInfoPath, 'utf8'));
  } else {
    info = defaultInfo(product.name, product.categoryHint);
  }
  const infoContent = `${JSON.stringify(info, null, 2)}\n`;
  if (!fs.existsSync(targetInfoPath) ||
      fs.readFileSync(targetInfoPath, 'utf8') !== infoContent) {
    fs.writeFileSync(targetInfoPath, infoContent);
    changed = true;
  }

  return changed;
}

function publish(productIds) {
  if (productIds.length) {
    runGit(['add', '--', ...productIds.map(id => path.posix.join('collection', id)),
      'data/products.json', 'sitemap.xml']);

    const staged = spawnSync('git', ['diff', '--cached', '--quiet'], { cwd: ROOT });
    if (staged.status === 1) {
      runGit([
        '-c', 'user.name=Drive product publisher',
        '-c', 'user.email=drive-publisher@users.noreply.github.com',
        'commit', '-m', `Publish Drive products: ${productIds.join(', ')}`,
        '-m', 'Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>'
      ]);
      pendingPush = true;
    } else if (staged.status !== 0) {
      throw new Error('无法检查暂存的商品更改。');
    }
  }
  if (pendingPush) {
    runGit(['push', 'origin', BRANCH]);
    pendingPush = false;
  }
}

function syncProducts(products) {
  if (!products.length && !pendingPush) return;
  const status = execFileSync('git', ['status', '--porcelain'], {
    cwd: ROOT,
    encoding: 'utf8'
  });
  if (status.trim()) {
    throw new Error('工作区存在未提交更改；请先提交或清理更改，再继续自动发布。');
  }
  if (execFileSync('git', ['branch', '--show-current'], {
    cwd: ROOT,
    encoding: 'utf8'
  }).trim() !== BRANCH) {
    throw new Error(`自动发布需要当前分支为 ${BRANCH}。`);
  }
  runGit(['fetch', 'origin', BRANCH]);
  runGit(['pull', '--rebase', 'origin', BRANCH]);

  const changed = [];
  for (const product of products) {
    if (copyProduct(product)) changed.push(product.id);
  }
  if (changed.length) {
    execFileSync(process.execPath, ['tools/build-products.mjs'], {
      cwd: ROOT,
      stdio: 'inherit'
    });
  }
  publish(changed);
  if (changed.length) log(`已发布商品：${changed.join(', ')}`);
}

function runOnce() {
  if (!fs.existsSync(SOURCE)) throw new Error(`找不到同步目录：${SOURCE}`);
  const products = listProducts();
  if (!products.length) {
    log('没有发现包含图片或视频的商品子文件夹。');
    return;
  }
  syncProducts(products);
}

function watch() {
  if (!fs.existsSync(SOURCE)) throw new Error(`找不到同步目录：${SOURCE}`);
  const observations = new Map();
  const processed = new Map();
  log(`监视 Google Drive 目录：${SOURCE}`);
  log(`发布日志：${LOG_FILE}`);
  log(`每 ${POLL_MS / 1000} 秒检查一次；文件连续稳定 ${REQUIRED_STABLE_SCANS} 次后发布。`);
  let lastError = '';

  const scan = () => {
    try {
      const ready = [];
      for (const product of listProducts()) {
        const key = product.source;
        const current = fingerprint(product.source);
        const previous = observations.get(key);
        const unchanged = previous && previous.fingerprint === current
          ? previous.unchanged + 1
          : 1;
        observations.set(key, { fingerprint: current, unchanged });
        if (unchanged >= REQUIRED_STABLE_SCANS && processed.get(key) !== current) {
          ready.push(product);
        }
      }
      if (ready.length) {
        log(`文件已稳定，准备同步：${ready.map(product => product.id).join(', ')}`);
      }
      syncProducts(ready);
      for (const product of ready) {
        processed.set(product.source, fingerprint(product.source));
      }
      if (lastError) log('上次同步错误已恢复。');
      lastError = '';
    } catch (error) {
      const message = error instanceof Error ? error.stack || error.message : String(error);
      if (message !== lastError) log(`Drive 自动发布失败：${message}`);
      lastError = message;
    }
  };

  scan();
  setInterval(scan, POLL_MS);
}

if (process.argv.includes('--once')) runOnce();
else watch();
