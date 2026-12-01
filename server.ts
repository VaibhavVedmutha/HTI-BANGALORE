import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

dotenv.config();

// ---------------------------------------------------------------------------
// Types (type-only syntax for native Node 22 strip-types compatibility)
// ---------------------------------------------------------------------------
type OrderStatus = 'pending' | 'confirmed' | 'packed' | 'dispatched' | 'cancelled';

interface StoredCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface StoredProduct {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName: string;
  description: string;
  fabric: string;
  sizeRange: string;
  colors: string[];
  wholesalePrice: number;
  mrp: number;
  packSize: number;
  minOrderQty: number;
  stockQty: number;
  qtyOptions: number[];
  showStockQty: boolean;
  isVisible: boolean;
  imageUrl: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredAdminAccessPerson {
  id: string;
  fullName: string;
  personalPhone: string;
  designation: string;
  email: string;
  city: string;
  address: string;
  idReference: string;
  notes: string;
  isActive: boolean;
  grantedAt: string;
  updatedAt: string;
}

interface StoredAdminLoginLog {
  id: string;
  mobile: string;
  operatorName: string;
  status: 'success' | 'failed';
  reason: string;
  ipAddress: string;
  userAgent: string;
  timestamp: string;
}

interface StoredAllowedBuyer {
  id: string;
  phoneDigits: string;
  phoneE164: string;
  phoneHash: string;
  customerName: string;
  firmName: string;
  email: string;
  city: string;
  address: string;
  gstNumber: string;
  notes: string;
  isActive: boolean;
  lastLoginAt: string | null;
  loginCount: number;
  createdAt: string;
  updatedAt: string;
}

interface StoredOrderItem {
  id: string;
  orderId: string;
  productId: string;
  sku: string;
  productName: string;
  categoryName: string;
  unitPrice: number;
  packSize: number;
  quantity: number;
  lineTotal: number;
  imageUrl?: string;
}

interface StoredOrder {
  id: string;
  orderNumber: string;
  buyerPhoneDigits: string;
  firmName: string;
  buyerName: string;
  phone: string;
  city: string;
  gstNumber: string;
  notes: string;
  status: OrderStatus;
  itemCount: number;
  totalPieces: number;
  totalAmount: number;
  stockDeducted: boolean;
  items: StoredOrderItem[];
  createdAt: string;
  updatedAt: string;
}

interface StoredSettings {
  shopName: string;
  tagline: string;
  currencySymbol: string;
  dispatchNote: string;
  contactPhone: string;
  location: string;
  updatedAt: string;
}

interface StoreData {
  adminPinCredential: { salt: string; hash: string } | null;
  settings: StoredSettings;
  categories: StoredCategory[];
  products: StoredProduct[];
  allowedBuyers: StoredAllowedBuyer[];
  adminAccessPeople: StoredAdminAccessPerson[];
  adminLoginLogs: StoredAdminLoginLog[];
  orders: StoredOrder[];
}

interface SessionPayload {
  role: 'admin' | 'customer';
  mobileDigits: string;
  exp: number;
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

// ---------------------------------------------------------------------------
// Configuration & Cryptographic Helpers
// ---------------------------------------------------------------------------
const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'hti-store.json');

function normalizePhone(raw: unknown): { digits: string; e164: string; local10: string } | null {
  if (typeof raw !== 'string') return null;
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
    return { digits: cleaned, e164: `+${cleaned}`, local10: cleaned.slice(-10) };
  }
  return null;
}

// Single authorized admin mobile number (strictly enforced — only 8722263556 has admin access)
const LOCKED_ADMIN_MOBILE = {
  digits: '918722263556',
  e164: '+918722263556',
  local10: '8722263556',
} as const;

function getConfiguredAdminMobile(): { digits: string; e164: string; local10: string } {
  return LOCKED_ADMIN_MOBILE;
}

function getEnvAdminPin(): string {
  return (process.env.ADMIN_PIN || '').trim();
}

function hashPin(pin: string, salt?: string): { salt: string; hash: string } {
  const activeSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, activeSalt, 64).toString('hex');
  return { salt: activeSalt, hash: derived };
}

function verifyPinAgainstHash(pin: string, cred: { salt: string; hash: string }): boolean {
  const candidate = crypto.scryptSync(pin, cred.salt, 64);
  const stored = Buffer.from(cred.hash, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

function verifyPinConstantTime(candidatePin: string, expectedPin: string): boolean {
  const salt = 'hti-env-pin-compare';
  const a = crypto.scryptSync(candidatePin, salt, 32);
  const b = crypto.scryptSync(expectedPin, salt, 32);
  return crypto.timingSafeEqual(a, b);
}

function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (
      !parsed ||
      (parsed.role !== 'admin' && parsed.role !== 'customer') ||
      typeof parsed.mobileDigits !== 'string' ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function slugify(value: string): string {
  const cleaned = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (cleaned || 'category').slice(0, 80);
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

function sanitizeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 150000);
  if (!trimmed) return '';
  if (
    trimmed.startsWith('/src/assets/images/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

function sanitizeQtyOptions(raw: unknown, fallbackPackSize: number): number[] {
  const arr = Array.isArray(raw) ? raw : [];
  const valid = Array.from(
    new Set(
      arr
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

function sanitizeColors(raw: unknown): string[] {
  const arr = Array.isArray(raw) ? raw : [];
  const valid = arr
    .map((c) => (typeof c === 'string' ? c.trim().slice(0, 40) : ''))
    .filter(Boolean);
  return valid.length > 0 ? valid.slice(0, 10) : ['Assorted'];
}

// ---------------------------------------------------------------------------
// Initial Store Seed & Persistence
// ---------------------------------------------------------------------------
function createInitialStore(): StoreData {
  const now = new Date().toISOString();
  return {
    adminPinCredential: null,
    settings: {
      shopName: 'HIRA TRADING INC',
      tagline: 'Wholesale Knitwear & Winter Apparel',
      currencySymbol: '₹',
      dispatchNote: '',
      contactPhone: '9448937166',
      location: '',
      updatedAt: now,
    },
    categories: [
      {
        id: 'cat_jackets',
        name: 'Jackets',
        slug: 'jackets',
        description: 'Quilted bombers, insulated puffers, and windproof outerwear lots.',
        sortOrder: 1,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cat_cardigans',
        name: 'Cardigans',
        slug: 'cardigans',
        description: 'Cable-knit, fine-gauge wool, and button-down winter cardigans.',
        sortOrder: 2,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cat_sweaters',
        name: 'Sweaters',
        slug: 'sweaters',
        description: 'Merino and blended wool pullovers in full size runs.',
        sortOrder: 3,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cat_hoodies',
        name: 'Hoodies & Fleece',
        slug: 'hoodies-fleece',
        description: 'Heavyweight 380 GSM brushed fleece zip-ups and winter hoodies.',
        sortOrder: 4,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cat_accessories',
        name: 'Winter Accessories',
        slug: 'winter-accessories',
        description: 'Knitted caps, mufflers, and thermal gloves packed by the dozen.',
        sortOrder: 5,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    products: [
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
        createdAt: now,
        updatedAt: now,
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
        createdAt: now,
        updatedAt: now,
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
        createdAt: now,
        updatedAt: now,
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
        createdAt: now,
        updatedAt: now,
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
        createdAt: now,
        updatedAt: now,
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
        createdAt: now,
        updatedAt: now,
      },
    ],
    allowedBuyers: [],
    adminAccessPeople: [
      {
        id: 'adm_primary_owner',
        fullName: 'Primary Owner (HIRA TRADING INC)',
        personalPhone: '8722263556',
        designation: 'Owner / Sole Admin Mobile',
        email: '',
        city: '',
        address: '',
        idReference: 'PRIMARY-ADMIN',
        notes: 'Primary authorized admin mobile number (+91 8722263556).',
        isActive: true,
        grantedAt: now,
        updatedAt: now,
      },
    ],
    adminLoginLogs: [],
    orders: [],
  };
}

function loadStore(): StoreData {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      if (parsed && Array.isArray(parsed.categories) && Array.isArray(parsed.products)) {
        const now = new Date().toISOString();
        let needsSave = false;
        const rawSettings = parsed.settings || createInitialStore().settings;
        const migratedSettings: StoredSettings = { ...rawSettings };
        if (migratedSettings.contactPhone === '948937166') {
          migratedSettings.contactPhone = '9448937166';
          migratedSettings.updatedAt = now;
          needsSave = true;
        }
        if (migratedSettings.location.trim().toLowerCase() === 'bangalore') {
          migratedSettings.location = '';
          migratedSettings.updatedAt = now;
          needsSave = true;
        }
        const migratedBuyers: StoredAllowedBuyer[] = (parsed.allowedBuyers || []).map((b) => ({
          ...b,
          email: typeof b.email === 'string' ? b.email : '',
          address: typeof b.address === 'string' ? b.address : '',
          gstNumber: typeof b.gstNumber === 'string' ? b.gstNumber : '',
          lastLoginAt: b.lastLoginAt ?? null,
          loginCount: typeof b.loginCount === 'number' ? b.loginCount : 0,
        }));
        const migratedPeople: StoredAdminAccessPerson[] = Array.isArray(parsed.adminAccessPeople)
          ? parsed.adminAccessPeople.map((p) => {
              if (
                p.id === 'adm_primary_owner' &&
                (p.city.trim().toLowerCase() === 'bangalore' ||
                  p.address.trim().toLowerCase() === 'bangalore')
              ) {
                needsSave = true;
                return { ...p, city: '', address: '', updatedAt: now };
              }
              return p;
            })
          : [
              {
                id: 'adm_primary_owner',
                fullName: 'Primary Owner (HIRA TRADING INC)',
                personalPhone: '8722263556',
                designation: 'Owner / Sole Admin Mobile',
                email: '',
                city: '',
                address: '',
                idReference: 'PRIMARY-ADMIN',
                notes: 'Primary authorized admin mobile number (+91 8722263556).',
                isActive: true,
                grantedAt: now,
                updatedAt: now,
              },
            ];
        const loaded: StoreData = {
          adminPinCredential: parsed.adminPinCredential ?? null,
          settings: migratedSettings,
          categories: parsed.categories,
          products: parsed.products,
          allowedBuyers: migratedBuyers,
          adminAccessPeople: migratedPeople,
          adminLoginLogs: Array.isArray(parsed.adminLoginLogs) ? parsed.adminLoginLogs : [],
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        };
        if (needsSave) {
          saveStore(loaded);
        }
        return loaded;
      }
    }
  } catch {
    // Fallback to initial store on corrupt file
  }
  const initial = createInitialStore();
  saveStore(initial);
  return initial;
}

function saveStore(data: StoreData): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_FILE);
}

let store: StoreData = loadStore();

// Simple in-memory rate limiter for auth endpoints
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

// ---------------------------------------------------------------------------
// Auth Middlewares
// ---------------------------------------------------------------------------
function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function requireAnySession(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }
  if (session.role === 'customer') {
    const activeBuyer = store.allowedBuyers.find(
      (b) => b.phoneDigits === session.mobileDigits && b.isActive
    );
    if (!activeBuyer) {
      res.status(403).json({ error: 'Customer mobile access has been revoked.' });
      return;
    }
  }
  req.session = session;
  next();
}

function recordAdminLoginLog(
  req: Request,
  entry: { mobile: string; operatorName: string; status: 'success' | 'failed'; reason: string }
): void {
  const log: StoredAdminLoginLog = {
    id: generateId('log'),
    mobile: entry.mobile.slice(0, 20),
    operatorName: entry.operatorName.slice(0, 100),
    status: entry.status,
    reason: entry.reason.slice(0, 140),
    ipAddress: (req.ip || 'unknown').slice(0, 64),
    userAgent: String(req.headers['user-agent'] || 'Unknown').slice(0, 200),
    timestamp: new Date().toISOString(),
  };
  store.adminLoginLogs.unshift(log);
  if (store.adminLoginLogs.length > 200) {
    store.adminLoginLogs = store.adminLoginLogs.slice(0, 200);
  }
  saveStore(store);
}

function requireAdminSession(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const session = verifySessionToken(token);
  const adminMob = getConfiguredAdminMobile();
  if (!session || session.role !== 'admin' || session.mobileDigits !== adminMob.digits) {
    res.status(403).json({ error: 'Admin access denied.' });
    return;
  }
  req.session = session;
  next();
}

// ---------------------------------------------------------------------------
// Express App & Routes
// ---------------------------------------------------------------------------
async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Public shop branding & auth status (no secrets exposed)
  app.get('/api/public/info', (_req, res) => {
    const envPinSet = getEnvAdminPin().length >= 4;
    const pinConfigured = envPinSet || store.adminPinCredential !== null;
    res.json({
      settings: store.settings,
      pinConfigured,
    });
  });

  // First-run Admin PIN claim (locked once env ADMIN_PIN is set OR already claimed)
  app.post('/api/admin/setup', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many attempts. Please wait before trying again.' });
      return;
    }

    if (getEnvAdminPin().length >= 4 || store.adminPinCredential !== null) {
      res.status(403).json({ error: 'Admin PIN is already configured.' });
      return;
    }

    const adminMob = getConfiguredAdminMobile();
    const enteredMob = normalizePhone(req.body?.mobile);
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const operatorName =
      typeof req.body?.operatorName === 'string' && req.body.operatorName.trim()
        ? req.body.operatorName.trim().slice(0, 100)
        : 'Primary Admin';

    if (!enteredMob || enteredMob.digits !== adminMob.digits) {
      recordAdminLoginLog(req, {
        mobile: enteredMob?.local10 || String(req.body?.mobile || '').slice(0, 20),
        operatorName,
        status: 'failed',
        reason: 'Unauthorized mobile number attempted Admin PIN setup',
      });
      res.status(403).json({ error: 'Only mobile number 8722263556 is authorized for Admin access.' });
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      res.status(400).json({ error: 'Admin PIN must be a 6-digit number.' });
      return;
    }

    store.adminPinCredential = hashPin(pin);
    recordAdminLoginLog(req, {
      mobile: adminMob.local10,
      operatorName,
      status: 'success',
      reason: 'Initial Admin PIN activated & signed in',
    });

    const token = signSessionToken({
      role: 'admin',
      mobileDigits: adminMob.digits,
      exp: Date.now() + SESSION_TTL_MS,
    });
    res.json({
      token,
      role: 'admin',
      mobile: adminMob.local10,
      e164: adminMob.e164,
      operatorName,
    });
  });

  // Admin Login with Single Mobile (8722263556) + Locked PIN only
  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Please try again later.' });
      return;
    }

    const adminMob = getConfiguredAdminMobile();
    const enteredMob = normalizePhone(req.body?.mobile);
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const operatorName =
      typeof req.body?.operatorName === 'string' && req.body.operatorName.trim()
        ? req.body.operatorName.trim().slice(0, 100)
        : 'Primary Admin';

    if (!enteredMob || enteredMob.digits !== adminMob.digits) {
      recordAdminLoginLog(req, {
        mobile: enteredMob?.local10 || String(req.body?.mobile || '').slice(0, 20),
        operatorName,
        status: 'failed',
        reason: 'Unauthorized mobile number attempted Admin login',
      });
      res.status(403).json({ error: 'Only mobile number 8722263556 is authorized for Admin access.' });
      return;
    }

    const envPin = getEnvAdminPin();
    let valid = false;
    if (envPin.length >= 4) {
      valid = verifyPinConstantTime(pin, envPin);
    } else if (store.adminPinCredential) {
      valid = verifyPinAgainstHash(pin, store.adminPinCredential);
    } else {
      res.status(409).json({
        error: 'Admin PIN has not been set up yet. Complete first-time PIN setup.',
        needsSetup: true,
      });
      return;
    }

    if (!valid) {
      recordAdminLoginLog(req, {
        mobile: adminMob.local10,
        operatorName,
        status: 'failed',
        reason: 'Incorrect Admin PIN',
      });
      res.status(401).json({ error: 'Invalid admin mobile number or PIN.' });
      return;
    }

    recordAdminLoginLog(req, {
      mobile: adminMob.local10,
      operatorName,
      status: 'success',
      reason: 'Signed in with Admin Mobile + PIN',
    });

    const token = signSessionToken({
      role: 'admin',
      mobileDigits: adminMob.digits,
      exp: Date.now() + SESSION_TTL_MS,
    });

    res.json({
      token,
      role: 'admin',
      mobile: adminMob.local10,
      e164: adminMob.e164,
      operatorName,
    });
  });

  // Customer Login with Permitted Mobile Number
  app.post('/api/customer/login', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a moment.' });
      return;
    }

    const entered = normalizePhone(req.body?.mobile);
    if (!entered) {
      res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
      return;
    }

    const adminMob = getConfiguredAdminMobile();
    if (entered.digits === adminMob.digits) {
      res.status(403).json({
        error: 'Admin mobile detected. Please sign in on the Admin Login tab with your PIN.',
        isAdminMobile: true,
      });
      return;
    }

    const buyer = store.allowedBuyers.find(
      (b) => b.phoneDigits === entered.digits && b.isActive
    );
    if (!buyer) {
      const shopLabel = store.settings.location
        ? `${store.settings.shopName}, ${store.settings.location}`
        : store.settings.shopName;
      res.status(403).json({
        error: `Mobile number ${entered.local10} is not permitted. Contact ${shopLabel} (Mob: ${store.settings.contactPhone}) to authorize access.`,
      });
      return;
    }

    buyer.lastLoginAt = new Date().toISOString();
    buyer.loginCount = (buyer.loginCount || 0) + 1;
    saveStore(store);

    const token = signSessionToken({
      role: 'customer',
      mobileDigits: entered.digits,
      exp: Date.now() + SESSION_TTL_MS,
    });

    res.json({
      token,
      role: 'customer',
      mobile: entered.local10,
      e164: entered.e164,
      customerName: buyer.customerName,
      firmName: buyer.firmName,
    });
  });

  // Protected Catalog Fetch (Permitted Customer or Admin)
  app.get('/api/catalog', requireAnySession, (req: AuthedRequest, res) => {
    const activeCategories = store.categories
      .filter((c) => c.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    const visibleProducts = store.products
      .filter((p) => p.isVisible)
      .sort((a, b) => a.sku.localeCompare(b.sku));
    const myOrders =
      req.session?.role === 'admin'
        ? store.orders
        : store.orders.filter((o) => o.buyerPhoneDigits === req.session?.mobileDigits);

    res.json({
      settings: store.settings,
      categories: activeCategories,
      products: visibleProducts,
      myOrders,
    });
  });

  // Submit Wholesale Order (Permitted Customer or Admin)
  app.post('/api/orders', requireAnySession, (req: AuthedRequest, res) => {
    const firmName = typeof req.body?.firmName === 'string' ? req.body.firmName.trim().slice(0, 140) : '';
    const buyerName = typeof req.body?.buyerName === 'string' ? req.body.buyerName.trim().slice(0, 120) : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 30) : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 100) : '';
    const gstNumber = typeof req.body?.gstNumber === 'string' ? req.body.gstNumber.trim().slice(0, 30) : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) : '';
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!firmName || !buyerName || phone.length < 6 || !city) {
      res.status(400).json({ error: 'Firm Name, Buyer Name, Phone, and City are required.' });
      return;
    }
    if (rawItems.length === 0 || rawItems.length > 100) {
      res.status(400).json({ error: 'Order must contain between 1 and 100 items.' });
      return;
    }

    const orderId = generateId('ord');
    const orderNumber = `HTI-${Date.now().toString().slice(-6)}`;
    const productMap = new Map(store.products.map((p) => [p.id, p]));
    const items: StoredOrderItem[] = [];

    for (const rawItem of rawItems) {
      const productId = typeof rawItem?.productId === 'string' ? rawItem.productId : '';
      const qty = Math.floor(Number(rawItem?.quantity));
      const prod = productMap.get(productId);
      if (!prod || !prod.isVisible || !Number.isFinite(qty) || qty < 1 || qty > prod.stockQty) {
        res.status(400).json({ error: 'One or more ordered quantities exceed available stock.' });
        return;
      }
      items.push({
        id: generateId('itm'),
        orderId,
        productId: prod.id,
        sku: prod.sku,
        productName: prod.name,
        categoryName: prod.categoryName,
        unitPrice: prod.wholesalePrice,
        packSize: prod.packSize,
        quantity: qty,
        lineTotal: qty * prod.wholesalePrice,
        imageUrl: prod.imageUrl,
      });
    }

    const totalPieces = items.reduce((sum, i) => sum + i.quantity, 0);
    const totalAmount = items.reduce((sum, i) => sum + i.lineTotal, 0);
    const now = new Date().toISOString();

    const order: StoredOrder = {
      id: orderId,
      orderNumber,
      buyerPhoneDigits: req.session?.mobileDigits || '',
      firmName,
      buyerName,
      phone,
      city,
      gstNumber,
      notes,
      status: 'pending',
      itemCount: items.length,
      totalPieces,
      totalAmount,
      stockDeducted: false,
      items,
      createdAt: now,
      updatedAt: now,
    };

    store.orders.unshift(order);
    saveStore(store);

    res.status(201).json({ orderId, orderNumber, order });
  });

  // -------------------------------------------------------------------------
  // Admin-Only API Routes
  // -------------------------------------------------------------------------
  app.get('/api/admin/state', requireAdminSession, (_req, res) => {
    res.json({
      settings: store.settings,
      categories: [...store.categories].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
      ),
      products: [...store.products].sort((a, b) => a.sku.localeCompare(b.sku)),
      allowedBuyers: store.allowedBuyers,
      adminAccessPeople: store.adminAccessPeople,
      adminLoginLogs: store.adminLoginLogs,
      orders: store.orders,
      adminMobile: getConfiguredAdminMobile().local10,
    });
  });

  // Categories CRUD
  app.post('/api/admin/categories', requireAdminSession, (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 300) : '';
    const sortOrder = Math.max(0, Math.min(1000, Math.floor(Number(req.body?.sortOrder) || 0)));
    const isActive = req.body?.isActive !== false;

    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }

    const now = new Date().toISOString();
    const cat: StoredCategory = {
      id: generateId('cat'),
      name,
      slug: slugify(name),
      description,
      sortOrder,
      isActive,
      createdAt: now,
      updatedAt: now,
    };
    store.categories.push(cat);
    saveStore(store);
    res.status(201).json(cat);
  });

  app.patch('/api/admin/categories/:id', requireAdminSession, (req, res) => {
    const cat = store.categories.find((c) => c.id === req.params.id);
    if (!cat) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      cat.name = req.body.name.trim().slice(0, 80);
      cat.slug = slugify(cat.name);
    }
    if (typeof req.body?.description === 'string') {
      cat.description = req.body.description.trim().slice(0, 300);
    }
    if (req.body?.sortOrder !== undefined) {
      cat.sortOrder = Math.max(0, Math.min(1000, Math.floor(Number(req.body.sortOrder) || 0)));
    }
    if (typeof req.body?.isActive === 'boolean') {
      cat.isActive = req.body.isActive;
    }
    cat.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json(cat);
  });

  app.delete('/api/admin/categories/:id', requireAdminSession, (req, res) => {
    const hasProducts = store.products.some((p) => p.categoryId === req.params.id);
    if (hasProducts) {
      res.status(400).json({ error: 'Remove or reassign products in this category first.' });
      return;
    }
    store.categories = store.categories.filter((c) => c.id !== req.params.id);
    saveStore(store);
    res.json({ deleted: true });
  });

  // Products CRUD + Quick Qty Update
  app.post('/api/admin/products', requireAdminSession, (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 140) : '';
    const sku = typeof req.body?.sku === 'string' ? req.body.sku.trim().slice(0, 40) : '';
    const cat = store.categories.find((c) => c.id === req.body?.categoryId);

    if (!name || !sku || !cat) {
      res.status(400).json({ error: 'Valid product name, SKU, and category are required.' });
      return;
    }

    const packSize = Math.max(1, Math.min(500, Math.floor(Number(req.body?.packSize) || 6)));
    const now = new Date().toISOString();
    const product: StoredProduct = {
      id: generateId('prod'),
      sku,
      name,
      categoryId: cat.id,
      categoryName: cat.name,
      description:
        typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 600) : '',
      fabric: typeof req.body?.fabric === 'string' ? req.body.fabric.trim().slice(0, 120) : '',
      sizeRange:
        typeof req.body?.sizeRange === 'string' ? req.body.sizeRange.trim().slice(0, 80) : '',
      colors: sanitizeColors(req.body?.colors),
      wholesalePrice: Math.max(
        1,
        Math.min(1000000, Math.round(Number(req.body?.wholesalePrice) || 100))
      ),
      mrp: Math.max(0, Math.min(1000000, Math.round(Number(req.body?.mrp) || 0))),
      packSize,
      minOrderQty: Math.max(
        1,
        Math.min(10000, Math.floor(Number(req.body?.minOrderQty) || packSize))
      ),
      stockQty: Math.max(0, Math.min(1000000, Math.floor(Number(req.body?.stockQty) || 0))),
      qtyOptions: sanitizeQtyOptions(req.body?.qtyOptions, packSize),
      showStockQty: req.body?.showStockQty !== false,
      isVisible: req.body?.isVisible !== false,
      imageUrl: sanitizeImageUrl(req.body?.imageUrl),
      createdAt: now,
      updatedAt: now,
    };

    store.products.push(product);
    saveStore(store);
    res.status(201).json(product);
  });

  app.patch('/api/admin/products/:id', requireAdminSession, (req, res) => {
    const product = store.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    if (typeof req.body?.sku === 'string' && req.body.sku.trim()) {
      product.sku = req.body.sku.trim().slice(0, 40);
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      product.name = req.body.name.trim().slice(0, 140);
    }
    if (typeof req.body?.categoryId === 'string') {
      const cat = store.categories.find((c) => c.id === req.body.categoryId);
      if (cat) {
        product.categoryId = cat.id;
        product.categoryName = cat.name;
      }
    }
    if (typeof req.body?.description === 'string') {
      product.description = req.body.description.trim().slice(0, 600);
    }
    if (typeof req.body?.fabric === 'string') {
      product.fabric = req.body.fabric.trim().slice(0, 120);
    }
    if (typeof req.body?.sizeRange === 'string') {
      product.sizeRange = req.body.sizeRange.trim().slice(0, 80);
    }
    if (req.body?.colors !== undefined) {
      product.colors = sanitizeColors(req.body.colors);
    }
    if (req.body?.wholesalePrice !== undefined) {
      product.wholesalePrice = Math.max(
        1,
        Math.min(1000000, Math.round(Number(req.body.wholesalePrice) || product.wholesalePrice))
      );
    }
    if (req.body?.mrp !== undefined) {
      product.mrp = Math.max(0, Math.min(1000000, Math.round(Number(req.body.mrp) || 0)));
    }
    if (req.body?.packSize !== undefined) {
      product.packSize = Math.max(1, Math.min(500, Math.floor(Number(req.body.packSize) || 6)));
    }
    if (req.body?.minOrderQty !== undefined) {
      product.minOrderQty = Math.max(
        1,
        Math.min(10000, Math.floor(Number(req.body.minOrderQty) || 1))
      );
    }
    if (req.body?.stockQty !== undefined) {
      product.stockQty = Math.max(
        0,
        Math.min(1000000, Math.floor(Number(req.body.stockQty) || 0))
      );
    }
    if (req.body?.qtyOptions !== undefined) {
      product.qtyOptions = sanitizeQtyOptions(req.body.qtyOptions, product.packSize);
    }
    if (typeof req.body?.showStockQty === 'boolean') {
      product.showStockQty = req.body.showStockQty;
    }
    if (typeof req.body?.isVisible === 'boolean') {
      product.isVisible = req.body.isVisible;
    }
    if (req.body?.imageUrl !== undefined) {
      product.imageUrl = sanitizeImageUrl(req.body.imageUrl);
    }

    product.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json(product);
  });

  app.delete('/api/admin/products/:id', requireAdminSession, (req, res) => {
    store.products = store.products.filter((p) => p.id !== req.params.id);
    saveStore(store);
    res.json({ deleted: true });
  });

  // Permitted Customer Mobile Numbers CRUD (stores complete buyer information)
  app.post('/api/admin/buyers', requireAdminSession, (req, res) => {
    const normalized = normalizePhone(req.body?.phone);
    if (!normalized) {
      res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
      return;
    }
    const adminMob = getConfiguredAdminMobile();
    if (normalized.digits === adminMob.digits) {
      res.status(400).json({
        error: '8722263556 is reserved exclusively for Admin access and cannot be added as a customer.',
      });
      return;
    }
    const customerName =
      typeof req.body?.customerName === 'string' && req.body.customerName.trim()
        ? req.body.customerName.trim().slice(0, 120)
        : 'Wholesale Customer';
    const firmName =
      typeof req.body?.firmName === 'string' ? req.body.firmName.trim().slice(0, 140) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 140) : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 100) : '';
    const address =
      typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 260) : '';
    const gstNumber =
      typeof req.body?.gstNumber === 'string' ? req.body.gstNumber.trim().slice(0, 30) : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 300) : '';
    const now = new Date().toISOString();

    const existing = store.allowedBuyers.find((b) => b.phoneDigits === normalized.digits);
    if (existing) {
      existing.customerName = customerName;
      existing.firmName = firmName;
      existing.email = email;
      existing.city = city;
      existing.address = address;
      existing.gstNumber = gstNumber;
      existing.notes = notes;
      existing.isActive = true;
      existing.updatedAt = now;
      saveStore(store);
      res.json(existing);
      return;
    }

    const buyer: StoredAllowedBuyer = {
      id: normalized.digits,
      phoneDigits: normalized.digits,
      phoneE164: normalized.e164,
      phoneHash: sha256Hex(normalized.digits),
      customerName,
      firmName,
      email,
      city,
      address,
      gstNumber,
      notes,
      isActive: true,
      lastLoginAt: null,
      loginCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    store.allowedBuyers.unshift(buyer);
    saveStore(store);
    res.status(201).json(buyer);
  });

  app.patch('/api/admin/buyers/:id', requireAdminSession, (req, res) => {
    const buyer = store.allowedBuyers.find((b) => b.id === req.params.id);
    if (!buyer) {
      res.status(404).json({ error: 'Customer record not found.' });
      return;
    }
    if (typeof req.body?.isActive === 'boolean') {
      buyer.isActive = req.body.isActive;
    }
    buyer.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json(buyer);
  });

  app.delete('/api/admin/buyers/:id', requireAdminSession, (req, res) => {
    store.allowedBuyers = store.allowedBuyers.filter((b) => b.id !== req.params.id);
    saveStore(store);
    res.json({ deleted: true });
  });

  // Stored Directory of People Given Admin Access (login still strictly locked to 8722263556 + PIN)
  app.post('/api/admin/access-people', requireAdminSession, (req, res) => {
    const fullName =
      typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 120) : '';
    const personalPhone =
      typeof req.body?.personalPhone === 'string' ? req.body.personalPhone.trim().slice(0, 30) : '';
    if (!fullName) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    const now = new Date().toISOString();
    const record: StoredAdminAccessPerson = {
      id: generateId('adm'),
      fullName,
      personalPhone,
      designation:
        typeof req.body?.designation === 'string' ? req.body.designation.trim().slice(0, 100) : '',
      email: typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 140) : '',
      city: typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 100) : '',
      address: typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 260) : '',
      idReference:
        typeof req.body?.idReference === 'string' ? req.body.idReference.trim().slice(0, 80) : '',
      notes: typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 300) : '',
      isActive: true,
      grantedAt: now,
      updatedAt: now,
    };
    store.adminAccessPeople.unshift(record);
    saveStore(store);
    res.status(201).json(record);
  });

  app.patch('/api/admin/access-people/:id', requireAdminSession, (req, res) => {
    const person = store.adminAccessPeople.find((p) => p.id === req.params.id);
    if (!person) {
      res.status(404).json({ error: 'Admin access record not found.' });
      return;
    }
    if (typeof req.body?.isActive === 'boolean') {
      person.isActive = req.body.isActive;
    }
    if (typeof req.body?.notes === 'string') {
      person.notes = req.body.notes.trim().slice(0, 300);
    }
    person.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json(person);
  });

  app.delete('/api/admin/access-people/:id', requireAdminSession, (req, res) => {
    if (req.params.id === 'adm_primary_owner') {
      res.status(400).json({ error: 'Primary admin owner record cannot be deleted.' });
      return;
    }
    store.adminAccessPeople = store.adminAccessPeople.filter((p) => p.id !== req.params.id);
    saveStore(store);
    res.json({ deleted: true });
  });

  // Orders Management
  app.patch('/api/admin/orders/:id', requireAdminSession, (req, res) => {
    const order = store.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const validStatuses: OrderStatus[] = [
      'pending',
      'confirmed',
      'packed',
      'dispatched',
      'cancelled',
    ];
    if (validStatuses.includes(req.body?.status)) {
      order.status = req.body.status;
    }
    if (req.body?.deductStock === true && !order.stockDeducted) {
      for (const item of order.items) {
        const prod = store.products.find((p) => p.id === item.productId);
        if (prod) {
          prod.stockQty = Math.max(0, prod.stockQty - item.quantity);
          prod.updatedAt = new Date().toISOString();
        }
      }
      order.stockDeducted = true;
    }
    order.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json(order);
  });

  // Shop Settings Update
  app.patch('/api/admin/settings', requireAdminSession, (req, res) => {
    if (typeof req.body?.shopName === 'string' && req.body.shopName.trim()) {
      store.settings.shopName = req.body.shopName.trim().slice(0, 80);
    }
    if (typeof req.body?.tagline === 'string') {
      store.settings.tagline = req.body.tagline.trim().slice(0, 200);
    }
    if (typeof req.body?.currencySymbol === 'string' && req.body.currencySymbol.trim()) {
      store.settings.currencySymbol = req.body.currencySymbol.trim().slice(0, 6);
    }
    if (typeof req.body?.dispatchNote === 'string') {
      store.settings.dispatchNote = req.body.dispatchNote.trim().slice(0, 160);
    }
    if (typeof req.body?.contactPhone === 'string') {
      store.settings.contactPhone = req.body.contactPhone.trim().slice(0, 30);
    }
    if (typeof req.body?.location === 'string') {
      store.settings.location = req.body.location.trim().slice(0, 120);
    }
    store.settings.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json(store.settings);
  });

  // -------------------------------------------------------------------------
  // Vite Middleware (Dev) or Static Dist (Production)
  // -------------------------------------------------------------------------
  const distDir = path.resolve(process.cwd(), 'dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HIRA TRADING INC portal running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
