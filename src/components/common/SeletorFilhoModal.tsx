import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../../store/useAuthStore';
import { FilhoVinculado } from '../../types/auth';
import { Theme } from '../../constants/theme';

export interface SeletorFilhoBadgeProps {
  variant?: 'default' | 'pill';
}

export function SeletorFilhoBadge({ variant = 'default' }: SeletorFilhoBadgeProps) {
  const user = useAuthStore((s) => s.user);
  const selecionarFilhoAtivo = useAuthStore((s) => s.selecionarFilhoAtivo);

  const [modalVisible, setModalVisible] = useState(false);
  const [trocandoId, setTrocandoId] = useState<string | null>(null);

  const filhos = user?.filhos || [];
  const temMultiplosFilhos = filhos.length > 1;
  const alunoNome = user?.alunoNome;
  const turmaNome = user?.turmaNome;

  const handleSelecionar = async (filho: FilhoVinculado) => {
    const chave = filho.id || filho.matricula || '';
    if (!chave) return;
    if (filho.id === user?.alunoId && filho.matricula === user?.matricula) {
      setModalVisible(false);
      return;
    }

    setTrocandoId(chave);
    try {
      await selecionarFilhoAtivo(chave);
      setModalVisible(false);
    } catch (err) {
      console.warn('Erro ao alternar filho ativo:', err);
    } finally {
      setTrocandoId(null);
    }
  };

  const labelTexto = alunoNome
    ? `${alunoNome}${turmaNome ? ` - ${turmaNome}` : ''}`
    : 'Nenhum dependente vinculado';

  return (
    <>
      <Pressable
        disabled={!temMultiplosFilhos}
        onPress={() => setModalVisible(true)}
        accessibilityRole={temMultiplosFilhos ? 'button' : 'text'}
        accessibilityLabel={
          temMultiplosFilhos
            ? `Estudante selecionado: ${labelTexto}. Toque para alternar entre seus filhos.`
            : `Estudante: ${labelTexto}`
        }
        style={({ pressed }) => [
          variant === 'pill' ? styles.pillBadge : styles.defaultBadge,
          temMultiplosFilhos && styles.interactiveBadge,
          pressed && temMultiplosFilhos && styles.pressed,
        ]}
      >
        <Ionicons
          name={variant === 'pill' ? 'people' : 'school-outline'}
          size={15}
          color={
            variant === 'pill' || temMultiplosFilhos
              ? Theme.colors.primary
              : Theme.colors.textSecondary
          }
        />
        <Text
          style={[
            variant === 'pill' ? styles.pillBadgeText : styles.defaultBadgeText,
            temMultiplosFilhos && styles.interactiveBadgeText,
          ]}
          numberOfLines={1}
        >
          {labelTexto}
        </Text>
        {temMultiplosFilhos && (
          <View style={styles.switchTag}>
            <Ionicons name="swap-horizontal" size={13} color={Theme.colors.primary} />
            <Text style={styles.switchTagText}>Trocar</Text>
          </View>
        )}
      </Pressable>

      <SeletorFilhoModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        filhos={filhos}
        filhoAtivoId={user?.alunoId}
        filhoAtivoMatricula={user?.matricula}
        trocandoId={trocandoId}
        onSelect={handleSelecionar}
      />
    </>
  );
}

export interface SeletorFilhoModalProps {
  visible: boolean;
  onClose: () => void;
  filhos: FilhoVinculado[];
  filhoAtivoId?: string;
  filhoAtivoMatricula?: string;
  trocandoId: string | null;
  onSelect: (filho: FilhoVinculado) => void;
}

export function SeletorFilhoModal({
  visible,
  onClose,
  filhos,
  filhoAtivoId,
  filhoAtivoMatricula,
  trocandoId,
  onSelect,
}: SeletorFilhoModalProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fechar seletor de filho"
        />

        <View
          style={[
            styles.sheetCard,
            { paddingBottom: Math.max(insets.bottom, 20) },
          ]}
        >
          <View style={styles.handleRow}>
            <View style={styles.handleBar} />
          </View>

          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>Alternar Estudante</Text>
              <Text style={styles.sheetSubtitle}>
                Selecione qual filho(a) deseja visualizar no aplicativo
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Fechar"
            >
              <Ionicons name="close" size={20} color={Theme.colors.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.childrenList}>
            {filhos.map((f) => {
              const isAtivo =
                (Boolean(filhoAtivoId) && f.id === filhoAtivoId) ||
                (Boolean(filhoAtivoMatricula) && f.matricula === filhoAtivoMatricula);
              const chave = f.id || f.matricula || f.nome;
              const isLoading = trocandoId === chave;

              return (
                <Pressable
                  key={chave}
                  onPress={() => onSelect(f)}
                  disabled={Boolean(trocandoId)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isAtivo }}
                  accessibilityLabel={`Selecionar ${f.nome}, turma ${f.turmaNome || 'CEPAE'}`}
                  style={({ pressed }) => [
                    styles.childOptionCard,
                    isAtivo && styles.childOptionCardActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    style={[
                      styles.childIconCircle,
                      isAtivo && styles.childIconCircleActive,
                    ]}
                  >
                    <Ionicons
                      name="school"
                      size={20}
                      color={isAtivo ? '#FFFFFF' : Theme.colors.primary}
                    />
                  </View>

                  <View style={styles.childOptionTexts}>
                    <Text
                      style={[
                        styles.childOptionName,
                        isAtivo && styles.childOptionNameActive,
                      ]}
                    >
                      {f.nome}
                    </Text>
                    <Text style={styles.childOptionMeta}>
                      {f.turmaNome || 'Turma CEPAE'}
                      {f.matricula ? ` • Matrícula: ${f.matricula}` : ''}
                    </Text>
                  </View>

                  {isLoading ? (
                    <ActivityIndicator size="small" color={Theme.colors.primary} />
                  ) : isAtivo ? (
                    <View style={styles.activeTag}>
                      <Ionicons name="checkmark-circle" size={18} color={Theme.colors.primary} />
                      <Text style={styles.activeTagText}>Ativo</Text>
                    </View>
                  ) : (
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={Theme.colors.placeholder}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  defaultBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 6,
    gap: 6,
    maxWidth: '100%',
  },
  pillBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.eventBg,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.pill,
    gap: 6,
    maxWidth: '100%',
  },
  interactiveBadge: {
    backgroundColor: Theme.colors.eventBg,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.pill,
    borderWidth: 1,
    borderColor: Theme.colors.primaryTint,
  },
  defaultBadgeText: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.typography.weights.medium,
    flexShrink: 1,
  },
  pillBadgeText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    flexShrink: 1,
  },
  interactiveBadgeText: {
    color: Theme.colors.textPrimary,
    fontWeight: Theme.typography.weights.semiBold,
  },
  switchTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Theme.borderRadius.pill,
    marginLeft: 4,
    gap: 3,
  },
  switchTagText: {
    fontSize: 11,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  pressed: {
    opacity: 0.85,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheetCard: {
    backgroundColor: Theme.colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: Theme.spacing.lg,
    paddingTop: Theme.spacing.xs,
    ...Theme.shadows.card,
  },
  handleRow: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  handleBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Theme.colors.border,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
    marginBottom: Theme.spacing.md,
  },
  sheetTitle: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  sheetSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  childrenList: {
    gap: 10,
  },
  childOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    borderWidth: 1.5,
    borderColor: Theme.colors.primary,
  },
  childOptionCardActive: {
    backgroundColor: Theme.colors.eventBg,
    borderColor: Theme.colors.primary,
  },
  childIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: Theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Theme.spacing.md,
  },
  childIconCircleActive: {
    backgroundColor: Theme.colors.primary,
    borderWidth: 0,
  },
  childOptionTexts: {
    flex: 1,
    marginRight: 8,
  },
  childOptionName: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
  },
  childOptionNameActive: {
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  childOptionMeta: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  activeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Theme.borderRadius.pill,
  },
  activeTagText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
});
