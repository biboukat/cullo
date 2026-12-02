import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Colors, Radii, Spacing } from '../constants/theme';
import {
  addReviewedIds,
  hasReachedFreeSwipeLimit,
  incrementFreeSwipesUsed,
  stageAssetForDeletion,
} from '../storage/mmkv';
import type { BurstGroup, IndexedAsset } from '../types/media';
import { formatBytes } from '../utils/format';
import { AssetThumbnail } from './AssetThumbnail';

interface BurstComparisonViewProps {
  burstGroups: BurstGroup[];
  assetsById: Record<string, IndexedAsset>;
  onStageChanged: () => void;
  onPaywallRequired: () => void;
}

export function BurstComparisonView({
  burstGroups,
  assetsById,
  onStageChanged,
  onPaywallRequired,
}: BurstComparisonViewProps) {
  const [groupIndex, setGroupIndex] = useState(0);
  const [previewSize, setPreviewSize] = useState({ width: 0, height: 0 });
  const currentGroup = burstGroups[groupIndex] ?? null;
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(
    currentGroup?.bestAssetId ?? null,
  );
  const [selectedBestIds, setSelectedBestIds] = useState<Set<string>>(() =>
    currentGroup ? new Set([currentGroup.bestAssetId]) : new Set(),
  );

  useEffect(() => {
    if (currentGroup) {
      setSelectedAssetId(currentGroup.bestAssetId);
      setSelectedBestIds(new Set([currentGroup.bestAssetId]));
    } else {
      setSelectedAssetId(null);
      setSelectedBestIds(new Set());
    }
  }, [currentGroup?.id, currentGroup?.bestAssetId]);

  const handlePreviewLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setPreviewSize((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    }
  };

  const toggleBestSelection = (assetId: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedBestIds((prev) => {
      const next = new Set(prev);
      if (next.has(assetId)) {
        // Ensure at least one photo stays selected to keep
        if (next.size > 1) {
          next.delete(assetId);
        }
      } else {
        next.add(assetId);
      }
      return next;
    });
  };

  const { restCount, reclaimableBytes } = useMemo(() => {
    if (!currentGroup) return { restCount: 0, reclaimableBytes: 0 };
    let rest = 0;
    let bytes = 0;
    for (const id of currentGroup.assetIds) {
      if (!selectedBestIds.has(id)) {
        rest += 1;
        bytes += assetsById[id]?.estimatedBytes ?? 0;
      }
    }
    return { restCount: rest, reclaimableBytes: bytes };
  }, [currentGroup, selectedBestIds, assetsById]);

  if (!currentGroup) {
    return (
      <View style={styles.doneContainer}>
        <View style={styles.doneIconRing}>
          <Ionicons name="checkmark-done" size={34} color={Colors.keep} />
        </View>
        <Text style={styles.doneTitle}>All Bursts Reviewed!</Text>
        <Text style={styles.doneSubtitle}>
          No more duplicate burst clusters remaining. Check Trash Review to free
          up your staged storage.
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.doneCta, pressed && styles.pressed]}
        >
          <Text style={styles.doneCtaText}>Back to Decks</Text>
        </Pressable>
      </View>
    );
  }

  const activeId = selectedAssetId ?? currentGroup.bestAssetId;
  const activeScore = currentGroup.scoresById[activeId];
  const activeAsset = assetsById[activeId];
  const isActiveSelectedAsBest = selectedBestIds.has(activeId);

  const handleKeepSelectedAndTrashRest = () => {
    if (hasReachedFreeSwipeLimit()) {
      onPaywallRequired();
      return;
    }

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addReviewedIds(Array.from(selectedBestIds));

    for (const id of currentGroup.assetIds) {
      if (!selectedBestIds.has(id)) {
        const bytes = assetsById[id]?.estimatedBytes ?? 0;
        stageAssetForDeletion(id, bytes);
      }
    }

    incrementFreeSwipesUsed();
    onStageChanged();

    if (hasReachedFreeSwipeLimit()) {
      onPaywallRequired();
    }

    setGroupIndex((prev) => prev + 1);
  };

  const handleSkipBurst = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setGroupIndex((prev) => prev + 1);
  };

  return (
    <View style={styles.container}>
      {/* Burst Group Header */}
      <View style={styles.groupHeader}>
        <Text style={styles.groupCounter}>
          Burst {groupIndex + 1} of {burstGroups.length}
        </Text>
        <Text style={styles.groupSavings}>
          {restCount > 0
            ? `Save ${formatBytes(reclaimableBytes)}`
            : 'Keeping all'}
        </Text>
      </View>

      {/* Main Preview Card */}
      <View style={styles.previewWrapper} onLayout={handlePreviewLayout}>
        {previewSize.width > 0 && previewSize.height > 0 && (
          <View style={styles.previewCard}>
            <AssetThumbnail
              assetId={activeId}
              width={previewSize.width}
              height={previewSize.height}
              tier="hero"
              borderRadius={Radii.xl}
              contentFit="cover"
            />

            <View style={styles.topBadges}>
              {activeScore?.isBestShot ? (
                <View style={styles.bestShotPill}>
                  <Ionicons name="ribbon" size={14} color="#0A0A0C" />
                  <Text style={styles.bestShotText}>AI BEST SHOT</Text>
                </View>
              ) : (
                <View />
              )}

              <Pressable
                onPress={() => toggleBestSelection(activeId)}
                style={({ pressed }) => [
                  styles.selectBestBtn,
                  isActiveSelectedAsBest && styles.selectBestBtnActive,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={
                    isActiveSelectedAsBest
                      ? 'checkmark-circle'
                      : 'add-circle-outline'
                  }
                  size={15}
                  color={isActiveSelectedAsBest ? '#0A0A0C' : Colors.textPrimary}
                />
                <Text
                  style={[
                    styles.selectBestBtnText,
                    isActiveSelectedAsBest && styles.selectBestBtnTextActive,
                  ]}
                >
                  {isActiveSelectedAsBest ? 'Keeping' : 'Set as Best'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.scoreOverlay}>
              <Text style={styles.scoreText}>
                Sharpness {Math.round(activeScore?.sharpnessScore ?? 0)}
                {activeScore && activeScore.faceCount > 0
                  ? ` • ${activeScore.faceCount} ${activeScore.faceCount === 1 ? 'face' : 'faces'}`
                  : ''}
              </Text>
              {activeAsset && (
                <Text style={styles.scoreText}>
                  {formatBytes(activeAsset.estimatedBytes)}
                </Text>
              )}
            </View>
          </View>
        )}
      </View>

      {/* Bottom Thumbnail Strip */}
      <View style={styles.stripSection}>
        <FlatList
          horizontal
          data={currentGroup.assetIds}
          keyExtractor={(item) => item}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.stripContent}
          renderItem={({ item }) => {
            const isPreviewing = item === activeId;
            const isAiBest = item === currentGroup.bestAssetId;
            const isKept = selectedBestIds.has(item);
            return (
              <Pressable
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedAssetId(item);
                }}
                style={[
                  styles.stripItem,
                  isPreviewing && styles.stripItemSelected,
                ]}
              >
                <AssetThumbnail
                  assetId={item}
                  width={62}
                  height={62}
                  tier="grid"
                  borderRadius={Radii.sm}
                />
                {isAiBest && (
                  <View style={styles.crownBadge}>
                    <Ionicons name="ribbon" size={11} color="#0A0A0C" />
                  </View>
                )}
                {isKept && (
                  <Pressable
                    onPress={() => toggleBestSelection(item)}
                    style={styles.keptCheckBadge}
                    hitSlop={6}
                  >
                    <Ionicons name="checkmark" size={11} color="#0A0A0C" />
                  </Pressable>
                )}
              </Pressable>
            );
          }}
        />
      </View>

      {/* Actions */}
      <View style={styles.actions}>
        <Pressable
          onPress={handleSkipBurst}
          style={({ pressed }) => [styles.skipBtn, pressed && styles.pressed]}
        >
          <Text style={styles.skipBtnText}>Skip</Text>
        </Pressable>

        <Pressable
          onPress={handleKeepSelectedAndTrashRest}
          style={({ pressed }) => [
            styles.keepBestBtn,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="sparkles" size={18} color="#FFFFFF" />
          <Text style={styles.keepBestBtnText}>
            {restCount > 0
              ? `Keep Selected (${selectedBestIds.size}) & Trash Rest (${restCount})`
              : `Keep All (${selectedBestIds.size} items)`}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: Spacing.md,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupCounter: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  groupSavings: {
    color: Colors.keep,
    fontSize: 13,
    fontWeight: '700',
  },
  previewWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewCard: {
    borderRadius: Radii.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    position: 'relative',
  },
  topBadges: {
    position: 'absolute',
    top: Spacing.md,
    left: Spacing.md,
    right: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bestShotPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.favorite,
    borderRadius: Radii.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  bestShotText: {
    color: '#0A0A0C',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  selectBestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(10, 10, 12, 0.78)',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.full,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  selectBestBtnActive: {
    backgroundColor: Colors.keep,
    borderColor: Colors.keep,
  },
  selectBestBtnText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  selectBestBtnTextActive: {
    color: '#0A0A0C',
  },
  scoreOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: 'rgba(10, 10, 12, 0.72)',
  },
  scoreText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  stripSection: {
    height: 74,
  },
  stripContent: {
    gap: Spacing.sm,
    alignItems: 'center',
  },
  stripItem: {
    padding: 2,
    borderRadius: Radii.md,
    borderWidth: 2,
    borderColor: 'transparent',
    position: 'relative',
  },
  stripItemSelected: {
    borderColor: Colors.accent,
  },
  crownBadge: {
    position: 'absolute',
    top: -3,
    left: -3,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.favorite,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.background,
  },
  keptCheckBadge: {
    position: 'absolute',
    bottom: -3,
    right: -3,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.keep,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.background,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  skipBtn: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtnText: {
    color: Colors.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
  keepBestBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.accent,
    borderRadius: Radii.lg,
    paddingVertical: 15,
  },
  keepBestBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.985 }],
  },
  doneContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
  },
  doneIconRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneTitle: {
    color: Colors.textPrimary,
    fontSize: 22,
    fontWeight: '800',
  },
  doneSubtitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  doneCta: {
    backgroundColor: Colors.accent,
    borderRadius: Radii.lg,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 14,
    marginTop: Spacing.sm,
  },
  doneCtaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
