import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Theme } from '../../constants/theme';
import { alunosService } from '../../services/alunosService';
import { Aluno } from '../../types/aluno';
import { Turma } from '../../types/turma';
import { AppButton } from '../common/AppButton';
import { AppInput } from '../common/AppInput';

export interface NovoAlunoModalProps {
  visible: boolean;
  turma: Turma | null;
  onClose: () => void;
  onAlunoAdicionado: (novoAluno: Aluno) => void;
}

/**
 * Aplica máscara de matrícula padrão CEPAE (X.XXX.XXX.XXX) a partir de dígitos
 */
export function aplicarMascaraMatricula(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 10);
  if (digitos.length === 0) return '';
  if (digitos.length <= 1) return digitos;
  if (digitos.length <= 4) return `${digitos[0]}.${digitos.slice(1)}`;
  if (digitos.length <= 7) return `${digitos[0]}.${digitos.slice(1, 4)}.${digitos.slice(4)}`;
  return `${digitos[0]}.${digitos.slice(1, 4)}.${digitos.slice(4, 7)}.${digitos.slice(7, 10)}`;
}

export function NovoAlunoModal({
  visible,
  turma,
  onClose,
  onAlunoAdicionado,
}: NovoAlunoModalProps) {
  const insets = useSafeAreaInsets();

  const [matricula, setMatricula] = useState('');
  const [nomeCompleto, setNomeCompleto] = useState('');
  const [responsavelNome, setResponsavelNome] = useState('');
  const [responsavelContato, setResponsavelContato] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setMatricula('');
      setNomeCompleto('');
      setResponsavelNome('');
      setResponsavelContato('');
      setErro(null);
      setSubmitting(false);
    }
  }, [visible]);

  const handleMatriculaChange = (texto: string) => {
    // Se o usuário já colar ou digitar com pontos, preserva ou aplica máscara
    const formatada = aplicarMascaraMatricula(texto);
    setMatricula(formatada);
    if (erro) setErro(null);
  };

  const handleNomeChange = (texto: string) => {
    setNomeCompleto(texto);
    if (erro) setErro(null);
  };

  const handleSalvar = async () => {
    if (!turma) {
      setErro('Nenhuma turma selecionada para vincular o discente.');
      return;
    }

    const matLimpa = matricula.trim();
    const nomeLimpo = nomeCompleto.trim().toUpperCase();

    if (!matLimpa) {
      setErro('Informe a matrícula do aluno.');
      return;
    }

    const digitosMat = matLimpa.replace(/\D/g, '');
    if (digitosMat.length < 5) {
      setErro('A matrícula informada é muito curta. Verifique os dígitos digitados.');
      return;
    }

    if (!nomeLimpo) {
      setErro('Informe o nome completo do aluno.');
      return;
    }

    setSubmitting(true);
    setErro(null);

    try {
      const novoAluno = await alunosService.criarAluno(
        {
          matricula: matLimpa,
          nomeCompleto: nomeLimpo,
          nome: nomeLimpo,
          turmaId: turma.id,
          turmaNome: turma.nome,
          anoLetivo: turma.anoLetivo,
          responsavelNome: responsavelNome.trim() || undefined,
          responsavelContato: responsavelContato.trim() || undefined,
          ativo: true,
        },
        'coordenacao'
      );

      onAlunoAdicionado(novoAluno);
      onClose();
      Alert.alert(
        'Aluno Adicionado',
        `O aluno "${nomeLimpo}" foi matriculado na turma "${turma.nome}" com sucesso!`
      );
    } catch (err: any) {
      setErro(err?.message || 'Falha ao cadastrar o aluno.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!turma) return null;

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      statusBarTranslucent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fechar modal de novo aluno"
        />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardAvoid}
        >
          <View style={styles.modalCard}>
            {/* Pílula superior para padrão Bottom Sheet */}
            <View style={styles.handleRow}>
              <View style={styles.handleBar} />
            </View>

            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerTitleCol}>
                <Text style={styles.headerTitle}>Adicionar Aluno</Text>
                <Text style={styles.headerSubtitle}>
                  Vincular novo discente à turma {turma.nome}
                </Text>
              </View>

              <Pressable
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Fechar modal de novo aluno"
              >
                <Ionicons name="close" size={22} color={Theme.colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Card de Metadados da Turma de Destino (oriundos do padrão JSON) */}
              <View style={styles.turmaMetaCard}>
                <View style={styles.turmaMetaRow}>
                  <View style={styles.turmaMetaItem}>
                    <Text style={styles.turmaMetaLabel}>TURMA</Text>
                    <Text style={styles.turmaMetaValue}>{turma.nome}</Text>
                  </View>
                  <View style={styles.turmaMetaDivider} />
                  <View style={styles.turmaMetaItem}>
                    <Text style={styles.turmaMetaLabel}>ANO LETIVO</Text>
                    <Text style={styles.turmaMetaValue}>{turma.anoLetivo}</Text>
                  </View>
                  <View style={styles.turmaMetaDivider} />
                  <View style={styles.turmaMetaItem}>
                    <Text style={styles.turmaMetaLabel}>NÍVEL</Text>
                    <Text style={styles.turmaMetaValue}>{turma.nivel || 'Fundamental'}</Text>
                  </View>
                </View>
              </View>

              {/* Mensagem de Erro, se houver */}
              {Boolean(erro) && (
                <View style={styles.erroBox}>
                  <Ionicons name="alert-circle" size={18} color={Theme.colors.danger} />
                  <Text style={styles.erroText}>{erro}</Text>
                </View>
              )}

              {/* Formulário de Campos */}
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="person-outline" size={18} color={Theme.colors.primary} />
                  <Text style={styles.sectionTitle}>Dados do Aluno (Padrão JSON)</Text>
                </View>

                {/* Campo: Matrícula */}
                <AppInput
                  label="Matrícula do Aluno *"
                  placeholder="Ex: 2.026.300.001"
                  value={matricula}
                  onChangeText={handleMatriculaChange}
                  keyboardType="numeric"
                  maxLength={13}
                  helperText="Chave única lógica do estudante (RN11). Formato oficial: X.XXX.XXX.XXX"
                />

                {/* Campo: Nome Completo */}
                <AppInput
                  label="Nome Completo do Aluno *"
                  placeholder="Ex: ALICE SOARES DE OLIVEIRA"
                  value={nomeCompleto}
                  onChangeText={handleNomeChange}
                  autoCapitalize="characters"
                  helperText="Nome completo do discente em caixa alta."
                />
              </View>

              {/* Informações Complementares Opcionais */}
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="people-outline" size={18} color={Theme.colors.textSecondary} />
                  <Text style={styles.sectionTitle}>Responsável (Opcional)</Text>
                </View>

                <AppInput
                  label="Nome do Responsável (Opcional)"
                  placeholder="Ex: Maria Soares de Oliveira"
                  value={responsavelNome}
                  onChangeText={setResponsavelNome}
                  autoCapitalize="words"
                />

                <AppInput
                  label="Telefone / Contato do Responsável (Opcional)"
                  placeholder="Ex: (62) 99999-9999"
                  value={responsavelContato}
                  onChangeText={setResponsavelContato}
                  keyboardType="phone-pad"
                />
              </View>
            </ScrollView>

            {/* Rodapé com botões de ação */}
            <View
              style={[
                styles.footerActions,
                { paddingBottom: Math.max(insets.bottom, 16) },
              ]}
            >
              <AppButton
                title="Cancelar"
                variant="outline"
                onPress={onClose}
                disabled={submitting}
                style={styles.cancelBtn}
                accessibilityLabel="Cancelar cadastro de aluno"
              />

              <AppButton
                title={submitting ? 'Cadastrando...' : 'Cadastrar Aluno'}
                variant="primary"
                onPress={handleSalvar}
                loading={submitting}
                disabled={submitting || !matricula.trim() || !nomeCompleto.trim()}
                style={styles.saveBtn}
                accessibilityLabel="Salvar e cadastrar discente na turma"
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  keyboardAvoid: {
    width: '100%',
    maxHeight: '92%',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Theme.colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    width: '100%',
    maxHeight: '100%',
    paddingBottom: 0,
    ...Theme.shadows.card,
  },
  handleRow: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  handleBar: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: Theme.colors.border,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Theme.spacing.lg,
    paddingBottom: Theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
  },
  headerTitleCol: {
    flex: 1,
    paddingRight: 8,
  },
  headerTitle: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
  },
  scrollContent: {
    padding: Theme.spacing.lg,
    gap: Theme.spacing.md,
  },
  turmaMetaCard: {
    backgroundColor: Theme.colors.primaryTint,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.primary + '30',
  },
  turmaMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  turmaMetaItem: {
    flex: 1,
    alignItems: 'center',
  },
  turmaMetaDivider: {
    width: 1,
    height: 28,
    backgroundColor: Theme.colors.primary + '30',
  },
  turmaMetaLabel: {
    fontSize: Theme.typography.sizes.xxs,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
    letterSpacing: 0.5,
  },
  turmaMetaValue: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primaryDark,
    marginTop: 2,
  },
  erroBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.colors.dangerBg,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.danger + '40',
  },
  erroText: {
    flex: 1,
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.danger,
    lineHeight: 18,
  },
  sectionCard: {
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    gap: Theme.spacing.sm,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: Theme.spacing.lg,
    paddingTop: Theme.spacing.md,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderLight,
    backgroundColor: Theme.colors.surface,
  },
  cancelBtn: {
    flex: 1,
  },
  saveBtn: {
    flex: 1.5,
  },
});
