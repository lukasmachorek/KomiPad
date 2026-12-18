import { KomiPadNative } from 'komipad-native';
import { getIssuePanelsCacheFile, stripFileScheme } from '@/services/storage/paths';
import { PanelBox, ReadingDirection } from '@/types/models';

export interface PanelDetectionOptions {
  readingDirection?: ReadingDirection;
  minPanelFraction?: number;
  maxDepth?: number;
}

interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Decodes a base64 string into a Uint8Array without relying on Node Buffer globals.
 */
export function decodeBase64ToBytes(base64: string): Uint8Array {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  for (let i = 0; i < chars.length; i++) {
    lookup[chars.charCodeAt(i)] = i;
  }

  const cleaned = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  let padding = 0;
  if (cleaned.endsWith('==')) padding = 2;
  else if (cleaned.endsWith('=')) padding = 1;

  const byteLen = (cleaned.length * 3) / 4 - padding;
  const out = new Uint8Array(byteLen);
  let outIdx = 0;

  for (let i = 0; i < cleaned.length; i += 4) {
    const a = lookup[cleaned.charCodeAt(i)];
    const b = lookup[cleaned.charCodeAt(i + 1)];
    const c = lookup[cleaned.charCodeAt(i + 2)];
    const d = lookup[cleaned.charCodeAt(i + 3)];

    const triple = (a << 18) | (b << 12) | (c << 6) | d;
    if (outIdx < byteLen) out[outIdx++] = (triple >> 16) & 0xff;
    if (outIdx < byteLen) out[outIdx++] = (triple >> 8) & 0xff;
    if (outIdx < byteLen) out[outIdx++] = triple & 0xff;
  }
  return out;
}

/**
 * Estimates dominant gutter RGB color from the page perimeter (supports both classic white
 * gutters and modern dark/black Marvel Noir page backgrounds).
 */
function estimateGutterColor(rgba: Uint8Array, width: number, height: number): [number, number, number] {
  const bins = new Map<number, { count: number; r: number; g: number; b: number }>();
  const samplePixel = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const entry = bins.get(key);
    if (entry) {
      entry.count += 1;
      entry.r += r;
      entry.g += g;
      entry.b += b;
    } else {
      bins.set(key, { count: 1, r, g, b });
    }
  };

  for (let x = 0; x < width; x++) {
    samplePixel(x, 0);
    samplePixel(x, height - 1);
    if (height > 4) {
      samplePixel(x, 2);
      samplePixel(x, height - 3);
    }
  }
  for (let y = 0; y < height; y++) {
    samplePixel(0, y);
    samplePixel(width - 1, y);
    if (width > 4) {
      samplePixel(2, y);
      samplePixel(width - 3, y);
    }
  }

  let best = { count: 0, r: 255, g: 255, b: 255 };
  for (const val of bins.values()) {
    if (val.count > best.count) {
      best = val;
    }
  }
  if (best.count === 0) return [255, 255, 255];
  return [
    Math.round(best.r / best.count),
    Math.round(best.g / best.count),
    Math.round(best.b / best.count),
  ];
}

function isGutterPixel(
  rgba: Uint8Array,
  width: number,
  x: number,
  y: number,
  gutterRgb: [number, number, number],
  tolerance = 36
): boolean {
  const idx = (y * width + x) * 4;
  const dr = Math.abs(rgba[idx] - gutterRgb[0]);
  const dg = Math.abs(rgba[idx + 1] - gutterRgb[1]);
  const db = Math.abs(rgba[idx + 2] - gutterRgb[2]);
  return dr <= tolerance && dg <= tolerance && db <= tolerance;
}

function trimRectMargins(
  rgba: Uint8Array,
  imgW: number,
  rect: PixelRect,
  gutterRgb: [number, number, number]
): PixelRect {
  const contentRatio = 0.04; // 4% non-gutter pixels means real artwork
  let top = rect.y;
  let bottom = rect.y + rect.h - 1;
  let left = rect.x;
  let right = rect.x + rect.w - 1;

  const rowHasArtwork = (y: number, x0: number, x1: number) => {
    let nonGutter = 0;
    const len = x1 - x0 + 1;
    for (let x = x0; x <= x1; x++) {
      if (!isGutterPixel(rgba, imgW, x, y, gutterRgb)) nonGutter++;
    }
    return nonGutter / Math.max(1, len) > contentRatio;
  };

  const colHasArtwork = (x: number, y0: number, y1: number) => {
    let nonGutter = 0;
    const len = y1 - y0 + 1;
    for (let y = y0; y <= y1; y++) {
      if (!isGutterPixel(rgba, imgW, x, y, gutterRgb)) nonGutter++;
    }
    return nonGutter / Math.max(1, len) > contentRatio;
  };

  while (top < bottom && !rowHasArtwork(top, left, right)) top++;
  while (bottom > top && !rowHasArtwork(bottom, left, right)) bottom--;
  while (left < right && !colHasArtwork(left, top, bottom)) left++;
  while (right > left && !colHasArtwork(right, top, bottom)) right--;

  return {
    x: left,
    y: top,
    w: Math.max(1, right - left + 1),
    h: Math.max(1, bottom - top + 1),
  };
}

function findSplitBands(
  isGutterLine: boolean[],
  minBandThickness: number,
  minSegmentSize: number
): [number, number][] {
  const total = isGutterLine.length;
  const cuts: number[] = [];
  let runStart = -1;

  for (let i = 0; i < total; i++) {
    if (isGutterLine[i]) {
      if (runStart === -1) runStart = i;
    } else if (runStart !== -1) {
      const runLen = i - runStart;
      const mid = Math.floor((runStart + i) / 2);
      if (runLen >= minBandThickness && mid >= minSegmentSize && total - mid >= minSegmentSize) {
        cuts.push(mid);
      }
      runStart = -1;
    }
  }

  if (cuts.length === 0) return [];

  const segments: [number, number][] = [];
  let prev = 0;
  for (const cut of cuts) {
    if (cut - prev >= minSegmentSize) {
      segments.push([prev, cut]);
      prev = cut;
    }
  }
  if (total - prev >= minSegmentSize) {
    segments.push([prev, total]);
  }
  return segments.length >= 2 ? segments : [];
}

function recursiveXyCut(
  rgba: Uint8Array,
  imgW: number,
  imgH: number,
  rawRect: PixelRect,
  gutterRgb: [number, number, number],
  depth: number,
  maxDepth: number,
  minW: number,
  minH: number
): PixelRect[] {
  const rect = trimRectMargins(rgba, imgW, rawRect, gutterRgb);
  if (rect.w < minW || rect.h < minH) {
    return [];
  }
  if (depth >= maxDepth) {
    return [rect];
  }

  const minGutterPx = Math.max(2, Math.round(Math.min(imgW, imgH) * 0.01));
  const gutterThreshold = 0.94; // 94%+ pixels match gutter -> gutter line

  // 1. Try horizontal splits first (Western/Marvel comics read in rows top-to-bottom)
  const rowGutter: boolean[] = new Array(rect.h);
  for (let dy = 0; dy < rect.h; dy++) {
    let matches = 0;
    const y = rect.y + dy;
    for (let dx = 0; dx < rect.w; dx++) {
      if (isGutterPixel(rgba, imgW, rect.x + dx, y, gutterRgb)) matches++;
    }
    rowGutter[dy] = matches / rect.w >= gutterThreshold;
  }

  const hSegments = findSplitBands(rowGutter, minGutterPx, minH);
  if (hSegments.length >= 2) {
    const results: PixelRect[] = [];
    for (const [y0, y1] of hSegments) {
      const sub: PixelRect = { x: rect.x, y: rect.y + y0, w: rect.w, h: y1 - y0 };
      results.push(
        ...recursiveXyCut(rgba, imgW, imgH, sub, gutterRgb, depth + 1, maxDepth, minW, minH)
      );
    }
    return results.length > 0 ? results : [rect];
  }

  // 2. Try vertical splits (panels side-by-side in a row)
  const colGutter: boolean[] = new Array(rect.w);
  for (let dx = 0; dx < rect.w; dx++) {
    let matches = 0;
    const x = rect.x + dx;
    for (let dy = 0; dy < rect.h; dy++) {
      if (isGutterPixel(rgba, imgW, x, rect.y + dy, gutterRgb)) matches++;
    }
    colGutter[dx] = matches / rect.h >= gutterThreshold;
  }

  const vSegments = findSplitBands(colGutter, minGutterPx, minW);
  if (vSegments.length >= 2) {
    const results: PixelRect[] = [];
    for (const [x0, x1] of vSegments) {
      const sub: PixelRect = { x: rect.x + x0, y: rect.y, w: x1 - x0, h: rect.h };
      results.push(
        ...recursiveXyCut(rgba, imgW, imgH, sub, gutterRgb, depth + 1, maxDepth, minW, minH)
      );
    }
    return results.length > 0 ? results : [rect];
  }

  return [rect];
}

/**
 * Sorts detected panel boxes into natural comic reading order:
 * - Western / Marvel ('ltr'): Top-to-bottom rows, Left-to-right within each row.
 * - Manga ('rtl'): Top-to-bottom rows, Right-to-left within each row.
 */
export function sortPanelsByReadingOrder(
  boxes: Omit<PanelBox, 'order'>[],
  direction: ReadingDirection = 'ltr'
): PanelBox[] {
  const rowTolerance = 0.08;
  const sorted = [...boxes].sort((a, b) => {
    const ay = a.y + a.height * 0.25;
    const by = b.y + b.height * 0.25;
    if (Math.abs(ay - by) > rowTolerance) {
      return a.y - b.y;
    }
    return direction === 'rtl' ? b.x - a.x : a.x - b.x;
  });

  return sorted.map((box, index) => ({
    ...box,
    order: index,
  }));
}

/**
 * Generates clean 2x2 fallback reading zones for borderless splash pages when no gutters exist.
 */
export function buildFallbackSplashPanels(direction: ReadingDirection = 'ltr'): PanelBox[] {
  const quads: Omit<PanelBox, 'order'>[] = [
    { x: 0.0, y: 0.0, width: 0.54, height: 0.54 },
    { x: 0.46, y: 0.0, width: 0.54, height: 0.54 },
    { x: 0.0, y: 0.46, width: 0.54, height: 0.54 },
    { x: 0.46, y: 0.46, width: 0.54, height: 0.54 },
  ];
  return sortPanelsByReadingOrder(quads, direction);
}

/**
 * Pure TypeScript Guided View panel detector operating on an RGBA pixel buffer.
 * Fully deterministic and unit-testable on Windows/Node as well as iPadOS.
 */
export function detectPanelsFromRgba(
  rgba: Uint8Array,
  width: number,
  height: number,
  options: PanelDetectionOptions = {}
): PanelBox[] {
  const direction = options.readingDirection ?? 'ltr';
  const minFrac = options.minPanelFraction ?? 0.11;
  const maxDepth = options.maxDepth ?? 4;

  if (width < 16 || height < 16 || rgba.length < width * height * 4) {
    return [{ x: 0, y: 0, width: 1, height: 1, order: 0 }];
  }

  const gutterRgb = estimateGutterColor(rgba, width, height);
  const minW = Math.max(8, Math.round(width * minFrac));
  const minH = Math.max(8, Math.round(height * minFrac));

  const rects = recursiveXyCut(
    rgba,
    width,
    height,
    { x: 0, y: 0, w: width, h: height },
    gutterRgb,
    0,
    maxDepth,
    minW,
    minH
  );

  // Filter out tiny slivers or noise boxes
  const validBoxes: Omit<PanelBox, 'order'>[] = [];
  for (const r of rects) {
    const nw = r.w / width;
    const nh = r.h / height;
    if (nw * nh < 0.025) continue;
    validBoxes.push({
      x: Math.max(0, r.x / width),
      y: Math.max(0, r.y / height),
      width: Math.min(1, nw),
      height: Math.min(1, nh),
    });
  }

  if (validBoxes.length <= 1) {
    // Full-page splash / borderless cover: provide whole page first, or 2x2 guided quadrants
    return [{ x: 0, y: 0, width: 1, height: 1, order: 0 }, ...buildFallbackSplashPanels(direction)].map(
      (b, i) => ({ ...b, order: i })
    );
  }

  return sortPanelsByReadingOrder(validBoxes, direction);
}

interface PanelsCacheMap {
  [cacheKey: string]: PanelBox[];
}

export async function detectPanelsForPageFile(
  issueId: string,
  pageIndex: number,
  imageUri: string,
  direction: ReadingDirection
): Promise<PanelBox[]> {
  const cacheKey = `${pageIndex}_${direction}`;
  const cacheFile = getIssuePanelsCacheFile(issueId);
  let cache: PanelsCacheMap = {};

  if (cacheFile.exists) {
    try {
      cache = JSON.parse(await cacheFile.text()) as PanelsCacheMap;
      if (cache[cacheKey] && cache[cacheKey].length > 0) {
        return cache[cacheKey];
      }
    } catch {
      cache = {};
    }
  }

  let panels: PanelBox[];
  try {
    const sampled = await KomiPadNative.sampleImagePixels(stripFileScheme(imageUri), 320);
    if (sampled && sampled.width > 0 && sampled.height > 0) {
      const rgba = decodeBase64ToBytes(sampled.base64Rgba);
      panels = detectPanelsFromRgba(rgba, sampled.width, sampled.height, {
        readingDirection: direction,
      });
    } else {
      panels = buildFallbackSplashPanels(direction);
    }
  } catch {
    panels = buildFallbackSplashPanels(direction);
  }

  try {
    cache[cacheKey] = panels;
    cacheFile.create({ overwrite: true });
    cacheFile.write(JSON.stringify(cache));
  } catch {
    // Cache write is optional
  }

  return panels;
}
