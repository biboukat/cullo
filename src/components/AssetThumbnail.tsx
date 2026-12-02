import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image, type ImageContentFit } from 'expo-image';
import { Asset } from 'expo-media-library';
import { Ionicons } from '@expo/vector-icons';
import BurstAnalyzer from '../../modules/burst-analyzer';
import { Colors } from '../constants/theme';

const uriCache = new Map<string, string>();
const videoThumbCache = new Map<string, string>();

export type ThumbnailTier = 'grid' | 'hero';

interface AssetThumbnailProps {
  assetId: string | null;
  width: number;
  height: number;
  tier?: ThumbnailTier;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
  isVideo?: boolean;
  /** Only set true during active pinch-to-zoom; never in list views or card stacks. */
  fullResolution?: boolean;
  contentFit?: ImageContentFit;
}

function computeDecodeDimensions(
  width: number,
  height: number,
  tier: ThumbnailTier,
): { decodeWidth: number; decodeHeight: number } {
  const maxDim = tier === 'hero' ? 1080 : 300;
  const longest = Math.max(width, height, 1);
  const scale = maxDim / longest;
  return {
    decodeWidth: Math.max(1, Math.round(width * scale)),
    decodeHeight: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Renders a memory-safe, cached thumbnail via expo-image.
 * - `grid` tier: <= 300px RGB thumbnails for fast scrolling.
 * - `hero` tier: <= 1080px ARGB thumbnails (720px JPEG poster for videos).
 * - `isVideo`: extracts a first-frame JPEG via native BurstAnalyzer so large
 *   video streams are never decoded inside Image views.
 */
export function AssetThumbnail({
  assetId,
  width,
  height,
  tier = 'grid',
  borderRadius = 12,
  style,
  isVideo = false,
  fullResolution = false,
  contentFit = 'cover',
}: AssetThumbnailProps) {
  const videoMaxDim = tier === 'hero' ? 720 : 300;
  const videoCacheKey = assetId ? `${assetId}_${videoMaxDim}` : null;

  const [uri, setUri] = useState<string | null>(() => {
    if (!assetId) return null;
    if (isVideo && videoCacheKey) {
      return videoThumbCache.get(videoCacheKey) ?? null;
    }
    return uriCache.get(assetId) ?? null;
  });

  useEffect(() => {
    if (!assetId) {
      setUri(null);
      return;
    }

    if (isVideo) {
      if (videoCacheKey) {
        const cachedVideoThumb = videoThumbCache.get(videoCacheKey);
        if (cachedVideoThumb) {
          setUri(cachedVideoThumb);
          return;
        }
      }

      let active = true;
      BurstAnalyzer.getVideoThumbnail(assetId, videoMaxDim)
        .then((thumbUri) => {
          if (!active) return;
          if (thumbUri && videoCacheKey) {
            videoThumbCache.set(videoCacheKey, thumbUri);
            setUri(thumbUri);
          } else {
            setUri(null);
          }
        })
        .catch(() => {
          if (active) setUri(null);
        });

      return () => {
        active = false;
      };
    }

    const cached = uriCache.get(assetId);
    if (cached) {
      setUri(cached);
      return;
    }

    let active = true;
    new Asset(assetId)
      .getUri()
      .then((resolvedUri) => {
        if (!active) return;
        if (resolvedUri) {
          uriCache.set(assetId, resolvedUri);
          setUri(resolvedUri);
        }
      })
      .catch(() => {
        if (active) setUri(null);
      });

    return () => {
      active = false;
    };
  }, [assetId, isVideo, videoMaxDim, videoCacheKey]);

  const { decodeWidth, decodeHeight } = useMemo(
    () => computeDecodeDimensions(width, height, tier),
    [width, height, tier],
  );

  return (
    <View style={[styles.container, { width, height, borderRadius }, style]}>
      {uri ? (
        <Image
          source={
            fullResolution && !isVideo
              ? { uri }
              : { uri, width: decodeWidth, height: decodeHeight }
          }
          style={{ width, height, borderRadius }}
          contentFit={contentFit}
          allowDownscaling={!fullResolution || isVideo}
          cachePolicy="memory-disk"
          decodeFormat={tier === 'hero' ? 'argb' : 'rgb'}
          recyclingKey={videoCacheKey ?? assetId ?? undefined}
          transition={120}
        />
      ) : (
        <View style={styles.placeholder}>
          <Ionicons
            name={isVideo ? 'videocam-outline' : 'images-outline'}
            size={24}
            color={Colors.textMuted}
          />
        </View>
      )}
      {isVideo && tier === 'grid' && (
        <View style={styles.videoGridBadge}>
          <Ionicons name="videocam" size={11} color={Colors.textPrimary} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: Colors.surfaceElevated,
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceElevated,
  },
  videoGridBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(10, 10, 12, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
