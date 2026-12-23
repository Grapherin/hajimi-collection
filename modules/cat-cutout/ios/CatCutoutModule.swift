import CoreGraphics
import CoreImage
import ExpoModulesCore
import Foundation
import ImageIO
import UIKit
import Vision

public final class CatCutoutModule: Module {
  private let queue = DispatchQueue(label: "meowpass.cutout", qos: .userInitiated)

  public func definition() -> ModuleDefinition {
    Name("CatCutout")

    AsyncFunction("feedback") { (event: String) in
      // UIKit may suppress feedback based on device capabilities or system state.
      DispatchQueue.main.async {
        switch event {
        case "rigid": UIImpactFeedbackGenerator(style: .rigid).impactOccurred()
        case "heavy": UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        case "medium": UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        default: break
        }
      }
    }

    Function("isAvailable") { () -> Bool in
      #if targetEnvironment(simulator)
      return false
      #else
      if #available(iOS 17.0, *) { return true }
      return false
      #endif
    }

    // File imports use a non-destructive viewport. Keep the source PNG byte-for-byte.
    // This does not require Vision and also works on iOS 16.4.
    AsyncFunction("pngBounds") { (uri: String) throws -> [Int] in
      guard let url = URL(string: uri), url.isFileURL,
            let directory = self.appContext?.config.cacheDirectory,
            let documents = self.appContext?.config.documentDirectory,
            [directory, documents, FileManager.default.temporaryDirectory].contains(where: {
              url.resolvingSymlinksInPath().path.hasPrefix($0.resolvingSymlinksInPath().path + "/")
            }) else { throw CutoutError.invalidInput }
      return autoreleasepool {
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              CGImageSourceGetCount(source) == 1,
              let image = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]),
              let trimmed = Self.trim(image, context: CIContext(options: [.cacheIntermediates: false]))
        else { return [] }
        let rect = trimmed.rect
        return [trimmed.image.width, trimmed.image.height, Int(rect.minX), Int(rect.minY),
                Int(rect.width), Int(rect.height)]
      }
    }.runOnQueue(queue)

    AsyncFunction("extract") { (uri: String) throws -> [String] in
      guard #available(iOS 17.0, *),
            let cache = self.appContext?.config.cacheDirectory,
            let url = URL(string: uri), url.isFileURL,
            url.resolvingSymlinksInPath().path.hasPrefix(cache.resolvingSymlinksInPath().path + "/")
      else { throw CutoutError.invalidInput }

      return try autoreleasepool {
        try Self.liftSubjects(from: url, cache: cache)
      }
    }.runOnQueue(queue)
  }

  private enum CutoutError: Error {
    case invalidInput, crowdedScene, invalidOutput
  }

  // The alpha bitmap and CGImage.cropping both use top-origin pixel rows.
  // Scan every pixel, including isolated whiskers and alpha = 1. Never erode the mask.
  private static func trim(_ source: CIImage, context: CIContext) -> (image: CGImage, rect: CGRect)? {
    let extent = source.extent.integral
    guard extent.width > 0, extent.height > 0, extent.width <= 16384, extent.height <= 16384,
          extent.width * extent.height <= 16_777_216,
          let image = context.createCGImage(source, from: extent),
          let alpha = CGContext(data: nil, width: image.width, height: image.height,
                                bitsPerComponent: 8, bytesPerRow: 0, space: nil,
                                bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.alphaOnly.rawValue))
    else { return nil }
    let canvas = CGRect(x: 0, y: 0, width: image.width, height: image.height)
    alpha.setBlendMode(.copy)
    alpha.draw(image, in: canvas)
    guard let bytes = alpha.data?.assumingMemoryBound(to: UInt8.self) else { return nil }
    let stride = alpha.bytesPerRow
    defer { withExtendedLifetime(alpha) {} }
    var left = image.width, top = image.height, right = -1, bottom = -1
    for y in 0..<image.height {
      let row = bytes.advanced(by: y * stride)
      var first = 0
      while first < image.width && row[first] == 0 { first += 1 }
      if first == image.width { continue }
      var last = image.width - 1
      while last > first && row[last] == 0 { last -= 1 }
      left = min(left, first)
      right = max(right, last)
      top = min(top, y)
      bottom = y
    }
    guard right >= left, bottom >= top else { return nil }
    let bounds = CGRect(x: left, y: top, width: right - left + 1, height: bottom - top + 1)
    let pad = max(4, ceil(max(bounds.width, bounds.height) * 0.04))
    let rect = bounds.insetBy(dx: -pad, dy: -pad).intersection(canvas)
    return (image, rect)
  }

  @available(iOS 17.0, *)
  private static func liftSubjects(from url: URL, cache: URL) throws -> [String] {
    // Apply EXIF rotation before Vision. Avoid decoding a full-resolution 48 MP photo.
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: 2048
    ]
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let input = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
    else { throw CutoutError.invalidInput }

    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(cgImage: input, options: [:])
    try handler.perform([request])
    guard let mask = request.results?.first else { return [] }

    // Instance IDs have no semantic order. Keep subjects separate for user selection.
    guard mask.allInstances.count <= 8 else { throw CutoutError.crowdedScene }
    let context = CIContext(options: [.cacheIntermediates: false])
    let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!
    var outputs: [URL] = []
    do {
      for id in mask.allInstances {
        try autoreleasepool {
          // Trim the complete mask ourselves to keep its faint edges and add padding.
          let pixels = try mask.generateMaskedImage(
            ofInstances: IndexSet(integer: id), from: handler, croppedToInstancesExtent: false
          )
          let subject = CIImage(cvPixelBuffer: pixels)
          guard subject.extent.width > 0, subject.extent.height > 0 else {
            throw CutoutError.invalidOutput
          }
          let output = cache.appendingPathComponent("meow-\(UUID().uuidString).png")
          outputs.append(output)
          func write(_ image: CIImage) throws {
            try context.writePNGRepresentation(
              of: image, to: output, format: .RGBA8, colorSpace: colorSpace, options: [:]
            )
          }
          if let trimmed = trim(subject, context: context),
             let crop = trimmed.image.cropping(to: trimmed.rect) {
            do {
              try write(CIImage(cgImage: crop))
              return
            } catch {
              try? FileManager.default.removeItem(at: output)
            }
          }
          // Only fall back to the uncropped transparent subject, never the raw photo.
          try write(subject)
        }
      }
      return outputs.map(\.absoluteString)
    } catch {
      for url in outputs { try? FileManager.default.removeItem(at: url) }
      throw error
    }
  }
}
