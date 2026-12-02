import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Colors, Radii, Spacing } from '../../constants/theme';
import { useMediaDecks } from '../../hooks/useMediaDecks';
import { useSwipeQueue } from '../../hooks/useSwipeQueue';
import { CardDeck } from '../../components/CardDeck';
import { BurstComparisonView } from '../../components/BurstComparisonView';
import { PaywallModal } from '../../components/PaywallModal';
import { hasReachedFreeSwipeLimit } from '../../storage/mmkv';
import type { SwipeActionType } from '../../types/media';
import { formatBytes } from '../../utils/format';

export default function DeckSwipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { decks, burstGroups, assetsById, isIndexing } = useMediaDecks();
  const isBurstDeck = id === 'smart-bursts';

  const deck = useMemo(
    () => decks.find((d) => d.id === id) ?? null,
    [decks, id],
  );

  const initialAssetIds = useMemo(() => deck?.assetIds ?? [], [deck]);

  const {
    visibleAssets,
    totalCount,
    completedCount,
    stagedCount,
    stagedBytes,
    canUndo,
    isFinished,
    commitSwipe,
    undoLastSwipe,
    refreshStagedTotals,
  } = useSwipeQueue({
    initialAssetIds,
    assetsById,
  });

  const [programmaticSwipe, setProgrammaticSwipe] = useState<{
    assetId: string;
    action: SwipeActionType;
  } | null>(null);
  const [undoEntranceAction, setUndoEntranceAction] =
    useState<SwipeActionType | null>(null);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [limitReached, setLimitReached] = useState(() =>
    hasReachedFreeSwipeLimit(),
  );

  useFocusEffect(
    useCallback(() => {
      refreshStagedTotals();
      setLimitReached(hasReachedFreeSwipeLimit());
    }, [refreshStagedTotals]),
  );

  const topAsset = visibleAssets[0] ?? null;

  const handleCommitSwipe = useCallback(
    (assetId: string, action: SwipeActionType) => {
      setProgrammaticSwipe(null);
      setUndoEntranceAction(null);
      commitSwipe(assetId, action);
      if (hasReachedFreeSwipeLimit()) {
        setLimitReached(true);
        setPaywallVisible(true);
      }
    },
    [commitSwipe],
  );

  const handleButtonSwipe = (action: SwipeActionType) => {
    if (!topAsset || programmaticSwipe) return;
    if (limitReached || hasReachedFreeSwipeLimit()) {
      setLimitReached(true);
      setPaywallVisible(true);
      return;
    }
    setUndoEntranceAction(null);
    setProgrammaticSwipe({ assetId: topAsset.id, action });
  };

  const handleUndo = () => {
    if (!canUndo || programmaticSwipe) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const undone = undoLastSwipe();
    if (undone) {
      setUndoEntranceAction(undone.action);
    }
  };

  const handleOpenTrash = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push('/trash');
  };

  const progressRatio =
    totalCount > 0 ? Math.min(1, completedCount / totalCount) : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Top HUD */}
      <View style={styles.hud}>
        <View style={styles.hudTopRow}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.pressed,
            ]}
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={22} color={Colors.textPrimary} />
          </Pressable>

          <View style={styles.hudCenter}>
            <Text style={styles.deckTitle} numberOfLines={1}>
              {deck?.title ?? 'Deck'}
            </Text>
            <Text style={styles.deckCounter}>
              {completedCount.toLocaleString()} / {totalCount.toLocaleString()} •{' '}
              <Text style={styles.stagedHighlight}>
                {formatBytes(stagedBytes)} staged
              </Text>
            </Text>
          </View>

          <Pressable
            onPress={handleOpenTrash}
            style={({ pressed }) => [
              styles.trashButton,
              pressed && styles.pressed,
            ]}
            hitSlop={8}
          >
            <Ionicons
              name="trash-outline"
              size={18}
              color={stagedCount > 0 ? Colors.delete : Colors.textSecondary}
            />
            {stagedCount > 0 && (
              <View style={styles.trashBadge}>
                <Text style={styles.trashBadgeText}>
                  {stagedCount > 99 ? '99+' : stagedCount}
                </Text>
              </View>
            )}
          </Pressable>
        </View>

        {/* Deck Progress Bar */}
        {!isBurstDeck && (
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.round(progressRatio * 100)}%` },
              ]}
            />
          </View>
        )}
      </View>

      {/* Card Stack or Burst Comparison Area */}
      <View style={styles.deckArea}>
        {isIndexing && !deck ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={Colors.accent} />
            <Text style={styles.stateSubtitle}>Loading deck...</Text>
          </View>
        ) : isBurstDeck ? (
          <BurstComparisonView
            burstGroups={burstGroups}
            assetsById={assetsById}
            onStageChanged={refreshStagedTotals}
            onPaywallRequired={() => {
              setLimitReached(true);
              setPaywallVisible(true);
            }}
          />
        ) : visibleAssets.length > 0 ? (
          <CardDeck
            visibleAssets={visibleAssets}
            undoEntranceAction={undoEntranceAction}
            programmaticSwipe={programmaticSwipe}
            swipesEnabled={!limitReached}
            onSwipeBlocked={() => setPaywallVisible(true)}
            onCommitSwipe={handleCommitSwipe}
          />
        ) : (
          <View style={styles.centerState}>
            <View style={styles.doneIconRing}>
              <Ionicons
                name={isFinished ? 'checkmark-done' : 'layers-outline'}
                size={34}
                color={isFinished ? Colors.keep : Colors.textMuted}
              />
            </View>
            <Text style={styles.stateTitle}>
              {isFinished ? 'Deck Complete!' : 'Nothing left to review'}
            </Text>
            <Text style={styles.stateSubtitle}>
              {stagedCount > 0
                ? `${stagedCount} items (${formatBytes(stagedBytes)}) staged for review.`
                : 'All items in this deck have been reviewed.'}
            </Text>
            <View style={styles.doneActions}>
              {canUndo && (
                <Pressable
                  onPress={handleUndo}
                  style={({ pressed }) => [
                    styles.secondaryCta,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.secondaryCtaText}>Undo Last</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => router.back()}
                style={({ pressed }) => [
                  styles.primaryCta,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.primaryCtaText}>Back to Decks</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>

      {/* Bottom Controls */}
      {!isBurstDeck && (
        <View style={styles.controls}>
          <Pressable
            onPress={() => handleButtonSwipe('STAGE_DELETE')}
            disabled={!topAsset || Boolean(programmaticSwipe)}
            style={({ pressed }) => [
              styles.actionButton,
              styles.deleteBtn,
              (!topAsset || Boolean(programmaticSwipe)) && styles.disabledBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="trash-outline" size={24} color={Colors.delete} />
          </Pressable>

          <Pressable
            onPress={handleUndo}
            disabled={!canUndo || Boolean(programmaticSwipe)}
            style={({ pressed }) => [
              styles.smallActionButton,
              (!canUndo || Boolean(programmaticSwipe)) && styles.disabledBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="arrow-undo" size={20} color={Colors.textPrimary} />
          </Pressable>

          <Pressable
            onPress={() => handleButtonSwipe('FAVORITE')}
            disabled={!topAsset || Boolean(programmaticSwipe)}
            style={({ pressed }) => [
              styles.smallActionButton,
              styles.favoriteBtn,
              (!topAsset || Boolean(programmaticSwipe)) && styles.disabledBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="star" size={20} color={Colors.favorite} />
          </Pressable>

          <Pressable
            onPress={() => handleButtonSwipe('KEEP')}
            disabled={!topAsset || Boolean(programmaticSwipe)}
            style={({ pressed }) => [
              styles.actionButton,
              styles.keepBtn,
              (!topAsset || Boolean(programmaticSwipe)) && styles.disabledBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="checkmark" size={26} color={Colors.keep} />
          </Pressable>
        </View>
      )}

      <PaywallModal
        visible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
        onUnlocked={() => {
          setLimitReached(false);
          setPaywallVisible(false);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  hud: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.md,
    gap: Spacing.sm,
  },
  hudTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: Radii.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hudCenter: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  deckTitle: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  deckCounter: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  stagedHighlight: {
    color: Colors.delete,
    fontWeight: '600',
  },
  trashButton: {
    width: 40,
    height: 40,
    borderRadius: Radii.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trashBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.delete,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  trashBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.surfaceElevated,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.accent,
    borderRadius: 2,
  },
  deckArea: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  centerState: {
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
  stateTitle: {
    color: Colors.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  stateSubtitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  doneActions: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
  primaryCta: {
    backgroundColor: Colors.accent,
    borderRadius: Radii.lg,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 14,
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryCta: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
  },
  secondaryCtaText: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  actionButton: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  smallActionButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    backgroundColor: Colors.deleteSoft,
    borderColor: Colors.delete,
  },
  favoriteBtn: {
    backgroundColor: Colors.favoriteSoft,
    borderColor: 'rgba(245, 158, 11, 0.5)',
  },
  keepBtn: {
    backgroundColor: Colors.keepSoft,
    borderColor: Colors.keep,
  },
  disabledBtn: {
    opacity: 0.35,
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.95 }],
  },
});
