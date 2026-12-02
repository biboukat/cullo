import React, { useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Colors, Radii, Spacing } from '../constants/theme';
import { useMediaDecks } from '../hooks/useMediaDecks';
import { DeckCard } from '../components/DeckCard';
import type { MediaDeck } from '../types/media';
import { formatBytes } from '../utils/format';

export default function HomeScreen() {
  const {
    decks,
    stats,
    isIndexing,
    progress,
    error,
    permissionResponse,
    openLimitedPicker,
    refresh,
  } = useMediaDecks();

  const isLimited = permissionResponse?.accessPrivileges === 'limited';

  const { smartDecks, monthDecks } = useMemo(() => {
    const smart: MediaDeck[] = [];
    const months: MediaDeck[] = [];
    for (const deck of decks) {
      if (deck.category === 'month') {
        months.push(deck);
      } else {
        smart.push(deck);
      }
    }
    return { smartDecks: smart, monthDecks: months };
  }, [decks]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const handleOpenDeck = (deck: MediaDeck) => {
    router.push({
      pathname: '/deck/[id]',
      params: { id: deck.id },
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isIndexing}
            onRefresh={() => {
              void refresh({ force: true });
            }}
            tintColor={Colors.accent}
          />
        }
      >
        {/* Top Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerEyebrow}>ON-DEVICE CLEANER</Text>
            <Text style={styles.headerTitle}>Cullo</Text>
          </View>

          <View style={styles.headerActions}>
            {isLimited && (
              <Pressable
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  void openLimitedPicker();
                }}
                style={({ pressed }) => [
                  styles.limitedPill,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="add-circle-outline" size={15} color={Colors.favorite} />
                <Text style={styles.limitedPillText}>Limited Access</Text>
              </Pressable>
            )}

            <Pressable
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push('/trash');
              }}
              style={({ pressed }) => [
                styles.trashPill,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="trash-outline"
                size={16}
                color={stats.stagedCount > 0 ? Colors.delete : Colors.textSecondary}
              />
              <Text style={styles.trashPillText}>{stats.stagedCount}</Text>
            </Pressable>
          </View>
        </View>

        {/* Library Stats Card */}
        <View style={styles.statsCard}>
          <View style={styles.statsTopRow}>
            <View>
              <Text style={styles.statsLabel}>TOTAL LIBRARY</Text>
              <Text style={styles.statsBigNumber}>
                {formatBytes(stats.totalEstimatedBytes)}
              </Text>
            </View>
            <View style={styles.reclaimBadge}>
              <Text style={styles.reclaimLabel}>STAGED TO FREE</Text>
              <Text style={styles.reclaimValue}>
                {formatBytes(stats.stagedEstimatedBytes)}
              </Text>
            </View>
          </View>

          <View style={styles.statsDivider} />

          <View style={styles.statsBottomRow}>
            <View style={styles.statChip}>
              <Ionicons name="image-outline" size={14} color={Colors.textSecondary} />
              <Text style={styles.statChipText}>
                {stats.totalPhotos.toLocaleString()} photos
              </Text>
            </View>
            <View style={styles.statChip}>
              <Ionicons name="videocam-outline" size={14} color={Colors.textSecondary} />
              <Text style={styles.statChipText}>
                {stats.totalVideos.toLocaleString()} videos
              </Text>
            </View>
            <View style={styles.statChip}>
              <Ionicons name="checkmark-circle-outline" size={14} color={Colors.keep} />
              <Text style={styles.statChipText}>
                {stats.reviewedCount.toLocaleString()} reviewed
              </Text>
            </View>
          </View>
        </View>

        {/* Non-blocking Indexing Banner */}
        {isIndexing && (
          <View style={styles.indexingBanner}>
            <ActivityIndicator size="small" color={Colors.accent} />
            <Text style={styles.indexingText}>
              {progress.phase === 'grouping'
                ? `Grouping ${progress.loadedCount.toLocaleString()} items into smart decks...`
                : `Indexing metadata (${progress.loadedCount.toLocaleString()} items)...`}
            </Text>
          </View>
        )}

        {/* Error Banner */}
        {error && (
          <View style={styles.errorBanner}>
            <Ionicons name="warning-outline" size={18} color={Colors.delete} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {/* Smart Decks */}
        {smartDecks.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Smart Decks</Text>
            <View style={styles.featuredGrid}>
              {smartDecks.map((deck) => (
                <DeckCard
                  key={deck.id}
                  deck={deck}
                  variant="featured"
                  onPress={handleOpenDeck}
                />
              ))}
            </View>
          </View>
        )}

        {/* Monthly Decks */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>By Month</Text>
          {monthDecks.length > 0 ? (
            <View style={styles.monthList}>
              {monthDecks.map((deck) => (
                <DeckCard
                  key={deck.id}
                  deck={deck}
                  variant="row"
                  onPress={handleOpenDeck}
                />
              ))}
            </View>
          ) : (
            !isIndexing && (
              <View style={styles.emptyCard}>
                <Ionicons name="images-outline" size={28} color={Colors.textMuted} />
                <Text style={styles.emptyTitle}>No media decks yet</Text>
                <Text style={styles.emptyDesc}>
                  {isLimited
                    ? 'Tap "Limited Access" above to grant access to more photos.'
                    : 'Your indexed photos and videos will appear here.'}
                </Text>
              </View>
            )
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxl,
    gap: Spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
  },
  headerEyebrow: {
    color: Colors.accent,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  headerTitle: {
    color: Colors.textPrimary,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  limitedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.favoriteSoft,
    borderRadius: Radii.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  limitedPillText: {
    color: Colors.favorite,
    fontSize: 12,
    fontWeight: '600',
  },
  trashPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.surface,
    borderRadius: Radii.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  trashPillText: {
    color: Colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.78,
  },
  statsCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  statsTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  statsLabel: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  statsBigNumber: {
    color: Colors.textPrimary,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.8,
    marginTop: 2,
  },
  reclaimBadge: {
    alignItems: 'flex-end',
    backgroundColor: Colors.deleteSoft,
    borderRadius: Radii.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  reclaimLabel: {
    color: Colors.delete,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  reclaimValue: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 1,
  },
  statsDivider: {
    height: 1,
    backgroundColor: Colors.borderSubtle,
  },
  statsBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statChipText: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  indexingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.accentSoft,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  indexingText: {
    color: Colors.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.deleteSoft,
    borderRadius: Radii.md,
    padding: Spacing.md,
  },
  errorText: {
    color: Colors.delete,
    fontSize: 13,
    flex: 1,
  },
  section: {
    gap: Spacing.md,
  },
  sectionTitle: {
    color: Colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  featuredGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  monthList: {
    gap: Spacing.sm,
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  emptyDesc: {
    color: Colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
