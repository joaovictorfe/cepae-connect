import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
  StyleProp,
} from 'react-native';
import { Colors } from '../constants/colors';
import { Spacing } from '../constants/spacing';
import { Typography } from '../constants/typography';

export interface InputProps extends TextInputProps {
  label: string;
  error?: string;
  helperText?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  helperText,
  containerStyle,
  style,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[
          styles.input,
          isFocused && styles.focused,
          Boolean(error) && styles.inputError,
          style,
        ]}
        placeholderTextColor={Colors.neutral.textMuted}
        accessibilityLabel={label}
        accessibilityHint={helperText}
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
      {Boolean(error) ? (
        <Text style={styles.errorText} accessibilityRole="alert">
          {error}
        </Text>
      ) : Boolean(helperText) ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: Spacing.xs + 2,
    width: '100%',
  },
  label: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
    marginBottom: Spacing.xs,
  },
  input: {
    minHeight: Spacing.minTouchTarget, // Acessibilidade: mínimo 48dp
    borderWidth: 1.5,
    borderColor: Colors.neutral.border,
    borderRadius: Spacing.borderRadius.md,
    backgroundColor: Colors.neutral.white,
    paddingHorizontal: Spacing.md,
    fontSize: Typography.sizes.md,
    color: Colors.neutral.textPrimary,
  },
  focused: {
    borderColor: Colors.primary.main,
    backgroundColor: '#FAFCFF',
  },
  inputError: {
    borderColor: Colors.feedback.error,
  },
  errorText: {
    fontSize: Typography.sizes.xs,
    color: Colors.feedback.error,
    marginTop: Spacing.xs,
    fontWeight: Typography.weights.medium,
  },
  helperText: {
    fontSize: Typography.sizes.xs,
    color: Colors.neutral.textMuted,
    marginTop: Spacing.xs,
  },
});
