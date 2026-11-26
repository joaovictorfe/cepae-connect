import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { AppButton } from '../../components/common/AppButton';
import { Theme } from '../../constants/theme';

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const completeOnboarding = useAuthStore((s) => s.completeOnboarding);

  const handleFinish = () => {
    completeOnboarding();
    router.replace('/(auth)/login');
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
      {/* Top Header with Skip Action */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <Ionicons name="school" size={24} color={Theme.colors.primary} />
          <Text style={styles.brandName}>CEPAE</Text>
        </View>

        <Pressable
          onPress={handleFinish}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel="Pular apresentação inicial"
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          style={styles.skipButton}
        >
          <Text style={styles.skipText}>Pular</Text>
        </Pressable>
      </View>

      {/* Main Content & Illustration Area */}
      <View style={styles.mainContent}>
        <View style={styles.illustrationCard}>
          <View style={styles.illustrationCircle}>
            <Ionicons name="chatbubbles" size={68} color={Theme.colors.primary} />
          </View>
          <View style={styles.badgeSchool}>
            <Ionicons name="shield-checkmark" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
            <Text style={styles.badgeSchoolText}>UFG • CEPAE</Text>
          </View>
        </View>

        <View style={styles.textContainer}>
          <Text style={styles.title}>
            Bem-vindo ao{'\n'}
            <Text style={styles.titleHighlight}>CEPAE Connect</Text>
          </Text>

          <Text style={styles.description}>
            Acompanhe a vida escolar do seu filho de forma simples, rápida e organizada.
          </Text>
        </View>
      </View>

      {/* Footer / CTA Button */}
      <View style={styles.footer}>
        <AppButton
          title="Continuar"
          onPress={handleFinish}
          variant="primary"
          rightIcon={<Ionicons name="arrow-forward" size={18} color="#FFFFFF" />}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.surface,
    paddingHorizontal: Theme.spacing.xl,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandName: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  skipButton: {
    paddingVertical: Theme.spacing.xs,
    paddingHorizontal: Theme.spacing.sm,
  },
  skipText: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textMuted,
  },
  mainContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: Theme.spacing.lg,
  },
  illustrationCard: {
    width: '100%',
    aspectRatio: 1.2,
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.borderRadius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Theme.spacing.xl,
    position: 'relative',
  },
  illustrationCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: Theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...Theme.shadows.card,
  },
  badgeSchool: {
    position: 'absolute',
    bottom: 16,
    backgroundColor: Theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: 4,
    borderRadius: Theme.borderRadius.pill,
  },
  badgeSchoolText: {
    color: '#FFFFFF',
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    letterSpacing: 0.5,
  },
  textContainer: {
    alignItems: 'center',
    paddingHorizontal: Theme.spacing.sm,
  },
  title: {
    fontSize: Theme.typography.sizes.xxl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    textAlign: 'center',
    lineHeight: 32,
    marginBottom: Theme.spacing.sm,
  },
  titleHighlight: {
    color: Theme.colors.primary,
  },
  description: {
    fontSize: Theme.typography.sizes.md,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    maxWidth: 320,
  },
  footer: {
    width: '100%',
    paddingTop: Theme.spacing.md,
  },
});
