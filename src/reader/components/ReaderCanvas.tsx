import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  AnnotationStroke,
  PanelBox,
  ReaderMode,
  ReadingDirection,
  VisualFilter,
} from '@/types/models';
import { SpreadSlot } from '@/reader/spreadLayout';
import { FilteredComicImage } from './FilteredComicImage';
import { GuidedViewCanvas } from './GuidedViewCanvas';
import { MagnifierLoupe } from './MagnifierLoupe';
import { PencilOverlay } from './PencilOverlay';

interface ReaderCanvasProps {
  pageUris: string[];
  currentPage: number;
  mode: ReaderMode;
  readingDirection: ReadingDirection;
  filter: VisualFilter;
  viewportWidth: number;
  viewportHeight: number;
  spreadSlots: SpreadSlot[];
  activeSpreadIndex: number;
  panels: PanelBox[];
  panelIndex: number;
  spotlightDim: boolean;
  pencilActive: boolean;
  annotationsVisible: boolean;
  pageStrokes: AnnotationStroke[];
  onChangeStrokes: (next: AnnotationStroke[]) => void;
  onClosePencil: () => void;
  onNavigateNext: () => void;
  onNavigatePrev: () => void;
  onToggleHud: () => void;
  onVerticalPageChange: (pageIndex: number) => void;
  onReportPageDimensions: (pageIndex: number, w: number, h: number) => void;
}

export function ReaderCanvas({
  pageUris,
  currentPage,
  mode,
  readingDirection,
  filter,
  viewportWidth,
  viewportHeight,
  spreadSlots,
  activeSpreadIndex,
  panels,
  panelIndex,
  spotlightDim,
  pencilActive,
  annotationsVisible,
  pageStrokes,
  onChangeStrokes,
  onClosePencil,
  onNavigateNext,
  onNavigatePrev,
  onToggleHud,
  onVerticalPageChange,
  onReportPageDimensions,
}: ReaderCanvasProps) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);

  const [loupe, setLoupe] = useState<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

  // Reset manual zoom when navigating to another page or changing mode
  useEffect(() => {
    scale.set(withTiming(1, { duration: 140 }));
    savedScale.set(1);
    translateX.set(withTiming(0, { duration: 140 }));
    translateY.set(withTiming(0, { duration: 140 }));
    savedTranslateX.set(0);
    savedTranslateY.set(0);
  }, [currentPage, activeSpreadIndex, mode, scale, savedScale, translateX, translateY, savedTranslateX, savedTranslateY]);

  const handleTapZones = (x: number) => {
    const leftEdge = viewportWidth * 0.26;
    const rightEdge = viewportWidth * 0.74;
    if (x < leftEdge) {
      if (readingDirection === 'rtl') onNavigateNext();
      else onNavigatePrev();
    } else if (x > rightEdge) {
      if (readingDirection === 'rtl') onNavigatePrev();
      else onNavigateNext();
    } else {
      onToggleHud();
    }
  };

  const handleSwipe = (dx: number) => {
    if (dx < -45) {
      if (readingDirection === 'rtl') onNavigatePrev();
      else onNavigateNext();
    } else if (dx > 45) {
      if (readingDirection === 'rtl') onNavigateNext();
      else onNavigatePrev();
    }
  };

  const updateLoupe = (active: boolean, x: number, y: number) => {
    setLoupe({ active, x, y });
  };

  const interactiveGesture = useMemo(() => {
    const pinch = Gesture.Pinch()
      .enabled(!pencilActive && mode !== 'guided' && mode !== 'vertical')
      .onUpdate((e) => {
        const nextScale = Math.max(1, Math.min(5, savedScale.get() * e.scale));
        scale.set(nextScale);
      })
      .onEnd(() => {
        if (scale.get() < 1.05) {
          scale.set(withSpring(1));
          savedScale.set(1);
          translateX.set(withSpring(0));
          translateY.set(withSpring(0));
          savedTranslateX.set(0);
          savedTranslateY.set(0);
        } else {
          savedScale.set(scale.get());
        }
      });

    const pan = Gesture.Pan()
      .enabled(!pencilActive && mode !== 'vertical')
      .minDistance(12)
      .onUpdate((e) => {
        if (scale.get() > 1.05) {
          const maxX = ((scale.get() - 1) * viewportWidth) / 2;
          const maxY = ((scale.get() - 1) * viewportHeight) / 2;
          translateX.set(Math.max(-maxX, Math.min(maxX, savedTranslateX.get() + e.translationX)));
          translateY.set(Math.max(-maxY, Math.min(maxY, savedTranslateY.get() + e.translationY)));
        }
      })
      .onEnd((e) => {
        if (scale.get() > 1.05) {
          savedTranslateX.set(translateX.get());
          savedTranslateY.set(translateY.get());
        } else {
          runOnJS(handleSwipe)(e.translationX);
        }
      });

    const doubleTap = Gesture.Tap()
      .enabled(!pencilActive && mode !== 'guided' && mode !== 'vertical')
      .numberOfTaps(2)
      .onEnd((e) => {
        if (scale.get() > 1.1) {
          scale.set(withSpring(1));
          savedScale.set(1);
          translateX.set(withSpring(0));
          translateY.set(withSpring(0));
          savedTranslateX.set(0);
          savedTranslateY.set(0);
        } else {
          const target = 2.4;
          scale.set(withSpring(target));
          savedScale.set(target);
          const dx = (viewportWidth / 2 - e.x) * (target - 1);
          const dy = (viewportHeight / 2 - e.y) * (target - 1);
          translateX.set(withSpring(dx));
          translateY.set(withSpring(dy));
          savedTranslateX.set(dx);
          savedTranslateY.set(dy);
        }
      });

    const singleTap = Gesture.Tap()
      .enabled(!pencilActive && mode !== 'vertical')
      .numberOfTaps(1)
      .requireExternalGestureToFail(doubleTap)
      .onEnd((e) => {
        runOnJS(handleTapZones)(e.x);
      });

    const longPressLoupe = Gesture.LongPress()
      .enabled(!pencilActive && mode === 'single')
      .minDuration(380)
      .maxDistance(300)
      .onStart((e) => {
        runOnJS(updateLoupe)(true, e.x, e.y);
      })
      .onTouchesMove((e) => {
        const touch = e.allTouches[0];
        if (touch) {
          runOnJS(updateLoupe)(true, touch.x, touch.y);
        }
      })
      .onFinalize(() => {
        runOnJS(updateLoupe)(false, 0, 0);
      });

    return Gesture.Simultaneous(
      pinch,
      pan,
      longPressLoupe,
      Gesture.Exclusive(doubleTap, singleTap)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pencilActive, mode, viewportWidth, viewportHeight, readingDirection]);

  const zoomStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  if (mode === 'vertical') {
    const pageH = Math.round(viewportWidth * 1.48);
    return (
      <View style={[styles.root, { width: viewportWidth, height: viewportHeight }]}>
        <FlatList
          data={pageUris}
          keyExtractor={(uri, idx) => `${idx}_${uri}`}
          initialScrollIndex={Math.min(currentPage, Math.max(0, pageUris.length - 1))}
          getItemLayout={(_, index) => ({ length: pageH, offset: pageH * index, index })}
          onMomentumScrollEnd={(ev) => {
            const idx = Math.round(ev.nativeEvent.contentOffset.y / pageH);
            onVerticalPageChange(Math.max(0, Math.min(pageUris.length - 1, idx)));
          }}
          windowSize={5}
          removeClippedSubviews
          renderItem={({ item, index }) => (
            <View
              style={{ width: viewportWidth, height: pageH }}
              onTouchEnd={() => {
                if (!pencilActive) onToggleHud();
              }}
            >
              <FilteredComicImage
                uri={item}
                width={viewportWidth}
                height={pageH}
                filter={filter}
                onNaturalSize={(w, h) => onReportPageDimensions(index, w, h)}
              />
            </View>
          )}
        />
      </View>
    );
  }

  const currentUri = pageUris[currentPage] ?? '';
  const activeSpread = spreadSlots[activeSpreadIndex];

  return (
    <View style={[styles.root, { width: viewportWidth, height: viewportHeight }]}>
      <GestureDetector gesture={interactiveGesture}>
        <View style={styles.root}>
          {mode === 'guided' && currentUri ? (
            <GuidedViewCanvas
              uri={currentUri}
              viewportWidth={viewportWidth}
              viewportHeight={viewportHeight}
              panels={panels}
              panelIndex={panelIndex}
              filter={filter}
              spotlightDim={spotlightDim}
            />
          ) : mode === 'spread' && activeSpread ? (
            <Animated.View
              style={[
                styles.spreadRow,
                { width: viewportWidth, height: viewportHeight },
                zoomStyle,
              ]}
            >
              {activeSpread.displayPageIndices.map((pageIdx) => {
                const slotUri = pageUris[pageIdx];
                if (!slotUri) return null;
                const colWidth = activeSpread.isDouble ? viewportWidth / 2 : viewportWidth;
                return (
                  <FilteredComicImage
                    key={pageIdx}
                    uri={slotUri}
                    width={colWidth}
                    height={viewportHeight}
                    filter={filter}
                    onNaturalSize={(w, h) => onReportPageDimensions(pageIdx, w, h)}
                  />
                );
              })}
            </Animated.View>
          ) : (
            <Animated.View
              style={[
                styles.singleWrap,
                { width: viewportWidth, height: viewportHeight },
                zoomStyle,
              ]}
            >
              {currentUri ? (
                <FilteredComicImage
                  uri={currentUri}
                  width={viewportWidth}
                  height={viewportHeight}
                  filter={filter}
                  onNaturalSize={(w, h) => onReportPageDimensions(currentPage, w, h)}
                />
              ) : null}
            </Animated.View>
          )}
        </View>
      </GestureDetector>

      {/* Magnifying Loupe on Long Press */}
      {mode === 'single' && currentUri ? (
        <MagnifierLoupe
          visible={loupe.active && !pencilActive}
          uri={currentUri}
          touchX={loupe.x}
          touchY={loupe.y}
          pageWidth={viewportWidth}
          pageHeight={viewportHeight}
          filter={filter}
        />
      ) : null}

      {/* Apple Pencil Annotation Layer */}
      {mode !== 'guided' && (
        <PencilOverlay
          width={viewportWidth}
          height={viewportHeight}
          active={pencilActive}
          visible={annotationsVisible}
          strokes={pageStrokes}
          onChangeStrokes={onChangeStrokes}
          onCloseTool={onClosePencil}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#050608',
    overflow: 'hidden',
  },
  singleWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  spreadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
