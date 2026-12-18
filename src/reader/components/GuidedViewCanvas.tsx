import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { PanelBox, VisualFilter } from '@/types/models';
import { FilteredComicImage } from './FilteredComicImage';

interface GuidedViewCanvasProps {
  uri: string;
  viewportWidth: number;
  viewportHeight: number;
  panels: PanelBox[];
  panelIndex: number; // -1 means full-page overview
  filter: VisualFilter;
  spotlightDim: boolean;
}

const SPRING_CONFIG = {
  damping: 22,
  stiffness: 185,
  mass: 0.85,
};

export function GuidedViewCanvas({
  uri,
  viewportWidth,
  viewportHeight,
  panels,
  panelIndex,
  filter,
  spotlightDim,
}: GuidedViewCanvasProps) {
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: 1000,
    h: 1500,
  });

  const scale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);

  // Compute exact aspect-fit rendered page box inside viewport
  const fitRatio = Math.min(
    viewportWidth / Math.max(1, naturalSize.w),
    viewportHeight / Math.max(1, naturalSize.h)
  );
  const pageRenderW = naturalSize.w * fitRatio;
  const pageRenderH = naturalSize.h * fitRatio;

  const activePanel: PanelBox | null =
    panelIndex >= 0 && panelIndex < panels.length ? panels[panelIndex] : null;

  useEffect(() => {
    if (!activePanel) {
      scale.value = withSpring(1, SPRING_CONFIG);
      translateX.value = withSpring(0, SPRING_CONFIG);
      translateY.value = withSpring(0, SPRING_CONFIG);
      return;
    }

    const panelW = Math.max(0.08, activePanel.width) * pageRenderW;
    const panelH = Math.max(0.08, activePanel.height) * pageRenderH;

    // Fit panel comfortably inside viewport with 8% breathing margin
    const targetScale = Math.min(
      4.2,
      Math.max(
        1,
        Math.min((viewportWidth * 0.92) / panelW, (viewportHeight * 0.88) / panelH)
      )
    );

    // Panel center offset from page center in unscaled coordinates
    const panelCenterX = (activePanel.x + activePanel.width / 2 - 0.5) * pageRenderW;
    const panelCenterY = (activePanel.y + activePanel.height / 2 - 0.5) * pageRenderH;

    scale.value = withSpring(targetScale, SPRING_CONFIG);
    translateX.value = withSpring(-panelCenterX * targetScale, SPRING_CONFIG);
    translateY.value = withSpring(-panelCenterY * targetScale, SPRING_CONFIG);
  }, [activePanel, pageRenderW, pageRenderH, viewportWidth, viewportHeight, scale, translateX, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <View style={[styles.viewport, { width: viewportWidth, height: viewportHeight }]}>
      <Animated.View
        style={[
          styles.pageContainer,
          { width: pageRenderW, height: pageRenderH },
          animatedStyle,
        ]}
      >
        <FilteredComicImage
          uri={uri}
          width={pageRenderW}
          height={pageRenderH}
          filter={filter}
          onNaturalSize={(w, h) => {
            if (w > 0 && h > 0 && (w !== naturalSize.w || h !== naturalSize.h)) {
              setNaturalSize({ w, h });
            }
          }}
        />

        {/* Optional Spotlight Dimming outside the active panel */}
        {spotlightDim && activePanel && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {/* Top dim */}
            <View
              style={[
                styles.dimBand,
                {
                  top: 0,
                  left: 0,
                  right: 0,
                  height: `${activePanel.y * 100}%`,
                },
              ]}
            />
            {/* Bottom dim */}
            <View
              style={[
                styles.dimBand,
                {
                  top: `${(activePanel.y + activePanel.height) * 100}%`,
                  left: 0,
                  right: 0,
                  bottom: 0,
                },
              ]}
            />
            {/* Left dim */}
            <View
              style={[
                styles.dimBand,
                {
                  top: `${activePanel.y * 100}%`,
                  height: `${activePanel.height * 100}%`,
                  left: 0,
                  width: `${activePanel.x * 100}%`,
                },
              ]}
            />
            {/* Right dim */}
            <View
              style={[
                styles.dimBand,
                {
                  top: `${activePanel.y * 100}%`,
                  height: `${activePanel.height * 100}%`,
                  left: `${(activePanel.x + activePanel.width) * 100}%`,
                  right: 0,
                },
              ]}
            />
          </View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#050608',
  },
  pageContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimBand: {
    position: 'absolute',
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
  },
});
