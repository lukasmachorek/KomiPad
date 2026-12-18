import {
  buildComicDescriptor,
  normalizeLanguageCode,
  parseComicFilename,
  parseComicInfoXml,
} from '@/services/archive/comicInfoParser';

describe('comicInfoParser', () => {
  it('parses Western / Marvel filenames accurately', () => {
    const parsed = parseComicFilename('Amazing Spider-Man #001 (2022) (Digital).cbz');
    expect(parsed.seriesTitle).toBe('Amazing Spider-Man');
    expect(parsed.issueNumber).toBe(1);
    expect(parsed.issueTitle).toBe('Amazing Spider-Man #001');
    expect(parsed.language).toBe('en');
  });

  it('detects Czech tags and volume numbers in filenames', () => {
    const parsed = parseComicFilename('Ultimate Spider-Man v01 012 (2001) [CZ].cbr');
    expect(parsed.seriesTitle).toBe('Ultimate Spider-Man');
    expect(parsed.issueNumber).toBe(12);
    expect(parsed.volume).toBe('01');
    expect(parsed.language).toBe('cs');
  });

  it('parses ComicInfo.xml metadata and respects reading direction', () => {
    const xml = `
      <ComicInfo>
        <Title>The Night Gwen Stacy Died</Title>
        <Series>The Amazing Spider-Man</Series>
        <Number>121</Number>
        <Volume>1963</Volume>
        <Writer>Gerry Conway</Writer>
        <Penciller>Gil Kane</Penciller>
        <Publisher>Marvel Comics</Publisher>
        <LanguageISO>en</LanguageISO>
        <Manga>No</Manga>
      </ComicInfo>
    `;

    const info = parseComicInfoXml(xml);
    expect(info?.series).toBe('The Amazing Spider-Man');
    expect(info?.number).toBe(121);
    expect(info?.publisher).toBe('Marvel Comics');

    const desc = buildComicDescriptor('asm121.cbz', xml);
    expect(desc.seriesTitle).toBe('The Amazing Spider-Man');
    expect(desc.issueTitle).toBe('The Night Gwen Stacy Died');
    expect(desc.author).toBe('Gerry Conway, Gil Kane');
    expect(desc.readingDirection).toBe('ltr');
    expect(desc.language).toBe('en');
  });

  it('normalizes EN and CS language codes', () => {
    expect(normalizeLanguageCode('cs-CZ')).toBe('cs');
    expect(normalizeLanguageCode('Czech')).toBe('cs');
    expect(normalizeLanguageCode('en-US')).toBe('en');
    expect(normalizeLanguageCode('eng')).toBe('en');
  });
});
