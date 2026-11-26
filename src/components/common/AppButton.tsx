import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { Theme } from '../../constants/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger';

export interface AppButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export const AppButton: React.FC<AppButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  style,
  textStyle,
  accessibilityLabel,
  accessibilityHint,
}) => {
  const isInteractive = !disabled && !loading;

  const getContainerStyle = (): ViewStyle => {
    switch (variant) {
      case 'secondary':
        return styles.secondaryContainer;
      case 'outline':
        return styles.outlineContainer;
      case 'danger':
        return styles.dangerContainer;
      case 'primary':
      default:
        return styles.primaryContainer;
    }
  };

  const getTextColor = (): string => {
    if (disabled) return Theme.colors.disabledText;
    switch (variant) {
      case 'outline':
        return Theme.colors.primary;
      case 'danger':
        return '#FFFFFF';
      case 'secondary':
        return '#FFFFFF';
      case 'primary':
      default:
        return '#FFFFFF';
    }
  };

  const textColor = getTextColor();

  return (
    <Pressable
      onPress={isInteractive ? onPress : undefined}
      disabled={!isInteractive}
      accessible={true}
      accessibilityRole="button"
      accessibilityState={{ disabled: !isInteractive, busy: loading }}
      accessibilityLabel={accessibilityLabel || title}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.baseContainer,
        getContainerStyle(),
        disabled && styles.disabledContainer,
        pressed && isInteractive && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={textColor}
          style={styles.indicator}
        />
      ) : (
        <View style={styles.contentRow}>
          {Boolean(leftIcon) && <View style={styles.leftIcon}>{leftIcon}</View>}
          <Text
            style={[
              styles.baseText,
              { color: textColor },
              textStyle,
            ]}
          >
            {title}
          </Text>
          {Boolean(rightIcon) && <View style={styles.rightIcon}>{rightIcon}</View>}
        </View>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  baseContainer: {
    minHeight: Theme.spacing.minTouchTarget,
    borderRadius: Theme.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Theme.spacing.lg,
    paddingVertical: Theme.spacing.sm,
    flexDirection: 'row',
  },
  primaryContainer: {
    backgroundColor: Theme.colors.primary,
    ...Theme.shadows.button,
  },
  secondaryContainer: {
    backgroundColor: Theme.colors.primaryLight,
    ...Theme.shadows.button,
  },
  outlineContainer: {
    backgroundColor: Theme.colors.surface,
    borderWidth: 1.5,
    borderColor: Theme.colors.border,
  },
  dangerContainer: {
    backgroundColor: Theme.colors.danger,
    ...Theme.shadows.button,
  },
  disabledContainer: {
    backgroundColor: Theme.colors.border,
    borderColor: Theme.colors.border,
    elevation: 0,
    shadowOpacity: 0,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leftIcon: {
    marginRight: Theme.spacing.xs,
  },
  rightIcon: {
    marginLeft: Theme.spacing.xs,
  },
  indicator: {
    paddingVertical: 2,
  },
  baseText: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.semiBold,
    textAlign: 'center',
  },
});
