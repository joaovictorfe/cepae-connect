import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { useTurmas } from '../../hooks/useTurmas';
import { comunicadosService, ordenarComunicadosMaisRecentesPrimeiro } from '../../services/comunicadosService';
import { Comunicado, EscopoComunicado, CategoriaComunicado } from '../../types/comunicado';
import { HeaderBar } from '../../components/common/HeaderBar';
import { ComunicadoCard } from '../../components/common/ComunicadoCard';
import { SeletorImagemComunicado, MetaImagemComunicado } from '../../components/common/SeletorImagemComunicado';
import { AppButton } from '../../components/common/AppButton';
import { AppInput } from '../../components/common/AppInput';
import { FloatingActionButton } from '../../components/common/FloatingActionButton';
import { LoadingOverlay } from '../../components/common/LoadingOverlay';
import { EmptyState } from '../../components/common/EmptyState';
import { Theme } from '../../constants/theme';

export default function GerenciarComunicadosCoordScreen() {
  const user = useAuthStore((s) => s.user);
  const { turmas } = useTurmas();

  const [comunicados, setComunicados] = useState<Comunicado[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busca, setBusca] = useState('');

  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [titulo, setTitulo] = useState('');
  const [conteudo, setConteudo] = useState('');
  const [imagemUrl, setImagemUrl] = useState<string | null>(null);
  const [imagemMeta, setImagemMeta] = useState<MetaImagemComunicado | null>(null);
  const [escopo, setEscopo] = useState<EscopoComunicado>('Geral');
  const [categoria, setCategoria] = useState<CategoriaComunicado>('Informativo');
  const [turmasSelecionadas, setTurmasSelecionadas] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregarComunicados = async () => {
    try {
      const data = await comunicadosService.getAllComunicados('coordenacao');
      setComunicados([...data]);
    } catch (err) {
      console.error('Erro ao buscar comunicados:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    carregarComunicados();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    carregarComunicados();
  };

  const comunicadosFiltrados = useMemo(() => {
    const filtrados = comunicados.filter((c) =>
      c.titulo.toLowerCase().includes(busca.toLowerCase()) ||
      c.conteudo.toLowerCase().includes(busca.toLowerCase())
    );
    return ordenarComunicadosMaisRecentesPrimeiro(filtrados);
  }, [comunicados, busca]);

  const handleToggleTurma = (id: string) => {
    setTurmasSelecionadas((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleTodasTurmas = () => {
    if (turmasSelecionadas.length === turmas.length) {
      setTurmasSelecionadas([]);
    } else {
      setTurmasSelecionadas(turmas.map((t) => t.id));
    }
  };

  const abrirModalCriacao = () => {
    setEditandoId(null);
    setTitulo('');
    setConteudo('');
    setImagemUrl(null);
    setImagemMeta(null);
    setEscopo('Geral');
    setCategoria('Informativo');
    setTurmasSelecionadas(turmas[0]?.id ? [turmas[0].id] : []);
    setErro(null);
    setModalVisible(true);
  };

  const abrirModalEdicao = (item: Comunicado) => {
    setEditandoId(item.id);
    setTitulo(item.titulo);
    setConteudo(item.conteudo);
    setImagemUrl(item.imagemUrl || null);
    setImagemMeta(null);
    setEscopo(item.escopo);
    setCategoria(item.categoria || 'Informativo');
    const ids =
      item.turmasIds && item.turmasIds.length > 0
        ? item.turmasIds
        : item.turmaId
        ? [item.turmaId]
        : turmas[0]?.id
        ? [turmas[0].id]
        : [];
    setTurmasSelecionadas(ids);
    setErro(null);
    setModalVisible(true);
  };

  const handleSalvar = async () => {
    if (!titulo.trim() || !conteudo.trim()) {
      setErro('Informe o título e o conteúdo da publicação.');
      return;
    }

    if (escopo === 'Turma' && turmasSelecionadas.length === 0) {
      setErro('Selecione pelo menos uma turma de destino para este comunicado.');
      return;
    }

    setSalvando(true);
    setErro(null);

    try {
      const turmasObj = turmas.filter((t) => turmasSelecionadas.includes(t.id));
      const turmasNomes = turmasObj.map((t) => t.nome);
      const turmasIds = turmasSelecionadas;

      if (editandoId) {
        await comunicadosService.atualizarComunicado(
          editandoId,
          {
            titulo: titulo.trim(),
            conteudo: conteudo.trim(),
            escopo,
            categoria,
            imagemUrl: imagemUrl || null,
            ...(escopo === 'Turma'
              ? {
                  turmasIds,
                  turmasNomes,
                  turmaId: turmasIds[0],
                  turmaNome: turmasNomes.join(', '),
                }
              : {}),
          },
          'coordenacao'
        );
      } else {
        await comunicadosService.criarComunicado(
          {
            titulo: titulo.trim(),
            conteudo: conteudo.trim(),
            escopo,
            categoria,
            imagemUrl: imagemUrl || undefined,
            ...(escopo === 'Turma'
              ? {
                  turmasIds,
                  turmasNomes,
                  turmaId: turmasIds[0],
                  turmaNome: turmasNomes.join(', '),
                }
              : {}),
            autorId: user?.uid || 'coord',
            autorNome: user?.nome || 'Coordenação CEPAE',
            importante: categoria === 'Urgente',
          },
          'coordenacao'
        );
      }

      setModalVisible(false);
      await carregarComunicados();
    } catch (err: any) {
      console.error('Erro ao salvar comunicado:', err);
      const rawMsg = String(err?.message || '');
      let mensagemAmigavel =
        'Não foi possível salvar o comunicado. Verifique as informações e tente novamente.';

      if (rawMsg.includes('RN04')) {
        mensagemAmigavel = 'Apenas a coordenação possui permissão para gerenciar comunicados.';
      } else if (
        rawMsg.toLowerCase().includes('permission') ||
        rawMsg.toLowerCase().includes('permissão')
      ) {
        mensagemAmigavel =
          'Permissão negada no banco de dados. Verifique se sua sessão com e-mail institucional está ativa.';
      } else if (
        rawMsg.toLowerCase().includes('network') ||
        rawMsg.toLowerCase().includes('unavailable') ||
        rawMsg.toLowerCase().includes('conexão')
      ) {
        mensagemAmigavel =
          'Falha de comunicação com o servidor. Verifique sua conexão com a internet e tente novamente.';
      }

      setErro(mensagemAmigavel);
    } finally {
      setSalvando(false);
    }
  };

  const handleExcluir = (id: string) => {
    Alert.alert(
      'Excluir Comunicado',
      'Tem certeza de que deseja remover este comunicado permanentemente?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              await comunicadosService.excluirComunicado(id, 'coordenacao');
              await carregarComunicados();
            } catch (err: any) {
              console.error('Erro ao excluir comunicado:', err);
              Alert.alert(
                'Falha na Exclusão',
                'Não foi possível remover o comunicado. Verifique sua conexão e tente novamente.'
              );
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <HeaderBar showLogo />

      {loading ? (
        <LoadingOverlay message="Carregando comunicados..." />
      ) : (
        <FlatList
          data={comunicadosFiltrados}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Theme.colors.primary]}
              tintColor={Theme.colors.primary}
            />
          }
          ListHeaderComponent={
            <View style={styles.scrollHeaderBox}>
              <Text style={styles.headerTitle}>Gerenciar Comunicados</Text>
              <Text style={styles.headerSubtitle}>
                Publique avisos gerais ou segmentados por turma.
              </Text>

              {/* Search Bar */}
              <View style={styles.searchBar}>
                <Ionicons
                  name="search-outline"
                  size={20}
                  color={Theme.colors.placeholder}
                  style={styles.searchIcon}
                />
                <TextInput
                  placeholder="Buscar comunicados publicados..."
                  placeholderTextColor={Theme.colors.placeholder}
                  value={busca}
                  onChangeText={setBusca}
                  style={styles.searchInput}
                />
                {Boolean(busca) && (
                  <Pressable onPress={() => setBusca('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Ionicons name="close-circle" size={18} color={Theme.colors.placeholder} />
                  </Pressable>
                )}
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.itemPadding}>
              <EmptyState
                title="Nenhum comunicado cadastrado"
                description="Clique no botão flutuante abaixo para criar um novo comunicado."
                iconName="megaphone-outline"
              />
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.itemPadding}>
              <ComunicadoCard
                comunicado={item}
                isAdmin={true}
                onEdit={abrirModalEdicao}
                onDelete={handleExcluir}
              />
            </View>
          )}
        />
      )}

      {/* Floating Action Button (FAB) Figma 23:1644 */}
      <FloatingActionButton
        label="Novo Comunicado"
        onPress={abrirModalCriacao}
        accessibilityLabel="Publicar novo comunicado escolar"
      />

      {/* Create / Edit Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {editandoId ? 'Editar Comunicado' : 'Novo Comunicado'}
            </Text>
            <Pressable
              onPress={() => setModalVisible(false)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={24} color={Theme.colors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.modalScroll}
            keyboardShouldPersistTaps="handled"
          >
            {Boolean(erro) && (
              <View style={styles.modalError}>
                <Ionicons name="alert-circle" size={16} color={Theme.colors.urgent} />
                <Text style={styles.modalErrorText}>{erro}</Text>
              </View>
            )}

            <AppInput
              label="Título do Comunicado"
              placeholder="Ex: Reunião de Pais e Mestres"
              value={titulo}
              onChangeText={setTitulo}
            />

            <AppInput
              label="Conteúdo da Mensagem"
              placeholder="Escreva a mensagem completa..."
              value={conteudo}
              onChangeText={setConteudo}
              multiline
              numberOfLines={4}
              inputStyle={styles.textAreaInput}
            />

            {/* Seletor e compactador on-device de imagem ilustrativa */}
            <SeletorImagemComunicado
              imagemUrl={imagemUrl}
              metaImagem={imagemMeta}
              onImagemSelecionada={(novaUri, meta) => {
                setImagemUrl(novaUri);
                setImagemMeta(meta || null);
              }}
              onErro={(erroMsg) => setErro(erroMsg)}
              disabled={salvando}
            />

            {/* Scope selection */}
            <Text style={styles.fieldLabel}>Escopo de Visibilidade:</Text>
            <View style={styles.rowButtons}>
              <Pressable
                onPress={() => setEscopo('Geral')}
                style={[
                  styles.optionButton,
                  escopo === 'Geral' && styles.optionButtonActive,
                ]}
              >
                <Text
                  style={[
                    styles.optionText,
                    escopo === 'Geral' && styles.optionTextActive,
                  ]}
                >
                  Geral (Toda a Escola)
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setEscopo('Turma')}
                style={[
                  styles.optionButton,
                  escopo === 'Turma' && styles.optionButtonActive,
                ]}
              >
                <Text
                  style={[
                    styles.optionText,
                    escopo === 'Turma' && styles.optionTextActive,
                  ]}
                >
                  Turmas Específicas
                </Text>
              </Pressable>
            </View>

            {escopo === 'Turma' && (
              <View style={styles.turmaSelectBox}>
                <View style={styles.turmaSelectHeader}>
                  <Text style={styles.fieldSubLabel}>
                    Selecione as turmas ({turmasSelecionadas.length} selecionada{turmasSelecionadas.length === 1 ? '' : 's'}):
                  </Text>
                  {turmas.length > 1 && (
                    <Pressable
                      onPress={handleToggleTodasTurmas}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text style={styles.toggleAllText}>
                        {turmasSelecionadas.length === turmas.length
                          ? 'Desmarcar todas'
                          : 'Selecionar todas'}
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View style={styles.turmasGrid}>
                  {turmas.map((t) => {
                    const isSelected = turmasSelecionadas.includes(t.id);
                    return (
                      <Pressable
                        key={t.id}
                        onPress={() => handleToggleTurma(t.id)}
                        style={[
                          styles.turmaOption,
                          isSelected && styles.turmaOptionActive,
                        ]}
                      >
                        <Ionicons
                          name={isSelected ? 'checkbox' : 'square-outline'}
                          size={16}
                          color={isSelected ? '#FFFFFF' : Theme.colors.textSecondary}
                          style={styles.turmaOptionIcon}
                        />
                        <Text
                          style={[
                            styles.turmaOptionText,
                            isSelected && styles.turmaOptionTextActive,
                          ]}
                        >
                          {t.nome}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Category selection */}
            <Text style={styles.fieldLabel}>Categoria do Comunicado:</Text>
            <View style={styles.rowButtons}>
              {(['Informativo', 'Urgente', 'Evento', 'Aviso'] as CategoriaComunicado[]).map(
                (cat) => (
                  <Pressable
                    key={cat}
                    onPress={() => setCategoria(cat)}
                    style={[
                      styles.categoryOption,
                      categoria === cat && styles.categoryOptionActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryOptionText,
                        categoria === cat && styles.categoryOptionTextActive,
                      ]}
                    >
                      {cat}
                    </Text>
                  </Pressable>
                )
              )}
            </View>

            <View style={styles.modalActionButtons}>
              <AppButton
                title={editandoId ? 'Salvar Alterações' : 'Publicar Comunicado'}
                onPress={handleSalvar}
                loading={salvando}
              />
            </View>
          </ScrollView>
        </View>
      </Modal>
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
    paddingBottom: 100, // Espaço para o FAB não cobrir conteúdo
  },
  itemPadding: {
    paddingHorizontal: Theme.spacing.md,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: Theme.colors.surface,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Theme.spacing.lg,
    paddingVertical: Theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
  },
  modalTitle: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  closeBtn: {
    padding: 4,
  },
  modalScroll: {
    padding: Theme.spacing.lg,
  },
  modalError: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.urgentBg,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.md,
    marginBottom: Theme.spacing.md,
    gap: 8,
  },
  modalErrorText: {
    flex: 1,
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.urgent,
    fontWeight: Theme.typography.weights.medium,
  },
  textAreaInput: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  fieldLabel: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    marginTop: Theme.spacing.sm,
    marginBottom: Theme.spacing.xs,
  },
  fieldSubLabel: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginBottom: 6,
  },
  rowButtons: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
    marginBottom: Theme.spacing.md,
  },
  optionButton: {
    flex: 1,
    minWidth: 140,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.borderRadius.md,
    paddingHorizontal: Theme.spacing.sm,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  optionButtonActive: {
    backgroundColor: Theme.colors.primaryTint,
    borderColor: Theme.colors.primary,
  },
  optionText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textSecondary,
  },
  optionTextActive: {
    color: Theme.colors.primary,
    fontWeight: Theme.typography.weights.semiBold,
  },
  turmaSelectBox: {
    marginBottom: Theme.spacing.md,
    backgroundColor: Theme.colors.surfaceMuted,
    padding: Theme.spacing.sm,
    borderRadius: Theme.borderRadius.md,
  },
  turmaSelectHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  toggleAllText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.primary,
    fontWeight: Theme.typography.weights.semiBold,
  },
  turmasGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  turmaOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Theme.borderRadius.md,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  turmaOptionActive: {
    backgroundColor: Theme.colors.primary,
    borderColor: Theme.colors.primary,
  },
  turmaOptionIcon: {
    width: 16,
    marginRight: 6,
    textAlign: 'center',
  },
  turmaOptionText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textPrimary,
    fontWeight: Theme.typography.weights.semiBold,
  },
  turmaOptionTextActive: {
    color: '#FFFFFF',
    fontWeight: Theme.typography.weights.semiBold,
  },
  categoryOption: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Theme.borderRadius.pill,
    backgroundColor: Theme.colors.surfaceMuted,
  },
  categoryOptionActive: {
    backgroundColor: Theme.colors.primary,
  },
  categoryOptionText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.typography.weights.semiBold,
  },
  categoryOptionTextActive: {
    color: '#FFFFFF',
    fontWeight: Theme.typography.weights.semiBold,
  },
  modalActionButtons: {
    marginTop: Theme.spacing.lg,
    marginBottom: Theme.spacing.xl,
  },
});
