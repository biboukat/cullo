import React, { useState } from 'react';
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  PermissionStatus,
  presentPermissionsPicker,
  usePermissions,
} from 'expo-media-library';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Colors, Radii, Spacing } from '../constants/theme';
import { setOnboardingComplete } from '../storage/mmkv';

export default function OnboardingScreen() {
  const [permissionResponse, requestPermission] = usePermissions({
    writeOnly: false,
    granularPermissions: ['photo', 'video'],
  });
  const [isRequesting, setIsRequesting] = useState(false);

  const isGranted = permissionResponse?.status === PermissionStatus.GRANTED;
  const isLimited = permissionResponse?.accessPrivileges === 'limited';
  const isDenied =
    permissionResponse?.status === PermissionStatus.DENIED &&
    permissionResponse?.canAskAgain === false;

  const handleRequestAccess = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsRequesting(true);
    try {
      const result = await requestPermission();
      if (result.status === PermissionStatus.GRANTED) {
        if (result.accessPrivileges !== 'limited') {
          setOnboardingComplete(true);
          router.replace('/home');
        }
      }
    } finally {
      setIsRequesting(false);
    }
  };

  const handleSelectMorePhotos = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await presentPermissionsPicker(['photo', 'video']);
  };

  const handleContinueLimited = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setOnboardingComplete(true);
    router.replace('/home');
  };

  const handleOpenSettings = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await Linking.openSettings();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.hero}>
          <View style={styles.logoRing}>
            <Ionicons name="layers" size={34} color={Colors.accent} />
          </View>
          <Text style={styles.brand}>Cullo</Text>
          <Text style={styles.headline}>
            Clean your camera roll at 60 FPS.
          </Text>
          <Text style={styles.subheadline}>
            Swipe through months, screenshots, and giant videos to reclaim
            gigabytes of storage—without ever leaving your device.
          </Text>
        </View>

        <View style={styles.pillars}>
          <View style={styles.pillarRow}>
            <View style={[styles.pillarIcon, { backgroundColor: Colors.keepSoft }]}>
              <Ionicons name="shield-checkmark" size={18} color={Colors.keep} />
            </View>
            <View style={styles.pillarText}>
              <Text style={styles.pillarTitle}>100% On-Device & Private</Text>
              <Text style={styles.pillarDesc}>
                Zero cloud uploads, zero accounts, zero tracking.
              </Text>
            </View>
          </View>

          <View style={styles.pillarRow}>
            <View style={[styles.pillarIcon, { backgroundColor: Colors.deleteSoft }]}>
              <Ionicons name="trash-outline" size={18} color={Colors.delete} />
            </View>
            <View style={styles.pillarText}>
              <Text style={styles.pillarTitle}>Safe Two-Step Deletion</Text>
              <Text style={styles.pillarDesc}>
                Swiping left stages items for review before OS confirmation.
              </Text>
            </View>
          </View>

          <View style={styles.pillarRow}>
            <View style={[styles.pillarIcon, { backgroundColor: Colors.accentSoft }]}>
              <Ionicons name="flash-outline" size={18} color={Colors.accent} />
            </View>
            <View style={styles.pillarText}>
              <Text style={styles.pillarTitle}>Built for 20,000+ Photos</Text>
              <Text style={styles.pillarDesc}>
                Fast metadata indexing & cached thumbnails prevent lag.
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.footer}>
          {isGranted && isLimited ? (
            <View style={styles.limitedBox}>
              <View style={styles.limitedHeader}>
                <Ionicons name="alert-circle" size={18} color={Colors.favorite} />
                <Text style={styles.limitedTitle}>Limited Library Access</Text>
              </View>
              <Text style={styles.limitedDesc}>
                You granted access to selected photos only. Cullo can only index
                and clean the items you choose.
              </Text>
              <View style={styles.limitedActions}>
                <Pressable
                  onPress={handleSelectMorePhotos}
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.secondaryButtonText}>
                    Select More Photos
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleContinueLimited}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.primaryButtonText}>
                    Continue with Selected
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : isDenied ? (
            <View style={styles.deniedBox}>
              <Text style={styles.deniedText}>
                Photo library access is currently disabled. Enable it in System
                Settings to index your gallery.
              </Text>
              <Pressable
                onPress={handleOpenSettings}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.primaryButtonText}>Open Settings</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={handleRequestAccess}
              disabled={isRequesting}
              style={({ pressed }) => [
                styles.primaryButton,
                (pressed || isRequesting) && styles.pressed,
              ]}
            >
              <Text style={styles.primaryButtonText}>
                {isRequesting ? 'Requesting Access...' : 'Allow Photo Library Access'}
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    </SafeAreaView>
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
    paddingVertical: Spacing.lg,
    justifyContent: 'space-between',
  },
  hero: {
    marginTop: Spacing.xl,
    gap: Spacing.md,
  },
  logoRing: {
    width: 64,
    height: 64,
    borderRadius: Radii.xl,
    backgroundColor: Colors.accentSoft,
    borderWidth: 1,
    borderColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  brand: {
    color: Colors.accent,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  headline: {
    color: Colors.textPrimary,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.8,
    lineHeight: 38,
  },
  subheadline: {
    color: Colors.textSecondary,
    fontSize: 16,
    lineHeight: 23,
  },
  pillars: {
    gap: Spacing.lg,
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
  },
  pillarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  pillarIcon: {
    width: 38,
    height: 38,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillarText: {
    flex: 1,
    gap: 2,
  },
  pillarTitle: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  pillarDesc: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  footer: {
    gap: Spacing.md,
    marginBottom: Spacing.sm,
  },
  primaryButton: {
    backgroundColor: Colors.accent,
    borderRadius: Radii.lg,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.985 }],
  },
  limitedBox: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  limitedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  limitedTitle: {
    color: Colors.favorite,
    fontSize: 15,
    fontWeight: '700',
  },
  limitedDesc: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  limitedActions: {
    gap: Spacing.sm,
  },
  deniedBox: {
    gap: Spacing.md,
  },
  deniedText: {
    color: Colors.delete,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
