import type { StorefrontSettings } from '../types';
import { formatCurrency } from './catalogData';

export interface OrderSheetLineItem {
  sku: string;
  productName: string;
  categoryName: string;
  packSize: number;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  imageUrl?: string;
}

export interface OrderSheetPayload {
  orderNumber?: string;
  dateLabel?: string;
  firmName: string;
  buyerName: string;
  phone: string;
  city: string;
  gstNumber: string;
  notes: string;
  items: OrderSheetLineItem[];
  settings: StorefrontSettings;
}

function resolveCanvasImageUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/')) {
    return `./${trimmed.slice(1)}`;
  }
  if (
    trimmed.startsWith('./src/assets/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

function loadImageForCanvas(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (src.startsWith('http://') || src.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }
    const timeout = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let result = text;
  while (result.length > 1 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}…`;
}

export function buildWhatsAppOrderText(payload: OrderSheetPayload): string {
  const { settings, items } = payload;
  const totalPieces = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = items.reduce((sum, item) => sum + item.lineTotal, 0);

  const lines = [
    `*${settings.shopName} — WHOLESALE ORDER SHEET*`,
    `Mob: ${settings.contactPhone}`,
    payload.orderNumber ? `Order Ref: #${payload.orderNumber}` : null,
    '--------------------------------',
    payload.firmName ? `Firm: ${payload.firmName}` : null,
    payload.buyerName ? `Buyer: ${payload.buyerName}` : null,
    payload.phone ? `Mobile: ${payload.phone}` : null,
    payload.city ? `City: ${payload.city}` : null,
    payload.gstNumber ? `GSTIN: ${payload.gstNumber}` : null,
    '--------------------------------',
    ...items.map(
      (item, idx) =>
        `${idx + 1}. ${item.productName} (${item.sku}) — ${item.quantity} pcs @ ${formatCurrency(
          item.unitPrice,
          settings.currencySymbol
        )} = ${formatCurrency(item.lineTotal, settings.currencySymbol)}`
    ),
    '--------------------------------',
    `Total SKUs: ${items.length}`,
    `Total Quantity: ${totalPieces} pcs`,
    `*Estimated Wholesale Total: ${formatCurrency(totalAmount, settings.currencySymbol)}*`,
    payload.notes ? `Notes: ${payload.notes}` : null,
  ].filter(Boolean);

  return lines.join('\n');
}

export function buildWhatsAppOrderUrl(shopPhone: string, messageText: string): string {
  let digits = (shopPhone || '9448937166').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  if (!digits) {
    digits = '919448937166';
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(messageText)}`;
}

export async function generateOrderSheetImage(
  payload: OrderSheetPayload
): Promise<{ blob: Blob; dataUrl: string; filename: string }> {
  const { settings, items } = payload;
  const totalPieces = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = items.reduce((sum, item) => sum + item.lineTotal, 0);

  const width = 1200;
  const padX = 48;
  const contentW = width - padX * 2;
  const headerH = 124;

  const hasBuyerDetails = Boolean(
    payload.firmName || payload.buyerName || payload.phone || payload.city || payload.gstNumber
  );
  const buyerBoxH = hasBuyerDetails ? 108 : 0;
  const tableHeaderH = 44;
  const rowH = 88;
  const footerH = 148;
  const gapAfterHeader = 28;
  const gapAfterBuyer = hasBuyerDetails ? 24 : 0;
  const gapAfterTable = 28;

  const height =
    headerH +
    gapAfterHeader +
    buyerBoxH +
    gapAfterBuyer +
    tableHeaderH +
    Math.max(1, items.length) * rowH +
    gapAfterTable +
    footerH +
    36;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas rendering is unavailable in this browser.');
  }
  ctx.scale(scale, scale);

  // Clean White Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Header Band (Slate Navy #0F4C81)
  ctx.fillStyle = '#0F4C81';
  ctx.fillRect(0, 0, width, headerH);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 30px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(settings.shopName.toUpperCase(), padX, 30);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.font = '600 13px "DM Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText('WHOLESALE ORDER SHEET', padX, 72);

  // Header Right: Contact & Order Ref
  const dateText =
    payload.dateLabel ||
    new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  const refText = payload.orderNumber ? `ORDER #${payload.orderNumber}` : 'ORDER SHEET';

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`Mob: ${settings.contactPhone}`, width - padX, 32);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = '500 13px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`${refText}  ·  ${dateText}`, width - padX, 64);
  ctx.textAlign = 'left';

  let cursorY = headerH + gapAfterHeader;

  // Buyer Details Card
  if (hasBuyerDetails) {
    drawRoundedRect(ctx, padX, cursorY, contentW, buyerBoxH, 10);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.stroke();

    const col1X = padX + 20;
    const col2X = padX + contentW * 0.52;

    ctx.fillStyle = '#64748B';
    ctx.font = '600 11px "DM Sans", system-ui, sans-serif';
    ctx.fillText('FIRM / SHOP', col1X, cursorY + 16);
    ctx.fillText('CONTACT & CITY', col2X, cursorY + 16);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 16px "DM Sans", system-ui, sans-serif';
    ctx.fillText(
      truncateText(ctx, payload.firmName || payload.buyerName || 'Wholesale Buyer', contentW * 0.46),
      col1X,
      cursorY + 36
    );

    ctx.font = '500 13px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#334155';
    const subLeft = [
      payload.buyerName ? `Buyer: ${payload.buyerName}` : '',
      payload.gstNumber ? `GSTIN: ${payload.gstNumber}` : '',
    ]
      .filter(Boolean)
      .join('  ·  ');
    if (subLeft) {
      ctx.fillText(truncateText(ctx, subLeft, contentW * 0.46), col1X, cursorY + 64);
    }

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      truncateText(ctx, payload.phone || '—', contentW * 0.44),
      col2X,
      cursorY + 36
    );

    ctx.fillStyle = '#334155';
    ctx.font = '500 13px "DM Sans", system-ui, sans-serif';
    const subRight = [payload.city, payload.notes ? `Note: ${payload.notes}` : '']
      .filter(Boolean)
      .join('  ·  ');
    if (subRight) {
      ctx.fillText(truncateText(ctx, subRight, contentW * 0.44), col2X, cursorY + 64);
    }

    cursorY += buyerBoxH + gapAfterBuyer;
  }

  // Preload all garment thumbnail images concurrently
  const loadedImages = await Promise.all(
    items.map((item) => loadImageForCanvas(resolveCanvasImageUrl(item.imageUrl)))
  );

  // Table Outer Border
  const tableTotalH = tableHeaderH + Math.max(1, items.length) * rowH;
  drawRoundedRect(ctx, padX, cursorY, contentW, tableTotalH, 10);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Table Header Band
  ctx.save();
  drawRoundedRect(ctx, padX, cursorY, contentW, tableTotalH, 10);
  ctx.clip();

  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(padX, cursorY, contentW, tableHeaderH);

  ctx.strokeStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(padX, cursorY + tableHeaderH);
  ctx.lineTo(padX + contentW, cursorY + tableHeaderH);
  ctx.stroke();

  // Column X positions
  const colNumX = padX + 18;
  const colImgX = padX + 54;
  const colProdX = padX + 150;
  const colSetX = padX + 660;
  const colQtyX = padX + 790;
  const colRateX = padX + 920;
  const colAmtX = padX + contentW - 20;

  ctx.fillStyle = '#475569';
  ctx.font = '700 11px "DM Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const hdrMidY = cursorY + tableHeaderH / 2;
  ctx.fillText('#', colNumX, hdrMidY);
  ctx.fillText('PHOTO', colImgX, hdrMidY);
  ctx.fillText('PRODUCT & SKU', colProdX, hdrMidY);
  ctx.fillText('PACK', colSetX, hdrMidY);
  ctx.textAlign = 'right';
  ctx.fillText('QTY', colQtyX, hdrMidY);
  ctx.fillText('RATE / PC', colRateX, hdrMidY);
  ctx.fillText('LINE TOTAL', colAmtX, hdrMidY);
  ctx.textAlign = 'left';

  // Render Item Rows
  items.forEach((item, idx) => {
    const rowY = cursorY + tableHeaderH + idx * rowH;
    if (idx % 2 === 1) {
      ctx.fillStyle = '#FAFCFF';
      ctx.fillRect(padX, rowY, contentW, rowH);
    }

    if (idx > 0) {
      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(padX, rowY);
      ctx.lineTo(padX + contentW, rowY);
      ctx.stroke();
    }

    const midY = rowY + rowH / 2;

    // Row Number
    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1).padStart(2, '0'), colNumX, midY);

    // Product Thumbnail Photo (76x60 rounded rect, object-cover crop)
    const imgW = 78;
    const imgH = 62;
    const imgY = rowY + (rowH - imgH) / 2;
    const imgEl = loadedImages[idx];

    ctx.save();
    drawRoundedRect(ctx, colImgX, imgY, imgW, imgH, 6);
    ctx.clip();
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(colImgX, imgY, imgW, imgH);

    if (imgEl && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
      const imgRatio = imgEl.naturalWidth / imgEl.naturalHeight;
      const boxRatio = imgW / imgH;
      let drawW = imgW;
      let drawH = imgH;
      let offsetX = colImgX;
      let offsetY = imgY;
      if (imgRatio > boxRatio) {
        drawW = imgH * imgRatio;
        offsetX = colImgX - (drawW - imgW) / 2;
      } else {
        drawH = imgW / imgRatio;
        offsetY = imgY - (drawH - imgH) / 2;
      }
      ctx.drawImage(imgEl, offsetX, offsetY, drawW, drawH);
    } else {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(item.sku.slice(0, 10), colImgX + imgW / 2, midY);
      ctx.textAlign = 'left';
    }
    ctx.restore();

    drawRoundedRect(ctx, colImgX, imgY, imgW, imgH, 6);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Product Name + SKU/Category
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 15px "DM Sans", system-ui, sans-serif';
    ctx.fillText(truncateText(ctx, item.productName, 480), colProdX, rowY + 22);

    ctx.fillStyle = '#64748B';
    ctx.font = '500 12px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      truncateText(ctx, `${item.sku}  ·  ${item.categoryName}`, 480),
      colProdX,
      rowY + 46
    );

    // Pack Size
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#475569';
    ctx.font = '500 12px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`${item.packSize} / set`, colSetX, midY);

    // Qty, Rate, Line Total
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 14px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`${item.quantity} pcs`, colQtyX, midY);

    ctx.fillStyle = '#475569';
    ctx.font = '500 13px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(formatCurrency(item.unitPrice, settings.currencySymbol), colRateX, midY);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(formatCurrency(item.lineTotal, settings.currencySymbol), colAmtX, midY);
    ctx.textAlign = 'left';
  });

  ctx.restore();

  // Footer Summary Section
  const footerY = cursorY + tableTotalH + gapAfterTable;

  // Left Footnote
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 14px "DM Sans", system-ui, sans-serif';
  ctx.fillText(settings.shopName, padX, footerY + 12);

  ctx.fillStyle = '#475569';
  ctx.font = '500 13px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`WhatsApp & Trade Desk: ${settings.contactPhone}`, padX, footerY + 36);

  if (settings.dispatchNote) {
    ctx.fillStyle = '#64748B';
    ctx.font = '400 12px "DM Sans", system-ui, sans-serif';
    ctx.fillText(truncateText(ctx, settings.dispatchNote, 580), padX, footerY + 64);
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 11px "DM Sans", system-ui, sans-serif';
  ctx.fillText('Wholesale Estimate (Ex-GST). Subject to lot confirmation.', padX, footerY + 96);

  // Right Total Summary Box
  const sumW = 390;
  const sumH = 122;
  const sumX = width - padX - sumW;
  drawRoundedRect(ctx, sumX, footerY, sumW, sumH, 10);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = '500 13px "DM Sans", system-ui, sans-serif';
  ctx.fillText('Total SKUs / Lots', sumX + 20, footerY + 18);
  ctx.fillText('Total Quantity', sumX + 20, footerY + 44);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`${items.length} SKUs`, sumX + sumW - 20, footerY + 18);
  ctx.fillText(`${totalPieces} pcs`, sumX + sumW - 20, footerY + 44);

  ctx.strokeStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(sumX + 18, footerY + 72);
  ctx.lineTo(sumX + sumW - 18, footerY + 72);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 15px "DM Sans", system-ui, sans-serif';
  ctx.fillText('Wholesale Total', sumX + 20, footerY + 86);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F4C81';
  ctx.font = '800 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(
    formatCurrency(totalAmount, settings.currencySymbol),
    sumX + sumW - 20,
    footerY + 82
  );
  ctx.textAlign = 'left';

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Could not export order sheet image.'));
    }, 'image/png');
  });

  const safeRef = (payload.orderNumber || `SHEET-${Date.now().toString().slice(-6)}`).replace(
    /[^a-zA-Z0-9_-]/g,
    ''
  );
  const filename = `HIRA-TRADING-INC-${safeRef}.png`;

  return { blob, dataUrl, filename };
}

export async function downloadOrderSheetImage(payload: OrderSheetPayload): Promise<string> {
  const { blob, filename } = await generateOrderSheetImage(payload);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}
