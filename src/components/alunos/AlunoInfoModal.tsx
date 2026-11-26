import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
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
import { alunosService, StatusAcessoResponsavel } from '../../services/alunosService';
import { Aluno } from '../../types/aluno';
import { AppButton } from '../common/AppButton';
import { AppInput } from '../common/AppInput';

export interface AlunoInfoModalProps {
  visible: boolean;
  aluno: Aluno | null;
  onClose: () => void;
  onAlunoAtualizado?: (alunoAtualizado: Aluno) => void;
  onAlunoExcluido?: (alunoId: string) => void;
}

/**
 * Extrai o primeiro nome de um nome completo (ex: "LUCAS SILVA" -> "LUCAS").
 */
function extrairPrimeiroNome(nomeCompleto?: string): string {
  if (!nomeCompleto) return '';
  const partes = nomeCompleto.trim().split(/\s+/);
  return partes[0] || '';
}

/**
 * Extrai as 2 iniciais do aluno (primeiro nome e segundo nome) para o avatar.
 * Exemplo: "Lucas silva" -> "LS".
 */
function extrairIniciaisAluno(nomeCompleto?: string): string {
  if (!nomeCompleto) return 'AL';
  const preposicoes = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);
  const partes = nomeCompleto
    .trim()
    .split(/\s+/)
    .filter((p) => Boolean(p) && !preposicoes.has(p.toLowerCase()));

  if (partes.length === 0) return 'AL';
  if (partes.length === 1) {
    const limpo = partes[0].replace(/[^a-zA-ZÀ-ÿ]/g, '');
    return (limpo.slice(0, 2) || 'AL').toUpperCase();
  }
  const p1 = partes[0][0] || '';
  const p2 = partes[1][0] || '';
  return (p1 + p2).toUpperCase();
}

/**
 * Modal com informações do aluno (estilo Bottom Sheet).
 * - Fixa embaixo e ocupando toda a porção horizontal.
 * - Dados cadastrais editáveis: Nome do Aluno e Matrícula.
 * - Status de acesso dos responsáveis com credenciais de login (matrícula e senha inicial).
 * - Botão Salvar habilitado apenas se houver alterações no nome ou matrícula.
 */
export function AlunoInfoModal({
  visible,
  aluno,
  onClose,
  onAlunoAtualizado,
  onAlunoExcluido,
}: AlunoInfoModalProps) {
  const insets = useSafeAreaInsets();

  // Campos de edição cadastral
  const [nome, setNome] = useState('');
  const [matricula, setMatricula] = useState('');

  // Status de acesso do responsável no aplicativo
  const [statusAcesso, setStatusAcesso] = useState<StatusAcessoResponsavel | null>(null);
  const [loadingAcesso, setLoadingAcesso] = useState(false);

  // Estados de submissão e feedback
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Valores originais para detecção de alterações (dirty state)
  const [initialNome, setInitialNome] = useState('');
  const [initialMatricula, setInitialMatricula] = useState('');

  // Inicializa o formulário sempre que o discente selecionado mudar ou o modal abrir
  useEffect(() => {
    if (visible && aluno) {
      const nomeBase = aluno.nomeCompleto || aluno.nome || '';
      const matriculaBase = aluno.matricula || '';

      setNome(nomeBase);
      setMatricula(matriculaBase);

      setInitialNome(nomeBase);
      setInitialMatricula(matriculaBase);

      setErro(null);
      setSalvando(false);

      carregarStatusAcesso(matriculaBase, aluno.id);
    } else {
      setStatusAcesso(null);
      setErro(null);
    }
  }, [visible, aluno]);

  const carregarStatusAcesso = async (mat: string, alunoId?: string) => {
    setLoadingAcesso(true);
    try {
      const res = await alunosService.getStatusAcessoResponsavel(mat, alunoId);
      setStatusAcesso(res);
    } catch (err) {
      console.warn('Erro ao carregar status do responsável:', err);
      setStatusAcesso({ utilizouApp: false });
    } finally {
      setLoadingAcesso(false);
    }
  };

  // Cálculo de alteração: O botão Salvar só fica habilitado se houver modificação real
  const alteracoes = useMemo(() => {
    const nomeMudou = nome.trim() !== initialNome.trim();
    const matriculaMudou = matricula.trim() !== initialMatricula.trim();

    const valido = nome.trim().length > 0 && matricula.trim().length > 0;
    const temAlteracao = nomeMudou || matriculaMudou;

    return {
      nomeMudou,
      matriculaMudou,
      podeSalvar: temAlteracao && valido,
    };
  }, [nome, matricula, initialNome, initialMatricula]);

  // Senha inicial padrão: primeiro nome do aluno em maiúsculas
  const senhaPadrao = useMemo(() => {
    return extrairPrimeiroNome(nome || aluno?.nomeCompleto || aluno?.nome).toUpperCase();
  }, [nome, aluno]);

  const handleSalvar = async () => {
    if (!aluno) return;

    if (!nome.trim() || !matricula.trim()) {
      setErro('Nome e matrícula são campos obrigatórios.');
      return;
    }

    setSalvando(true);
    setErro(null);

    try {
      const dadosAtualizados: Partial<Aluno> = {
        nomeCompleto: nome.trim(),
        matricula: matricula.trim(),
      };

      const alunoSalvo = await alunosService.atualizarAluno(
        aluno.id,
        dadosAtualizados,
        'coordenacao'
      );

      if (onAlunoAtualizado) {
        onAlunoAtualizado(alunoSalvo);
      }

      Alert.alert(
        'Dados Atualizados',
        'As informações do aluno foram salvas com sucesso.',
        [{ text: 'OK', onPress: onClose }]
      );
    } catch (err: any) {
      setErro(err?.message || 'Falha ao salvar alterações do aluno.');
    } finally {
      setSalvando(false);
    }
  };

  const handleExcluirAluno = () => {
    if (!aluno) return;

    const nomeAluno = aluno.nomeCompleto || aluno.nome || 'Estudante';
    const matAluno = aluno.matricula;

    Alert.alert(
      'Excluir Aluno',
      `Deseja realmente remover o aluno "${nomeAluno}" (Matrícula: ${matAluno})?\n\nEsta ação excluirá o estudante do sistema e atualizará o total de alunos da turma. Esta ação não pode ser desfeita.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir Aluno',
          style: 'destructive',
          onPress: async () => {
            setExcluindo(true);
            try {
              await alunosService.excluirAluno(aluno.id, 'coordenacao');
              if (onAlunoExcluido) {
                onAlunoExcluido(aluno.id);
              }
              onClose();
              Alert.alert('Sucesso', `O discente "${nomeAluno}" foi removido com sucesso.`);
            } catch (err: any) {
              Alert.alert('Erro ao excluir', err?.message || 'Falha ao remover o discente.');
            } finally {
              setExcluindo(false);
            }
          },
        },
      ]
    );
  };

  if (!aluno) return null;

  const iniciais = extrairIniciaisAluno(nome || aluno.nomeCompleto);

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
          accessibilityLabel="Fechar modal de informações do aluno"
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

            {/* Header da Modal */}
            <View style={styles.header}>
              <View style={styles.headerTitleCol}>
                <Text style={styles.headerTitle}>Informações do Aluno</Text>
              </View>

              <Pressable
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Fechar modal de informações do aluno"
              >
                <Ionicons name="close" size={22} color={Theme.colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Badge de Identidade do Aluno */}
              <View style={styles.alunoHeroBox}>
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarText}>{iniciais}</Text>
                </View>
                <View style={styles.alunoHeroTexts}>
                  <Text style={styles.alunoHeroNome} numberOfLines={2}>
                    {aluno.nomeCompleto || aluno.nome}
                  </Text>
                  <View style={styles.alunoHeroMetaRow}>
                    <View style={styles.turmaPill}>
                      <Ionicons name="school-outline" size={13} color={Theme.colors.primary} />
                      <Text style={styles.turmaPillText}>
                        {aluno.turmaNome || 'Sem turma'}
                      </Text>
                    </View>
                    <View style={styles.statusPill}>
                      <View style={styles.statusDot} />
                      <Text style={styles.statusPillText}>
                        {aluno.ativo ? 'Matrícula Ativa' : 'Inativo'}
                      </Text>
                    </View>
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

              {/* SESSÃO 1: CAMPOS EDITÁVEIS (NOME E MATRÍCULA) */}
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="create-outline" size={18} color={Theme.colors.primary} />
                  <Text style={styles.sectionTitle}>Dados Cadastrais</Text>
                </View>

                {/* Campo 1: Nome do Aluno */}
                <AppInput
                  label="Nome Completo do Aluno"
                  placeholder="Ex: LUCAS SILVA PEREIRA"
                  value={nome}
                  onChangeText={(val) => {
                    setNome(val);
                    if (erro) setErro(null);
                  }}
                  autoCapitalize="words"
                  leftIcon={
                    <Ionicons
                      name="person-outline"
                      size={18}
                      color={Theme.colors.placeholder}
                    />
                  }
                />

                {/* Campo 2: Matrícula */}
                <AppInput
                  label="Matrícula"
                  placeholder="Ex: 2.022.300.120"
                  value={matricula}
                  onChangeText={(val) => {
                    setMatricula(val);
                    if (erro) setErro(null);
                  }}
                  autoCapitalize="none"
                  leftIcon={
                    <Ionicons
                      name="card-outline"
                      size={18}
                      color={Theme.colors.placeholder}
                    />
                  }
                />
              </View>

              {/* SESSÃO 2: DADOS DOS PAIS / RESPONSÁVEIS */}
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="people-outline" size={18} color={Theme.colors.primary} />
                  <Text style={styles.sectionTitle}>Acesso dos Pais / Responsáveis</Text>
                </View>

                {loadingAcesso ? (
                  <View style={styles.loadingAcessoBox}>
                    <ActivityIndicator size="small" color={Theme.colors.primary} />
                    <Text style={styles.loadingAcessoText}>
                      Verificando se algum responsável já acessou o app...
                    </Text>
                  </View>
                ) : statusAcesso?.utilizouApp ? (
                  /* CASO 1: RESPONSÁVEL JÁ FEZ LOGIN NO APLICATIVO */
                  <View style={styles.statusResponsavelAtivoCard}>
                    <View style={styles.statusResponsavelHeader}>
                      <View style={styles.statusBadgeIconSuccess}>
                        <Ionicons
                          name="checkmark-circle"
                          size={20}
                          color={Theme.colors.success}
                        />
                      </View>
                      <View style={styles.statusResponsavelHeaderText}>
                        <Text style={styles.statusResponsavelTitleSuccess}>
                          Responsável ativo no aplicativo
                        </Text>
                        <Text style={styles.statusResponsavelSubSuccess}>
                          Já efetuou login com as credenciais deste discente
                        </Text>
                      </View>
                    </View>

                    <View style={styles.dadosRespDivider} />

                    <View style={styles.dadosRespLista}>
                      <View style={styles.dadosRespItem}>
                        <Ionicons
                          name="person-circle-outline"
                          size={18}
                          color={Theme.colors.textSecondary}
                        />
                        <View style={styles.dadosRespTextCol}>
                          <Text style={styles.dadosRespLabel}>Nome do Responsável:</Text>
                          <Text style={styles.dadosRespValor}>
                            {statusAcesso.dadosResponsavel?.nome ||
                              aluno.responsavelNome ||
                              'Responsável'}
                          </Text>
                        </View>
                      </View>

                      {Boolean(statusAcesso.dadosResponsavel?.email) && (
                        <View style={styles.dadosRespItem}>
                          <Ionicons
                            name="mail-outline"
                            size={18}
                            color={Theme.colors.textSecondary}
                          />
                          <View style={styles.dadosRespTextCol}>
                            <Text style={styles.dadosRespLabel}>E-mail Cadastrado:</Text>
                            <Text style={styles.dadosRespValor}>
                              {statusAcesso.dadosResponsavel?.email}
                            </Text>
                          </View>
                        </View>
                      )}

                      {Boolean(
                        statusAcesso.dadosResponsavel?.telefone ||
                          aluno.responsavelContato
                      ) && (
                        <View style={styles.dadosRespItem}>
                          <Ionicons
                            name="call-outline"
                            size={18}
                            color={Theme.colors.textSecondary}
                          />
                          <View style={styles.dadosRespTextCol}>
                            <Text style={styles.dadosRespLabel}>Telefone / Contato:</Text>
                            <Text style={styles.dadosRespValor}>
                              {statusAcesso.dadosResponsavel?.telefone ||
                                aluno.responsavelContato}
                            </Text>
                          </View>
                        </View>
                      )}

                      {Boolean(statusAcesso.dadosResponsavel?.ultimoAcesso) && (
                        <View style={styles.dadosRespItem}>
                          <Ionicons
                            name="time-outline"
                            size={18}
                            color={Theme.colors.textSecondary}
                          />
                          <View style={styles.dadosRespTextCol}>
                            <Text style={styles.dadosRespLabel}>Último Acesso:</Text>
                            <Text style={styles.dadosRespValor}>
                              {statusAcesso.dadosResponsavel?.ultimoAcesso}
                            </Text>
                          </View>
                        </View>
                      )}
                    </View>
                  </View>
                ) : (
                  /* CASO 2: RESPONSÁVEL AINDA NÃO UTILIZA O APP */
                  <View style={styles.statusResponsavelInativoCard}>
                    <View style={styles.statusResponsavelHeader}>
                      <View style={styles.statusBadgeIconWarning}>
                        <Ionicons
                          name="alert-circle-outline"
                          size={22}
                          color="#D97706"
                        />
                      </View>
                      <View style={styles.statusResponsavelHeaderText}>
                        <Text style={styles.statusResponsavelTitleWarning}>
                          Responsável ainda não utiliza o app
                        </Text>
                        <Text style={styles.statusResponsavelSubWarning}>
                          Nenhum login registrado no aplicativo com esta matrícula
                        </Text>
                      </View>
                    </View>

                    {/* Dados cadastrais da ficha escolar, se existirem */}
                    {Boolean(aluno.responsavelNome) && (
                      <View style={styles.fichaEscolarBox}>
                        <Text style={styles.fichaEscolarTitulo}>
                          Dados Registrados na Secretaria:
                        </Text>
                        <Text style={styles.fichaEscolarValor}>
                          • Responsável: {aluno.responsavelNome}
                        </Text>
                        {Boolean(aluno.responsavelContato) && (
                          <Text style={styles.fichaEscolarValor}>
                            • Contato: {aluno.responsavelContato}
                          </Text>
                        )}
                      </View>
                    )}

                    {/* Cartão de instruções para a coordenação orientar a família */}
                    <View style={styles.credenciaisOrientacaoBox}>
                      <View style={styles.orientacaoHeader}>
                        <Ionicons
                          name="key-outline"
                          size={16}
                          color={Theme.colors.primary}
                        />
                        <Text style={styles.orientacaoTitle}>
                          Credenciais de Acesso
                        </Text>
                      </View>

                      <View style={styles.credencialRow}>
                        <Text style={styles.credencialLabel}>Identificador / Login:</Text>
                        <Text style={styles.credencialValor} selectable>
                          {matricula}
                        </Text>
                      </View>

                      <View style={styles.credencialRow}>
                        <Text style={styles.credencialLabel}>Senha Inicial:</Text>
                        <Text style={styles.credencialValor} selectable>
                          {senhaPadrao}
                        </Text>
                      </View>

                      <Text style={styles.orientacaoNota}>
                        Para acessar o aplicativo, os responsáveis utilizam a matrícula como identificador e o primeiro nome do aluno em letras maiúsculas como senha inicial.
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              {/* SESSÃO 3: REMOVER ALUNO (Exclusivo Coordenação) */}
              <View style={styles.dangerZoneBox}>
                <View style={styles.dangerZoneHeader}>
                  <Ionicons name="trash-outline" size={18} color={Theme.colors.danger} />
                  <Text style={styles.dangerZoneTitle}>Remover Aluno</Text>
                </View>
                <Text style={styles.dangerZoneDesc}>
                  Ao excluir o discente, seu registro e vínculo com a turma serão excluídos permanentemente.
                </Text>
                <Pressable
                  onPress={handleExcluirAluno}
                  disabled={excluindo || salvando}
                  style={({ pressed }) => [
                    styles.dangerZoneBtn,
                    pressed && styles.dangerZoneBtnPressed,
                    (excluindo || salvando) && styles.dangerZoneBtnDisabled,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Remover discente ${aluno.nomeCompleto || aluno.nome}`}
                >
                  {excluindo ? (
                    <ActivityIndicator size="small" color={Theme.colors.danger} />
                  ) : (
                    <>
                      <Ionicons name="trash-outline" size={16} color={Theme.colors.danger} />
                      <Text style={styles.dangerZoneBtnText}>Excluir Aluno do Sistema</Text>
                    </>
                  )}
                </Pressable>
              </View>
            </ScrollView>

            {/* SESSÃO 3: BOTTOM / BOTÃO SALVAR */}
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
                disabled={salvando}
                style={styles.cancelBtn}
                accessibilityLabel="Cancelar e fechar informações do aluno"
              />

              <AppButton
                title={salvando ? 'Salvando...' : 'Salvar'}
                variant="primary"
                onPress={handleSalvar}
                loading={salvando}
                disabled={!alteracoes.podeSalvar || salvando}
                style={[
                  styles.saveBtn,
                  !alteracoes.podeSalvar && styles.saveBtnDisabled,
                ]}
                accessibilityLabel="Salvar alterações do aluno"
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
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    width: '100%',
    maxHeight: '100%',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 12,
    display: 'flex',
    flexDirection: 'column',
  },
  handleRow: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 2,
  },
  handleBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Theme.colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Theme.spacing.lg,
    paddingTop: Theme.spacing.sm,
    paddingBottom: Theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
  },
  headerTitleCol: {
    flex: 1,
    marginRight: Theme.spacing.sm,
  },
  headerTitle: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: Theme.spacing.lg,
    paddingBottom: Theme.spacing.md,
  },
  alunoHeroBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceAlt,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Theme.colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Theme.spacing.md,
    flexShrink: 0,
  },
  avatarText: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primaryDark,
  },
  alunoHeroTexts: {
    flex: 1,
    minWidth: 0,
  },
  alunoHeroNome: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  alunoHeroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  turmaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    gap: 4,
  },
  turmaPillText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.primaryDark,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    gap: 5,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Theme.colors.success,
  },
  statusPillText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.success,
  },
  erroBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.dangerBg,
    borderRadius: Theme.borderRadius.sm,
    padding: Theme.spacing.sm,
    gap: 8,
    marginBottom: Theme.spacing.md,
  },
  erroText: {
    flex: 1,
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.danger,
    fontWeight: Theme.typography.weights.medium,
  },
  sectionCard: {
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Theme.spacing.sm,
  },
  sectionTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  loadingAcessoBox: {
    paddingVertical: Theme.spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingAcessoText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textMuted,
  },
  statusResponsavelAtivoCard: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: Theme.borderRadius.sm,
    padding: Theme.spacing.md,
  },
  statusResponsavelInativoCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: Theme.borderRadius.sm,
    padding: Theme.spacing.md,
  },
  statusResponsavelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusBadgeIconSuccess: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadgeIconWarning: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusResponsavelHeaderText: {
    flex: 1,
  },
  statusResponsavelTitleSuccess: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: '#15803D',
  },
  statusResponsavelSubSuccess: {
    fontSize: Theme.typography.sizes.xs,
    color: '#166534',
    marginTop: 2,
  },
  statusResponsavelTitleWarning: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: '#B45309',
  },
  statusResponsavelSubWarning: {
    fontSize: Theme.typography.sizes.xs,
    color: '#92400E',
    marginTop: 2,
  },
  dadosRespDivider: {
    height: 1,
    backgroundColor: '#DCFCE7',
    marginVertical: Theme.spacing.sm,
  },
  dadosRespLista: {
    gap: 8,
  },
  dadosRespItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  dadosRespTextCol: {
    flex: 1,
  },
  dadosRespLabel: {
    fontSize: Theme.typography.sizes.xxs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textMuted,
    textTransform: 'uppercase',
  },
  dadosRespValor: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
  },
  fichaEscolarBox: {
    marginTop: Theme.spacing.sm,
    padding: Theme.spacing.sm,
    backgroundColor: '#FEF3C7',
    borderRadius: Theme.borderRadius.sm,
  },
  fichaEscolarTitulo: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    color: '#92400E',
    marginBottom: 2,
  },
  fichaEscolarValor: {
    fontSize: Theme.typography.sizes.xs,
    color: '#78350F',
    marginTop: 2,
  },
  credenciaisOrientacaoBox: {
    marginTop: Theme.spacing.sm,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: Theme.borderRadius.sm,
    padding: Theme.spacing.sm,
  },
  orientacaoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  orientacaoTitle: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primaryDark,
  },
  credencialRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  credencialLabel: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
  },
  credencialValor: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  orientacaoNota: {
    fontSize: Theme.typography.sizes.xxs,
    color: Theme.colors.textMuted,
    marginTop: 6,
    lineHeight: 14,
  },
  dangerZoneBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    borderWidth: 1,
    borderColor: '#FECACA',
    marginTop: Theme.spacing.xs,
    marginBottom: Theme.spacing.md,
  },
  dangerZoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  dangerZoneTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.danger,
  },
  dangerZoneDesc: {
    fontSize: Theme.typography.sizes.xs,
    color: '#991B1B',
    lineHeight: 16,
    marginBottom: Theme.spacing.sm,
  },
  dangerZoneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: Theme.colors.danger,
    borderRadius: Theme.borderRadius.md,
    paddingVertical: 10,
    paddingHorizontal: Theme.spacing.md,
  },
  dangerZoneBtnPressed: {
    backgroundColor: '#FEE2E2',
  },
  dangerZoneBtnDisabled: {
    opacity: 0.5,
  },
  dangerZoneBtnText: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.danger,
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
    flex: 1.4,
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
});
