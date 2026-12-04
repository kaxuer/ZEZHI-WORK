const CATEGORY_NAMES = {
  rings: 'Ring',
  necklaces: 'Necklace',
  earrings: 'Earrings',
  bracelets: 'Bracelet',
  other: 'Jewelry Piece'
};

const GEMSTONES = [
  { pattern: /澳珀|澳宝|澳洲欧泊|australian opal/i, en: 'Australian Opal', zh: '澳珀' },
  { pattern: /欧泊|欧珀|蛋白石|opal/i, en: 'Opal', zh: '欧泊' },
  { pattern: /祖母绿|emerald/i, en: 'Emerald', zh: '祖母绿' },
  { pattern: /红宝石|ruby/i, en: 'Ruby', zh: '红宝石' },
  { pattern: /蓝宝石|sapphire/i, en: 'Sapphire', zh: '蓝宝石' },
  { pattern: /钻石|金刚石|diamond/i, en: 'Diamond', zh: '钻石' },
  { pattern: /翡翠|jadeite/i, en: 'Jadeite', zh: '翡翠' },
  { pattern: /和田玉|玉石|jade/i, en: 'Jade', zh: '玉石' },
  { pattern: /珍珠|pearl/i, en: 'Pearl', zh: '珍珠' },
  { pattern: /绿松石|turquoise/i, en: 'Turquoise', zh: '绿松石' },
  { pattern: /石榴石|garnet/i, en: 'Garnet', zh: '石榴石' },
  { pattern: /紫水晶|amethyst/i, en: 'Amethyst', zh: '紫水晶' },
  { pattern: /海蓝宝|aquamarine/i, en: 'Aquamarine', zh: '海蓝宝' },
  { pattern: /尖晶石|spinel/i, en: 'Spinel', zh: '尖晶石' },
  { pattern: /橄榄石|peridot/i, en: 'Peridot', zh: '橄榄石' },
  { pattern: /珊瑚|coral/i, en: 'Coral', zh: '珊瑚' },
  { pattern: /琥珀|amber/i, en: 'Amber', zh: '琥珀' },
  { pattern: /青金石|lapis/i, en: 'Lapis Lazuli', zh: '青金石' },
  { pattern: /孔雀石|malachite/i, en: 'Malachite', zh: '孔雀石' },
  { pattern: /月光石|moonstone/i, en: 'Moonstone', zh: '月光石' }
];

const BRANDS = [
  { pattern: /蒂芙尼|tiffany(?:\s*&\s*co\.?)?/i, en: 'Tiffany & Co.', zh: '蒂芙尼' },
  { pattern: /卡地亚|cartier/i, en: 'Cartier', zh: '卡地亚' },
  { pattern: /宝格丽|bulgari/i, en: 'Bulgari', zh: '宝格丽' },
  { pattern: /梵克雅宝|van cleef(?:\s*(?:&|and)\s*)?arpels/i, en: 'Van Cleef & Arpels', zh: '梵克雅宝' },
  { pattern: /宝诗龙|boucheron/i, en: 'Boucheron', zh: '宝诗龙' },
  { pattern: /香奈儿|chanel/i, en: 'Chanel', zh: '香奈儿' },
  { pattern: /迪奥|dior/i, en: 'Dior', zh: '迪奥' }
];

const ORIGINS = [
  { pattern: /潘杰[希稀]尔|panjshir/i, en: 'Panjshir', zh: '潘杰希尔' },
  { pattern: /意大利|ital(?:y|ian)/i, en: 'Italy', zh: '意大利' }
];

function categoryFromName(folderName) {
  if (/(戒指|ring)/i.test(folderName)) return 'rings';
  if (/(项链|吊坠|necklace|pendant)/i.test(folderName)) return 'necklaces';
  if (/(耳环|耳饰|earring)/i.test(folderName)) return 'earrings';
  if (/(手镯|手链|bracelet)/i.test(folderName)) return 'bracelets';
  return 'other';
}

function getNameDetails(name) {
  const matchedGemstones = GEMSTONES.filter(gem => gem.pattern.test(name));
  const gemstones = matchedGemstones.filter(gem =>
    !(gem.en === 'Opal' && matchedGemstones.some(match => match.en === 'Australian Opal')) &&
    !(gem.en === 'Jade' && matchedGemstones.some(match => match.en === 'Jadeite'))
  );
  const brand = BRANDS.find(item => item.pattern.test(name)) || null;
  const caratMatches = [...name.matchAll(/(\d+(?:\.\d+)?)\s*(?:克拉|carats?|ct\.?)(?![a-z])/gi)];
  const carats = caratMatches.map(match => match[1]);
  const gramMatches = [...name.matchAll(/(\d+(?:\.\d+)?)\s*(?:克重|克(?!拉)|grams?|g)(?![a-z])/gi)];
  const grams = gramMatches.map(match => match[1]);
  const karats = [...name.matchAll(/(\d+(?:\.\d+)?)\s*K(?:\s*金)?/gi)]
    .map(match => `${match[1]}K`);
  const hasGoldLabel = /黄金|足金|纯金|金镶|金饰|gold/i.test(name) || karats.length > 0;
  const metals = [];
  const origin = ORIGINS.find(item => item.pattern.test(name)) || null;
  const centuryDecade = name.match(/(?:上世纪|20世纪)\s*(\d{2}|[七八九]十)\s*年代/);
  const explicitDecade = name.match(/((?:18|19|20)\d0)(?:s\b|年代)/i);
  const shortDecade = name.match(/(?:^|[^\d])([789]\d|[七八九]十)\s*年代/);
  const decade = centuryDecade?.[1] || explicitDecade?.[1] || shortDecade?.[1];
  const decadeNumber = decade
    ? ({ 七十: '70', 八十: '80', 九十: '90' }[decade] || decade)
    : null;
  const decadeYear = centuryDecade
    ? `${1900 + Number(decadeNumber)}`
    : explicitDecade
      ? decade
      : decadeNumber
        ? `19${decadeNumber}`
        : null;
  const period = decadeYear
    ? { en: `${decadeYear}s`, zh: `${decadeYear}年代` }
    : /中古|vintage/i.test(name)
      ? { en: 'Vintage period', zh: '中古年代' }
      : null;
  const silver925 = /(?:925\s*(?:银|silver)|(?:银|silver)\s*925|sterling\s+silver\s*925?)/i.test(name);

  if (karats.length) metals.push(...karats.map(karat => `${karat} Gold`));
  else if (hasGoldLabel) metals.push('Gold');
  if (/铂金|platinum|pt\s*\d{3}/i.test(name)) metals.push('Platinum');
  if (silver925) metals.push('925 Silver');
  else if (/银镶|银饰|纯银|silver/i.test(name)) metals.push('Silver');

  return {
    brand,
    gemstones,
    carats,
    grams,
    metals: [...new Set(metals)],
    origin,
    period,
    silverSetting: /银镶/i.test(name),
    vintage: /中古|复古|vintage/i.test(name)
  };
}

export function mergeProductInfo(inferredInfo, providedInfo) {
  const merged = { ...inferredInfo, ...providedInfo };
  for (const key of Object.keys(inferredInfo)) {
    if (providedInfo[key] === undefined || providedInfo[key] === null ||
        providedInfo[key] === '') {
      merged[key] = inferredInfo[key];
    }
  }
  const legacyDescription =
    (providedInfo.desc_en ===
      'Specific gemstone, material, period, condition and price have not been confirmed. Please contact us for details and availability.' &&
      providedInfo.desc_zh === '宝石、材质、年代、成色与价格尚未确认，详情与库存情况请联系客服咨询。') ||
    (providedInfo.desc_en === 'Please contact us for details and availability.' &&
      providedInfo.desc_zh === '详情与库存情况请联系客服咨询。') ||
    (providedInfo.desc_en?.startsWith('Folder-name labels:') &&
      providedInfo.desc_zh?.startsWith('文件夹名称标注：'));
  if (legacyDescription) {
    const categoryName = CATEGORY_NAMES[inferredInfo.category] || CATEGORY_NAMES.other;
    const genericTitle = new RegExp(`^(?:Vintage\\s+)?${categoryName}$`, 'i');
    if (genericTitle.test(providedInfo.name_en || '') ||
        providedInfo.desc_en?.startsWith('Folder-name labels:')) {
      merged.name_en = inferredInfo.name_en;
    }
    if (providedInfo.material?.endsWith('(folder-name label; unverified)')) {
      merged.material = inferredInfo.material;
      merged.material_en = inferredInfo.material_en;
      merged.material_zh = inferredInfo.material_zh;
    }
    merged.weight_en = inferredInfo.weight_en;
    merged.weight_zh = inferredInfo.weight_zh;
    merged.desc_en = inferredInfo.desc_en;
    merged.desc_zh = inferredInfo.desc_zh;
  }
  if (typeof providedInfo.name_zh === 'string' &&
      providedInfo.name_zh.replace(/潘杰稀尔/g, '潘杰希尔') === inferredInfo.name_zh) {
    merged.name_zh = inferredInfo.name_zh;
  }
  return merged;
}

function folderNameEnglishWords(name, knownLabels, categoryName) {
  const knownWords = new Set(
    knownLabels.flatMap(label => label.toLowerCase().match(/[a-z]+/g) || [])
  );
  const categoryWords = new Set(['ring', 'rings', 'necklace', 'necklaces',
    'earring', 'earrings', 'bracelet', 'bracelets', 'pendant', 'pendants']);
  return (name.match(/[a-z]+/gi) || [])
    .filter(word => !knownWords.has(word.toLowerCase()) &&
      !categoryWords.has(word.toLowerCase()) &&
      word.toLowerCase() !== categoryName.toLowerCase())
    .map(word => word.replace(/\b\w/g, char => char.toUpperCase()));
}

function metalNameZh(metal) {
  if (metal === '925 Silver') return '925银';
  if (metal === 'Silver') return '银';
  if (metal === 'Platinum') return '铂金';
  if (metal === 'Gold') return '金';
  return metal.replace(/\s+Gold$/i, '金');
}

export function defaultInfo(folderName, categoryHint) {
  const nameZh = folderName.replace(/^\d+\s*[-_.、]?\s*/, '').trim();
  const category = categoryHint || categoryFromName(folderName);
  const categoryName = CATEGORY_NAMES[category] || CATEGORY_NAMES.other;
  const details = getNameDetails(nameZh);
  const knownLabels = [
    ...(details.origin ? [details.origin.en] : []),
    ...(details.brand ? [details.brand.en] : []),
    ...(details.vintage ? ['Vintage'] : []),
    ...details.gemstones.map(gem => gem.en),
    ...details.carats.map(carat => `${carat}-Carat`),
    ...(details.period && details.period.en !== 'Vintage period' ? [details.period.en] : []),
    ...details.grams.map(gram => `${gram} g`),
    ...details.metals
  ];
  const englishParts = [
    ...knownLabels,
    ...folderNameEnglishWords(nameZh, knownLabels, categoryName)
  ];
  if (!englishParts.some(part => part.toLowerCase() === categoryName.toLowerCase())) {
    englishParts.push(categoryName);
  }

  const folderLabelsEn = [
    ...details.gemstones.map(gem => `Gemstone: ${gem.en}`),
    ...details.carats.map(carat =>
      `Weight: ${carat} carat${Number(carat) === 1 ? '' : 's'}`),
    ...details.grams.map(gram => `Item weight: ${gram} grams`),
    ...(details.origin ? [`Origin: ${details.origin.en}`] : []),
    ...(details.brand ? [`Brand: ${details.brand.en}`] : []),
    ...(details.period ? [`Period: ${details.period.en}`] : []),
    ...(!details.period && details.vintage ? ['Style: vintage'] : []),
    ...details.metals.map(metal => details.silverSetting && metal === 'Silver'
      ? 'Setting: Silver'
      : `Material: ${metal}`)
  ];
  const folderLabelsZh = [
    ...details.gemstones.map(gem => `宝石：${gem.zh}`),
    ...details.carats.map(carat => `重量：${carat}克拉`),
    ...details.grams.map(gram => `整件重量：${gram}克`),
    ...(details.origin ? [`产地：${details.origin.zh}`] : []),
    ...(details.brand ? [`品牌：${details.brand.zh}`] : []),
    ...(details.period ? [`年代：${details.period.zh}`] : []),
    ...(!details.period && details.vintage ? ['风格：复古'] : []),
    ...details.metals.map(metal => {
      const chineseMetal = metalNameZh(metal);
      return details.silverSetting && /Silver$/.test(metal)
        ? `镶嵌：${chineseMetal}`
        : `材质：${chineseMetal}`;
    })
  ];
  const materialLabels = details.metals.map(metal => {
    const englishMetal = details.silverSetting && /Silver$/.test(metal)
      ? `${metal} setting`
      : metal;
    const chineseMetal = details.silverSetting && /Silver$/.test(metal)
      ? `${metalNameZh(metal)}镶`
      : metalNameZh(metal);
    return `${chineseMetal} (${englishMetal})`;
  });
  const material = materialLabels.length
    ? `${materialLabels.join(', ')} (folder-name label; unverified)`
    : '';
  const materialEn = details.metals.map(metal =>
    details.silverSetting && /Silver$/.test(metal) ? `${metal} setting` : metal
  ).join(', ');
  const materialZh = details.metals.map(metal => {
    return details.silverSetting && /Silver$/.test(metal)
      ? `${metalNameZh(metal)}镶`
      : metalNameZh(metal);
  }).join('、');
  const weightEn = details.carats.map(carat => {
    const gemstone = details.gemstones.length === 1
      ? `${details.gemstones[0].en}: `
      : details.gemstones.length > 1
        ? `Gemstones (${details.gemstones.map(gem => gem.en).join(', ')}): `
        : '';
    return `${gemstone}${carat} carat${Number(carat) === 1 ? '' : 's'}`;
  }).join('; ');
  const weightZh = details.carats.map(carat => {
    const gemstone = details.gemstones.length === 1
      ? `${details.gemstones[0].zh}：`
      : details.gemstones.length > 1
        ? `宝石：${details.gemstones.map(gem => gem.zh).join('、')}：`
        : '';
    return `${gemstone}${carat}克拉`;
  }).join('；');
  const itemWeightEn = details.grams.map(gram => `${gram} grams`).join('; ');
  const itemWeightZh = details.grams.map(gram => `${gram}克`).join('；');
  const descEn = folderLabelsEn.length
    ? `Folder-name labels: ${folderLabelsEn.join('; ')}. These details are based on the folder name and have not been independently verified. Please confirm price, condition and availability with us.`
    : 'Specific gemstone, material, period, condition and price have not been confirmed. Please contact us for details and availability.';
  const descZh = folderLabelsZh.length
    ? `文件夹名称标注：${folderLabelsZh.join('；')}。以上信息仅依据文件夹名称整理，尚未独立核实；价格、成色及库存请另行确认。`
    : '宝石、材质、年代、成色与价格尚未确认，详情与库存情况请联系客服咨询。';

  return {
    name_en: englishParts.join(' '),
    name_zh: nameZh.replace(/潘杰稀尔/g, '潘杰希尔'),
    category,
    brand: details.brand?.zh || '',
    brand_en: details.brand?.en || '',
    brand_zh: details.brand?.zh || '',
    price: 'negotiated price',
    desc_en: descEn,
    desc_zh: descZh,
    material,
    material_en: materialEn,
    material_zh: materialZh,
    weight_en: weightEn,
    weight_zh: weightZh,
    ...(details.grams.length ? {
      item_weight_en: itemWeightEn,
      item_weight_zh: itemWeightZh
    } : {}),
    origin: details.origin
      ? `${details.origin.zh} (${details.origin.en}; folder-name label)`
      : '',
    origin_en: details.origin?.en || '',
    origin_zh: details.origin?.zh || '',
    year: details.period
      ? `${details.period.zh} (${details.period.en}; folder-name label)`
      : '',
    year_en: details.period?.en || '',
    year_zh: details.period?.zh || '',
    condition: '',
    featured: false
  };
}
