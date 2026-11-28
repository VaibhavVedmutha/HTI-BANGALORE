import type { Category, Product, StorefrontSettings } from '../types';

export const HERO_SHOWROOM_IMAGE =
  '/src/assets/images/hti_hero_showroom_1795887459527.jpg';

export const STUDIO_IMAGE_PRESETS = [
  {
    label: 'Navy Quilted Bomber Jacket',
    url: '/src/assets/images/product_bomber_jacket_1795887459674.jpg',
  },
  {
    label: 'Charcoal Cable-Knit Cardigan',
    url: '/src/assets/images/product_wool_cardigan_1795887487476.jpg',
  },
  {
    label: 'Olive Heavyweight Puffer Jacket',
    url: '/src/assets/images/product_puffer_jacket_1795887461062.jpg',
  },
  {
    label: 'Burgundy Merino Wool Sweater',
    url: '/src/assets/images/product_vneck_sweater_1795887460932.jpg',
  },
  {
    label: 'Slate Fleece Zip Hoodie',
    url: '/src/assets/images/product_knit_hoodie_1795887463314.jpg',
  },
];

export const DEFAULT_DEALER_PASSCODE = 'hti';

export const STANDARD_QTY_CHOICES = [6, 12, 18, 24, 36, 48, 60, 72, 96, 120];

export async function sha256Hex(input: string): Promise<string> {
  const normalized = input.trim().toLowerCase();
  const encoded = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// Precomputed SHA-256 hex for "hti"
export const DEFAULT_PASSCODE_HASH =
  '25407b2a9d35b8a77f62c7be2535a5a3c4bc548ea57d6e60878514357858585b';

export function normalizePhoneInput(raw: string): {
  digits: string;
  e164: string;
  local10: string;
} | null {
  let cleaned = raw.replace(/\D/g, '');
  if (cleaned.length === 11 && cleaned.startsWith('0')) {
    cleaned = cleaned.slice(1);
  }
  if (cleaned.length === 10) {
    const digits = `91${cleaned}`;
    return { digits, e164: `+${digits}`, local10: cleaned };
  }
  if (cleaned.length === 12 && cleaned.startsWith('91')) {
    return { digits: cleaned, e164: `+${cleaned}`, local10: cleaned.slice(2) };
  }
  if (cleaned.length >= 10 && cleaned.length <= 15) {
    return {
      digits: cleaned,
      e164: `+${cleaned}`,
      local10: cleaned.slice(-10),
    };
  }
  return null;
}

export const DEFAULT_STOREFRONT_SETTINGS: StorefrontSettings = {
  shopName: 'HIRA TRADING INC',
  tagline: 'Wholesale Knitwear & Winter Apparel',
  currencySymbol: '₹',
  dispatchNote: '',
  contactPhone: '948937166',
  location: 'Bangalore',
  requirePasscode: false,
  passcodeHash: DEFAULT_PASSCODE_HASH,
};

export const STARTER_CATEGORIES: Omit<Category, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'cat_jackets',
    name: 'Jackets',
    slug: 'jackets',
    description: 'Quilted bombers, insulated puffers, and windproof outerwear lots.',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'cat_cardigans',
    name: 'Cardigans',
    slug: 'cardigans',
    description: 'Cable-knit, fine-gauge wool, and button-down winter cardigans.',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'cat_sweaters',
    name: 'Sweaters',
    slug: 'sweaters',
    description: 'Merino and blended wool pullovers in full size runs.',
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 'cat_hoodies',
    name: 'Hoodies & Fleece',
    slug: 'hoodies-fleece',
    description: 'Heavyweight 380 GSM brushed fleece zip-ups and winter hoodies.',
    sortOrder: 4,
    isActive: true,
  },
  {
    id: 'cat_accessories',
    name: 'Winter Accessories',
    slug: 'winter-accessories',
    description: 'Knitted caps, mufflers, and thermal gloves packed by the dozen.',
    sortOrder: 5,
    isActive: true,
  },
];

export const STARTER_PRODUCTS: Omit<Product, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'prod_hti_jkt_01',
    sku: 'HTI-JKT-104',
    name: 'Diamond Quilted Bomber Jacket',
    categoryId: 'cat_jackets',
    categoryName: 'Jackets',
    description:
      'Structured diamond-quilted matte shell with thermal polyfill lining, brushed rib collar, and heavy-gauge antique brass zipper.',
    fabric: 'Matte Poly-Twill · 220 GSM Fill',
    sizeRange: 'M, L, XL, XXL (Assorted Set)',
    colors: ['Deep Navy', 'Charcoal', 'Espresso'],
    wholesalePrice: 840,
    mrp: 1899,
    packSize: 6,
    minOrderQty: 6,
    stockQty: 144,
    qtyOptions: [6, 12, 24, 48],
    showStockQty: true,
    isVisible: true,
    imageUrl: '/src/assets/images/product_bomber_jacket_1795887459674.jpg',
  },
  {
    id: 'prod_hti_crd_01',
    sku: 'HTI-CRD-208',
    name: 'Heritage Cable-Knit Wool Cardigan',
    categoryId: 'cat_cardigans',
    categoryName: 'Cardigans',
    description:
      'Classic collared full-sleeve cable-knit wool blend cardigan with horn-finish buttons and reinforced ribbed placket.',
    fabric: '70% Pure Wool / 30% Acrylic · 7GG',
    sizeRange: 'M, L, XL, XXL (Assorted Set)',
    colors: ['Charcoal', 'Oatmeal', 'Dark Navy'],
    wholesalePrice: 690,
    mrp: 1599,
    packSize: 6,
    minOrderQty: 6,
    stockQty: 120,
    qtyOptions: [6, 12, 24, 36, 60],
    showStockQty: true,
    isVisible: true,
    imageUrl: '/src/assets/images/product_wool_cardigan_1795887487476.jpg',
  },
  {
    id: 'prod_hti_jkt_02',
    sku: 'HTI-JKT-119',
    name: 'Alpine Insulated Stand-Collar Puffer',
    categoryId: 'cat_jackets',
    categoryName: 'Jackets',
    description:
      'Heavy-winter baffled puffer jacket with storm stand collar, fleece-lined side pockets, and adjustable cuff tabs.',
    fabric: 'Water-Repellent Nylon · 300 GSM Fill',
    sizeRange: 'L, XL, XXL (Assorted Set)',
    colors: ['Olive Moss', 'Jet Black', 'Slate'],
    wholesalePrice: 1120,
    mrp: 2599,
    packSize: 6,
    minOrderQty: 6,
    stockQty: 72,
    qtyOptions: [6, 12, 24, 48],
    showStockQty: true,
    isVisible: true,
    imageUrl: '/src/assets/images/product_puffer_jacket_1795887461062.jpg',
  },
  {
    id: 'prod_hti_swt_01',
    sku: 'HTI-SWT-305',
    name: 'Fine-Gauge Merino Crew Pullover',
    categoryId: 'cat_sweaters',
    categoryName: 'Sweaters',
    description:
      'Soft anti-pill fine-gauge knitted pullover engineered for layering and daily retail volume sales.',
    fabric: 'Merino Wool Blend · 12GG Fine Knit',
    sizeRange: 'S, M, L, XL, XXL',
    colors: ['Burgundy', 'Forest Green', 'Midnight Navy'],
    wholesalePrice: 540,
    mrp: 1299,
    packSize: 12,
    minOrderQty: 12,
    stockQty: 240,
    qtyOptions: [12, 24, 48, 96],
    showStockQty: true,
    isVisible: true,
    imageUrl: '/src/assets/images/product_vneck_sweater_1795887460932.jpg',
  },
  {
    id: 'prod_hti_hdy_01',
    sku: 'HTI-HDY-412',
    name: 'Sherpa-Lined Heavyweight Zip Hoodie',
    categoryId: 'cat_hoodies',
    categoryName: 'Hoodies & Fleece',
    description:
      'Thick 380 GSM brushed cotton fleece exterior paired with plush sherpa hood lining and heavy metal front zip.',
    fabric: '380 GSM Cotton Fleece + Sherpa Lining',
    sizeRange: 'M, L, XL, XXL',
    colors: ['Slate Heather', 'Black', 'Stone Gray'],
    wholesalePrice: 760,
    mrp: 1799,
    packSize: 6,
    minOrderQty: 6,
    stockQty: 18,
    qtyOptions: [6, 12, 18, 24],
    showStockQty: true,
    isVisible: true,
    imageUrl: '/src/assets/images/product_knit_hoodie_1795887463314.jpg',
  },
  {
    id: 'prod_hti_crd_02',
    sku: 'HTI-CRD-214',
    name: 'Ribbed Merino Executive Cardigan',
    categoryId: 'cat_cardigans',
    categoryName: 'Cardigans',
    description:
      'Clean flat-knit winter cardigan with dual welt pockets and anti-pilling wash finish for retail chains.',
    fabric: 'Combed Wool Blend · 9GG Knit',
    sizeRange: 'M, L, XL, XXL',
    colors: ['Graphite', 'Camel', 'Navy'],
    wholesalePrice: 640,
    mrp: 1499,
    packSize: 6,
    minOrderQty: 6,
    stockQty: 96,
    qtyOptions: [6, 12, 24, 48],
    showStockQty: true,
    isVisible: true,
    imageUrl: '/src/assets/images/product_wool_cardigan_1795887487476.jpg',
  },
];

export function slugify(value: string): string {
  const cleaned = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (cleaned || 'category').slice(0, 80);
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function formatCurrency(amount: number, symbol = '₹'): string {
  return `${symbol}${Math.round(amount).toLocaleString('en-IN')}`;
}

export function sanitizeQtyOptions(raw: number[], fallbackPackSize: number): number[] {
  const valid = Array.from(
    new Set(
      raw
        .map((n) => Math.floor(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 100000)
    )
  ).sort((a, b) => a - b);

  if (valid.length === 0) {
    const base = Math.max(1, Math.floor(fallbackPackSize || 6));
    return [base, base * 2, base * 4, base * 8].slice(0, 10);
  }
  return valid.slice(0, 10);
}

export function sanitizeColors(raw: string[]): string[] {
  const cleaned = raw
    .map((c) => c.trim().slice(0, 40))
    .filter((c) => c.length > 0);
  return cleaned.length > 0 ? cleaned.slice(0, 10) : ['Assorted'];
}

export async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxWidth = 640;
        const maxHeight = 480;
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 135000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 148000) {
          reject(new Error('Image is too large after compression. Please choose a smaller photo.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
