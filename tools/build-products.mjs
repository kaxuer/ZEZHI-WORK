// Scans collection/<item>/ folders and writes data/products.json
// Each folder: photos (jpg/png/webp), videos (mp4/webm/mov), optional info.json
// Cover = cover.* if present, else first photo. Video poster = <name>.poster.jpg
import fs from 'node:fs'; import path from 'node:path';
const ROOT = 'collection', IMG = /\.(jpe?g|png|webp|avif)$/i, VID = /\.(mp4|webm|mov|m4v)$/i, POSTER = /\.poster\.(jpe?g|png|webp)$/i;
const MAX = 25 * 1024 * 1024; // Cloudflare Pages per-file limit
const SITE_URL = 'https://zezhi.work';
const DEFAULT_IMAGE_URL = 'https://images.unsplash.com/photo-1573408301185-9146fe634ad0?w=1200&q=80';
const PRODUCT_PAGES_ROOT = 'product';
const PRODUCT_PAGES_MANIFEST = '.generated-product-pages.json';
const nat = (a, b) => a.localeCompare(b, undefined, { numeric: true });
const url = (...p) => p.map(encodeURIComponent).join('/');
const replaceRequired = (value, pattern, replacement, label) => {
  if (!pattern.test(value)) throw new Error(`Missing ${label} placeholder in product.html`);
  return value.replace(pattern, replacement);
};
const out = [];
for (const dir of fs.existsSync(ROOT) ? fs.readdirSync(ROOT).sort(nat) : []) {
  const d = path.join(ROOT, dir); if (!fs.statSync(d).isDirectory()) continue;
  const files = fs.readdirSync(d).sort(nat);
  let info = {}; if (files.includes('info.json')) info = JSON.parse(fs.readFileSync(path.join(d, 'info.json'), 'utf8'));
  for (const f of files) if (fs.statSync(path.join(d, f)).size > MAX) console.warn(`WARNING: ${d}/${f} is over 25MB - Cloudflare Pages will reject it. Compress it.`);
  const imgs = files.filter(f => IMG.test(f) && !POSTER.test(f));
  if (info.cover && !imgs.includes(info.cover)) throw new Error(`${d}/info.json names missing cover image: ${info.cover}`);
  const cover = info.cover || imgs.find(f => /^cover\./i.test(f)) || imgs[0];
  const ordered = cover ? [cover, ...imgs.filter(f => f !== cover)] : [];
  const productInfo = { ...info };
  delete productInfo.cover;
  const videos = files.filter(f => VID.test(f)).map(f => {
    const base = f.replace(/\.[^.]+$/, ''), poster = files.find(x => x.startsWith(base + '.poster.'));
    return { src: url(ROOT, dir, f), ...(poster && { poster: url(ROOT, dir, poster) }) };
  });
  out.push({ id: dir, name_en: dir, name_zh: dir, category: 'other', price: 0, desc_en: '', desc_zh: '', material: '', origin: '', year: '', condition: '', featured: false,
    ...productInfo, image: ordered[0] ? url(ROOT, dir, ordered[0]) : '', images: ordered.map(f => url(ROOT, dir, f)), videos });
}
out.sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9));
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/products.json', JSON.stringify(out, null, 1));
const htmlEscape = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const routeSegment = id => encodeURIComponent(id).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
const routeFor = id => `/product/${routeSegment(id)}/`;
const productTemplate = fs.readFileSync('product.html', 'utf8');
const summarize = product => {
  const name = product.name_en || product.id;
  const description = product.desc_en && product.desc_en !== '...'
    ? product.desc_en.replace(/\s+/g, ' ').trim()
    : `View photos and details of ${name} in the Aether Jewels collection.`;
  if (description.length <= 160) return description;
  const trimmed = description.slice(0, 160);
  const lastSpace = trimmed.lastIndexOf(' ');
  return trimmed.slice(0, lastSpace >= 120 ? lastSpace : 160);
};
const generatedPages = [];
for (const product of out) {
  const segment = routeSegment(product.id);
  if (!segment || segment === '.' || segment === '..' || segment.includes('/')) {
    throw new Error(`Invalid product ID for a product URL: ${product.id}`);
  }
  const name = product.name_en || product.id;
  const description = summarize(product);
  const canonicalUrl = `${SITE_URL}${routeFor(product.id)}`;
  const imageUrl = product.image ? new URL(product.image, `${SITE_URL}/`).href : DEFAULT_IMAGE_URL;
  const title = `${name} | Aether Jewels`;
  const escapedName = htmlEscape(name);
  const escapedDescription = htmlEscape(description);
  const escapedUrl = htmlEscape(canonicalUrl);
  const escapedImage = htmlEscape(imageUrl);
  let page = replaceRequired(productTemplate, /<head>/, '<head>\n  <base href="/">', 'document base')
    .replace('<title>Product | Aether Jewels</title>', `<title>${htmlEscape(title)}</title>`);
  page = replaceRequired(page, /<meta name="description" content="[^"]*">/, `<meta name="description" content="${escapedDescription}">`, 'description');
  page = replaceRequired(page, /<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${escapedUrl}">`, 'canonical URL');
  page = replaceRequired(page, /<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${htmlEscape(title)}">`, 'Open Graph title');
  page = replaceRequired(page, /<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${escapedDescription}">`, 'Open Graph description');
  page = replaceRequired(page, /<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${escapedUrl}">`, 'Open Graph URL');
  page = replaceRequired(page, /<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${escapedImage}">`, 'Open Graph image');
  page = replaceRequired(page, /<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${htmlEscape(title)}">`, 'Twitter title');
  page = replaceRequired(page, /<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${escapedDescription}">`, 'Twitter description');
  page = replaceRequired(page, /<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${escapedImage}">`, 'Twitter image');
  const imageMarkup = product.image
    ? `<div class="main-image"><img src="${htmlEscape(product.image)}" alt="${escapedName}"></div>`
    : '<div class="main-image"></div>';
  const staticDetails = `<div class="product-detail-grid"><div class="product-gallery">${imageMarkup}</div><div class="product-detail-info"><div class="product-category">${htmlEscape(product.category || 'other')}</div><h1 class="product-name">${escapedName}</h1><p class="product-desc">${escapedDescription}</p></div></div>`;
  page = replaceRequired(page, /<div class="product-detail-content">\s*<!-- Filled by JS -->\s*<\/div>/, `<div class="product-detail-content">${staticDetails}</div>`, 'static product content');
  const pagePath = path.join(PRODUCT_PAGES_ROOT, segment, 'index.html');
  fs.mkdirSync(path.dirname(pagePath), { recursive: true });
  fs.writeFileSync(pagePath, page);
  generatedPages.push(pagePath.replace(/\\/g, '/'));
}

if (fs.existsSync(PRODUCT_PAGES_MANIFEST)) {
  const previousPages = JSON.parse(fs.readFileSync(PRODUCT_PAGES_MANIFEST, 'utf8'));
  if (!Array.isArray(previousPages)) throw new Error(`${PRODUCT_PAGES_MANIFEST} must contain an array`);
  for (const previousPage of previousPages) {
    if (typeof previousPage !== 'string') {
      throw new Error(`Invalid generated product page path: ${previousPage}`);
    }
    const resolved = path.resolve(previousPage);
    const generatedRoot = path.resolve(PRODUCT_PAGES_ROOT) + path.sep;
    if (!resolved.startsWith(generatedRoot)) throw new Error(`Invalid generated product page path: ${previousPage}`);
    if (!generatedPages.includes(previousPage) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  }
}
fs.writeFileSync(PRODUCT_PAGES_MANIFEST, `${JSON.stringify(generatedPages, null, 2)}\n`);

const pages = ['', 'collection', 'about', 'contact', 'privacy', 'terms'];
const sitemapUrls = [
  ...pages.map(page => page ? `${SITE_URL}/${page}` : `${SITE_URL}/`),
  ...out.map(product => `${SITE_URL}${routeFor(product.id)}`)
];
const escapeXml = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls.map(url => `  <url>\n    <loc>${escapeXml(url)}</loc>\n  </url>`).join('\n')}\n</urlset>\n`;
fs.writeFileSync('sitemap.xml', sitemap);
console.log(`Wrote data/products.json and ${generatedPages.length} product pages`);
