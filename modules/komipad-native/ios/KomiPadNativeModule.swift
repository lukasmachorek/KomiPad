import ExpoModulesCore
import Foundation
import PDFKit
import UIKit
import ImageIO
import CoreGraphics
import ZIPFoundation
import UnrarKit

public class KomiPadNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KomiPadNative")

    Function("isAvailable") { () -> Bool in
      return true
    }

    AsyncFunction("extractZip") { (sourcePath: String, destDir: String) throws -> [String] in
      let fileManager = FileManager.default
      let sourceURL = URL(fileURLWithPath: Self.cleanPath(sourcePath))
      let destURL = URL(fileURLWithPath: Self.cleanPath(destDir), isDirectory: true)

      try fileManager.createDirectory(at: destURL, withIntermediateDirectories: true)

      guard let archive = Archive(url: sourceURL, accessMode: .read) else {
        throw NSError(
          domain: "KomiPadNative",
          code: 1001,
          userInfo: [NSLocalizedDescriptionKey: "Cannot open ZIP/CBZ archive at \(sourcePath)"]
        )
      }

      var extractedPaths: [String] = []
      let standardizedDest = destURL.standardizedFileURL.path

      for entry in archive {
        guard entry.type == .file else { continue }
        let targetURL = destURL.appendingPathComponent(entry.path).standardizedFileURL
        // Guard against Zip Slip path traversal
        guard targetURL.path.hasPrefix(standardizedDest) else { continue }

        try fileManager.createDirectory(
          at: targetURL.deletingLastPathComponent(),
          withIntermediateDirectories: true
        )
        if fileManager.fileExists(atPath: targetURL.path) {
          try fileManager.removeItem(at: targetURL)
        }
        _ = try archive.extract(entry, to: targetURL)
        extractedPaths.append(targetURL.path)
      }

      return extractedPaths
    }

    AsyncFunction("extractRar") { (sourcePath: String, destDir: String) throws -> [String] in
      let fileManager = FileManager.default
      let cleanSource = Self.cleanPath(sourcePath)
      let destURL = URL(fileURLWithPath: Self.cleanPath(destDir), isDirectory: true)

      try fileManager.createDirectory(at: destURL, withIntermediateDirectories: true)

      let archive = try URKArchive(path: cleanSource)
      let filenames = try archive.listFilenames()
      let standardizedDest = destURL.standardizedFileURL.path
      var extractedPaths: [String] = []

      for filename in filenames {
        let targetURL = destURL.appendingPathComponent(filename).standardizedFileURL
        guard targetURL.path.hasPrefix(standardizedDest) else { continue }
        // Skip directory entries
        if filename.hasSuffix("/") { continue }

        let data = try archive.extractData(fromFile: filename)
        try fileManager.createDirectory(
          at: targetURL.deletingLastPathComponent(),
          withIntermediateDirectories: true
        )
        try data.write(to: targetURL, options: .atomic)
        extractedPaths.append(targetURL.path)
      }

      return extractedPaths
    }

    AsyncFunction("renderPdfToImages") { (pdfPath: String, destDir: String, maxWidth: Int) throws -> [String] in
      let fileManager = FileManager.default
      let pdfURL = URL(fileURLWithPath: Self.cleanPath(pdfPath))
      let destURL = URL(fileURLWithPath: Self.cleanPath(destDir), isDirectory: true)
      try fileManager.createDirectory(at: destURL, withIntermediateDirectories: true)

      guard let document = PDFDocument(url: pdfURL) else {
        throw NSError(
          domain: "KomiPadNative",
          code: 1002,
          userInfo: [NSLocalizedDescriptionKey: "Cannot open PDF document at \(pdfPath)"]
        )
      }

      let targetWidth = CGFloat(max(600, min(maxWidth, 2600)))
      var outputPaths: [String] = []

      for pageIndex in 0..<document.pageCount {
        guard let page = document.page(at: pageIndex) else { continue }
        let mediaBox = page.bounds(for: .mediaBox)
        guard mediaBox.width > 0 && mediaBox.height > 0 else { continue }

        let scale = targetWidth / mediaBox.width
        let renderSize = CGSize(
          width: floor(mediaBox.width * scale),
          height: floor(mediaBox.height * scale)
        )

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true

        let renderer = UIGraphicsImageRenderer(size: renderSize, format: format)
        let image = renderer.image { ctx in
          UIColor.white.setFill()
          ctx.fill(CGRect(origin: .zero, size: renderSize))
          ctx.cgContext.translateBy(x: 0, y: renderSize.height)
          ctx.cgContext.scaleBy(x: scale, y: -scale)
          page.draw(with: .mediaBox, to: ctx.cgContext)
        }

        let filename = String(format: "%04d.jpg", pageIndex + 1)
        let outURL = destURL.appendingPathComponent(filename)
        if let jpegData = image.jpegData(compressionQuality: 0.88) {
          try jpegData.write(to: outURL, options: .atomic)
          outputPaths.append(outURL.path)
        }
      }

      return outputPaths
    }

    AsyncFunction("sampleImagePixels") { (imagePath: String, maxDim: Int) throws -> [String: Any] in
      let url = URL(fileURLWithPath: Self.cleanPath(imagePath))
      guard let imageSource = CGImageSourceCreateWithURL(url as CFURL, nil) else {
        throw NSError(
          domain: "KomiPadNative",
          code: 1003,
          userInfo: [NSLocalizedDescriptionKey: "Cannot read image at \(imagePath)"]
        )
      }

      let clampedMax = max(64, min(maxDim, 512))
      let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceThumbnailMaxPixelSize: clampedMax,
        kCGImageSourceCreateThumbnailWithTransform: true
      ]

      guard let cgImage = CGImageSourceCreateThumbnailAtIndex(imageSource, 0, options as CFDictionary) else {
        throw NSError(
          domain: "KomiPadNative",
          code: 1004,
          userInfo: [NSLocalizedDescriptionKey: "Cannot decode thumbnail for \(imagePath)"]
        )
      }

      let width = cgImage.width
      let height = cgImage.height
      let bytesPerRow = width * 4
      var buffer = Data(count: height * bytesPerRow)

      let colorSpace = CGColorSpaceCreateDeviceRGB()
      let bitmapInfo = CGImageAlphaInfo.premultipliedLast.rawValue

      let rendered = buffer.withUnsafeMutableBytes { rawPtr -> Bool in
        guard let baseAddress = rawPtr.baseAddress else { return false }
        guard let context = CGContext(
          data: baseAddress,
          width: width,
          height: height,
          bitsPerComponent: 8,
          bytesPerRow: bytesPerRow,
          space: colorSpace,
          bitmapInfo: bitmapInfo
        ) else { return false }
        context.draw(cgImage, in: CGRect(x: 0, y: 0, width: width, height: height))
        return true
      }

      guard rendered else {
        throw NSError(
          domain: "KomiPadNative",
          code: 1005,
          userInfo: [NSLocalizedDescriptionKey: "Failed to rasterize image pixels"]
        )
      }

      return [
        "width": width,
        "height": height,
        "base64Rgba": buffer.base64EncodedString()
      ]
    }
  }

  private static func cleanPath(_ raw: String) -> String {
    if raw.hasPrefix("file://"), let url = URL(string: raw) {
      return url.path
    }
    return raw
  }
}
