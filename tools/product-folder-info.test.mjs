import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultInfo, mergeProductInfo } from './product-folder-info.mjs';

test('extracts labeled opal, period and karat details without inventing provenance', () => {
  const info = defaultInfo('001澳珀中古18k戒指');

  assert.equal(info.name_zh, '澳珀中古18k戒指');
  assert.equal(info.name_en, 'Vintage Australian Opal 18K Gold Ring');
  assert.equal(info.category, 'rings');
  assert.match(info.material, /18K Gold/);
  assert.match(info.desc_zh, /宝石：澳珀；年代：中古年代；材质：18K金/);
  assert.match(info.desc_zh, /尚未独立核实/);
  assert.equal(info.origin, '');
  assert.equal(info.year, '中古年代 (Vintage period; folder-name label)');
  assert.equal(info.condition, '');
});

test('extracts carat, gemstone and silver labels from a classified folder name', () => {
  const info = defaultInfo('潘杰稀尔2克拉祖母绿中古银镶', 'rings');

  assert.equal(info.name_en, 'Panjshir Vintage Emerald 2-Carat Silver Ring');
  assert.equal(info.name_zh, '潘杰希尔2克拉祖母绿中古银镶');
  assert.equal(info.weight_en, 'Emerald: 2 carats');
  assert.equal(info.weight_zh, '祖母绿：2克拉');
  assert.match(info.material, /银镶 \(Silver setting/);
  assert.equal(info.material_en, 'Silver setting');
  assert.equal(info.material_zh, '银镶');
  assert.equal(info.origin, '潘杰希尔 (Panjshir; folder-name label)');
  assert.equal(info.year, '中古年代 (Vintage period; folder-name label)');
  assert.equal(info.origin_en, 'Panjshir');
  assert.equal(info.origin_zh, '潘杰希尔');
  assert.equal(info.year_en, 'Vintage period');
  assert.equal(info.year_zh, '中古年代');
  assert.match(info.desc_en, /Weight: 2 carats; Origin: Panjshir; Period: Vintage period; Setting: Silver/);
  assert.match(info.desc_zh, /重量：2克拉；产地：潘杰希尔；年代：中古年代；镶嵌：银/);
  assert.equal(info.price, 'negotiated price');
});

test('does not make up collectible details that are absent from the folder name', () => {
  const info = defaultInfo('手作饰品', 'earrings');

  assert.equal(info.name_zh, '手作饰品');
  assert.equal(info.category, 'earrings');
  assert.equal(info.material, '');
  assert.equal(info.origin, '');
  assert.equal(info.year, '');
  assert.equal(info.condition, '');
  assert.match(info.desc_zh, /尚未确认/);
});

test('does not duplicate specific gemstones in English folder names', () => {
  const info = defaultInfo('Vintage Australian Opal Ring');

  assert.equal(info.name_en, 'Vintage Australian Opal Ring');
});

test('fills blank fields from the folder name while preserving provided details', () => {
  const inferred = defaultInfo('1祖母绿18K戒指');
  const info = mergeProductInfo(inferred, {
    name_zh: '自定义商品名',
    name_en: '',
    material: '',
    price: 1200
  });

  assert.equal(info.name_zh, '自定义商品名');
  assert.equal(info.name_en, 'Emerald 18K Gold Ring');
  assert.match(info.material, /18K Gold/);
  assert.equal(info.price, 1200);
});

test('upgrades legacy generic descriptions and titles from folder-name labels', () => {
  const inferred = defaultInfo('潘杰稀尔2克拉祖母绿中古银镶', 'rings');
  const info = mergeProductInfo(inferred, {
    name_en: 'Vintage Ring',
    name_zh: '潘杰稀尔2克拉祖母绿中古银镶',
    desc_en: 'Please contact us for details and availability.',
    desc_zh: '详情与库存情况请联系客服咨询。',
    material: '',
    price: 'negotiated price'
  });

  assert.equal(info.name_en, 'Panjshir Vintage Emerald 2-Carat Silver Ring');
  assert.match(info.desc_en, /Emerald.*2 carats.*Panjshir.*Vintage period.*Silver/);
  assert.match(info.material, /Silver setting/);
  assert.equal(info.origin, '潘杰希尔 (Panjshir; folder-name label)');
  assert.equal(info.year, '中古年代 (Vintage period; folder-name label)');
  assert.equal(info.weight_zh, '祖母绿：2克拉');
  assert.equal(info.price, 'negotiated price');
});

test('refreshes previously generated details when new folder-name fields are recognized', () => {
  const inferred = defaultInfo('潘杰稀尔2克拉祖母绿中古银镶', 'rings');
  const info = mergeProductInfo(inferred, {
    name_en: 'Vintage Emerald 2-Carat Silver Ring',
    name_zh: '潘杰稀尔2克拉祖母绿中古银镶',
    desc_en: 'Folder-name labels: vintage-style; Emerald; 2 carats; Silver. These details are based on the folder name and have not been independently verified.',
    desc_zh: '文件夹名称标注：中古或复古风格；祖母绿；2克拉。以上信息仅依据文件夹名称整理，尚未独立核实。',
    material: 'Silver (folder-name label; unverified)',
    price: 'negotiated price'
  });

  assert.equal(info.name_en, 'Panjshir Vintage Emerald 2-Carat Silver Ring');
  assert.match(info.desc_en, /Origin: Panjshir; Period: Vintage period; Setting: Silver/);
  assert.match(info.material, /银镶 \(Silver setting/);
  assert.equal(info.origin, '潘杰希尔 (Panjshir; folder-name label)');
  assert.equal(info.year, '中古年代 (Vintage period; folder-name label)');
  assert.equal(info.weight_en, 'Emerald: 2 carats');
});
