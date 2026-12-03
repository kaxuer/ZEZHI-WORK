import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

test('build emits clean product routes with product-specific metadata and sitemap URLs', () => {
  execFileSync(process.execPath, ['tools/build-products.mjs'], { cwd: ROOT });

  const products = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/products.json'), 'utf8'));
  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const escapeHtml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const segment = id => encodeURIComponent(id).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

  assert.doesNotMatch(sitemap, /\.html(?:\?|<)/);
  for (const product of products) {
    const route = `/product/${segment(product.id)}/`;
    const page = fs.readFileSync(path.join(ROOT, 'product', segment(product.id), 'index.html'), 'utf8');
    const name = product.name_en || product.id;
    const rawDescription = product.desc_en && product.desc_en !== '...'
      ? product.desc_en.replace(/\s+/g, ' ').trim()
      : `View photos and details of ${name} in the Aether Jewels collection.`;
    const trimmed = rawDescription.slice(0, 160);
    const lastSpace = trimmed.lastIndexOf(' ');
    const description = rawDescription.length <= 160
      ? rawDescription
      : trimmed.slice(0, lastSpace >= 120 ? lastSpace : 160);

    assert.ok(sitemap.includes(`https://zezhi.work${route}`));
    assert.ok(page.includes(`<link rel="canonical" href="https://zezhi.work${route}">`));
    assert.ok(page.includes(`<meta property="og:title" content="${escapeHtml(`${name} | Aether Jewels`)}">`));
    assert.ok(page.includes(`<meta property="og:description" content="${escapeHtml(description)}">`));
    assert.ok(page.includes(`<meta property="og:url" content="https://zezhi.work${route}">`));
    assert.ok(page.includes(`<h1 class="product-name">${escapeHtml(name)}</h1>`));
  }
});
