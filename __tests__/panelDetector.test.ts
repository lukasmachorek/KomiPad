import {
  decodeBase64ToBytes,
  detectPanelsFromRgba,
} from '@/reader/panelDetector';

jest.mock('komipad-native', () => ({
  KomiPadNative: { isAvailable: () => false, sampleImagePixels: async () => null },
}));

jest.mock('expo-file-system', () => ({
  Directory: jest.fn(),
  File: jest.fn(),
  Paths: { document: 'file:///docs/', cache: 'file:///cache/' },
}));

function createMockComicPage(
  width: number,
  height: number,
  bg: [number, number, number],
  panels: { x: number; y: number; w: number; h: number; color: [number, number, number] }[]
): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = bg[0];
    rgba[i * 4 + 1] = bg[1];
    rgba[i * 4 + 2] = bg[2];
    rgba[i * 4 + 3] = 255;
  }

  for (const p of panels) {
    for (let y = p.y; y < Math.min(height, p.y + p.h); y++) {
      for (let x = p.x; x < Math.min(width, p.x + p.w); x++) {
        const idx = (y * width + x) * 4;
        rgba[idx] = p.color[0];
        rgba[idx + 1] = p.color[1];
        rgba[idx + 2] = p.color[2];
        rgba[idx + 3] = 255;
      }
    }
  }
  return rgba;
}

describe('Guided View panelDetector', () => {
  it('detects a classic 2x2 Western Marvel grid with white gutters in L->R order', () => {
    const rgba = createMockComicPage(200, 300, [255, 255, 255], [
      { x: 10, y: 10, w: 82, h: 130, color: [200, 30, 30] },
      { x: 108, y: 10, w: 82, h: 130, color: [30, 80, 200] },
      { x: 10, y: 160, w: 82, h: 130, color: [30, 160, 60] },
      { x: 108, y: 160, w: 82, h: 130, color: [180, 140, 20] },
    ]);

    const detected = detectPanelsFromRgba(rgba, 200, 300, { readingDirection: 'ltr' });
    expect(detected.length).toBe(4);
    // Panel 0 should be top-left, Panel 1 top-right, Panel 2 bottom-left, Panel 3 bottom-right
    expect(detected[0].x).toBeLessThan(0.15);
    expect(detected[0].y).toBeLessThan(0.15);
    expect(detected[1].x).toBeGreaterThan(0.45);
    expect(detected[1].y).toBeLessThan(0.15);
    expect(detected[2].x).toBeLessThan(0.15);
    expect(detected[2].y).toBeGreaterThan(0.45);
    expect(detected[3].x).toBeGreaterThan(0.45);
    expect(detected[3].y).toBeGreaterThan(0.45);
  });

  it('orders panels Right-to-Left when readingDirection is rtl', () => {
    const rgba = createMockComicPage(200, 300, [10, 10, 12], [
      { x: 10, y: 10, w: 82, h: 280, color: [220, 220, 220] },
      { x: 108, y: 10, w: 82, h: 280, color: [220, 220, 220] },
    ]);

    const detected = detectPanelsFromRgba(rgba, 200, 300, { readingDirection: 'rtl' });
    expect(detected.length).toBe(2);
    expect(detected[0].x).toBeGreaterThan(detected[1].x);
  });

  it('provides fallback splash zones when a full-bleed page has no gutters', () => {
    const rgba = createMockComicPage(160, 240, [40, 60, 90], [
      { x: 0, y: 0, w: 160, h: 240, color: [120, 40, 40] },
    ]);
    const detected = detectPanelsFromRgba(rgba, 160, 240, { readingDirection: 'ltr' });
    expect(detected.length).toBe(5); // full page + 4 reading quadrants
    expect(detected[0].width).toBe(1);
    expect(detected[0].height).toBe(1);
  });

  it('decodes base64 RGBA payloads accurately', () => {
    // [10, 20, 30, 255] in base64 is "ChQe/w=="
    const bytes = decodeBase64ToBytes('ChQe/w==');
    expect(Array.from(bytes)).toEqual([10, 20, 30, 255]);
  });
});
