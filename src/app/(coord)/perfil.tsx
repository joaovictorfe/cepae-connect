import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { HeaderBar } from '../../components/common/HeaderBar';
import { AppButton } from '../../components/common/AppButton';
import { Theme } from '../../constants/theme';

export default function PerfilCoordScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [loggingOut, setLoggingOut] = useState(false);

  const nome = user?.nome || 'Coordenação CEPAE';
  const email = user?.email || 'Não informado';

  const handleLogout = () => {
    Alert.alert(
      'Sair da Conta',
      'Tem certeza de que deseja encerrar sua sessão administrativa?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sair',
          style: 'destructive',
          onPress: async () => {
            setLoggingOut(true);
            try {
              await logout();
              router.replace('/(auth)/login');
            } catch (err) {
              console.error('Erro ao sair:', err);
            } finally {
              setLoggingOut(false);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <HeaderBar showLogo />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Header Figma 23:1905 */}
        <View style={styles.profileHeaderCard}>
          <View style={styles.avatarCircle}>
            <Ionicons name="shield-checkmark" size={44} color={Theme.colors.primary} />
          </View>
          <Text style={styles.userName}>{nome}</Text>
          <Text style={styles.userRole}>Administrador do Sistema</Text>
          <Text style={styles.userEmail}>{email}</Text>
        </View>

        {/* Prominent Primary Action: Diretório de Responsáveis Figma 23:1912 */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionTitle}>Gestão Principal</Text>

          <Pressable
            onPress={() => router.push('/(coord)/responsaveis')}
            accessibilityRole="button"
            accessibilityLabel="Acessar o Diretório de Responsáveis"
            style={({ pressed }) => [styles.directoryCard, pressed && styles.pressed]}
          >
            <View style={styles.directoryHeader}>
              <View style={styles.directoryIconBox}>
                <Ionicons name="people-circle" size={32} color={Theme.colors.primaryTint} />
              </View>
              <Text style={styles.directoryTitle}>Diretório de Responsáveis</Text>
            </View>

            <Text style={styles.directoryDesc}>
              Acesse contatos, gerencie vínculos com alunos e visualize o histórico de comunicação das famílias.
            </Text>

            <View style={styles.directoryCtaRow}>
              <Text style={styles.directoryCtaText}>ACESSAR DIRETÓRIO</Text>
              <Ionicons name="arrow-forward" size={16} color={Theme.colors.primaryTint} />
            </View>
          </Pressable>
        </View>

        {/* Institution Info Card */}
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>CEPAE / UFG</Text>
          <Text style={styles.infoSubtitle}>
            Centro de Ensino e Pesquisa Aplicada à Educação{'\n'}
            Sistema de Comunicação Escolar Integrada
          </Text>
        </View>

        {/* Logout Button */}
        <View style={styles.logoutWrapper}>
          <AppButton
            title="Sair da Conta"
            variant="danger"
            onPress={handleLogout}
            loading={loggingOut}
            leftIcon={<Ionicons name="log-out-outline" size={20} color="#FFFFFF" />}
            accessibilityLabel="Encerrar sessão administrativa"
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  scrollContent: {
    padding: Theme.spacing.md,
    paddingBottom: Theme.spacing.xxl,
  },
  profileHeaderCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    alignItems: 'center',
    marginBottom: Theme.spacing.lg,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Theme.spacing.sm,
  },
  userName: {
    fontSize: Theme.typography.sizes.xl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  userRole: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.primary,
    fontWeight: Theme.typography.weights.semiBold,
    marginTop: 2,
  },
  userEmail: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginTop: 4,
  },
  sectionContainer: {
    marginBottom: Theme.spacing.lg,
  },
  sectionTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    marginBottom: Theme.spacing.sm,
  },
  directoryCard: {
    backgroundColor: Theme.colors.primaryLight,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    ...Theme.shadows.card,
  },
  directoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: Theme.spacing.sm,
  },
  directoryIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  directoryTitle: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primaryTint,
  },
  directoryDesc: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.primaryTint,
    lineHeight: 20,
    opacity: 0.95,
    marginBottom: Theme.spacing.md,
  },
  directoryCtaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Theme.borderRadius.pill,
    gap: 6,
  },
  directoryCtaText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primaryTint,
    letterSpacing: 0.5,
  },
  infoCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.lg,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  infoTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    marginBottom: 4,
  },
  infoSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    lineHeight: 18,
  },
  logoutWrapper: {
    marginTop: Theme.spacing.sm,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
});
