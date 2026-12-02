import React, { useCallback, useEffect, useState } from 'react';
import { Dimensions, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Asset, MediaType } from 'expo-media-library';
import { Colors, Radii, Spacing } from '../constants/theme';
import type { IndexedAsset, SwipeActionType } from '../types/media';
import { formatBytes, formatDuration } from '../utils/format';
import { AssetThumbnail } from './AssetThumbnail';
import { InlineVideoPlayer } from './InlineVideoPlayer';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const SWIPE_X_THRESHOLD = SCREEN_WIDTH * 0.28;
const SWIPE_Y_THRESHOLD = 110;
const VELOCITY_THRESHOLD = 650;

const SPRING_CONFIG = {
  damping: 18,
  stiffness: 180,
  mass: 0.7,
};

function triggerThresholdHaptic() {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

function triggerCommitHaptic() {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}

function formatCardDate(timestampMs: number): string {
  const date = new Date(timestampMs);
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export interface SwipeCardProps {
  asset: IndexedAsset;
  stackIndex: number; // 0 = top, 1 = next, 2 = back
  cardWidth: number;
  cardHeight: number;
  dragProgress: SharedValue<number>;
  undoEntranceAction?: SwipeActionType | null;
  programmaticSwipe?: { assetId: string; action: SwipeActionType } | null;
  swipesEnabled?: boolean;
  onSwipeBlocked?: () => void;
  onCommitSwipe: (assetId: string, action: SwipeActionType) => void;
}

export function SwipeCard({
  asset,
  stackIndex,
  cardWidth,
  cardHeight,
  dragProgress,
  undoEntranceAction,
  programmaticSwipe,
  swipesEnabled = true,
  onSwipeBlocked,
  onCommitSwipe,
}: SwipeCardProps) {
  const isTop = stackIndex === 0;
  const [isZooming, setIsZooming] = useState(false);
  const [videoUri, setVideoUri] = useState<string | null>(null);
  const [isPlayingVideo, setIsPlayingVideo] = useState(false);

  const stopVideoPlayback = useCallback(() => {
    setIsPlayingVideo(false);
    setVideoUri(null);
  }, []);

  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const pinchScale = useSharedValue(1);
  const hasCrossedThreshold = useSharedValue(false);
  const isAnimatingOut = useSharedValue(false);

  // Reset shared values when a new asset becomes the top card, or animate in on Undo
  useEffect(() => {
    if (!isTop) {
      translateX.value = 0;
      translateY.value = 0;
      pinchScale.value = 1;
      hasCrossedThreshold.value = false;
      isAnimatingOut.value = false;
      return;
    }

    if (undoEntranceAction) {
      if (undoEntranceAction === 'STAGE_DELETE') {
        translateX.value = -SCREEN_WIDTH * 1.1;
        translateY.value = 0;
      } else if (undoEntranceAction === 'KEEP') {
        translateX.value = SCREEN_WIDTH * 1.1;
        translateY.value = 0;
      } else {
        translateX.value = 0;
        translateY.value = -SCREEN_HEIGHT * 0.65;
      }
      dragProgress.value = 1;
      translateX.value = withSpring(0, SPRING_CONFIG);
      translateY.value = withSpring(0, SPRING_CONFIG);
      dragProgress.value = withSpring(0, SPRING_CONFIG);
    } else {
      translateX.value = 0;
      translateY.value = 0;
      dragProgress.value = 0;
    }

    pinchScale.value = 1;
    hasCrossedThreshold.value = false;
    isAnimatingOut.value = false;
    setIsZooming(false);
    setIsPlayingVideo(false);
    setVideoUri(null);
  }, [
    asset.id,
    isTop,
    undoEntranceAction,
    translateX,
    translateY,
    pinchScale,
    dragProgress,
    hasCrossedThreshold,
    isAnimatingOut,
  ]);

  // Handle bottom control button triggers
  useEffect(() => {
    if (
      !isTop ||
      !programmaticSwipe ||
      programmaticSwipe.assetId !== asset.id ||
      isAnimatingOut.value
    ) {
      return;
    }

    isAnimatingOut.value = true;
    triggerCommitHaptic();
    const { action } = programmaticSwipe;

    const targetX =
      action === 'STAGE_DELETE'
        ? -SCREEN_WIDTH * 1.45
        : action === 'KEEP'
          ? SCREEN_WIDTH * 1.45
          : 0;
    const targetY = action === 'FAVORITE' ? -SCREEN_HEIGHT * 0.9 : 30;

    dragProgress.value = withTiming(1, { duration: 220 });
    translateX.value = withTiming(targetX, { duration: 230 });
    translateY.value = withTiming(targetY, { duration: 230 }, (finished) => {
      if (finished) {
        runOnJS(onCommitSwipe)(asset.id, action);
      }
    });
  }, [
    programmaticSwipe,
    isTop,
    asset.id,
    dragProgress,
    translateX,
    translateY,
    isAnimatingOut,
    onCommitSwipe,
  ]);

  const panGesture = Gesture.Pan()
    .enabled(isTop)
    .onBegin(() => {
      if (isPlayingVideo) {
        runOnJS(stopVideoPlayback)();
      }
    })
    .onUpdate((event) => {
      if (isAnimatingOut.value || pinchScale.value > 1.03) return;

      translateX.value = event.translationX;
      translateY.value = event.translationY;

      const progressX = Math.abs(event.translationX) / SWIPE_X_THRESHOLD;
      const progressY = Math.max(0, -event.translationY) / SWIPE_Y_THRESHOLD;
      const maxProgress = Math.min(1, Math.max(progressX, progressY));
      dragProgress.value = maxProgress;

      const isPastX = Math.abs(event.translationX) >= SWIPE_X_THRESHOLD;
      const isPastUp =
        event.translationY <= -SWIPE_Y_THRESHOLD &&
        Math.abs(event.translationY) > Math.abs(event.translationX) * 1.1;
      const crossed = isPastX || isPastUp;

      if (crossed && !hasCrossedThreshold.value) {
        hasCrossedThreshold.value = true;
        runOnJS(triggerThresholdHaptic)();
      } else if (!crossed && hasCrossedThreshold.value) {
        hasCrossedThreshold.value = false;
      }
    })
    .onEnd((event) => {
      if (isAnimatingOut.value) return;

      const tx = event.translationX;
      const ty = event.translationY;
      const vx = event.velocityX;
      const vy = event.velocityY;

      const isUpSwipe =
        (ty < -SWIPE_Y_THRESHOLD || vy < -VELOCITY_THRESHOLD) &&
        Math.abs(ty) > Math.abs(tx) * 1.1 &&
        ty < 0;

      const isRightSwipe =
        !isUpSwipe && (tx > SWIPE_X_THRESHOLD || vx > VELOCITY_THRESHOLD);
      const isLeftSwipe =
        !isUpSwipe && (tx < -SWIPE_X_THRESHOLD || vx < -VELOCITY_THRESHOLD);

      if (isUpSwipe || isRightSwipe || isLeftSwipe) {
        if (!swipesEnabled) {
          translateX.value = withSpring(0, SPRING_CONFIG);
          translateY.value = withSpring(0, SPRING_CONFIG);
          dragProgress.value = withSpring(0, SPRING_CONFIG);
          if (onSwipeBlocked) {
            runOnJS(onSwipeBlocked)();
          }
          return;
        }
      }

      if (isUpSwipe) {
        isAnimatingOut.value = true;
        runOnJS(triggerCommitHaptic)();
        dragProgress.value = withTiming(1, { duration: 200 });
        translateX.value = withTiming(tx * 0.4, { duration: 220 });
        translateY.value = withTiming(
          -SCREEN_HEIGHT * 0.9,
          { duration: 220 },
          (finished) => {
            if (finished) {
              runOnJS(onCommitSwipe)(asset.id, 'FAVORITE');
            }
          },
        );
      } else if (isRightSwipe) {
        isAnimatingOut.value = true;
        runOnJS(triggerCommitHaptic)();
        dragProgress.value = withTiming(1, { duration: 200 });
        translateY.value = withTiming(ty + 40, { duration: 220 });
        translateX.value = withTiming(
          SCREEN_WIDTH * 1.45,
          { duration: 220 },
          (finished) => {
            if (finished) {
              runOnJS(onCommitSwipe)(asset.id, 'KEEP');
            }
          },
        );
      } else if (isLeftSwipe) {
        isAnimatingOut.value = true;
        runOnJS(triggerCommitHaptic)();
        dragProgress.value = withTiming(1, { duration: 200 });
        translateY.value = withTiming(ty + 40, { duration: 220 });
        translateX.value = withTiming(
          -SCREEN_WIDTH * 1.45,
          { duration: 220 },
          (finished) => {
            if (finished) {
              runOnJS(onCommitSwipe)(asset.id, 'STAGE_DELETE');
            }
          },
        );
      } else {
        translateX.value = withSpring(0, SPRING_CONFIG);
        translateY.value = withSpring(0, SPRING_CONFIG);
        dragProgress.value = withSpring(0, SPRING_CONFIG);
      }
    });

  const pinchGesture = Gesture.Pinch()
    .enabled(isTop)
    .onStart(() => {
      runOnJS(setIsZooming)(true);
    })
    .onUpdate((event) => {
      pinchScale.value = Math.min(3.5, Math.max(1, event.scale));
    })
    .onEnd(() => {
      pinchScale.value = withSpring(1, SPRING_CONFIG, () => {
        runOnJS(setIsZooming)(false);
      });
    });

  const composedGesture = Gesture.Simultaneous(panGesture, pinchGesture);

  const cardAnimatedStyle = useAnimatedStyle(() => {
    if (stackIndex === 0) {
      const rotate = interpolate(
        translateX.value,
        [-SCREEN_WIDTH * 0.6, 0, SCREEN_WIDTH * 0.6],
        [-14, 0, 14],
        Extrapolation.CLAMP,
      );
      return {
        transform: [
          { translateX: translateX.value },
          { translateY: translateY.value },
          { rotate: `${rotate}deg` },
          { scale: pinchScale.value },
        ],
        opacity: 1,
        zIndex: 30,
      };
    }

    if (stackIndex === 1) {
      const scale = interpolate(
        dragProgress.value,
        [0, 1],
        [0.95, 1],
        Extrapolation.CLAMP,
      );
      const yOffset = interpolate(
        dragProgress.value,
        [0, 1],
        [10, 0],
        Extrapolation.CLAMP,
      );
      const opacity = interpolate(
        dragProgress.value,
        [0, 1],
        [0.85, 1],
        Extrapolation.CLAMP,
      );
      return {
        transform: [{ translateY: yOffset }, { scale }],
        opacity,
        zIndex: 20,
      };
    }

    // stackIndex === 2 (Back card)
    const scale = interpolate(
      dragProgress.value,
      [0, 1],
      [0.9, 0.95],
      Extrapolation.CLAMP,
    );
    const yOffset = interpolate(
      dragProgress.value,
      [0, 1],
      [20, 10],
      Extrapolation.CLAMP,
    );
    const opacity = interpolate(
      dragProgress.value,
      [0, 1],
      [0.55, 0.85],
      Extrapolation.CLAMP,
    );
    return {
      transform: [{ translateY: yOffset }, { scale }],
      opacity,
      zIndex: 10,
    };
  });

  const deleteOverlayStyle = useAnimatedStyle(() => {
    if (!isTop) return { opacity: 0 };
    const opacity = interpolate(
      translateX.value,
      [-SWIPE_X_THRESHOLD, -24, 0],
      [1, 0.15, 0],
      Extrapolation.CLAMP,
    );
    return { opacity };
  });

  const keepOverlayStyle = useAnimatedStyle(() => {
    if (!isTop) return { opacity: 0 };
    const opacity = interpolate(
      translateX.value,
      [0, 24, SWIPE_X_THRESHOLD],
      [0, 0.15, 1],
      Extrapolation.CLAMP,
    );
    return { opacity };
  });

  const favoriteOverlayStyle = useAnimatedStyle(() => {
    if (!isTop) return { opacity: 0 };
    // Only show favorite overlay when upward motion dominates horizontal motion
    const isUpward = Math.abs(translateY.value) > Math.abs(translateX.value);
    if (!isUpward) return { opacity: 0 };
    const opacity = interpolate(
      translateY.value,
      [-SWIPE_Y_THRESHOLD, -24, 0],
      [1, 0.15, 0],
      Extrapolation.CLAMP,
    );
    return { opacity };
  });

  const isVideo = asset.mediaType === MediaType.VIDEO;

  const handlePlayVideo = async () => {
    if (!isTop || !isVideo) return;
    try {
      const resolved = await new Asset(asset.id).getUri();
      if (resolved) {
        setVideoUri(resolved);
        setIsPlayingVideo(true);
      }
    } catch {
      // Ignore URI resolution failure
    }
  };

  return (
    <GestureDetector gesture={composedGesture}>
      <Animated.View
        style={[
          styles.card,
          { width: cardWidth, height: cardHeight },
          cardAnimatedStyle,
        ]}
        pointerEvents={isTop ? 'auto' : 'none'}
      >
        {isTop && isVideo && isPlayingVideo && videoUri ? (
          <InlineVideoPlayer
            uri={videoUri}
            width={cardWidth}
            height={cardHeight}
            onClose={stopVideoPlayback}
          />
        ) : (
          <AssetThumbnail
            assetId={asset.id}
            width={cardWidth}
            height={cardHeight}
            tier="hero"
            borderRadius={Radii.xl}
            isVideo={isVideo}
            fullResolution={isTop && isZooming}
            contentFit={isZooming ? 'contain' : 'cover'}
          />
        )}

        {isVideo && !isPlayingVideo && (
          <>
            <View style={styles.videoTopBanner}>
              <View style={styles.videoPill}>
                <Ionicons name="videocam" size={13} color={Colors.textPrimary} />
                <Text style={styles.videoPillText}>
                  VIDEO • {formatDuration(asset.duration)} •{' '}
                  {formatBytes(asset.estimatedBytes)}
                </Text>
              </View>
            </View>

            {isTop && (
              <View style={styles.playOverlay} pointerEvents="box-none">
                <Pressable
                  onPress={() => void handlePlayVideo()}
                  style={({ pressed }) => [
                    styles.playCenterBtn,
                    pressed && styles.playCenterBtnPressed,
                  ]}
                >
                  <Ionicons name="play" size={34} color="#FFFFFF" />
                </Pressable>
                <Text style={styles.playHintText}>Tap to stream video</Text>
              </View>
            )}
          </>
        )}

        {/* Bottom Metadata Pill */}
        <View style={styles.metaBar}>
          <View style={styles.metaLeft}>
            <Text style={styles.metaDate}>
              {formatCardDate(asset.creationTimeMs)}
            </Text>
            {isVideo && (
              <View style={styles.videoTag}>
                <Ionicons name="videocam" size={12} color={Colors.textPrimary} />
                <Text style={styles.videoTagText}>
                  {formatDuration(asset.duration)}
                </Text>
              </View>
            )}
          </View>
          <View style={styles.sizeTag}>
            <Text style={styles.sizeTagText}>
              {formatBytes(asset.estimatedBytes)}
            </Text>
          </View>
        </View>

        {/* Swipe Left Overlay: STAGE DELETE */}
        <Animated.View
          pointerEvents="none"
          style={[styles.tintOverlay, styles.deleteTint, deleteOverlayStyle]}
        >
          <View style={[styles.stampBadge, styles.deleteStamp]}>
            <Ionicons name="trash" size={26} color={Colors.delete} />
            <Text style={[styles.stampText, { color: Colors.delete }]}>
              DELETE
            </Text>
          </View>
        </Animated.View>

        {/* Swipe Right Overlay: KEEP */}
        <Animated.View
          pointerEvents="none"
          style={[styles.tintOverlay, styles.keepTint, keepOverlayStyle]}
        >
          <View style={[styles.stampBadge, styles.keepStamp]}>
            <Ionicons name="checkmark-circle" size={26} color={Colors.keep} />
            <Text style={[styles.stampText, { color: Colors.keep }]}>KEEP</Text>
          </View>
        </Animated.View>

        {/* Swipe Up Overlay: FAVORITE */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.tintOverlay,
            styles.favoriteTint,
            favoriteOverlayStyle,
          ]}
        >
          <View style={[styles.stampBadge, styles.favoriteStamp]}>
            <Ionicons name="star" size={26} color={Colors.favorite} />
            <Text style={[styles.stampText, { color: Colors.favorite }]}>
              FAVORITE
            </Text>
          </View>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    borderRadius: Radii.xl,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 20,
    elevation: 10,
  },
  metaBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: 'rgba(10, 10, 12, 0.72)',
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  metaDate: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  videoTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: Radii.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  videoTagText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  sizeTag: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: Radii.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  sizeTagText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  videoTopBanner: {
    position: 'absolute',
    top: Spacing.md,
    left: Spacing.md,
    right: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  videoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(10, 10, 12, 0.82)',
    borderRadius: Radii.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  videoPillText: {
    color: Colors.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  playOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  playCenterBtn: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: 'rgba(99, 102, 241, 0.92)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
  },
  playCenterBtnPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.95 }],
  },
  playHintText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  tintOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteTint: {
    backgroundColor: 'rgba(239, 68, 68, 0.28)',
  },
  keepTint: {
    backgroundColor: 'rgba(34, 197, 94, 0.28)',
  },
  favoriteTint: {
    backgroundColor: 'rgba(245, 158, 11, 0.28)',
  },
  stampBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: 'rgba(10, 10, 12, 0.84)',
    borderWidth: 2,
    borderRadius: Radii.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  deleteStamp: {
    borderColor: Colors.delete,
  },
  keepStamp: {
    borderColor: Colors.keep,
  },
  favoriteStamp: {
    borderColor: Colors.favorite,
  },
  stampText: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
});
