import { AnnotationStroke, NormalizedPoint } from '@/types/models';

export const PENCIL_COLORS = [
  '#E62429', // Marvel Red
  '#FACC15', // Highlighter Yellow
  '#38BDF8', // Cyan Ink
  '#4ADE80', // Emerald
  '#F5F6FA', // White Chalk
  '#111318', // Black Ink
] as const;

export function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export function normalizeCanvasPoint(
  x: number,
  y: number,
  width: number,
  height: number,
  pressure?: number
): NormalizedPoint {
  return {
    x: clamp01(width > 0 ? x / width : 0),
    y: clamp01(height > 0 ? y / height : 0),
    pressure: pressure !== undefined ? clamp01(pressure) : undefined,
  };
}

/**
 * Converts normalized [0..1] points into a smooth quadratic-Bezier SVG path string
 * scaled to the current page render dimensions.
 */
export function pointsToSvgPath(
  points: NormalizedPoint[],
  canvasWidth: number,
  canvasHeight: number
): string {
  if (points.length === 0) return '';
  const sx = (p: NormalizedPoint) => (p.x * canvasWidth).toFixed(2);
  const sy = (p: NormalizedPoint) => (p.y * canvasHeight).toFixed(2);

  if (points.length === 1) {
    const x = sx(points[0]);
    const y = sy(points[0]);
    return `M ${x} ${y} L ${(points[0].x * canvasWidth + 0.5).toFixed(2)} ${y}`;
  }

  let d = `M ${sx(points[0])} ${sy(points[0])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = ((points[i].x + points[i + 1].x) * 0.5 * canvasWidth).toFixed(2);
    const midY = ((points[i].y + points[i + 1].y) * 0.5 * canvasHeight).toFixed(2);
    d += ` Q ${sx(points[i])} ${sy(points[i])} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${sx(last)} ${sy(last)}`;
  return d;
}

/**
 * Removes any stroke whose polyline passes within `radiusNormalized` of the eraser point.
 */
export function eraseStrokesAtPoint(
  strokes: AnnotationStroke[],
  target: NormalizedPoint,
  radiusNormalized = 0.03
): AnnotationStroke[] {
  const r2 = radiusNormalized * radiusNormalized;
  return strokes.filter((stroke) => {
    for (const pt of stroke.points) {
      const dx = pt.x - target.x;
      const dy = pt.y - target.y;
      if (dx * dx + dy * dy <= r2) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Simplifies raw touch/Apple Pencil points to keep SQLite JSON compact while preserving curves.
 */
export function downsamplePoints(
  points: NormalizedPoint[],
  minDelta = 0.0025
): NormalizedPoint[] {
  if (points.length <= 2) return points;
  const out: NormalizedPoint[] = [points[0]];
  const minD2 = minDelta * minDelta;

  for (let i = 1; i < points.length - 1; i++) {
    const prev = out[out.length - 1];
    const curr = points[i];
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    if (dx * dx + dy * dy >= minD2) {
      out.push(curr);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}
