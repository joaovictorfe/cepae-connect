import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Theme } from '../../constants/theme';

export interface LoadingOverlayProps {
  message?: string;
  fullscreen?: boolean;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({
  message = 'Carregando...',
  fullscreen = false,
}) => {
  return (
    <View style={[styles.container, fullscreen && styles.fullscreen]}>
      <View style={styles.contentBox}>
        <ActivityIndicator size="large" color={Theme.colors.primary} />
        <Text style={styles.message}>{message}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: Theme.spacing.xl,
    justifyContent: 'center',
    alignItems: 'center',
    flex: 1,
  },
  fullscreen: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(245, 247, 250, 0.85)',
    zIndex: 999,
  },
  contentBox: {
    backgroundColor: Theme.colors.surface,
    paddingHorizontal: Theme.spacing.xl,
    paddingVertical: Theme.spacing.lg,
    borderRadius: Theme.borderRadius.lg,
    alignItems: 'center',
    ...Theme.shadows.card,
  },
  message: {
    marginTop: Theme.spacing.sm,
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
  },
});
