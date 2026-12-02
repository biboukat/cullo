import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { usePermissions } from 'expo-media-library';
import { Colors } from '../constants/theme';
import { hasCompletedOnboarding } from '../storage/mmkv';

export default function IndexGate() {
  const [permissionResponse] = usePermissions({
    writeOnly: false,
    granularPermissions: ['photo', 'video'],
  });

  useEffect(() => {
    if (!permissionResponse) return;

    if (permissionResponse.status === 'granted' && hasCompletedOnboarding()) {
      router.replace('/home');
    } else {
      router.replace('/onboarding');
    }
  }, [permissionResponse]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={Colors.accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
