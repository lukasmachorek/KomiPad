import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import {
  Canvas,
  ColorMatrix,
  Image as SkiaImage,
  useImage,
} from '@shopify/react-native-skia';
import { SKIA_COLOR_MATRICES } from '@/reader/colorFilters';
import { VisualFilter } from '@/types/models';

interface FilteredComicImageProps {
  uri: string;
  width: number;
  height: number;
  filter: VisualFilter;
  contentFit?: 'contain' | 'cover';
  onNaturalSize?: (naturalWidth: number, naturalHeight: number) => void;
}

function SkiaFilteredLayer({
  uri,
  width,
  height,
  filter,
  onNaturalSize,
}: FilteredComicImageProps) {
  const skImage = useImage(uri);

  useEffect(() => {
    if (skImage && onNaturalSize) {
      onNaturalSize(skImage.width(), skImage.height());
    }
  }, [skImage, onNaturalSize]);

  if (!skImage) {
    return (
      <ExpoImage
        source={{ uri }}
        style={{ width, height }}
        contentFit="contain"
        cachePolicy="memory-disk"
      />
    );
  }

  return (
    <Canvas style={{ width, height }}>
      <SkiaImage
        image={skImage}
        x={0}
        y={0}
        width={width}
        height={height}
        fit="contain"
      >
        <ColorMatrix matrix={SKIA_COLOR_MATRICES[filter]} />
      </SkiaImage>
    </Canvas>
  );
}

export const FilteredComicImage = React.memo(function FilteredComicImage({
  uri,
  width,
  height,
  filter,
  contentFit = 'contain',
  onNaturalSize,
}: FilteredComicImageProps) {
  if (filter === 'normal') {
    return (
      <View style={[styles.container, { width, height }]}>
        <ExpoImage
          source={{ uri }}
          style={{ width, height }}
          contentFit={contentFit}
          cachePolicy="memory-disk"
          transition={80}
          onLoad={(event) => {
            if (onNaturalSize && event.source?.width && event.source?.height) {
              onNaturalSize(event.source.width, event.source.height);
            }
          }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { width, height }]}>
      <SkiaFilteredLayer
        uri={uri}
        width={width}
        height={height}
        filter={filter}
        onNaturalSize={onNaturalSize}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
