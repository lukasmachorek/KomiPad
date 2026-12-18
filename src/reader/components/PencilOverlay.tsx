import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Canvas, Path as SkiaPath, Skia } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import {
  downsamplePoints,
  eraseStrokesAtPoint,
  normalizeCanvasPoint,
  PENCIL_COLORS,
  pointsToSvgPath,
} from '@/reader/annotationUtils';
import { generateId } from '@/db/database';
import { AnnotationStroke, NormalizedPoint, PencilTool } from '@/types/models';

interface PencilOverlayProps {
  width: number;
  height: number;
  active: boolean;
  visible: boolean;
  strokes: AnnotationStroke[];
  onChangeStrokes: (next: AnnotationStroke[]) => void;
  onCloseTool: () => void;
}

export function PencilOverlay({
  width,
  height,
  active,
  visible,
  strokes,
  onChangeStrokes,
  onCloseTool,
}: PencilOverlayProps) {
  const { t } = useTranslation();
  const [tool, setTool] = useState<PencilTool>('pen');
  const [color, setColor] = useState<string>(PENCIL_COLORS[0]);
  const [strokeSizeIdx, setStrokeSizeIdx] = useState<0 | 1 | 2>(1);
  const [livePoints, setLivePoints] = useState<NormalizedPoint[]>([]);

  const penWidths = [0.0028, 0.0052, 0.0095];
  const highlighterWidths = [0.016, 0.026, 0.038];

  const activeRelativeWidth =
    tool === 'highlighter' ? highlighterWidths[strokeSizeIdx] : penWidths[strokeSizeIdx];

  const handleStart = (x: number, y: number) => {
    const pt = normalizeCanvasPoint(x, y, width, height);
    if (tool === 'eraser') {
      const next = eraseStrokesAtPoint(strokes, pt, 0.035);
      if (next.length !== strokes.length) {
        onChangeStrokes(next);
      }
      return;
    }
    setLivePoints([pt]);
  };

  const handleUpdate = (x: number, y: number) => {
    const pt = normalizeCanvasPoint(x, y, width, height);
    if (tool === 'eraser') {
      const next = eraseStrokesAtPoint(strokes, pt, 0.035);
      if (next.length !== strokes.length) {
        onChangeStrokes(next);
      }
      return;
    }
    setLivePoints((prev) => [...prev, pt]);
  };

  const handleEnd = () => {
    if (tool === 'eraser') return;
    setLivePoints((prev) => {
      const pts = downsamplePoints(prev);
      if (pts.length > 0) {
        const newStroke: AnnotationStroke = {
          id: generateId('stk'),
          tool,
          color,
          width: activeRelativeWidth,
          opacity: tool === 'highlighter' ? 0.36 : 0.96,
          points: pts,
        };
        queueMicrotask(() => {
          onChangeStrokes([...strokes, newStroke]);
        });
      }
      return [];
    });
  };

  const drawGesture = Gesture.Pan()
    .enabled(active)
    .minDistance(0)
    .onBegin((e) => {
      runOnJS(handleStart)(e.x, e.y);
    })
    .onUpdate((e) => {
      runOnJS(handleUpdate)(e.x, e.y);
    })
    .onEnd(() => {
      runOnJS(handleEnd)();
    });

  const renderedStrokes = useMemo(() => {
    return strokes.map((s) => {
      const svg = pointsToSvgPath(s.points, width, height);
      return {
        ...s,
        skPath: Skia.Path.MakeFromSVGString(svg) ?? Skia.Path.Make(),
      };
    });
  }, [strokes, width, height]);

  const liveSkPath = useMemo(() => {
    if (livePoints.length === 0) return null;
    const svg = pointsToSvgPath(livePoints, width, height);
    return Skia.Path.MakeFromSVGString(svg) ?? Skia.Path.Make();
  }, [livePoints, width, height]);

  if (!visible && !active) return null;

  return (
    <View
      style={[StyleSheet.absoluteFill, { zIndex: active ? 45 : 20 }]}
      pointerEvents={active ? 'box-none' : 'none'}
    >
      <GestureDetector gesture={drawGesture}>
        <View
          style={{ width, height }}
          pointerEvents={active ? 'auto' : 'none'}
        >
          <Canvas style={{ width, height }}>
            {renderedStrokes.map((s) => (
              <SkiaPath
                key={s.id}
                path={s.skPath}
                color={s.color}
                opacity={s.opacity}
                style="stroke"
                strokeWidth={Math.max(1.5, s.width * width)}
                strokeCap="round"
                strokeJoin="round"
              />
            ))}
            {liveSkPath && tool !== 'eraser' && (
              <SkiaPath
                path={liveSkPath}
                color={color}
                opacity={tool === 'highlighter' ? 0.36 : 0.96}
                style="stroke"
                strokeWidth={Math.max(1.5, activeRelativeWidth * width)}
                strokeCap="round"
                strokeJoin="round"
              />
            )}
          </Canvas>
        </View>
      </GestureDetector>

      {active && (
        <View style={styles.toolbarWrap} pointerEvents="box-none">
          <View style={styles.toolbar}>
            <Pressable
              onPress={() => setTool('pen')}
              style={[styles.toolBtn, tool === 'pen' && styles.toolBtnActive]}
            >
              <Ionicons name="pencil" size={18} color={tool === 'pen' ? '#FFF' : '#B2B8C9'} />
              <Text style={[styles.toolLabel, tool === 'pen' && styles.toolLabelActive]}>
                {t('reader.pencilPen')}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setTool('highlighter')}
              style={[styles.toolBtn, tool === 'highlighter' && styles.toolBtnActive]}
            >
              <Ionicons
                name="color-wand"
                size={18}
                color={tool === 'highlighter' ? '#FFF' : '#B2B8C9'}
              />
              <Text style={[styles.toolLabel, tool === 'highlighter' && styles.toolLabelActive]}>
                {t('reader.pencilHighlighter')}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setTool('eraser')}
              style={[styles.toolBtn, tool === 'eraser' && styles.toolBtnActive]}
            >
              <Ionicons name="backspace" size={18} color={tool === 'eraser' ? '#FFF' : '#B2B8C9'} />
              <Text style={[styles.toolLabel, tool === 'eraser' && styles.toolLabelActive]}>
                {t('reader.pencilEraser')}
              </Text>
            </Pressable>

            <View style={styles.divider} />

            {/* Size selector */}
            {([0, 1, 2] as const).map((idx) => (
              <Pressable
                key={idx}
                onPress={() => setStrokeSizeIdx(idx)}
                style={[styles.sizeBtn, strokeSizeIdx === idx && styles.sizeBtnActive]}
              >
                <View
                  style={{
                    width: 6 + idx * 4,
                    height: 6 + idx * 4,
                    borderRadius: 99,
                    backgroundColor: '#F5F6FA',
                  }}
                />
              </Pressable>
            ))}

            <View style={styles.divider} />

            {/* Color swatches */}
            {PENCIL_COLORS.map((swatch) => (
              <Pressable
                key={swatch}
                onPress={() => {
                  setColor(swatch);
                  if (tool === 'eraser') setTool('pen');
                }}
                style={[
                  styles.swatch,
                  { backgroundColor: swatch },
                  color === swatch && styles.swatchActive,
                ]}
              />
            ))}

            <View style={styles.divider} />

            <Pressable
              onPress={() => onChangeStrokes(strokes.slice(0, -1))}
              disabled={strokes.length === 0}
              style={[styles.iconAction, strokes.length === 0 && styles.disabled]}
            >
              <Ionicons name="arrow-undo" size={18} color="#F5F6FA" />
            </Pressable>

            <Pressable
              onPress={() => onChangeStrokes([])}
              disabled={strokes.length === 0}
              style={[styles.iconAction, strokes.length === 0 && styles.disabled]}
            >
              <Ionicons name="trash-outline" size={18} color="#EF4444" />
            </Pressable>

            <Pressable onPress={onCloseTool} style={styles.doneBtn}>
              <Text style={styles.doneText}>{t('common.close')}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  toolbarWrap: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: 'rgba(18, 20, 28, 0.94)',
    borderWidth: 1,
    borderColor: '#2B3040',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  toolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  toolBtnActive: {
    backgroundColor: '#E62429',
  },
  toolLabel: {
    color: '#B2B8C9',
    fontSize: 12,
    fontWeight: '600',
  },
  toolLabelActive: {
    color: '#FFFFFF',
  },
  divider: {
    width: 1,
    height: 20,
    backgroundColor: '#2B3040',
    marginHorizontal: 2,
  },
  sizeBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeBtnActive: {
    backgroundColor: '#2E3446',
  },
  swatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  swatchActive: {
    borderColor: '#FFFFFF',
    transform: [{ scale: 1.15 }],
  },
  iconAction: {
    padding: 6,
    borderRadius: 999,
    backgroundColor: '#1E222D',
  },
  disabled: {
    opacity: 0.35,
  },
  doneBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#252936',
  },
  doneText: {
    color: '#F5F6FA',
    fontSize: 12,
    fontWeight: '700',
  },
});
