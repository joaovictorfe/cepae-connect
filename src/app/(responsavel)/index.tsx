import React, { useEffect, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { comunicadosService, formatarDataComunicado } from '../../services/comunicadosService';
import { limparCacheCardapioExpirado } from '../../services/cardapioService';
import { Comunicado } from '../../types/comunicado';
import { HeaderBar } from '../../components/common/HeaderBar';
import { CardapioViewerModal } from '../../components/common/CardapioViewerModal';
import { SeletorFilhoBadge } from '../../components/common/SeletorFilhoModal';
import { Theme } from '../../constants/theme';

export default function InicioResponsavelScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const alunoNome = user?.alunoNome;
  const turmaNome = user?.turmaNome;
  const responsavelNome = user?.nome || 'Responsável';

  const [comunicadoDestaque, setComunicadoDestaque] = useState<Comunicado | null>(null);
  const [cardapioModalVisible, setCardapioModalVisible] = useState(false);

  useEffect(() => {
    limparCacheCardapioExpirado();
  }, []);

  useEffect(() => {
    let isMounted = true;
    async function carregarDestaque() {
      try {
        const lista = await comunicadosService.getComunicados(user?.turmaId);
        if (isMounted) {
          if (lista && lista.length > 0) {
            const urgente = lista.find(
              (c) => c.categoria === 'Urgente' || c.importante
            );
            setComunicadoDestaque(urgente || lista[0]);
          } else {
            setComunicadoDestaque(null);
          }
        }
      } catch (err) {
        console.warn('Erro ao carregar comunicado em destaque:', err);
      }
    }
    carregarDestaque();
    return () => {
      isMounted = false;
    };
  }, [user?.turmaId]);

  const primaryShortcuts = [
    {
      id: 'comunicados',
      label: 'Comunicados',
      icon: 'chatbubbles-outline' as const,
      route: '/(responsavel)/comunicados',
    },
    {
      id: 'turma',
      label: 'Minha Turma',
      icon: 'people-outline' as const,
      route: '/(responsavel)/turma',
    },
    {
      id: 'cardapio',
      label: 'Cardápio Semanal',
      icon: 'restaurant-outline' as const,
      action: () => setCardapioModalVisible(true),
    },
  ];

  const secondaryShortcuts = [
    {
      id: 'calendario',
      label: 'Calendário Escolar',
      icon: 'calendar-outline' as const,
      route: '/(responsavel)/calendario',
    },
    {
      id: 'documentos',
      label: 'Documentos',
      icon: 'folder-open-outline' as const,
      route: '/(responsavel)/documentos',
    },
    {
      id: 'contatos',
      label: 'Fale com a Escola',
      icon: 'call-outline' as const,
      route: '/(responsavel)/contatos',
    },
    {
      id: 'site',
      label: 'Site do CEPAE',
      icon: 'globe-outline' as const,
      action: () => Linking.openURL('https://cepae.ufg.br'),
    },
  ];

  return (
    <View style={styles.container}>
      <HeaderBar showLogo />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Greeting Section */}
        <View style={styles.greetingSection}>
          <Text style={styles.greetingTitle}>Olá, {responsavelNome}!</Text>
          <SeletorFilhoBadge variant="default" />
        </View>

        {!user?.isContaVinculada && (
          <Pressable
            onPress={() => router.push('/(responsavel)/perfil')}
            accessibilityRole="button"
            accessibilityLabel="Criar conta de responsável na aba Perfil para manter-se conectado e adicionar mais filhos"
            style={({ pressed }) => [
              styles.completeAccountBanner,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.completeAccountIcon}>
              <Ionicons name="person-add-outline" size={20} color={Theme.colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.completeAccountTitle}>
                Crie sua conta na aba Perfil
              </Text>
              <Text style={styles.completeAccountSubtitle}>
                Mantenha seu acesso conectado e adicione outros filhos em uma única conta.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Theme.colors.primary} />
          </Pressable>
        )}

        {/* Featured Card (Dinâmico a partir do Firestore) */}
        {comunicadoDestaque ? (
          <Pressable
            onPress={() => router.push('/(responsavel)/comunicados')}
            accessibilityRole="button"
            accessibilityLabel={`Comunicado: ${comunicadoDestaque.titulo}`}
            style={({ pressed }) => [styles.urgentCard, pressed && styles.pressed]}
          >
            <View style={styles.urgentHeader}>
              <View style={styles.urgentBadge}>
                <Ionicons
                  name={comunicadoDestaque.categoria === 'Urgente' || comunicadoDestaque.importante ? 'warning' : 'megaphone'}
                  size={14}
                  color={Theme.colors.urgent}
                />
                <Text style={styles.urgentBadgeText}>
                  {comunicadoDestaque.categoria || (comunicadoDestaque.importante ? 'Importante' : 'Comunicado')}
                </Text>
              </View>
              <Text style={styles.urgentTime}>
                {formatarDataComunicado(comunicadoDestaque)}
              </Text>
            </View>

            <Text style={styles.urgentTitle}>{comunicadoDestaque.titulo}</Text>
            <Text style={styles.urgentBody} numberOfLines={2}>
              {comunicadoDestaque.conteudo}
            </Text>

            <View style={styles.urgentFooter}>
              <Text style={styles.urgentLink}>Ver detalhes</Text>
              <Ionicons name="arrow-forward" size={14} color={Theme.colors.urgent} />
            </View>
          </Pressable>
        ) : (
          <View style={styles.emptyFeaturedCard}>
            <Ionicons name="notifications-outline" size={24} color={Theme.colors.textMuted} />
            <Text style={styles.emptyFeaturedTitle}>Nenhum comunicado recente</Text>
            <Text style={styles.emptyFeaturedSubtitle}>
              Quando houver novos avisos ou comunicados escolares, eles aparecerão aqui.
            </Text>
          </View>
        )}

        {/* Shortcuts Grid (Acesso Rápido) Figma 16:26 */}
        <View style={styles.shortcutsSection}>
          <Text style={styles.sectionTitle}>Acesso Rápido</Text>
          <View style={styles.grid}>
            <View style={styles.gridRow}>
              {primaryShortcuts.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    if (item.action) {
                      item.action();
                    } else if (item.route) {
                      router.push(item.route as any);
                    }
                  }}
                  accessible={true}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  style={({ pressed }) => [
                    styles.shortcutButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.shortcutIconBox}>
                    <Ionicons name={item.icon} size={24} color={Theme.colors.primary} />
                  </View>
                  <Text style={styles.shortcutLabel} numberOfLines={2}>
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.gridRow}>
              {secondaryShortcuts.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    if (item.action) {
                      item.action();
                    } else if (item.route) {
                      router.push(item.route as any);
                    }
                  }}
                  accessible={true}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  style={({ pressed }) => [
                    styles.shortcutButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.shortcutIconBox}>
                    <Ionicons name={item.icon} size={24} color={Theme.colors.primary} />
                  </View>
                  <Text style={styles.shortcutLabel} numberOfLines={2}>
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        {/* Institutional Info & Contacts Footer Figma 16:70 */}
        <View style={styles.footerSection}>
          <Ionicons name="school" size={24} color={Theme.colors.primary} style={styles.footerIcon} />
          <Text style={styles.footerUniversity}>UFG - Universidade Federal de Goiás</Text>
          <Text style={styles.footerUnit}>Centro de Ensino e Pesquisa Aplicada à Educação</Text>
          <Text style={styles.footerPhone}>Fone: (62) 3521-1026 / (62) 3521-1083</Text>
        </View>
      </ScrollView>

      {/* Modal de Visualização Limpa do Cardápio Semanal */}
      <CardapioViewerModal
        visible={cardapioModalVisible}
        onClose={() => setCardapioModalVisible(false)}
      />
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
  greetingSection: {
    marginBottom: Theme.spacing.md,
  },
  completeAccountBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.eventBg,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.primaryTint,
    gap: 12,
  },
  completeAccountIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeAccountTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  completeAccountSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  greetingTitle: {
    fontSize: Theme.typography.sizes.xl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  studentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 6,
  },
  studentBadgeText: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.typography.weights.medium,
  },
  urgentCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.xl,
    borderLeftWidth: 5,
    borderLeftColor: Theme.colors.urgent,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  emptyFeaturedCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    marginBottom: Theme.spacing.xl,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...Theme.shadows.card,
  },
  emptyFeaturedTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    marginTop: 4,
  },
  emptyFeaturedSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    maxWidth: 280,
  },
  urgentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.xs,
  },
  urgentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.urgentBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.borderRadius.sm,
    gap: 4,
  },
  urgentBadgeText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.urgent,
    fontWeight: Theme.typography.weights.bold,
  },
  urgentTime: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.placeholder,
  },
  urgentTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    marginBottom: 4,
  },
  urgentBody: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    lineHeight: 20,
  },
  urgentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: Theme.spacing.sm,
    gap: 4,
  },
  urgentLink: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.urgent,
  },
  shortcutsSection: {
    marginBottom: Theme.spacing.xl,
  },
  sectionTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    marginBottom: Theme.spacing.md,
  },
  grid: {
    gap: 12,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 12,
  },
  shortcutButton: {
    flex: 1,
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    paddingVertical: Theme.spacing.md,
    paddingHorizontal: Theme.spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 88,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.button,
  },
  shortcutIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  shortcutLabel: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textPrimary,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  footerSection: {
    backgroundColor: Theme.colors.surface,
    padding: Theme.spacing.lg,
    borderRadius: Theme.borderRadius.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  footerIcon: {
    marginBottom: Theme.spacing.xs,
  },
  footerUniversity: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    textAlign: 'center',
  },
  footerUnit: {
    fontSize: Theme.typography.sizes.xxs,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    marginTop: 2,
  },
  footerPhone: {
    fontSize: Theme.typography.sizes.xxs,
    color: Theme.colors.primary,
    fontWeight: Theme.typography.weights.medium,
    textAlign: 'center',
    marginTop: 4,
  },
});
