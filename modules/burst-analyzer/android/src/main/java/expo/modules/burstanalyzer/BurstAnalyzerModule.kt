package expo.modules.burstanalyzer

import android.content.ContentUris
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Size
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import kotlin.concurrent.thread
import kotlin.math.max

class BurstAnalyzerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BurstAnalyzer")

    AsyncFunction("analyzeBurstGroup") { assetIds: List<String>, promise: Promise ->
      thread(start = true) {
        try {
          val results = scoreAssets(assetIds)
          promise.resolve(results)
        } catch (e: Exception) {
          promise.reject("ERR_BURST_ANALYSIS", e.message ?: "Failed to analyze burst group", e)
        }
      }
    }

    AsyncFunction("getVideoThumbnail") { assetId: String, maxDimension: Int, promise: Promise ->
      thread(start = true) {
        try {
          val uri = extractVideoThumbnail(assetId, maxDimension)
          promise.resolve(uri)
        } catch (_: Exception) {
          promise.resolve(null)
        }
      }
    }
  }

  private fun sha256(input: String): String {
    val bytes = MessageDigest.getInstance("SHA-256").digest(input.toByteArray())
    return bytes.joinToString("") { "%02x".format(it) }.take(32)
  }

  private fun resolveVideoUri(assetId: String): Uri {
    if (assetId.startsWith("content://") || assetId.startsWith("file://")) {
      return Uri.parse(assetId)
    }
    val numericId = assetId.toLongOrNull()
    return if (numericId != null) {
      ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, numericId)
    } else {
      Uri.parse(assetId)
    }
  }

  private fun extractVideoThumbnail(assetId: String, maxDimension: Int): String? {
    val context = appContext.reactContext ?: return null
    val dim = maxDimension.coerceIn(64, 1080)
    val cacheDir = File(context.cacheDir, "video_thumbs")
    if (!cacheDir.exists()) {
      cacheDir.mkdirs()
    }

    val outFile = File(cacheDir, "${sha256(assetId)}_${dim}.jpg")
    if (outFile.exists() && outFile.length() > 0L) {
      return Uri.fromFile(outFile).toString()
    }

    val uri = resolveVideoUri(assetId)
    val resolver = context.contentResolver
    val bitmap: Bitmap? = try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        resolver.loadThumbnail(uri, Size(dim, dim), null)
      } else {
        val id = ContentUris.parseId(uri)
        @Suppress("DEPRECATION")
        MediaStore.Video.Thumbnails.getThumbnail(
          resolver,
          id,
          MediaStore.Video.Thumbnails.MINI_KIND,
          null
        )
      }
    } catch (_: Exception) {
      null
    }

    if (bitmap == null) {
      return null
    }

    return try {
      FileOutputStream(outFile).use { stream ->
        bitmap.compress(Bitmap.CompressFormat.JPEG, 78, stream)
        stream.flush()
      }
      Uri.fromFile(outFile).toString()
    } catch (_: Exception) {
      null
    } finally {
      bitmap.recycle()
    }
  }

  private fun resolveAssetUri(assetId: String): Uri {
    if (assetId.startsWith("content://") || assetId.startsWith("file://")) {
      return Uri.parse(assetId)
    }
    val numericId = assetId.toLongOrNull()
    return if (numericId != null) {
      ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, numericId)
    } else {
      Uri.parse(assetId)
    }
  }

  private fun loadLowResThumbnail(uri: Uri): Bitmap? {
    val resolver = appContext.reactContext?.contentResolver ?: return null
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        resolver.loadThumbnail(uri, Size(256, 256), null)
      } else {
        val id = ContentUris.parseId(uri)
        @Suppress("DEPRECATION")
        MediaStore.Images.Thumbnails.getThumbnail(
          resolver,
          id,
          MediaStore.Images.Thumbnails.MINI_KIND,
          null
        )
      }
    } catch (_: Exception) {
      null
    }
  }

  private fun computeLaplacianVariance(bitmap: Bitmap): Double {
    val targetW = bitmap.width.coerceAtMost(256)
    val targetH = bitmap.height.coerceAtMost(256)
    if (targetW <= 2 || targetH <= 2) return 0.0

    val scaled = if (bitmap.width != targetW || bitmap.height != targetH) {
      Bitmap.createScaledBitmap(bitmap, targetW, targetH, true)
    } else {
      bitmap
    }

    return try {
      val pixels = IntArray(targetW * targetH)
      scaled.getPixels(pixels, 0, targetW, 0, 0, targetW, targetH)

      val gray = IntArray(targetW * targetH)
      for (i in pixels.indices) {
        val c = pixels[i]
        val r = (c shr 16) and 0xFF
        val g = (c shr 8) and 0xFF
        val b = c and 0xFF
        gray[i] = (299 * r + 587 * g + 114 * b) / 1000
      }

      var sum = 0.0
      var sumSq = 0.0
      var count = 0

      for (y in 1 until (targetH - 1)) {
        val rowOffset = y * targetW
        for (x in 1 until (targetW - 1)) {
          val center = gray[rowOffset + x]
          val top = gray[rowOffset - targetW + x]
          val bottom = gray[rowOffset + targetW + x]
          val left = gray[rowOffset + x - 1]
          val right = gray[rowOffset + x + 1]

          val lap = (top + bottom + left + right - 4 * center).toDouble()
          sum += lap
          sumSq += lap * lap
          count++
        }
      }

      if (count == 0) return 0.0
      val mean = sum / count.toDouble()
      max(0.0, (sumSq / count.toDouble()) - (mean * mean))
    } finally {
      if (scaled !== bitmap) {
        scaled.recycle()
      }
    }
  }

  private fun scoreAssets(assetIds: List<String>): List<Map<String, Any?>> {
    val results = ArrayList<Map<String, Any?>>(assetIds.size)

    for (assetId in assetIds) {
      val uri = resolveAssetUri(assetId)
      val bitmap = loadLowResThumbnail(uri)
      if (bitmap == null) {
        results.add(
          mapOf(
            "assetId" to assetId,
            "score" to 0.0,
            "sharpnessScore" to 0.0,
            "faceCount" to 0,
            "faceQuality" to null
          )
        )
        continue
      }

      val sharpness = try {
        computeLaplacianVariance(bitmap)
      } finally {
        bitmap.recycle()
      }

      results.add(
        mapOf(
          "assetId" to assetId,
          "score" to sharpness,
          "sharpnessScore" to sharpness,
          "faceCount" to 0,
          "faceQuality" to null
        )
      )
    }

    return results
  }
}
