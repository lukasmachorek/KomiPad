import { buildSpreadSlots, findSpreadIndexForPage } from '@/reader/spreadLayout';

describe('spreadLayout (iPad Pro Landscape Double-Page Spread)', () => {
  it('keeps cover solo and pairs interior pages L->R', () => {
    const slots = buildSpreadSlots(6, { coverSolo: true, readingDirection: 'ltr' });
    expect(slots).toEqual([
      { displayPageIndices: [0], primaryPageIndex: 0, isDouble: false },
      { displayPageIndices: [1, 2], primaryPageIndex: 1, isDouble: true },
      { displayPageIndices: [3, 4], primaryPageIndex: 3, isDouble: true },
      { displayPageIndices: [5], primaryPageIndex: 5, isDouble: false },
    ]);
    expect(findSpreadIndexForPage(slots, 2)).toBe(1);
    expect(findSpreadIndexForPage(slots, 5)).toBe(3);
  });

  it('renders wide Marvel double-page splash centerfolds solo without awkward pairing', () => {
    const slots = buildSpreadSlots(6, {
      coverSolo: true,
      readingDirection: 'ltr',
      widePageIndices: new Set([3]),
    });
    expect(slots.map((s) => s.displayPageIndices)).toEqual([[0], [1, 2], [3], [4, 5]]);
  });

  it('reverses display order inside spreads for R->L manga', () => {
    const slots = buildSpreadSlots(5, { coverSolo: true, readingDirection: 'rtl' });
    expect(slots.map((s) => s.displayPageIndices)).toEqual([[0], [2, 1], [4, 3]]);
  });
});
