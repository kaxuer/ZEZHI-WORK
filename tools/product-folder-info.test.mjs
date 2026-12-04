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

test('extracts country, brand, silver purity, decade and item weight', () => {
  const info = defaultInfo('意大利蒂芙尼925银上世纪九十年代46克手镯', 'bracelets');

  assert.equal(info.name_en, 'Italy Tiffany & Co. 1990s 46 g 925 Silver Bracelet');
  assert.equal(info.brand_en, 'Tiffany & Co.');
  assert.equal(info.brand_zh, '蒂芙尼');
  assert.equal(info.origin_en, 'Italy');
  assert.equal(info.origin_zh, '意大利');
  assert.equal(info.material_en, '925 Silver');
  assert.equal(info.material_zh, '925银');
  assert.equal(info.weight_en, '');
  assert.equal(info.weight_zh, '');
  assert.equal(info.item_weight_en, '46 grams');
  assert.equal(info.item_weight_zh, '46克');
  assert.equal(info.year_en, '1990s');
  assert.equal(info.year_zh, '1990年代');
  assert.match(info.desc_zh, /整件重量：46克；产地：意大利；品牌：蒂芙尼；年代：1990年代；材质：925银/);
  assert.match(info.desc_en, /Item weight: 46 grams; Origin: Italy; Brand: Tiffany & Co.; Period: 1990s; Material: 925 Silver/);
  assert.match(info.desc_zh, /尚未独立核实/);
});

test('keeps gemstone carats separate from total item weight', () => {
  const info = defaultInfo('钻石1克拉18K金戒指5克', 'rings');

  assert.equal(info.weight_en, 'Diamond: 1 carat');
  assert.equal(info.weight_zh, '钻石：1克拉');
  assert.equal(info.item_weight_en, '5 grams');
  assert.equal(info.item_weight_zh, '5克');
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

test('refreshes generated silver details when a folder label reveals its purity', () => {
  const inferred = defaultInfo('意大利蒂芙尼925银上世纪九十年代46克手镯', 'bracelets');
  const info = mergeProductInfo(inferred, {
    name_en: 'Silver Bracelet',
    name_zh: '意大利蒂芙尼925银上世纪九十年代46克手镯',
    desc_en: 'Folder-name labels: Material: Silver. These details are based on the folder name and have not been independently verified.',
    desc_zh: '文件夹名称标注：材质：银。以上信息仅依据文件夹名称整理，尚未独立核实。',
    material: '银 (Silver) (folder-name label; unverified)',
    material_en: 'Silver',
    material_zh: '银'
  });

  assert.equal(info.name_en, inferred.name_en);
  assert.equal(info.material, inferred.material);
  assert.equal(info.material_en, '925 Silver');
  assert.equal(info.material_zh, '925银');
  assert.equal(info.brand_en, 'Tiffany & Co.');
  assert.equal(info.weight_zh, '');
  assert.equal(info.item_weight_zh, '46克');
  assert.equal(info.origin_zh, '意大利');
  assert.equal(info.year_zh, '1990年代');
});

test('upgrades generated generic details when the folder name contains new labels', () => {
  const inferred = defaultInfo('意大利蒂芙尼925银上世纪九十年代46克手镯', 'bracelets');
  const info = mergeProductInfo(inferred, {
    name_en: 'Bracelet',
    name_zh: '意大利蒂芙尼925银上世纪九十年代46克手镯',
    desc_en: 'Specific gemstone, material, period, condition and price have not been confirmed. Please contact us for details and availability.',
    desc_zh: '宝石、材质、年代、成色与价格尚未确认，详情与库存情况请联系客服咨询。',
    material: '',
    material_en: '',
    material_zh: '',
    weight_en: '',
    weight_zh: '',
    origin: '',
    origin_en: '',
    origin_zh: '',
    year: '',
    year_en: '',
    year_zh: ''
  });

  assert.equal(info.name_en, inferred.name_en);
  assert.equal(info.desc_en, inferred.desc_en);
  assert.equal(info.desc_zh, inferred.desc_zh);
  assert.equal(info.brand_zh, '蒂芙尼');
  assert.equal(info.material_zh, '925银');
  assert.equal(info.weight_zh, '');
  assert.equal(info.item_weight_zh, '46克');
});
