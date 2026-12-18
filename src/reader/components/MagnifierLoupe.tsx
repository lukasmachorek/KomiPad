import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Canvas,
  Circle,
  ColorMatrix,
  Group,
  Image as SkiaImage,
  rect,
  rrect,
  useImage,
} from '@shopify/react-native-skia';
import { SKIA_COLOR_MATRICES } from '@/reader/colorFilters';
import { VisualFilter } from '@/types/models';

interface MagnifierLoupeProps {
  visible: boolean;
  uri: string;
  touchX: number;
  touchY: number;
  pageWidth: number;
  pageHeight: number;
  filter: VisualFilter;
  magnification?: number;
  radius?: number;
}

export function MagnifierLoupe({
  visible,
  uri,
  touchX,
  touchY,
  pageWidth,
  pageHeight,
  filter,
  magnification = 2.5,
  radius = 84,
}: MagnifierLoupeProps) {
  const skImage = useImage(visible ? uri : null);

  if (!visible || !skImage) return null;

  const diameter = radius * 2;
  // Offset the loupe above the user's finger so it isn't occluded
  const left = Math.max(12, Math.min(pageWidth - diameter - 12, touchX - radius));
  const top = Math.max(12, touchY - diameter - 26);

  // Compute exact aspect-fit rect of the comic image inside pageWidth x pageHeight
  const imgW = skImage.width();
  const imgH = skImage.height();
  const scale = Math.min(pageWidth / Math.max(1, imgW), pageHeight / Math.max(1, imgH));
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  const offsetX = (pageWidth - drawW) / 2;
  const offsetY = (pageHeight - drawH) / 2;

  // Position zoomed image so (touchX, touchY) sits dead-center inside the loupe
  const zoomedX = radius - (touchX - offsetX) * magnification;
  const zoomedY = radius - (touchY - offsetY) * magnification;

  const clipCircle = rrect(rect(2, 2, diameter - 4, diameter - 4), radius - 2, radius - 2);

  return (
    <View
      pointerEvents="none"
      style={[
        styles.loupeShell,
        {
          left,
          top,
          width: diameter,
          height: diameter,
          borderRadius: radius,
        },
      ]}
    >
      <Canvas style={{ width: diameter, height: diameter }}>
        <Group clip={clipCircle}>
          <SkiaImage
            image={skImage}
            x={zoomedX}
            y={zoomedY}
            width={drawW * magnification}
            height={drawH * magnification}
            fit="fill"
          >
            {filter !== 'normal' && <ColorMatrix matrix={SKIA_COLOR_MATRICES[filter]} />}
          </SkiaImage>
        </Group>
        <Circle
          cx={radius}
          cy={radius}
          r={radius - 2}
          style="stroke"
          strokeWidth={3}
          color="#FFFFFF"
        />
        <Circle
          cx={radius}
          cy={radius}
          r={4}
          style="stroke"
          strokeWidth={1.5}
          color="rgba(230, 36, 41, 0.85)"
        />
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  loupeShell: {
    position: 'absolute',
    backgroundColor: '#0B0C10',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 16,
    zIndex: 60,
  },
});
