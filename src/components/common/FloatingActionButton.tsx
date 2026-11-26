import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Theme } from '../../constants/theme';

export interface FloatingActionButtonProps {
  onPress: () => void;
  label?: string;
  iconName?: keyof typeof Ionicons.glyphMap;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export const FloatingActionButton: React.FC<FloatingActionButtonProps> = ({
  onPress,
  label,
  iconName = 'add',
  accessibilityLabel,
  style,
}) => {
  return (
    <Pressable
      onPress={onPress}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label || 'Ação rápida'}
      style={({ pressed }) => [
        styles.fab,
        label ? styles.extendedFab : styles.circleFab,
        pressed && styles.pressed,
        style,
      ]}
    >
      <Ionicons name={iconName} size={22} color="#FFFFFF" />
      {Boolean(label) && <Text style={styles.label}>{label}</Text>}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: Theme.spacing.lg,
    bottom: Theme.spacing.lg,
    backgroundColor: Theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    zIndex: 100,
    ...Theme.shadows.floating,
  },
  circleFab: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  extendedFab: {
    height: 48,
    paddingHorizontal: Theme.spacing.lg,
    borderRadius: Theme.borderRadius.pill,
    gap: 8,
  },
  label: {
    color: '#FFFFFF',
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.97 }],
  },
});
