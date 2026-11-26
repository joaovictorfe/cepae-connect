import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EmptyState } from '../../../components/common/EmptyState';
import { FloatingActionButton } from '../../../components/common/FloatingActionButton';
import { HeaderBar } from '../../../components/common/HeaderBar';
import { LoadingOverlay } from '../../../components/common/LoadingOverlay';
import { ImportacaoHorariosModal } from '../../../components/turmas/ImportacaoHorariosModal';
import { ImportacaoProgressModal } from '../../../components/turmas/ImportacaoProgressModal';
import { Theme } from '../../../constants/theme';
import {
  ImportacaoHorariosProgress,
  ImportacaoHorariosResultado,
  importacaoHorariosService,
} from '../../../services/importacaoHorariosService';
import {
  ImportacaoProgress,
  ImportacaoResultado,
  importacaoTurmasService,
} from '../../../services/importacaoTurmasService';
import { readAndParseStudentJsonFile } from '../../../services/studentJsonParser';
import { turmasService } from '../../../services/turmasService';
import { Turma } from '../../../types/turma';

export default function GerenciarTurmasCoordScreen() {
  const router = useRouter();

  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [fabMenuVisible, setFabMenuVisible] = useState(false);

  // Modal de Progresso da Importação em Lote (JSON Turmas/Alunos)
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [importProgress, setImportProgress] = useState<ImportacaoProgress | null>(null);
  const [importResultado, setImportResultado] = useState<ImportacaoResultado | null>(null);
  const [importErro, setImportErro] = useState<string | null>(null);

  // Modal de Progresso da Importação de Horários (PDF)
  const [horariosModalVisible, setHorariosModalVisible] = useState(false);
  const [horariosProgress, setHorariosProgress] = useState<ImportacaoHorariosProgress | null>(null);
  const [horariosResultado, setHorariosResultado] = useState<ImportacaoHorariosResultado | null>(null);
  const [horariosErro, setHorariosErro] = useState<string | null>(null);
  const [ultimoPdfHorarios, setUltimoPdfHorarios] = useState<{
    uri: string;
    name: string;
    turmaAlvoId?: string;
  } | null>(null);

  /**
   * Dispara a seleção de arquivo .json e executa o fluxo completo de importação
   */
  const handleCadastrarTurmaViaJson = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/json'],
        copyToCacheDirectory: true,
      });

      if (res.canceled || !res.assets || res.assets.length === 0) {
        return;
      }

      const file = res.assets[0];

      if (file.name && !file.name.toLowerCase().endsWith('.json')) {
        Alert.alert(
          'Arquivo Inválido',
          'O arquivo selecionado deve possuir a extensão .json contendo o lote de alunos da escola.'
        );
        return;
      }

      setImportModalVisible(true);
      setImportProgress(null);
      setImportResultado(null);
      setImportErro(null);

      const parsedRecords = await readAndParseStudentJsonFile(file.uri);

      const resultado = await importacaoTurmasService.importarTurmasEAlunos(
        parsedRecords,
        (progresso: ImportacaoProgress) => setImportProgress(progresso),
        'coordenacao'
      );

      setImportResultado(resultado);
      await carregarTurmas();
    } catch (err: any) {
      console.error('Erro na importação de JSON:', err);
      let mensagem = err?.message || 'Falha inesperada ao processar o arquivo de discentes.';
      if (
        mensagem.toLowerCase().includes('missing or insufficient permissions') ||
        mensagem.toLowerCase().includes('permission-denied')
      ) {
        mensagem =
          'Permissão negada no banco de dados. O perfil logado não possui privilégios de Coordenação ou a sessão expirou.';
      }
      setImportErro(mensagem);
    }
  };

  const handleConcluirImportacao = () => {
    setImportModalVisible(false);
    setImportProgress(null);
    setImportResultado(null);
    setImportErro(null);
  };

  const handleFecharErroImportacao = () => {
    setImportModalVisible(false);
    setImportProgress(null);
    setImportResultado(null);
    setImportErro(null);
  };

  const executarImportacaoHorariosPdf = async (uri: string, fileName: string, turmaAlvoId?: string) => {
    setHorariosProgress(null);
    setHorariosResultado(null);
    setHorariosErro(null);
    setHorariosModalVisible(true);

    try {
      const resultado = await importacaoHorariosService.importarHorariosDePdf(
        uri,
        fileName,
        (progress) => setHorariosProgress(progress),
        'coordenacao',
        turmaAlvoId
      );

      setHorariosResultado(resultado);
    } catch (err: any) {
      let mensagem = err?.message || 'Falha inesperada ao processar o PDF de horários.';
      if (
        mensagem.toLowerCase().includes('missing or insufficient permissions') ||
        mensagem.toLowerCase().includes('permission-denied')
      ) {
        mensagem =
          'Permissão negada no banco de dados. O perfil logado não possui privilégios de Coordenação ou a sessão expirou.';
      }
      setHorariosErro(mensagem);
    }
  };

  const handleImportarHorariosViaPdf = async (turmaAlvoId?: string) => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf'],
        copyToCacheDirectory: true,
      });

      if (res.canceled || !res.assets || res.assets.length === 0) {
        return;
      }

      const file = res.assets[0];
      const fileName = file.name || 'Horario_Aulas.pdf';

      if (file.name && !file.name.toLowerCase().endsWith('.pdf')) {
        Alert.alert(
          'Arquivo Incompatível',
          'O arquivo selecionado deve estar no formato PDF (.pdf) contendo os horários das aulas.'
        );
        return;
      }

      setUltimoPdfHorarios({ uri: file.uri, name: fileName, turmaAlvoId });
      await executarImportacaoHorariosPdf(file.uri, fileName, turmaAlvoId);
    } catch (err: any) {
      setHorariosErro(err?.message || 'Falha ao selecionar o arquivo PDF.');
      setHorariosModalVisible(true);
    }
  };

  const handleTentarNovamenteHorarios = async () => {
    if (!ultimoPdfHorarios) return;
    await executarImportacaoHorariosPdf(
      ultimoPdfHorarios.uri,
      ultimoPdfHorarios.name,
      ultimoPdfHorarios.turmaAlvoId
    );
  };

  const handleConcluirHorarios = async () => {
    setHorariosModalVisible(false);
    setHorariosProgress(null);
    setHorariosResultado(null);
    setHorariosErro(null);
    await carregarTurmas();
  };

  const handleFecharErroHorarios = () => {
    setHorariosModalVisible(false);
    setHorariosProgress(null);
    setHorariosResultado(null);
    setHorariosErro(null);
  };

  const carregarTurmas = async () => {
    try {
      setLoading(true);
      const dados = await turmasService.getTurmas();
      setTurmas(dados);
    } catch (err) {
      console.error('Erro ao carregar turmas:', err);
    } finally {
      setLoading(false);
    }
  };

  // Recarrega as turmas toda vez que a tela ganha foco
  useFocusEffect(
    useCallback(() => {
      carregarTurmas();
    }, [])
  );

  const turmasFiltradas = useMemo(() => {
    return turmas.filter((t) =>
      t.nome.toLowerCase().includes(busca.toLowerCase()) ||
      (t.nivel && t.nivel.toLowerCase().includes(busca.toLowerCase())) ||
      (t.sala && t.sala.toLowerCase().includes(busca.toLowerCase()))
    );
  }, [turmas, busca]);

  return (
    <View style={styles.container}>
      <HeaderBar showLogo />

      {loading ? (
        <LoadingOverlay message="Carregando turmas cadastradas..." />
      ) : (
        <FlatList
          data={turmasFiltradas}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={styles.scrollHeaderBox}>
              <Text style={styles.headerTitle}>Turmas</Text>
              <Text style={styles.headerSubtitle}>
                Gerenciamento de classes, discentes e horários
              </Text>

              <View style={styles.searchBar}>
                <Ionicons
                  name="search"
                  size={20}
                  color={Theme.colors.placeholder}
                  style={styles.searchIcon}
                />
                <TextInput
                  placeholder="Buscar por turma, nível ou sala..."
                  placeholderTextColor={Theme.colors.placeholder}
                  value={busca}
                  onChangeText={setBusca}
                  style={styles.searchInput}
                  accessibilityLabel="Campo de busca de turmas"
                />
                {Boolean(busca) && (
                  <Pressable
                    onPress={() => setBusca('')}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="close-circle" size={18} color={Theme.colors.placeholder} />
                  </Pressable>
                )}
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.itemPadding}>
              <EmptyState
                title="Nenhuma turma cadastrada"
                description="Utilize o botão abaixo para importar o arquivo de turmas e alunos da escola."
                iconName="people-outline"
              />
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.itemPadding}>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/(coord)/turma/detalhes' as any,
                    params: { id: item.id },
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`Ver detalhes e discentes da turma ${item.nome}`}
                style={({ pressed }) => [styles.classCard, pressed && styles.pressed]}
              >
                <View style={styles.classIconCircle}>
                  <Ionicons name="people" size={24} color={Theme.colors.primary} />
                </View>

                <View style={styles.classInfo}>
                  <Text style={styles.className}>{item.nome}</Text>
                  <Text style={styles.classDetails}>
                    {item.nivel ? `${item.nivel} • ` : ''}{item.quantidadeAlunos} alunos
                  </Text>
                  {Boolean(item.sala) && (
                    <Text style={styles.classSala}>Sala: {item.sala}</Text>
                  )}
                  {Boolean(item.horarioData) && (
                    <Text style={styles.classHorario}>Horário: {item.horarioData}</Text>
                  )}
                </View>

                <Ionicons name="chevron-forward" size={20} color={Theme.colors.textSecondary} />
              </Pressable>
            </View>
          )}
        />
      )}

      {/* Botão Flutuante Único (FAB) com Ações Mescladas */}
      <FloatingActionButton
        iconName="add"
        onPress={() => setFabMenuVisible(true)}
        accessibilityLabel="Abrir menu de ações de turmas e horários"
      />

      {/* Modal de Ações do FAB (Importar Horários e Cadastrar Turma) */}
      <Modal
        visible={fabMenuVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setFabMenuVisible(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setFabMenuVisible(false)}
        >
          <View style={styles.fabMenuCard}>
            <View style={styles.fabMenuHeader}>
              <Text style={styles.fabMenuTitle}>Ações de Turmas</Text>
              <Pressable
                onPress={() => setFabMenuVisible(false)}
                hitSlop={8}
                style={styles.fabMenuCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Fechar menu de ações"
              >
                <Ionicons name="close" size={20} color={Theme.colors.textSecondary} />
              </Pressable>
            </View>

            {/* Opção 1: Importar Horários */}
            <Pressable
              style={({ pressed }) => [
                styles.fabMenuOption,
                pressed && styles.fabMenuOptionPressed,
              ]}
              onPress={() => {
                setFabMenuVisible(false);
                setTimeout(() => {
                  handleImportarHorariosViaPdf();
                }, 150);
              }}
              accessibilityRole="button"
              accessibilityLabel="Importar horários de aulas via PDF"
            >
              <View style={[styles.fabMenuIconCircle, { backgroundColor: '#EEF2FF' }]}>
                <Ionicons name="calendar-outline" size={22} color={Theme.colors.primary} />
              </View>
              <View style={styles.fabMenuOptionTextWrapper}>
                <Text style={styles.fabMenuOptionTitle}>Importar Horários</Text>
                <Text style={styles.fabMenuOptionSubtitle}>
                  Extrair quadros de aulas, disciplinas e docentes via PDF
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
            </Pressable>

            {/* Opção 2: Cadastrar Turma */}
            <Pressable
              style={({ pressed }) => [
                styles.fabMenuOption,
                pressed && styles.fabMenuOptionPressed,
              ]}
              onPress={() => {
                setFabMenuVisible(false);
                setTimeout(() => {
                  handleCadastrarTurmaViaJson();
                }, 150);
              }}
              accessibilityRole="button"
              accessibilityLabel="Cadastrar turma via arquivo JSON"
            >
              <View style={[styles.fabMenuIconCircle, { backgroundColor: '#DCFCE7' }]}>
                <Ionicons name="cloud-upload-outline" size={22} color="#15803D" />
              </View>
              <View style={styles.fabMenuOptionTextWrapper}>
                <Text style={styles.fabMenuOptionTitle}>Cadastrar Turma</Text>
                <Text style={styles.fabMenuOptionSubtitle}>
                  Importar lote de turmas e discentes via arquivo JSON
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Modal Bloqueante de Progresso da Importação em Lote (JSON) */}
      <ImportacaoProgressModal
        visible={importModalVisible}
        progress={importProgress}
        resultado={importResultado}
        erro={importErro}
        onConcluir={handleConcluirImportacao}
        onFecharErro={handleFecharErroImportacao}
      />

      {/* Modal Bloqueante de Progresso da Importação de Horários (PDF) */}
      <ImportacaoHorariosModal
        visible={horariosModalVisible}
        progress={horariosProgress}
        resultado={horariosResultado}
        erro={horariosErro}
        onConcluir={handleConcluirHorarios}
        onFecharErro={handleFecharErroHorarios}
        onTentarNovamente={ultimoPdfHorarios ? handleTentarNovamenteHorarios : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  scrollHeaderBox: {
    backgroundColor: Theme.colors.surface,
    paddingHorizontal: Theme.spacing.md,
    paddingTop: Theme.spacing.md,
    paddingBottom: Theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
    marginBottom: Theme.spacing.md,
  },
  headerTitle: {
    fontSize: Theme.typography.sizes.xxl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    marginBottom: Theme.spacing.md,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.borderRadius.md,
    paddingHorizontal: Theme.spacing.md,
    minHeight: 44,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  searchIcon: {
    marginRight: Theme.spacing.xs,
  },
  searchInput: {
    flex: 1,
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textPrimary,
    paddingVertical: 6,
  },
  listContent: {
    paddingBottom: 110,
  },
  itemPadding: {
    paddingHorizontal: Theme.spacing.md,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  fabMenuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    paddingBottom: 24,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 8,
  },
  fabMenuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    marginBottom: 4,
  },
  fabMenuTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  fabMenuCloseBtn: {
    padding: 4,
  },
  fabMenuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 12,
  },
  fabMenuOptionPressed: {
    backgroundColor: '#F3F4F6',
  },
  fabMenuIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabMenuOptionTextWrapper: {
    flex: 1,
  },
  fabMenuOptionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  fabMenuOptionSubtitle: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
    lineHeight: 15,
  },
  classCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  classIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Theme.spacing.md,
  },
  classInfo: {
    flex: 1,
  },
  className: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  classDetails: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  classSala: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.primary,
    fontWeight: Theme.typography.weights.medium,
    marginTop: 2,
  },
  classHorario: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.success,
    fontWeight: Theme.typography.weights.medium,
    marginTop: 2,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
});
