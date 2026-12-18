import {
  isComicImagePath,
  isComicInfoXmlPath,
  sortComicPagePaths,
} from '@/services/archive/naturalSort';

describe('naturalSort & comic page filtering', () => {
  it('sorts pages in natural numeric order and filters macOS junk', () => {
    const input = [
      '__MACOSX/._001.jpg',
      'SpiderMan/page_10.jpg',
      'SpiderMan/page_2.jpg',
      'SpiderMan/page_1.jpg',
      'SpiderMan/ComicInfo.xml',
      'SpiderMan/.DS_Store',
      'SpiderMan/page_11.webp',
      'SpiderMan/Thumbs.db',
    ];

    expect(sortComicPagePaths(input)).toEqual([
      'SpiderMan/page_1.jpg',
      'SpiderMan/page_2.jpg',
      'SpiderMan/page_10.jpg',
      'SpiderMan/page_11.webp',
    ]);
  });

  it('detects ComicInfo.xml case-insensitively', () => {
    expect(isComicInfoXmlPath('ComicInfo.xml')).toBe(true);
    expect(isComicInfoXmlPath('folder/comicinfo.XML')).toBe(true);
    expect(isComicInfoXmlPath('folder/page_01.jpg')).toBe(false);
    expect(isComicImagePath('folder/page_01.PNG')).toBe(true);
  });
});
