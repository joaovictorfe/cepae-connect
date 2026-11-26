import React from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Theme } from '../../constants/theme';
import { AppButton } from '../common/AppButton';
import {
  ImportacaoProgress,
  ImportacaoResultado,
} from '../../services/importacaoTurmasService';

export interface ImportacaoProgressModalProps {
  visible: boolean;
  progress: ImportacaoProgress | null;
  resultado: ImportacaoResultado | null;
  erro: string | null;
  onConcluir: () => void;
  onFecharErro: () => void;
}

export function ImportacaoProgressModal({
  visible,
  progress,
  resultado,
  erro,
  onConcluir,
  onFecharErro,
}: ImportacaoProgressModalProps) {
  const isProcessando = visible && !resultado && !erro;
  const etapaAtual = progress?.etapa || 1;
  const percentual = progress?.percentual || 0;

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      statusBarTranslucent={true}
      onRequestClose={() => {
        // Bloqueia fechamento acidental enquanto o cadastro estiver em andamento
        if (erro) {
          onFecharErro();
        } else if (resultado) {
          onConcluir();
        }
      }}
    >
      <View style={styles.overlay}>
        <View style={styles.cardContainer}>
          {/* ESTADO: ERRO */}
          {Boolean(erro) && (
            <View style={styles.stateWrapper}>
              <View style={[styles.iconCircle, { backgroundColor: Theme.colors.dangerBg }]}>
                <Ionicons name="alert-circle" size={36} color={Theme.colors.danger} />
              </View>

              <Text style={styles.cardTitle}>Falha na Importação</Text>
              <Text style={styles.cardSubtitle}>
                Ocorreu um problema ao validar ou processar os dados do arquivo.
              </Text>

              <View style={styles.errorAlertBox}>
                <Ionicons
                  name="information-circle-outline"
                  size={20}
                  color={Theme.colors.danger}
                  style={styles.errorAlertIcon}
                />
                <Text style={styles.errorAlertText}>{erro}</Text>
              </View>

              <AppButton
                title="Fechar e Corrigir"
                variant="primary"
                onPress={onFecharErro}
                style={styles.actionButton}
              />
            </View>
          )}

          {/* ESTADO: SUCESSO */}
          {!erro && Boolean(resultado) && (
            <View style={styles.stateWrapper}>
              <View style={[styles.iconCircle, { backgroundColor: Theme.colors.successBg }]}>
                <Ionicons name="checkmark-circle" size={38} color={Theme.colors.success} />
              </View>

              <Text style={styles.cardTitle}>Importação Concluída!</Text>
              <Text style={styles.cardSubtitle}>
                Todas as turmas e discentes foram processados e persistidos no sistema.
              </Text>

              <View style={styles.summaryContainer}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryValue}>{resultado?.turmasIdentificadas}</Text>
                  <Text style={styles.summaryLabel}>Turmas</Text>
                  <Text style={styles.summarySub}>
                    {resultado?.turmasCriadas} novas • {resultado?.turmasReutilizadas} reutilizadas
                  </Text>
                </View>

                <View style={styles.summaryDivider} />

                <View style={styles.summaryItem}>
                  <Text style={styles.summaryValue}>{resultado?.alunosTotal}</Text>
                  <Text style={styles.summaryLabel}>Alunos</Text>
                  <Text style={styles.summarySub}>
                    {resultado?.alunosNovos} novos • {resultado?.alunosAtualizados} atualizados
                  </Text>
                </View>
              </View>

              <AppButton
                title="Concluir"
                variant="primary"
                onPress={onConcluir}
                style={styles.actionButton}
              />
            </View>
          )}

          {/* ESTADO: PROCESSANDO EM ANDAMENTO */}
          {isProcessando && (
            <View style={styles.stateWrapper}>
              <View style={[styles.iconCircle, { backgroundColor: Theme.colors.informativeBg }]}>
                <Ionicons name="cloud-upload" size={32} color={Theme.colors.primary} />
              </View>

              <Text style={styles.cardTitle}>Cadastrando Turmas e Alunos</Text>
              <Text style={styles.cardSubtitle}>
                Importando registros a partir do arquivo JSON da escola.
              </Text>

              {/* Banner de Aviso de Bloqueio */}
              <View style={styles.warningAlertBox}>
                <Ionicons name="lock-closed" size={18} color="#B45309" style={{ marginRight: 8 }} />
                <Text style={styles.warningAlertText}>
                  Não saia desta tela enquanto o cadastro estiver em andamento.
                </Text>
              </View>

              {/* Barra de Progresso Geral */}
              <View style={styles.progressBarSection}>
                <View style={styles.progressBarRow}>
                  <Text style={styles.progressLabelText}>{progress?.mensagem || 'Processando...'}</Text>
                  <Text style={styles.progressPercentText}>{percentual}%</Text>
                </View>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${Math.min(100, Math.max(5, percentual))}%` }]} />
                </View>
              </View>

              {/* Etapas Detalhadas */}
              <View style={styles.stepsContainer}>
                {/* ETAPA 1 */}
                <View style={styles.stepRow}>
                  <View style={styles.stepIconBox}>
                    {etapaAtual > 1 ? (
                      <Ionicons name="checkmark-circle" size={22} color={Theme.colors.success} />
                    ) : etapaAtual === 1 ? (
                      <ActivityIndicator size="small" color={Theme.colors.primary} />
                    ) : (
                      <Ionicons name="ellipse-outline" size={20} color={Theme.colors.placeholder} />
                    )}
                  </View>
                  <View style={styles.stepTexts}>
                    <Text
                      style={[
                        styles.stepTitle,
                        etapaAtual === 1 && styles.stepTitleActive,
                        etapaAtual > 1 && styles.stepTitleCompleted,
                      ]}
                    >
                      1. Identificação das Turmas
                    </Text>
                    <Text style={styles.stepSub}>
                      {etapaAtual > 1
                        ? `${progress?.turmasIdentificadas || 0} turma(s) processada(s)`
                        : etapaAtual === 1
                        ? progress?.mensagem || 'Mapeando turmas...'
                        : 'Aguardando início'}
                    </Text>
                  </View>
                </View>

                {/* ETAPA 2 */}
                <View style={styles.stepRow}>
                  <View style={styles.stepIconBox}>
                    {etapaAtual > 2 ? (
                      <Ionicons name="checkmark-circle" size={22} color={Theme.colors.success} />
                    ) : etapaAtual === 2 ? (
                      <ActivityIndicator size="small" color={Theme.colors.primary} />
                    ) : (
                      <Ionicons name="ellipse-outline" size={20} color={Theme.colors.placeholder} />
                    )}
                  </View>
                  <View style={styles.stepTexts}>
                    <Text
                      style={[
                        styles.stepTitle,
                        etapaAtual === 2 && styles.stepTitleActive,
                        etapaAtual > 2 && styles.stepTitleCompleted,
                      ]}
                    >
                      2. Verificação dos Alunos
                    </Text>
                    <Text style={styles.stepSub}>
                      {etapaAtual > 2
                        ? `${progress?.alunosTotal || 0} discentes validados (${progress?.alunosNovos || 0} novos)`
                        : etapaAtual === 2
                        ? `${progress?.alunosProcessados || 0} de ${progress?.alunosTotal || 0} verificados`
                        : 'Aguardando etapa anterior'}
                    </Text>
                  </View>
                </View>

                {/* ETAPA 3 */}
                <View style={styles.stepRow}>
                  <View style={styles.stepIconBox}>
                    {etapaAtual > 3 ? (
                      <Ionicons name="checkmark-circle" size={22} color={Theme.colors.success} />
                    ) : etapaAtual === 3 ? (
                      <ActivityIndicator size="small" color={Theme.colors.primary} />
                    ) : (
                      <Ionicons name="ellipse-outline" size={20} color={Theme.colors.placeholder} />
                    )}
                  </View>
                  <View style={styles.stepTexts}>
                    <Text
                      style={[
                        styles.stepTitle,
                        etapaAtual === 3 && styles.stepTitleActive,
                        etapaAtual > 3 && styles.stepTitleCompleted,
                      ]}
                    >
                      3. Associação às Turmas
                    </Text>
                    <Text style={styles.stepSub}>
                      {etapaAtual > 3
                        ? 'Todos os alunos vinculados com sucesso'
                        : etapaAtual === 3
                        ? `${progress?.alunosProcessados || 0} de ${progress?.alunosTotal || 0} gravados`
                        : 'Aguardando etapa anterior'}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Theme.spacing.lg,
  },
  cardContainer: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.xl,
    padding: Theme.spacing.xl,
    ...Theme.shadows.floating,
  },
  stateWrapper: {
    alignItems: 'center',
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Theme.spacing.md,
  },
  cardTitle: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    textAlign: 'center',
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    marginBottom: Theme.spacing.md,
    lineHeight: 18,
  },
  warningAlertBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: Theme.borderRadius.md,
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: Theme.spacing.sm,
    marginBottom: Theme.spacing.md,
  },
  warningAlertText: {
    flex: 1,
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: '#92400E',
    lineHeight: 16,
  },
  progressBarSection: {
    width: '100%',
    marginBottom: Theme.spacing.md,
  },
  progressBarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  progressLabelText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    flex: 1,
    marginRight: 8,
  },
  progressPercentText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  progressTrack: {
    width: '100%',
    height: 8,
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Theme.colors.primary,
    borderRadius: 4,
  },
  stepsContainer: {
    width: '100%',
    backgroundColor: Theme.colors.surfaceAlt,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: Theme.spacing.sm,
  },
  stepIconBox: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Theme.spacing.xs,
    marginTop: 2,
  },
  stepTexts: {
    flex: 1,
  },
  stepTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textSecondary,
  },
  stepTitleActive: {
    color: Theme.colors.primary,
    fontWeight: Theme.typography.weights.bold,
  },
  stepTitleCompleted: {
    color: Theme.colors.textPrimary,
  },
  stepSub: {
    fontSize: Theme.typography.sizes.xxs,
    color: Theme.colors.textMuted,
    marginTop: 2,
  },
  errorAlertBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Theme.colors.dangerBg,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.lg,
  },
  errorAlertIcon: {
    marginRight: 8,
    marginTop: 2,
  },
  errorAlertText: {
    flex: 1,
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.danger,
    lineHeight: 18,
  },
  summaryContainer: {
    flexDirection: 'row',
    backgroundColor: Theme.colors.surfaceAlt,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    width: '100%',
    marginBottom: Theme.spacing.lg,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: 1,
    backgroundColor: Theme.colors.border,
    marginHorizontal: Theme.spacing.sm,
  },
  summaryValue: {
    fontSize: Theme.typography.sizes.xxl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  summaryLabel: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    marginTop: 2,
  },
  summarySub: {
    fontSize: Theme.typography.sizes.xxs,
    color: Theme.colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
  },
  actionButton: {
    width: '100%',
    minHeight: Theme.spacing.minTouchTarget,
  },
});
