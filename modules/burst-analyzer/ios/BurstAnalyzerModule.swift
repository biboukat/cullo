import ExpoModulesCore
import Photos
import Vision
import UIKit
import CoreGraphics

public class BurstAnalyzerModule: Module {
  private let processingQueue = DispatchQueue(
    label: "com.cullo.burstAnalyzer",
    qos: .userInitiated
  )

  public func definition() -> ModuleDefinition {
    Name("BurstAnalyzer")

    AsyncFunction("analyzeBurstGroup") { (assetIds: [String], promise: Promise) in
      self.processingQueue.async {
        let results = self.scoreAssets(assetIds: assetIds)
        promise.resolve(results)
      }
    }

    AsyncFunction("getVideoThumbnail") { (assetId: String, maxDimension: Int, promise: Promise) in
      self.processingQueue.async {
        let uri = self.extractVideoThumbnail(assetId: assetId, maxDimension: maxDimension)
        promise.resolve(uri)
      }
    }
  }

  private func extractVideoThumbnail(assetId: String, maxDimension: Int) -> String? {
    let dim = max(64, min(maxDimension, 1080))
    let safeId = assetId.replacingOccurrences(of: "/", with: "_")
      .replacingOccurrences(of: ":", with: "_")
    let cacheDir = URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)
      .appendingPathComponent("video_thumbs", isDirectory: true)

    try? FileManager.default.createDirectory(at: cacheDir, withIntermediateDirectories: true)
    let fileUrl = cacheDir.appendingPathComponent("\(safeId)_\(dim).jpg")

    if FileManager.default.fileExists(atPath: fileUrl.path) {
      return fileUrl.absoluteString
    }

    let normId = normalizeLocalIdentifier(assetId)
    guard let phAsset = PHAsset.fetchAssets(withLocalIdentifiers: [normId], options: nil).firstObject else {
      return nil
    }

    let options = PHImageRequestOptions()
    options.isSynchronous = true
    options.deliveryMode = .highQualityFormat
    options.resizeMode = .fast
    options.isNetworkAccessAllowed = false

    var thumbnail: UIImage?
    PHImageManager.default().requestImage(
      for: phAsset,
      targetSize: CGSize(width: dim, height: dim),
      contentMode: .aspectFill,
      options: options
    ) { image, _ in
      thumbnail = image
    }

    guard let image = thumbnail,
          let jpegData = image.jpegData(compressionQuality: 0.78) else {
      return nil
    }

    do {
      try jpegData.write(to: fileUrl, options: .atomic)
      return fileUrl.absoluteString
    } catch {
      return nil
    }
  }

  private func normalizeLocalIdentifier(_ rawId: String) -> String {
    if rawId.hasPrefix("ph://") {
      return String(rawId.dropFirst(5))
    }
    return rawId
  }

  private func scoreAssets(assetIds: [String]) -> [[String: Any?]] {
    if assetIds.isEmpty {
      return []
    }

    var idMap: [String: String] = [:]
    var normalizedIds: [String] = []
    for rawId in assetIds {
      let norm = normalizeLocalIdentifier(rawId)
      idMap[norm] = rawId
      normalizedIds.append(norm)
    }

    let fetchResult = PHAsset.fetchAssets(withLocalIdentifiers: normalizedIds, options: nil)
    var phAssetsByNormId: [String: PHAsset] = [:]
    fetchResult.enumerateObjects { asset, _, _ in
      phAssetsByNormId[asset.localIdentifier] = asset
    }

    let imageManager = PHImageManager.default()
    let options = PHImageRequestOptions()
    options.isSynchronous = true
    options.deliveryMode = .fastFormat
    options.resizeMode = .fast
    options.isNetworkAccessAllowed = false

    let targetSize = CGSize(width: 256, height: 256)
    var results: [[String: Any?]] = []

    for normId in normalizedIds {
      let rawId = idMap[normId] ?? normId
      guard let phAsset = phAssetsByNormId[normId] else {
        results.append([
          "assetId": rawId,
          "score": 0.0,
          "sharpnessScore": 0.0,
          "faceCount": 0,
          "faceQuality": nil,
        ])
        continue
      }

      var thumbnail: UIImage?
      imageManager.requestImage(
        for: phAsset,
        targetSize: targetSize,
        contentMode: .aspectFill,
        options: options
      ) { image, _ in
        thumbnail = image
      }

      guard let cgImage = thumbnail?.cgImage else {
        results.append([
          "assetId": rawId,
          "score": 0.0,
          "sharpnessScore": 0.0,
          "faceCount": 0,
          "faceQuality": nil,
        ])
        continue
      }

      let sharpness = computeLaplacianVariance(cgImage: cgImage)
      let (faceCount, faceQuality) = analyzeFaces(cgImage: cgImage)

      let faceBonus = faceQuality.map { Double($0) * 250.0 } ?? 0.0
      let totalScore = sharpness + faceBonus

      results.append([
        "assetId": rawId,
        "score": totalScore,
        "sharpnessScore": sharpness,
        "faceCount": faceCount,
        "faceQuality": faceQuality.map { Double($0) },
      ])
    }

    return results
  }

  private func computeLaplacianVariance(cgImage: CGImage) -> Double {
    let width = min(cgImage.width, 256)
    let height = min(cgImage.height, 256)
    guard width > 2, height > 2 else { return 0.0 }

    var pixels = [UInt8](repeating: 0, count: width * height)
    let colorSpace = CGColorSpaceCreateDeviceGray()

    guard let context = CGContext(
      data: &pixels,
      width: width,
      height: height,
      bitsPerComponent: 8,
      bytesPerRow: width,
      space: colorSpace,
      bitmapInfo: CGImageAlphaInfo.none.rawValue
    ) else {
      return 0.0
    }

    context.draw(cgImage, in: CGRect(x: 0, y: 0, width: width, height: height))

    var sum = 0.0
    var sumSq = 0.0
    var count = 0

    for y in 1..<(height - 1) {
      let rowOffset = y * width
      for x in 1..<(width - 1) {
        let center = Int(pixels[rowOffset + x])
        let top = Int(pixels[rowOffset - width + x])
        let bottom = Int(pixels[rowOffset + width + x])
        let left = Int(pixels[rowOffset + x - 1])
        let right = Int(pixels[rowOffset + x + 1])

        let lap = Double(top + bottom + left + right - 4 * center)
        sum += lap
        sumSq += lap * lap
        count += 1
      }
    }

    guard count > 0 else { return 0.0 }
    let mean = sum / Double(count)
    return max(0.0, (sumSq / Double(count)) - (mean * mean))
  }

  private func analyzeFaces(cgImage: CGImage) -> (Int, Float?) {
    let request = VNDetectFaceCaptureQualityRequest()
    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])

    do {
      try handler.perform([request])
      guard let observations = request.results, !observations.isEmpty else {
        return (0, nil)
      }

      var qualitySum: Float = 0.0
      var qualityCount = 0
      for face in observations {
        if let q = face.faceCaptureQuality {
          qualitySum += q
          qualityCount += 1
        }
      }

      let avgQuality = qualityCount > 0 ? (qualitySum / Float(qualityCount)) : nil
      return (observations.count, avgQuality)
    } catch {
      return (0, nil)
    }
  }
}
