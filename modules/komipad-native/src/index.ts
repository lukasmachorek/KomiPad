import { requireOptionalNativeModule } from 'expo-modules-core';

export interface SampledImagePixels {
  width: number;
  height: number;
  base64Rgba: string;
}

interface KomiPadNativeSpec {
  isAvailable(): boolean;
  extractZip(sourcePath: string, destDir: string): Promise<string[]>;
  extractRar(sourcePath: string, destDir: string): Promise<string[]>;
  renderPdfToImages(pdfPath: string, destDir: string, maxWidth: number): Promise<string[]>;
  sampleImagePixels(imagePath: string, maxDim: number): Promise<SampledImagePixels>;
}

const nativeModule = requireOptionalNativeModule<KomiPadNativeSpec>('KomiPadNative');

export const KomiPadNative = {
  isAvailable(): boolean {
    return nativeModule != null;
  },

  async extractZip(sourcePath: string, destDir: string): Promise<string[]> {
    if (!nativeModule) {
      throw new Error('KomiPadNative module is not available in this runtime.');
    }
    return nativeModule.extractZip(sourcePath, destDir);
  },

  async extractRar(sourcePath: string, destDir: string): Promise<string[]> {
    if (!nativeModule) {
      throw new Error('Native RAR/CBR extraction requires the iPadOS build (LiveContainer IPA).');
    }
    return nativeModule.extractRar(sourcePath, destDir);
  },

  async renderPdfToImages(pdfPath: string, destDir: string, maxWidth = 2048): Promise<string[]> {
    if (!nativeModule) {
      throw new Error('Native PDFKit rendering requires the iPadOS build (LiveContainer IPA).');
    }
    return nativeModule.renderPdfToImages(pdfPath, destDir, maxWidth);
  },

  async sampleImagePixels(imagePath: string, maxDim = 320): Promise<SampledImagePixels | null> {
    if (!nativeModule) {
      return null;
    }
    return nativeModule.sampleImagePixels(imagePath, maxDim);
  },
};
