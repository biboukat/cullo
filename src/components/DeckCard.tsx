import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Colors, Radii, Spacing } from '../constants/theme';
import type { DeckCategory, MediaDeck } from '../types/media';
import { formatBytes } from '../utils/format';
import { AssetThumbnail } from './AssetThumbnail';

interface DeckCardProps {
  deck: MediaDeck;
  onPress: (deck: MediaDeck) => void;
  variant?: 'featured' | 'row';
}

const CATEGORY_META: Record<
  DeckCategory,
  {
    icon: keyof typeof Ionicons.glyphMap;
    tint: string;
    tintBg: string;
  }
> = {
  bursts: {
    icon: 'copy-outline',
    tint: Colors.accent,
    tintBg: Colors.accentSoft,
  },
  'on-this-day': {
    icon: 'sparkles',
    tint: Colors.favorite,
    tintBg: Colors.favoriteSoft,
  },
  screenshots: {
    icon: 'phone-portrait-outline',
    tint: Colors.info,
    tintBg: Colors.infoSoft,
  },
  'large-videos': {
    icon: 'videocam-outline',
    tint: Colors.delete,
    tintBg: Colors.deleteSoft,
  },
  month: {
    icon: 'calendar-outline',
    tint: Colors.accent,
    tintBg: Colors.accentSoft,
  },
};

export function DeckCard({ deck, onPress, variant = 'row' }: DeckCardProps) {
  const meta = CATEGORY_META[deck.category];
  const isVideoDeck = deck.category === 'large-videos';

  const handlePress = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress(deck);
  };

  if (variant === 'featured') {
    return (
      <Pressable
        onPress={handlePress}
        style={({ pressed }) => [
          styles.featuredCard,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.featuredTop}>
          <AssetThumbnail
            assetId={deck.coverAssetId}
            width={64}
            height={64}
            borderRadius={Radii.md}
            isVideo={isVideoDeck}
          />
          <View style={[styles.iconBadge, { backgroundColor: meta.tintBg }]}>
            <Ionicons name={meta.icon} size={16} color={meta.tint} />
          </View>
        </View>

        <View style={styles.featuredBody}>
          <Text style={styles.featuredTitle} numberOfLines={1}>
            {deck.title}
          </Text>
          <Text style={styles.featuredSubtitle} numberOfLines={1}>
            {deck.category === 'bursts'
              ? `${deck.itemCount} ${deck.itemCount === 1 ? 'burst' : 'bursts'} • Save ${formatBytes(deck.estimatedBytes)}`
              : `${deck.itemCount.toLocaleString()} items • ${formatBytes(deck.estimatedBytes)}`}
          </Text>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [styles.rowCard, pressed && styles.pressed]}
    >
      <AssetThumbnail
        assetId={deck.coverAssetId}
        width={56}
        height={56}
        borderRadius={Radii.md}
        isVideo={isVideoDeck}
      />

      <View style={styles.rowContent}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {deck.title}
        </Text>
        <Text style={styles.rowSubtitle} numberOfLines={1}>
          {deck.itemCount.toLocaleString()} {deck.itemCount === 1 ? 'item' : 'items'}
        </Text>
      </View>

      <View style={styles.rowRight}>
        <View style={styles.sizePill}>
          <Text style={styles.sizePillText}>{formatBytes(deck.estimatedBytes)}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.985 }],
  },
  featuredCard: {
    flex: 1,
    minWidth: 158,
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  featuredTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: Radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredBody: {
    gap: 3,
  },
  featuredTitle: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  featuredSubtitle: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  rowContent: {
    flex: 1,
    gap: 3,
  },
  rowTitle: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  rowSubtitle: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sizePill: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radii.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  sizePillText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
});
