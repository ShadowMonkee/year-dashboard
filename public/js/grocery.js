// Grocery text rules. Pure functions, used by the browser and by the server.

export const SECTIONS = [
  ['produce', 'Fruit & vegetables'], ['bakery', 'Bakery'], ['meat', 'Meat & fish'], ['dairy', 'Dairy & eggs'],
  ['pantry', 'Cupboard'], ['frozen', 'Frozen'], ['drinks', 'Drinks'], ['household', 'Household'], ['other', 'Everything else'],
];

const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const NUM = '(?:\\d+\\s*\\/\\s*\\d+|\\d+(?:[.,]\\d+)?|[½¼¾⅓⅔])';
const UNIT = '(?:kg|g|mg|l|ml|cl|dl|tbsp|tsp|cups?|cans?|tins?|jars?|bottles?|packs?|bags?|boxe?s?|pcs?|x|slices?|cloves?|bunch(?:es)?)';
const LINE = new RegExp(`^(${NUM}\\s*${UNIT}?)\\s+(.+)$`, 'i');
const PART = new RegExp(`^(${NUM})\\s*(.*)$`);

// "400 g pasta" -> { qty: "400 g", name: "pasta" }
export function parseItem(line) {
  const s = String(line ?? '').replace(/^\s*[-*•]\s*/, '').trim().replace(/\s+/g, ' ');
  const m = LINE.exec(s);
  return m ? { qty: m[1].trim(), name: m[2].trim() } : { qty: '', name: s };
}

// Same key for "Onion", "onions" and " onion ".
export function itemKey(name) {
  const k = String(name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (k.length > 4 && k.endsWith('oes')) return k.slice(0, -2);
  if (k.length > 3 && k.endsWith('s') && !k.endsWith('ss')) return k.slice(0, -1);
  return k;
}

const toNumber = (s) => {
  if (FRACTIONS[s]) return FRACTIONS[s];
  if (s.includes('/')) { const [a, b] = s.split('/').map(Number); return b ? a / b : NaN; }
  return Number(s.replace(',', '.'));
};

// Adds amounts with the same unit. Keeps different units side by side: "200 g + 1 can".
export function mergeQty(...values) {
  const sums = new Map(); // unit -> number
  const texts = [];
  let comma = false;
  for (const part of values.filter(Boolean).flatMap((v) => String(v).split(' + '))) {
    const m = PART.exec(part.trim());
    const n = m ? toNumber(m[1]) : NaN;
    if (!m || !Number.isFinite(n)) { if (part.trim() && !texts.includes(part.trim())) texts.push(part.trim()); continue; }
    if (m[1].includes(',')) comma = true;
    const unit = m[2].trim().toLowerCase();
    const u = unit === 'x' ? '' : unit.length > 3 ? unit.replace(/(ch|x)es$/, '$1').replace(/s$/, '') : unit;
    sums.set(u, (sums.get(u) || 0) + n);
  }
  const nums = [...sums].map(([u, n]) => {
    const t = String(+n.toFixed(2));
    const word = u.length > 2 && n > 1 && !['tbsp', 'tsp'].includes(u) ? `${u}${/(ch|x)$/.test(u) ? 'es' : 's'}` : u;
    return `${comma ? t.replace('.', ',') : t}${word ? ` ${word}` : ''}`;
  });
  return [...nums, ...texts].join(' + ');
}

const WORDS = {
  frozen: 'frozen|ice cream|ice cubes',
  household: 'toilet|paper towel|kitchen roll|detergent|soap|shampoo|toothpaste|sponge|bin bag|trash bag|foil|cling film|napkin|tissue|candle|battery|bleach|cleaner|softener',
  drinks: 'juice|beer|wine|coffee|tea|soda|cola|lemonade|sparkling water|mineral water',
  pantry: 'pasta|spaghetti|noodle|rice|flour|sugar|salt|pepper powder|oil|vinegar|canned|tinned|lentil|chickpea|bean|oats|cereal|honey|jam|chocolate|biscuit|cookie|nuts|almond|walnut|spice|cumin|paprika|cinnamon|stock|broth|soy sauce|ketchup|mustard|mayonnaise|tomato sauce|passata|tomato paste|peanut butter|coconut milk|couscous|quinoa|black pepper|yeast',
  dairy: 'milk|cheese|yoghurt|yogurt|butter|cream|egg|feta|mozzarella|parmesan|skyr|kefir|ricotta',
  meat: 'chicken|beef|pork|lamb|turkey|ham|bacon|sausage|mince|fish|salmon|tuna|cod|shrimp|prawn|salami',
  bakery: 'bread|baguette|bun|roll|croissant|tortilla|wrap|bagel|pita|toast',
  produce: 'apple|banana|orange|lemon|lime|\\w*berry|\\w*berries|grape|pear|peach|plum|melon|mango|avocado|tomato|potato|onion|garlic|carrot|pepper|cucumber|courgette|zucchini|aubergine|eggplant|lettuce|salad|spinach|kale|cabbage|broccoli|cauliflower|mushroom|leek|celery|ginger|herb|basil|parsley|coriander|dill|mint|chilli|pumpkin|squash|beet|radish|corn|pea',
};
const RULES = Object.entries(WORDS).map(([section, words]) => [section, new RegExp(`\\b(?:${words})(?:s|es|y|ies)?\\b`, 'i')]);
export const guessSection = (name) => RULES.find(([, re]) => re.test(name))?.[0] || 'other';
