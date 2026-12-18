import {
  downsamplePoints,
  eraseStrokesAtPoint,
  normalizeCanvasPoint,
  pointsToSvgPath,
} from '@/reader/annotationUtils';
import { AnnotationStroke } from '@/types/models';

describe('Apple Pencil annotationUtils', () => {
  it('normalizes and clamps coordinates to [0..1]', () => {
    const pt = normalizeCanvasPoint(250, 500, 1000, 2000, 0.7);
    expect(pt).toEqual({ x: 0.25, y: 0.25, pressure: 0.7 });

    const clamped = normalizeCanvasPoint(-20, 2500, 1000, 2000, 2);
    expect(clamped).toEqual({ x: 0, y: 1, pressure: 1 });
  });

  it('generates smooth quadratic Bezier SVG paths', () => {
    const path = pointsToSvgPath(
      [
        { x: 0.1, y: 0.1 },
        { x: 0.5, y: 0.2 },
        { x: 0.9, y: 0.5 },
      ],
      1000,
      1000
    );
    expect(path).toContain('M 100.00 100.00');
    expect(path).toContain('Q 500.00 200.00');
    expect(path).toContain('L 900.00 500.00');
  });

  it('erases strokes near eraser touch and keeps distant strokes', () => {
    const strokes: AnnotationStroke[] = [
      {
        id: 's1',
        tool: 'pen',
        color: '#E62429',
        width: 0.005,
        opacity: 1,
        points: [
          { x: 0.2, y: 0.2 },
          { x: 0.22, y: 0.22 },
        ],
      },
      {
        id: 's2',
        tool: 'highlighter',
        color: '#FACC15',
        width: 0.02,
        opacity: 0.35,
        points: [{ x: 0.8, y: 0.8 }],
      },
    ];

    const remaining = eraseStrokesAtPoint(strokes, { x: 0.21, y: 0.21 }, 0.03);
    expect(remaining.map((s) => s.id)).toEqual(['s2']);
  });

  it('downsamples redundant dense pencil samples', () => {
    const dense = [
      { x: 0.1, y: 0.1 },
      { x: 0.1001, y: 0.1001 },
      { x: 0.1002, y: 0.1002 },
      { x: 0.2, y: 0.2 },
    ];
    const simplified = downsamplePoints(dense, 0.01);
    expect(simplified.length).toBe(2);
  });
});
