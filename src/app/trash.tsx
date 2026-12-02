import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Asset, MediaType } from 'expo-media-library';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Colors, Radii, Spacing } from '../constants/theme';
import {
  addReclaimedBytes,
  addReviewedIds,
  clearStagedDeletions,
  getCachedIndexedAssets,
  getStagedDeleteMap,
  unstageAssetForDeletion,
} from '../storage/mmkv';
import { AssetThumbnail } from '../components/AssetThumbnail';
import { formatBytes } from '../utils/format';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GRID_GAP = 6;
const GRID_PADDING = Spacing.lg;
const NUM_COLUMNS = 3;
const TILE_SIZE = Math.floor(
  (SCREEN_WIDTH - GRID_PADDING * 2 - GRID_GAP * (NUM_COLUMNS - 1)) /
    NUM_COLUMNS,
);

interface StagedItem {
  id: string;
  estimatedBytes: number;
}

function loadStagedItems(): StagedItem[] {
  const map = getStagedDeleteMap();
  return Object.entries(map).map(([id, estimatedBytes]) => ({
    id,
    estimatedBytes,
  }));
}

export default function TrashReviewScreen() {
  const [stagedItems, setStagedItems] = useState<StagedItem[]>(() =>
    loadStagedItems(),
  );
  const videoIdSet = useMemo(() => {
    const cached = getCachedIndexedAssets();
    const set = new Set<string>();
    for (const item of cached) {
      if (item.mediaType === MediaType.VIDEO) {
        set.add(item.id);
      }
    }
    return set;
  }, []);
  const [isDeleting, setIsDeleting] = useState(false);
  const [reclaimedSummary, setReclaimedSummary] = useState<{
    count: number;
    bytes: number;
  } | null>(null);

  const totalBytes = useMemo(
    () => stagedItems.reduce((sum, item) => sum + item.estimatedBytes, 0),
    [stagedItems],
  );

  const handleRestoreItem = useCallback((assetId: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    unstageAssetForDeletion(assetId);
    setStagedItems((prev) => prev.filter((item) => item.id !== assetId));
  }, []);

  const handleRestoreAll = useCallback(() => {
    if (stagedItems.length === 0) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    clearStagedDeletions();
    setStagedItems([]);
  }, [stagedItems.length]);

  const handleBatchDelete = useCallback(async () => {
    if (stagedItems.length === 0 || isDeleting) return;
    setIsDeleting(true);

    const targetIds = stagedItems.map((item) => item.id);
    const targetBytes = totalBytes;

    try {
      const assets = targetIds.map((id) => new Asset(id));
      await Asset.delete(assets);

      // User confirmed deletion in the OS system dialog
      clearStagedDeletions(targetIds);
      addReviewedIds(targetIds);
      addReclaimedBytes(targetBytes);
      setStagedItems([]);

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setReclaimedSummary({ count: targetIds.length, bytes: targetBytes });
    } catch {
      // User cancelled the OS confirmation dialog — keep stagedDeleteMap intact
    } finally {
      setIsDeleting(false);
    }
  }, [stagedItems, totalBytes, isDeleting]);

  const handleDoneSummary = () => {
    setReclaimedSummary(null);
    router.replace('/home');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Ionicons name="chevron-back" size={22} color={Colors.textPrimary} />
        </Pressable>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Trash Review</Text>
          <Text style={styles.headerSubtitle}>
            {stagedItems.length}{' '}
            {stagedItems.length === 1 ? 'item' : 'items'} •{' '}
            {formatBytes(totalBytes)}
          </Text>
        </View>

        {stagedItems.length > 0 ? (
          <Pressable
            onPress={handleRestoreAll}
            style={({ pressed }) => [
              styles.restoreAllBtn,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.restoreAllText}>Restore All</Text>
          </Pressable>
        ) : (
          <View style={styles.headerSpacer} />
        )}
      </View>

      {stagedItems.length > 0 && (
        <View style={styles.hintBar}>
          <Ionicons
            name="information-circle-outline"
            size={15}
            color={Colors.textSecondary}
          />
          <Text style={styles.hintText}>
            Tap any thumbnail to restore it before deleting.
          </Text>
        </View>
      )}

      {/* 3-Column Grid */}
      {stagedItems.length > 0 ? (
        <FlatList
          data={stagedItems}
          keyExtractor={(item) => item.id}
          numColumns={NUM_COLUMNS}
          contentContainerStyle={styles.gridContent}
          columnWrapperStyle={styles.gridRow}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => handleRestoreItem(item.id)}
              style={({ pressed }) => [
                styles.tile,
                pressed && styles.tilePressed,
              ]}
            >
              <AssetThumbnail
                assetId={item.id}
                width={TILE_SIZE}
                height={TILE_SIZE}
                tier="grid"
                isVideo={videoIdSet.has(item.id)}
                borderRadius={Radii.sm}
              />
              <View style={styles.sizeBadge}>
                <Text style={styles.sizeBadgeText}>
                  {formatBytes(item.estimatedBytes)}
                </Text>
              </View>
              <View style={styles.restoreChip}>
                <Ionicons name="refresh" size={11} color={Colors.textPrimary} />
              </View>
            </Pressable>
          )}
        />
      ) : (
        <View style={styles.emptyState}>
          <View style={styles.emptyIconRing}>
            <Ionicons name="trash-outline" size={32} color={Colors.textMuted} />
          </View>
          <Text style={styles.emptyTitle}>Trash is empty</Text>
          <Text style={styles.emptyDesc}>
            Swipe left on photos or videos in any deck to stage them safely for
            review here.
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.backHomeBtn,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backHomeBtnText}>Go Back</Text>
          </Pressable>
        </View>
      )}

      {/* Bottom Batch Delete CTA */}
      {stagedItems.length > 0 && (
        <View style={styles.footer}>
          <Pressable
            onPress={handleBatchDelete}
            disabled={isDeleting}
            style={({ pressed }) => [
              styles.deleteCta,
              (pressed || isDeleting) && styles.pressed,
            ]}
          >
            {isDeleting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="trash" size={18} color="#FFFFFF" />
                <Text style={styles.deleteCtaText}>
                  Free Up {formatBytes(totalBytes)} ({stagedItems.length}{' '}
                  {stagedItems.length === 1 ? 'item' : 'items'})
                </Text>
              </>
            )}
          </Pressable>
        </View>
      )}

      {/* Celebratory Summary Modal */}
      <Modal
        visible={Boolean(reclaimedSummary)}
        transparent
        animationType="fade"
        onRequestClose={handleDoneSummary}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.summaryCard}>
            <View style={styles.summaryIconRing}>
              <Ionicons name="sparkles" size={34} color={Colors.keep} />
            </View>
            <Text style={styles.summaryEyebrow}>STORAGE RECLAIMED</Text>
            <Text style={styles.summaryTitle}>
              You reclaimed{' '}
              {reclaimedSummary ? formatBytes(reclaimedSummary.bytes) : '0 MB'}!
            </Text>
            <Text style={styles.summarySubtitle}>
              {reclaimedSummary?.count ?? 0}{' '}
              {reclaimedSummary?.count === 1 ? 'item' : 'items'} moved to your
              device&apos;s Recently Deleted album.
            </Text>
            <Pressable
              onPress={handleDoneSummary}
              style={({ pressed }) => [
                styles.summaryCta,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.summaryCtaText}>Back to Home</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: Radii.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    color: Colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  headerSubtitle: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  restoreAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radii.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  restoreAllText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  headerSpacer: {
    width: 40,
  },
  hintBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.lg,
  },
  hintText: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  gridContent: {
    paddingHorizontal: GRID_PADDING,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xl,
    gap: GRID_GAP,
  },
  gridRow: {
    gap: GRID_GAP,
  },
  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: Radii.sm,
    overflow: 'hidden',
    position: 'relative',
  },
  tilePressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
  },
  sizeBadge: {
    position: 'absolute',
    bottom: 5,
    left: 5,
    backgroundColor: 'rgba(10, 10, 12, 0.78)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  sizeBadgeText: {
    color: Colors.textPrimary,
    fontSize: 10,
    fontWeight: '700',
  },
  restoreChip: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(10, 10, 12, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xxl,
    gap: Spacing.md,
  },
  emptyIconRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
  },
  emptyDesc: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  backHomeBtn: {
    marginTop: Spacing.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.lg,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 12,
  },
  backHomeBtnText: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  footer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
    backgroundColor: Colors.background,
  },
  deleteCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.delete,
    borderRadius: Radii.lg,
    paddingVertical: 16,
  },
  deleteCtaText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.985 }],
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  summaryCard: {
    width: '100%',
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  summaryIconRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.keepSoft,
    borderWidth: 1,
    borderColor: Colors.keep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryEyebrow: {
    color: Colors.keep,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  summaryTitle: {
    color: Colors.textPrimary,
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  summarySubtitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  summaryCta: {
    width: '100%',
    backgroundColor: Colors.accent,
    borderRadius: Radii.lg,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  summaryCtaText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
