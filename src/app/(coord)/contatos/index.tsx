import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { contatosService } from '../../../services/contatosService';
import { Contato } from '../../../types/contato';
import { HeaderBar } from '../../../components/common/HeaderBar';
import { AppButton } from '../../../components/common/AppButton';
import { AppInput } from '../../../components/common/AppInput';
import { FloatingActionButton } from '../../../components/common/FloatingActionButton';
import { EmptyState } from '../../../components/common/EmptyState';
import { Theme } from '../../../constants/theme';

export default function GestaoContatosScreen() {
  const router = useRouter();

  const [contatos, setContatos] = useState<Contato[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busca, setBusca] = useState('');

  // Modal State (Criação e Edição)
  const [modalVisible, setModalVisible] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [setor, setSetor] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [telefone, setTelefone] = useState('');
  const [email, setEmail] = useState('');
  const [horarioAtendimento, setHorarioAtendimento] = useState('');
  const [descricao, setDescricao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erroModal, setErroModal] = useState<string | null>(null);

  const carregarContatos = async () => {
    try {
      const dados = await contatosService.getContatos();
      setContatos(dados);
    } catch (err) {
      console.error('Erro ao carregar contatos administrativos:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    carregarContatos();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    carregarContatos();
  };

  const contatosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return contatos;

    return contatos.filter((c) => {
      const matchSetor = c.setor.toLowerCase().includes(termo);
      const matchResp = c.responsavel?.toLowerCase().includes(termo);
      const matchTel = c.telefone.includes(termo) || (c.ramal && c.ramal.includes(termo));
      const matchEmail = c.email.toLowerCase().includes(termo);
      const matchDesc = c.descricao?.toLowerCase().includes(termo);
      return Boolean(matchSetor || matchResp || matchTel || matchEmail || matchDesc);
    });
  }, [contatos, busca]);

  const handleAbrirCriar = () => {
    setEditandoId(null);
    setSetor('');
    setResponsavel('');
    setTelefone('');
    setEmail('');
    setHorarioAtendimento('');
    setDescricao('');
    setErroModal(null);
    setModalVisible(true);
  };

  const handleAbrirEditar = (item: Contato) => {
    setEditandoId(item.id);
    setSetor(item.setor);
    setResponsavel(item.responsavel || '');
    setTelefone(item.telefone);
    setEmail(item.email);
    setHorarioAtendimento(item.horarioAtendimento || '');
    setDescricao(item.descricao || '');
    setErroModal(null);
    setModalVisible(true);
  };

  const handleSalvar = async () => {
    const setorLimpo = setor.trim();
    const telLimpo = telefone.trim();
    const emailLimpo = email.trim();

    if (!setorLimpo) {
      setErroModal('Informe o setor ou departamento do contato.');
      return;
    }
    if (!telLimpo && !emailLimpo) {
      setErroModal('Informe pelo menos um meio de contato (telefone ou e-mail).');
      return;
    }

    setSalvando(true);
    setErroModal(null);

    try {
      const dadosContato = {
        setor: setorLimpo,
        responsavel: responsavel.trim() || undefined,
        telefone: telLimpo || '',
        email: emailLimpo ? emailLimpo.toLowerCase() : '',
        horarioAtendimento: horarioAtendimento.trim() || undefined,
        descricao: descricao.trim() || undefined,
      };

      if (editandoId) {
        await contatosService.atualizarContato(editandoId, dadosContato, 'coordenacao');
      } else {
        await contatosService.salvarContato(dadosContato, 'coordenacao');
      }

      setModalVisible(false);
      await carregarContatos();
    } catch (err: any) {
      setErroModal(err?.message || 'Falha ao salvar contato administrativo.');
    } finally {
      setSalvando(false);
    }
  };

  const handleConfirmarExcluir = (item: Contato) => {
    Alert.alert(
      'Excluir Contato',
      `Tem certeza de que deseja remover o contato do setor "${item.setor}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              await contatosService.excluirContato(item.id, 'coordenacao');
              await carregarContatos();
            } catch (err: any) {
              Alert.alert('Erro', err?.message || 'Não foi possível excluir o contato.');
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <HeaderBar
        title="Contatos Administrativos"
        subtitle="Setores e Canais de Atendimento"
        onBack={() => router.back()}
      />

      {/* Barra de Pesquisa */}
      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Ionicons
            name="search-outline"
            size={20}
            color={Theme.colors.placeholder}
            style={styles.searchIcon}
          />
          <TextInput
            placeholder="Buscar por setor, responsável, telefone ou e-mail..."
            placeholderTextColor={Theme.colors.placeholder}
            value={busca}
            onChangeText={setBusca}
            style={styles.searchInput}
          />
          {Boolean(busca) && (
            <Pressable
              onPress={() => setBusca('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Limpar busca"
            >
              <Ionicons name="close-circle" size={18} color={Theme.colors.placeholder} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Indicador de Quantidade */}
      <View style={styles.summaryBar}>
        <Text style={styles.summaryText}>
          {contatosFiltrados.length}{' '}
          {contatosFiltrados.length === 1
            ? 'contato cadastrado'
            : 'contatos cadastrados'}
        </Text>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Theme.colors.primary} />
          <Text style={styles.loadingText}>Carregando contatos administrativos...</Text>
        </View>
      ) : (
        <FlatList
          data={contatosFiltrados}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Theme.colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState
              title={busca ? 'Nenhum contato encontrado' : 'Nenhum contato cadastrado'}
              description={
                busca
                  ? 'Verifique o termo digitado ou limpe a busca para listar todos os setores.'
                  : 'Toque no botão "+" abaixo para cadastrar o primeiro contato administrativo da instituição.'
              }
              iconName="call-outline"
              actionTitle={busca ? undefined : '+ Novo Contato'}
              onAction={busca ? undefined : handleAbrirCriar}
            />
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              {/* Header do Card com Ícones no Canto Superior Direito */}
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View style={styles.setorIconBox}>
                    <Ionicons name="business" size={18} color={Theme.colors.primary} />
                  </View>
                  <Text style={styles.setorTitle} numberOfLines={2}>
                    {item.setor}
                  </Text>
                </View>

                {/* Ícones de Editar e Excluir no Canto Superior Direito */}
                <View style={styles.topActionsRow}>
                  <Pressable
                    onPress={() => handleAbrirEditar(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar contato do setor ${item.setor}`}
                    style={styles.actionIconBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="create-outline" size={16} color={Theme.colors.primary} />
                  </Pressable>

                  <Pressable
                    onPress={() => handleConfirmarExcluir(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Excluir contato do setor ${item.setor}`}
                    style={[styles.actionIconBtn, styles.deleteIconBtn]}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="trash-outline" size={16} color={Theme.colors.danger} />
                  </Pressable>
                </View>
              </View>

              {/* Informações do Contato */}
              <View style={styles.cardBody}>
                {Boolean(item.responsavel) && (
                  <View style={styles.infoRow}>
                    <Ionicons
                      name="person-outline"
                      size={15}
                      color={Theme.colors.textSecondary}
                      style={styles.infoIcon}
                    />
                    <Text style={styles.infoLabel}>Responsável:</Text>
                    <Text style={styles.infoValue}>{item.responsavel}</Text>
                  </View>
                )}

                {Boolean(item.telefone) && (
                  <View style={styles.infoRow}>
                    <Ionicons
                      name="call-outline"
                      size={15}
                      color={Theme.colors.textSecondary}
                      style={styles.infoIcon}
                    />
                    <Text style={styles.infoLabel}>Telefone:</Text>
                    <Text style={styles.infoValue}>
                      {item.telefone}
                      {item.ramal ? ` (Ramal: ${item.ramal})` : ''}
                    </Text>
                  </View>
                )}

                {Boolean(item.email) && (
                  <View style={styles.infoRow}>
                    <Ionicons
                      name="mail-outline"
                      size={15}
                      color={Theme.colors.textSecondary}
                      style={styles.infoIcon}
                    />
                    <Text style={styles.infoLabel}>E-mail:</Text>
                    <Text style={styles.infoValue}>{item.email}</Text>
                  </View>
                )}

                {Boolean(item.horarioAtendimento) && (
                  <View style={styles.infoRow}>
                    <Ionicons
                      name="time-outline"
                      size={15}
                      color={Theme.colors.textSecondary}
                      style={styles.infoIcon}
                    />
                    <Text style={styles.infoLabel}>Horário:</Text>
                    <Text style={styles.infoValue}>{item.horarioAtendimento}</Text>
                  </View>
                )}

                {Boolean(item.descricao) && (
                  <View style={styles.descBox}>
                    <Text style={styles.descText}>{item.descricao}</Text>
                  </View>
                )}
              </View>
            </View>
          )}
        />
      )}

      {/* Botão Flutuante para Adição (FAB) */}
      <FloatingActionButton
        onPress={handleAbrirCriar}
        accessibilityLabel="Cadastrar novo contato administrativo"
      />

      {/* Modal para Inserir / Editar Elementos */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderTitleRow}>
              {/* Ícone remetendo a contatos e administração (não mais o "+") */}
              <View style={styles.modalIconBox}>
                <Ionicons
                  name={editandoId ? 'create-outline' : 'business'}
                  size={18}
                  color={Theme.colors.primary}
                />
              </View>
              <Text style={styles.modalTitle}>
                {editandoId ? 'Editar Contato' : 'Novo Contato Administrativo'}
              </Text>
            </View>
            <Pressable
              onPress={() => setModalVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Fechar modal"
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
            {Boolean(erroModal) && (
              <View style={styles.errorAlert} accessibilityRole="alert">
                <Ionicons
                  name="alert-circle"
                  size={18}
                  color={Theme.colors.urgent}
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.errorAlertText}>{erroModal}</Text>
              </View>
            )}

            <View style={styles.formSection}>
              <AppInput
                label="Setor / Departamento *"
                placeholder="Ex: Coordenação Pedagógica"
                value={setor}
                onChangeText={(text) => {
                  setSetor(text);
                  if (erroModal) setErroModal(null);
                }}
              />

              <AppInput
                label="Nome do Responsável / Titular"
                placeholder="Ex: Prof. Carlos Eduardo"
                value={responsavel}
                onChangeText={setResponsavel}
              />

              {/* Campo de Telefone (opcional, mas pelo menos um deve ser informado) */}
              <AppInput
                label="Telefone / Contato (Opcional)"
                placeholder="Ex: (62) 3521-1200"
                keyboardType="phone-pad"
                value={telefone}
                onChangeText={(text) => {
                  setTelefone(text);
                  if (erroModal) setErroModal(null);
                }}
              />

              <AppInput
                label="E-mail de Atendimento (Opcional)"
                placeholder="Ex: setor@cepae.ufg.br"
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (erroModal) setErroModal(null);
                }}
              />

              <AppInput
                label="Horário de Atendimento"
                placeholder="Ex: 07:30 às 17:00 (Segunda a Sexta)"
                value={horarioAtendimento}
                onChangeText={setHorarioAtendimento}
              />

              <AppInput
                label="Descrição / Atribuições do Setor"
                placeholder="Ex: Matrículas, declarações, transferências e certidões."
                multiline
                numberOfLines={3}
                value={descricao}
                onChangeText={setDescricao}
              />
            </View>

            {/* Botões da Modal com tamanhos perfeitamente alinhados */}
            <View style={styles.modalButtonsRow}>
              <View style={styles.modalButtonCol}>
                <AppButton
                  title="Cancelar"
                  variant="outline"
                  onPress={() => setModalVisible(false)}
                />
              </View>
              <View style={styles.modalButtonCol}>
                <AppButton
                  title={editandoId ? 'Salvar' : 'Cadastrar'}
                  onPress={handleSalvar}
                  loading={salvando}
                />
              </View>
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
  searchSection: {
    backgroundColor: Theme.colors.surface,
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: Theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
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
  summaryBar: {
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: Theme.spacing.xs,
    backgroundColor: Theme.colors.surfaceMuted,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
  },
  summaryText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.typography.weights.medium,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Theme.spacing.xl,
    gap: 12,
  },
  loadingText: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
  },
  listContent: {
    padding: Theme.spacing.md,
    paddingBottom: 90, // Espaço para o FloatingActionButton
  },
  card: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
    gap: 8,
  },
  cardHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  setorIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Theme.colors.informativeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setorTitle: {
    flex: 1,
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  topActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Theme.colors.informativeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteIconBtn: {
    backgroundColor: '#FEE2E2',
  },
  cardBody: {
    marginTop: Theme.spacing.sm,
    gap: 6,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  infoIcon: {
    width: 18,
  },
  infoLabel: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textSecondary,
    minWidth: 80,
  },
  infoValue: {
    flex: 1,
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textPrimary,
  },
  descBox: {
    backgroundColor: Theme.colors.surfaceMuted,
    padding: Theme.spacing.sm,
    borderRadius: Theme.borderRadius.sm,
    marginTop: 4,
  },
  descText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    lineHeight: 18,
  },
  // Estilos da Modal
  modalContainer: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: Theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
    backgroundColor: Theme.colors.surface,
  },
  modalHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalIconBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Theme.colors.informativeBg,
    alignItems: 'center',
    justifyContent: 'center',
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
    padding: Theme.spacing.md,
    paddingBottom: Theme.spacing.xxl,
  },
  errorAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.sm,
    marginBottom: Theme.spacing.md,
  },
  errorAlertText: {
    flex: 1,
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.urgent,
  },
  formSection: {
    gap: 4,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: Theme.spacing.lg,
  },
  modalButtonCol: {
    flex: 1,
  },
});
