import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

test('public site has no client-side admin login or product editor', () => {
  const app = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
  const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
  const publicPages = ['index.html', 'collection.html', 'product.html',
    'about.html', 'contact.html'];

  assert.equal(fs.existsSync(path.join(ROOT, 'admin.html')), false);
  assert.doesNotMatch(app, /ADMIN_PASSWORD|adminLogin|adminLogout|aether_admin/);
  assert.doesNotMatch(app, /aether_products|saveNewProduct|deleteProduct|renderAdminList/);
  assert.match(robots, /^Disallow: \/admin$/m);
  assert.match(robots, /^Disallow: \/admin\.html$/m);
  for (const page of publicPages) {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    assert.match(html, /<script type="module" src="js\/app\.js\?v=[^"]+"><\/script>/);
  }
});
