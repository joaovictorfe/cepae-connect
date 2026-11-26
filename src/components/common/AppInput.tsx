import React, { useState } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Theme } from '../../constants/theme';

export interface AppInputProps extends TextInputProps {
  label?: string;
  error?: string | null;
  helperText?: string;
  leftIcon?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

export const AppInput = React.forwardRef<TextInput, AppInputProps>((
  {
    label,
    error,
    helperText,
    leftIcon,
    secureTextEntry,
    containerStyle,
    inputStyle,
    style,
    onFocus,
    onBlur,
    ...rest
  },
  ref
) => {
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const isPassword = Boolean(secureTextEntry);

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {Boolean(label) && <Text style={styles.label}>{label}</Text>}

      <View
        style={[
          styles.inputContainer,
          isFocused && styles.inputContainerFocused,
          Boolean(error) && styles.inputContainerError,
          style as ViewStyle,
        ]}
      >
        {Boolean(leftIcon) && <View style={styles.leftIcon}>{leftIcon}</View>}

        <TextInput
          ref={ref}
          style={[styles.input, inputStyle]}
          placeholderTextColor={Theme.colors.placeholder}
          secureTextEntry={isPassword && !showPassword}
          multiline={Boolean(rest.multiline)}
          numberOfLines={rest.multiline ? rest.numberOfLines : 1}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />

        {isPassword && (
          <Pressable
            onPress={() => setShowPassword((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Ocultar senha' : 'Exibir senha'}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.eyeButton}
          >
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={Theme.colors.textSecondary}
            />
          </Pressable>
        )}
      </View>

      {Boolean(error) && (
        <View style={styles.errorContainer} accessibilityRole="alert">
          <Ionicons
            name="alert-circle-outline"
            size={14}
            color={Theme.colors.urgent}
            style={styles.errorIcon}
          />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {!error && Boolean(helperText) && (
        <Text style={styles.helperText}>{helperText}</Text>
      )}
    </View>
  );
});

AppInput.displayName = 'AppInput';

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: Theme.spacing.md,
  },
  label: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textPrimary,
    marginBottom: Theme.spacing.xs,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.borderRadius.md,
    minHeight: Theme.spacing.minTouchTarget,
    paddingHorizontal: Theme.spacing.md,
  },
  inputContainerFocused: {
    borderColor: Theme.colors.primary,
    backgroundColor: Theme.colors.surface,
  },
  inputContainerError: {
    borderColor: Theme.colors.urgent,
    backgroundColor: '#FFF8F8',
  },
  leftIcon: {
    marginRight: Theme.spacing.xs,
  },
  input: {
    flex: 1,
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textPrimary,
    paddingVertical: Theme.spacing.sm,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  eyeButton: {
    padding: Theme.spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Theme.spacing.xxs,
  },
  errorIcon: {
    marginRight: 4,
  },
  errorText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.urgent,
    fontWeight: Theme.typography.weights.medium,
  },
  helperText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textMuted,
    marginTop: Theme.spacing.xxs,
    lineHeight: 16,
  },
});
