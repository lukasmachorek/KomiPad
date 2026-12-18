import { strToU8, zipSync } from 'fflate';
import {
  detectFormatFromMagicBytes,
  extractCbzBytesInMemory,
} from '@/services/archive/archiveExtractor';

jest.mock('expo-file-system', () => ({
  Directory: jest.fn(),
  File: jest.fn(),
  Paths: { document: 'file:///docs/', cache: 'file:///cache/' },
}));

jest.mock('komipad-native', () => ({
  KomiPadNative: { isAvailable: () => false },
}));

describe('archiveExtractor', () => {
  it('detects CBZ, CBR, and PDF from magic bytes even with misleading extensions', () => {
    expect(detectFormatFromMagicBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), 'fake.cbr')).toBe('cbz');
    expect(detectFormatFromMagicBytes(new Uint8Array([0x52, 0x61, 0x72, 0x21]), 'book.cbz')).toBe('cbr');
    expect(detectFormatFromMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46]), 'comic.pdf')).toBe('pdf');
  });

  it('extracts and naturally sorts pages plus ComicInfo.xml from a real CBZ buffer', () => {
    const zipBytes = zipSync({
      'ComicInfo.xml': strToU8('<ComicInfo><Series>Daredevil</Series><Number>5</Number></ComicInfo>'),
      '010.jpg': new Uint8Array([0xff, 0xd8, 0xff, 0x10]),
      '002.jpg': new Uint8Array([0xff, 0xd8, 0xff, 0x02]),
      '001.jpg': new Uint8Array([0xff, 0xd8, 0xff, 0x01]),
      '__MACOSX/._001.jpg': new Uint8Array([0x00, 0x01]),
    });

    const unpacked = extractCbzBytesInMemory(zipBytes);
    expect(unpacked.comicInfoXml).toContain('<Series>Daredevil</Series>');
    expect(unpacked.pages.map((p) => p.name)).toEqual(['001.jpg', '002.jpg', '010.jpg']);
  });
});
