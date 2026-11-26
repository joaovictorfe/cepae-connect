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
import { AulaHorario, DiaSemana } from '../../types/horarioEscolar';
import { AppButton } from '../common/AppButton';
import { AppInput } from '../common/AppInput';

export interface NovoHorarioModalProps {
  visible: boolean;
  diaSemana: DiaSemana;
  turmaNome?: string;
  aulasExistentesNoDia: AulaHorario[];
  onClose: () => void;
  onSalvar: (novaAula: AulaHorario, diaAlvo: DiaSemana) => Promise<void>;
}

const HORARIOS_PADRAO_CEPAE = [
  { inicio: '07:30', fim: '08:15', label: '1ª Aula (07:30 - 08:15)' },
  { inicio: '08:15', fim: '09:00', label: '2ª Aula (08:15 - 09:00)' },
  { inicio: '09:00', fim: '09:45', label: '3ª Aula (09:00 - 09:45)' },
  { inicio: '10:15', fim: '11:00', label: '4ª Aula (10:15 - 11:00)' },
  { inicio: '11:00', fim: '11:45', label: '5ª Aula (11:00 - 11:45)' },
];

const DIAS_SEMANA_OPCOES: DiaSemana[] = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
];

/**
 * Aplica máscara de horário HH:MM
 */
export function formatarMascaraHora(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 4);
  if (digitos.length <= 2) return digitos;
  return `${digitos.slice(0, 2)}:${digitos.slice(2)}`;
}

/**
 * Calcula automaticamente o término somando 45 minutos ao início
 */
export function calcularTerminoPadrao(inicio: string): string {
  const partes = inicio.split(':');
  if (partes.length !== 2) return '';
  const h = parseInt(partes[0], 10);
  const m = parseInt(partes[1], 10);
  if (isNaN(h) || isNaN(m)) return '';

  const totalMinutos = h * 60 + m + 45;
  const fimH = Math.floor(totalMinutos / 60) % 24;
  const fimM = totalMinutos % 60;
  return `${String(fimH).padStart(2, '0')}:${String(fimM).padStart(2, '0')}`;
}

export function NovoHorarioModal({
  visible,
  diaSemana,
  turmaNome,
  aulasExistentesNoDia,
  onClose,
  onSalvar,
}: NovoHorarioModalProps) {
  const insets = useSafeAreaInsets();

  const [diaSelecionado, setDiaSelecionado] = useState<DiaSemana>(diaSemana);
  const [horarioInicio, setHorarioInicio] = useState('');
  const [horarioFim, setHorarioFim] = useState('');
  const [disciplina, setDisciplina] = useState('');
  const [professor, setProfessor] = useState('');
  const [sala, setSala] = useState('');

  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setDiaSelecionado(diaSemana);
      setDisciplina('');
      setProfessor('');
      setSala('');
      setErro(null);
      setSalvando(false);

      // Sugere o próximo horário disponível baseado nos horários já cadastrados
      const horariosUsados = new Set(aulasExistentesNoDia.map((a) => a.horarioInicio));
      const proximoSlot = HORARIOS_PADRAO_CEPAE.find((h) => !horariosUsados.has(h.inicio));
      if (proximoSlot) {
        setHorarioInicio(proximoSlot.inicio);
        setHorarioFim(proximoSlot.fim);
      } else {
        setHorarioInicio('');
        setHorarioFim('');
      }
    }
  }, [visible, diaSemana, aulasExistentesNoDia]);

  const handleInicioChange = (texto: string) => {
    const formatado = formatarMascaraHora(texto);
    setHorarioInicio(formatado);
    if (formatado.length === 5) {
      setHorarioFim(calcularTerminoPadrao(formatado));
    }
    if (erro) setErro(null);
  };

  const handleFimChange = (texto: string) => {
    const formatado = formatarMascaraHora(texto);
    setHorarioFim(formatado);
    if (erro) setErro(null);
  };

  const selecionarPreset = (inicio: string, fim: string) => {
    setHorarioInicio(inicio);
    setHorarioFim(fim);
    if (erro) setErro(null);
  };

  const handleSubmeter = async () => {
    const inicioLimpo = horarioInicio.trim();
    const fimLimpo = horarioFim.trim();
    const discLimpa = disciplina.trim();
    const profLimpo = professor.trim();
    const salaLimpa = sala.trim();

    if (!inicioLimpo || inicioLimpo.length < 5) {
      setErro('Informe o horário de início da aula (formato HH:MM).');
      return;
    }

    if (!fimLimpo || fimLimpo.length < 5) {
      setErro('Informe o horário de término da aula (formato HH:MM).');
      return;
    }

    if (!discLimpa) {
      setErro('Informe o nome da matéria/disciplina.');
      return;
    }

    // Verifica se já existe aula no mesmo horário início para este dia
    const jaExiste = aulasExistentesNoDia.some(
      (a) => a.horarioInicio === inicioLimpo
    );
    if (jaExiste) {
      setErro(`Já existe uma aula cadastrada iniciando às ${inicioLimpo} em ${diaSelecionado}.`);
      return;
    }

    setSalvando(true);
    setErro(null);

    try {
      const novaAula: AulaHorario = {
        horarioInicio: inicioLimpo,
        horarioFim: fimLimpo,
        disciplina: discLimpa,
        professor: profLimpo || 'Não informado',
        sala: salaLimpa || undefined,
      };

      await onSalvar(novaAula, diaSelecionado);
      onClose();
    } catch (err: any) {
      setErro(err?.message || 'Falha ao salvar horário da aula.');
    } finally {
      setSalvando(false);
    }
  };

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
          accessibilityLabel="Fechar modal de novo horário"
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
                <Text style={styles.headerTitle}>Adicionar Horário</Text>
                <Text style={styles.headerSubtitle}>
                  {turmaNome ? `Turma: ${turmaNome} • ` : ''}{diaSelecionado}
                </Text>
              </View>

              <Pressable
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Fechar modal de novo horário"
              >
                <Ionicons name="close" size={22} color={Theme.colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Seletor do Dia da Semana */}
              <View style={styles.diasContainer}>
                <Text style={styles.fieldSectionLabel}>Dia da Semana</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.diasScrollRow}>
                  {DIAS_SEMANA_OPCOES.map((dia) => {
                    const ativo = diaSelecionado === dia;
                    return (
                      <Pressable
                        key={dia}
                        onPress={() => setDiaSelecionado(dia)}
                        style={[styles.diaChip, ativo && styles.diaChipActive]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: ativo }}
                      >
                        <Text style={[styles.diaChipText, ativo && styles.diaChipTextActive]}>
                          {dia.replace('-feira', '')}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Presets de Horários Oficiais do CEPAE (PDF) */}
              <View style={styles.presetsBox}>
                <Text style={styles.fieldSectionLabel}>Horários Oficiais do CEPAE (PDF)</Text>
                <View style={styles.presetsRow}>
                  {HORARIOS_PADRAO_CEPAE.map((preset) => {
                    const ativo = horarioInicio === preset.inicio && horarioFim === preset.fim;
                    const ocupado = aulasExistentesNoDia.some((a) => a.horarioInicio === preset.inicio);
                    return (
                      <Pressable
                        key={preset.inicio}
                        onPress={() => selecionarPreset(preset.inicio, preset.fim)}
                        style={[
                          styles.presetChip,
                          ativo && styles.presetChipActive,
                          ocupado && !ativo && styles.presetChipOcupado,
                        ]}
                        accessibilityRole="button"
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            ativo && styles.presetChipTextActive,
                            ocupado && !ativo && styles.presetChipTextOcupado,
                          ]}
                        >
                          {preset.inicio} - {preset.fim}
                          {ocupado ? ' (Já existe)' : ''}
                        </Text>
                      </Pressable>
                    );
                  })}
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
                <View style={styles.horariosRow}>
                  <View style={styles.horarioCol}>
                    <AppInput
                      label="Início da Aula *"
                      placeholder="07:30"
                      value={horarioInicio}
                      onChangeText={handleInicioChange}
                      keyboardType="numeric"
                      maxLength={5}
                    />
                  </View>
                  <View style={styles.horarioCol}>
                    <AppInput
                      label="Término da Aula *"
                      placeholder="08:15"
                      value={horarioFim}
                      onChangeText={handleFimChange}
                      keyboardType="numeric"
                      maxLength={5}
                    />
                  </View>
                </View>

                {/* Campo: Matéria / Disciplina */}
                <AppInput
                  label="Matéria / Disciplina *"
                  placeholder="Ex: Língua Portuguesa, Matemática..."
                  value={disciplina}
                  onChangeText={(t) => {
                    setDisciplina(t);
                    if (erro) setErro(null);
                  }}
                  autoCapitalize="sentences"
                  helperText="Nome da disciplina (1ª linha da célula no PDF)."
                />

                {/* Campo: Professor / Docente */}
                <AppInput
                  label="Professor(a) / Docente"
                  placeholder="Ex: Profª. Ana Lúcia (Opcional)"
                  value={professor}
                  onChangeText={setProfessor}
                  autoCapitalize="words"
                  helperText="Nome do professor responsável (2ª linha da célula no PDF)."
                />

                {/* Campo: Sala de Aula (Opcional) */}
                <AppInput
                  label="Sala de Aula (Opcional)"
                  placeholder="Ex: Sala 04, Laboratório..."
                  value={sala}
                  onChangeText={setSala}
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
                disabled={salvando}
                style={styles.cancelBtn}
                accessibilityLabel="Cancelar adição de horário"
              />

              <AppButton
                title={salvando ? 'Salvando...' : 'Adicionar Horário'}
                variant="primary"
                onPress={handleSubmeter}
                loading={salvando}
                disabled={salvando || !horarioInicio.trim() || !disciplina.trim()}
                style={styles.saveBtn}
                accessibilityLabel="Confirmar e salvar horário de aula"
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
  fieldSectionLabel: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textSecondary,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  diasContainer: {
    marginBottom: 4,
  },
  diasScrollRow: {
    gap: 8,
    paddingVertical: 2,
  },
  diaChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Theme.borderRadius.pill,
    backgroundColor: Theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  diaChipActive: {
    backgroundColor: Theme.colors.primary,
    borderColor: Theme.colors.primary,
  },
  diaChipText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textPrimary,
  },
  diaChipTextActive: {
    color: '#FFFFFF',
    fontWeight: Theme.typography.weights.bold,
  },
  presetsBox: {
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.sm,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.sm,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  presetChipActive: {
    backgroundColor: Theme.colors.primaryTint,
    borderColor: Theme.colors.primary,
  },
  presetChipOcupado: {
    backgroundColor: '#F3F4F6',
    borderColor: '#E5E7EB',
  },
  presetChipText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textPrimary,
  },
  presetChipTextActive: {
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primaryDark,
  },
  presetChipTextOcupado: {
    color: Theme.colors.textMuted,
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
  horariosRow: {
    flexDirection: 'row',
    gap: 12,
  },
  horarioCol: {
    flex: 1,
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
