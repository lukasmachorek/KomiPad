import { ReadingDirection } from '@/types/models';

export interface SpreadSlot {
  /** Ordered left-to-right on screen for rendering */
  displayPageIndices: number[];
  /** Primary (first) logical page index for progress tracking */
  primaryPageIndex: number;
  isDouble: boolean;
}

/**
 * Builds intelligent double-page spreads for iPad Pro 11" Landscape:
 * - Cover page (index 0) can stay solo so interior spreads align properly.
 * - Any wide double-page splash image (aspectRatio > 1.25) renders solo full-width
 *   so Marvel centerfolds are never awkwardly paired with another page.
 * - Honors reading direction: L->R displays [p, p+1], R->L displays [p+1, p].
 */
export function buildSpreadSlots(
  pageCount: number,
  options: {
    coverSolo?: boolean;
    readingDirection?: ReadingDirection;
    widePageIndices?: Set<number>;
  } = {}
): SpreadSlot[] {
  const coverSolo = options.coverSolo ?? true;
  const direction = options.readingDirection ?? 'ltr';
  const wideSet = options.widePageIndices ?? new Set<number>();

  const slots: SpreadSlot[] = [];
  let i = 0;

  while (i < pageCount) {
    const isCover = i === 0 && coverSolo;
    const isWide = wideSet.has(i);
    const nextIsWide = i + 1 < pageCount && wideSet.has(i + 1);

    if (isCover || isWide || i + 1 >= pageCount || nextIsWide) {
      slots.push({
        displayPageIndices: [i],
        primaryPageIndex: i,
        isDouble: false,
      });
      i += 1;
    } else {
      const pair = direction === 'rtl' ? [i + 1, i] : [i, i + 1];
      slots.push({
        displayPageIndices: pair,
        primaryPageIndex: i,
        isDouble: true,
      });
      i += 2;
    }
  }

  return slots;
}

export function findSpreadIndexForPage(slots: SpreadSlot[], pageIndex: number): number {
  const idx = slots.findIndex((s) => s.displayPageIndices.includes(pageIndex));
  return idx >= 0 ? idx : 0;
}
