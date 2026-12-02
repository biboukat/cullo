import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Colors, Radii, Spacing } from '../constants/theme';
import {
  PAYWALL_PACKAGES,
  purchasePackage,
  restorePurchases,
  type PlanId,
} from '../services/purchases';
import { FREE_SWIPE_LIMIT } from '../storage/mmkv';

interface PaywallModalProps {
  visible: boolean;
  onClose: () => void;
  onUnlocked: () => void;
}

export function PaywallModal({
  visible,
  onClose,
  onUnlocked,
}: PaywallModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('lifetime');
  const [isBusy, setIsBusy] = useState(false);

  const selectedPkg =
    PAYWALL_PACKAGES.find((p) => p.id === selectedPlan) ?? PAYWALL_PACKAGES[0];

  const handlePurchase = async () => {
    if (isBusy) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsBusy(true);
    try {
      const result = await purchasePackage(selectedPlan);
      if (result.isPro) {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        );
        onUnlocked();
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleRestore = async () => {
    if (isBusy) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIsBusy(true);
    try {
      const result = await restorePurchases();
      if (result.restored) {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        );
        onUnlocked();
      } else {
        Alert.alert(
          'No Purchases Found',
          'We could not find an active Cullo Pro purchase for this account.',
        );
      }
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.topRow}>
            <View style={styles.limitPill}>
              <Ionicons name="flame" size={14} color={Colors.favorite} />
              <Text style={styles.limitPillText}>
                {FREE_SWIPE_LIMIT} free swipes used
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeButton,
                pressed && styles.pressed,
              ]}
              hitSlop={10}
            >
              <Ionicons name="close" size={20} color={Colors.textSecondary} />
            </Pressable>
          </View>

          {/* Hero */}
          <View style={styles.hero}>
            <Text style={styles.eyebrow}>CULLO PRO • ANTI-SUBSCRIPTION</Text>
            <Text style={styles.title}>
              Pay once. Clean your gallery forever.
            </Text>
            <Text style={styles.subtitle}>
              No bloated monthly fees, no ads, and zero cloud tracking. Unlock
              unlimited swipes across your entire library.
            </Text>
          </View>

          {/* Value Props */}
          <View style={styles.perksCard}>
            <View style={styles.perkRow}>
              <Ionicons name="infinite" size={18} color={Colors.keep} />
              <Text style={styles.perkText}>
                Unlimited swipes across all decks
              </Text>
            </View>
            <View style={styles.perkRow}>
              <Ionicons name="shield-checkmark" size={18} color={Colors.keep} />
              <Text style={styles.perkText}>
                100% on-device privacy — forever
              </Text>
            </View>
            <View style={styles.perkRow}>
              <Ionicons name="sparkles" size={18} color={Colors.keep} />
              <Text style={styles.perkText}>
                Includes upcoming on-device burst &amp; blur detection
              </Text>
            </View>
          </View>

          {/* Plan Selector */}
          <View style={styles.plans}>
            {PAYWALL_PACKAGES.map((pkg) => {
              const isSelected = pkg.id === selectedPlan;
              return (
                <Pressable
                  key={pkg.id}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setSelectedPlan(pkg.id);
                  }}
                  style={({ pressed }) => [
                    styles.planCard,
                    isSelected && styles.planCardSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.planTop}>
                    <View style={styles.planTitleRow}>
                      <View
                        style={[
                          styles.radio,
                          isSelected && styles.radioSelected,
                        ]}
                      >
                        {isSelected && <View style={styles.radioDot} />}
                      </View>
                      <Text style={styles.planTitle}>{pkg.title}</Text>
                    </View>
                    <Text style={styles.planPrice}>{pkg.priceString}</Text>
                  </View>

                  {pkg.badge && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{pkg.badge}</Text>
                    </View>
                  )}

                  <Text style={styles.planSubtitle}>{pkg.subtitle}</Text>
                </Pressable>
              );
            })}
          </View>

          {/* CTA & Restore */}
          <View style={styles.footer}>
            <Pressable
              onPress={handlePurchase}
              disabled={isBusy}
              style={({ pressed }) => [
                styles.ctaButton,
                (pressed || isBusy) && styles.pressed,
              ]}
            >
              {isBusy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.ctaText}>
                  {selectedPkg.id === 'lifetime'
                    ? `Unlock Lifetime — ${selectedPkg.priceString}`
                    : `Continue with Annual — ${selectedPkg.priceString}`}
                </Text>
              )}
            </Pressable>

            <View style={styles.secondaryLinks}>
              <Pressable onPress={handleRestore} disabled={isBusy}>
                <Text style={styles.linkText}>Restore Purchases</Text>
              </Pressable>
              <Text style={styles.linkDot}>•</Text>
              <Pressable onPress={onClose} disabled={isBusy}>
                <Text style={styles.linkText}>Not Now</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  limitPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.favoriteSoft,
    borderRadius: Radii.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  limitPillText: {
    color: Colors.favorite,
    fontSize: 12,
    fontWeight: '700',
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    gap: Spacing.sm,
  },
  eyebrow: {
    color: Colors.accent,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  title: {
    color: Colors.textPrimary,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.7,
    lineHeight: 34,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: 15,
    lineHeight: 22,
  },
  perksCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  perkText: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
  },
  plans: {
    gap: Spacing.md,
  },
  planCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: Spacing.lg,
    gap: Spacing.xs,
  },
  planCardSelected: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentSoft,
  },
  planTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  planTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    borderColor: Colors.accent,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.accent,
  },
  planTitle: {
    color: Colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  planPrice: {
    color: Colors.textPrimary,
    fontSize: 17,
    fontWeight: '800',
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.accent,
    borderRadius: Radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 28,
    marginTop: 2,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  planSubtitle: {
    color: Colors.textSecondary,
    fontSize: 13,
    marginLeft: 28,
    marginTop: 2,
  },
  footer: {
    gap: Spacing.md,
  },
  ctaButton: {
    backgroundColor: Colors.accent,
    borderRadius: Radii.lg,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  linkText: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  linkDot: {
    color: Colors.textMuted,
    fontSize: 13,
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.985 }],
  },
});
