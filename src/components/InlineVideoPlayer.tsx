import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radii, Spacing } from '../constants/theme';

interface InlineVideoPlayerProps {
  uri: string;
  width: number;
  height: number;
  onClose: () => void;
}

/**
 * Hardware-accelerated inline video player mounted ONLY for the active top card
 * after the user taps Play. Unmounts immediately on swipe or card change.
 */
export function InlineVideoPlayer({
  uri,
  width,
  height,
  onClose,
}: InlineVideoPlayerProps) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });

  useEffect(() => {
    return () => {
      try {
        player.pause();
        player.release();
      } catch {
        // Ignore if already released by hook cleanup
      }
    };
  }, [player]);

  return (
    <View style={[styles.container, { width, height }]}>
      <VideoView
        player={player}
        style={{ width, height }}
        nativeControls
        contentFit="contain"
        fullscreenOptions={{ enable: true }}
        surfaceType="textureView"
      />

      <Pressable
        onPress={onClose}
        style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
        hitSlop={10}
      >
        <Ionicons name="close" size={18} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#000000',
    borderRadius: Radii.xl,
    overflow: 'hidden',
  },
  closeBtn: {
    position: 'absolute',
    top: Spacing.md,
    right: Spacing.md,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(10, 10, 12, 0.78)',
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
});
