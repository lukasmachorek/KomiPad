import { VisualFilter } from '@/types/models';

/**
 * 4x5 RGBA color transformation matrices for @shopify/react-native-skia <ColorMatrix>.
 */
export const SKIA_COLOR_MATRICES: Record<VisualFilter, number[]> = {
  normal: [
    1, 0, 0, 0, 0,
    0, 1, 0, 0, 0,
    0, 0, 1, 0, 0,
    0, 0, 0, 1, 0,
  ],
  // Soft night dimming (reduces glare for late-night iPad Pro reading)
  night: [
    0.76, 0, 0, 0, 0,
    0, 0.74, 0, 0, 0,
    0, 0, 0.68, 0, 0,
    0, 0, 0, 1, 0,
  ],
  // Warm editorial paper / sepia tint (reduces blue light)
  sepia: [
    0.96, 0.12, 0.04, 0, 0.01,
    0.05, 0.90, 0.04, 0, 0.0,
    0.02, 0.08, 0.78, 0, 0.0,
    0, 0, 0, 1, 0,
  ],
  // Ink Boost / High Contrast (makes vintage Bronze/Silver Age Marvel scans pop)
  contrast: [
    1.22, 0, 0, 0, -0.09,
    0, 1.22, 0, 0, -0.09,
    0, 0, 1.22, 0, -0.09,
    0, 0, 0, 1, 0,
  ],
  // Full invert for dark-mode reading
  invert: [
    -1, 0, 0, 0, 1,
    0, -1, 0, 0, 1,
    0, 0, -1, 0, 1,
    0, 0, 0, 1, 0,
  ],
};

export const VISUAL_FILTER_LIST: VisualFilter[] = [
  'normal',
  'night',
  'sepia',
  'contrast',
  'invert',
];
