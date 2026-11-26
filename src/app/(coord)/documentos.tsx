import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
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
import {
  documentosService,
  identificarTipoLinkDrive,
} from '../../services/documentosService';
import {
  GrupoSecaoDocumentos,
  ItemDocumentoVisualizacao,
  TipoOrigemDocumento,
} from '../../types/documento';
import { ResultadoCompressaoArquivo } from '../../types/arquivoCompactado';
import { HeaderBar } from '../../components/common/HeaderBar';
import { AppButton } from '../../components/common/AppButton';
import { AppInput } from '../../components/common/AppInput';
import { FloatingActionButton } from '../../components/common/FloatingActionButton';
import { LoadingOverlay } from '../../components/common/LoadingOverlay';
import { EmptyState } from '../../components/common/EmptyState';
import { DocumentoCardHorizontal } from '../../components/common/DocumentoCardHorizontal';
import { DocumentoViewerModal } from '../../components/common/DocumentoViewerModal';
import { SeletorArquivoCompactado } from '../../components/common/SeletorArquivoCompactado';
import { Theme } from '../../constants/theme';

type ModalAbaTipo = 'link' | 'local';

export default function GerenciarDocumentosCoordScreen() {
  const router = useRouter();

  const [grupos, setGrupos] = useState<GrupoSecaoDocumentos[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busca, setBusca] = useState('');

  // Controle de Seções Minimizadas (Acordeão)
  const [secoesMinimizadas, setSecoesMinimizadas] = useState<Set<string>>(new Set());

  // Modal Principal: Novo Documento
  const [modalVisible, setModalVisible] = useState(false);
  const [abaAtiva, setAbaAtiva] = useState<ModalAbaTipo>('link');
  const [linkDrive, setLinkDrive] = useState('');

  // Estados Aba Local (Upload Compactado em Base64)
  const [tituloLocal, setTituloLocal] = useState('');
  const [arquivoCompactado, setArquivoCompactado] =
    useState<ResultadoCompressaoArquivo | null>(null);

  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Modal: Renomear Seção (Pasta)
  const [modalRenomearSecaoVisible, setModalRenomearSecaoVisible] = useState(false);
  const [secaoEmEdicao, setSecaoEmEdicao] = useState<{ id: string; titulo: string } | null>(null);
  const [novoTituloSecao, setNovoTituloSecao] = useState('');
  const [salvandoRenomearSecao, setSalvandoRenomearSecao] = useState(false);

  // Modal: Renomear Arquivo
  const [modalRenomearArquivoVisible, setModalRenomearArquivoVisible] = useState(false);
  const [arquivoEmEdicao, setArquivoEmEdicao] = useState<{
    secaoId: string;
    id: string;
    titulo: string;
  } | null>(null);
  const [novoNomeArquivo, setNovoNomeArquivo] = useState('');
  const [salvandoRenomearArquivo, setSalvandoRenomearArquivo] = useState(false);

  // Modal de Visualização Limpa
  const [documentoAtivo, setDocumentoAtivo] = useState<ItemDocumentoVisualizacao | null>(null);

  const tipoLinkDetectado: TipoOrigemDocumento | null = useMemo(() => {
    if (!linkDrive.trim()) return null;
    const info = identificarTipoLinkDrive(linkDrive);
    return info ? info.tipo : null;
  }, [linkDrive]);

  const carregarDocumentos = async () => {
    try {
      const data = await documentosService.obterDocumentosAgrupados();
      setGrupos(data);
    } catch (err) {
      console.error('Erro ao buscar documentos:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    carregarDocumentos();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    carregarDocumentos();
  };

  const toggleMinimizarSecao = (secaoId: string) => {
    setSecoesMinimizadas((prev) => {
      const novo = new Set(prev);
      if (novo.has(secaoId)) {
        novo.delete(secaoId);
      } else {
        novo.add(secaoId);
      }
      return novo;
    });
  };

  const gruposFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return grupos;

    return grupos
      .map((grupo) => {
        const itensFiltrados = grupo.itens.filter(
          (item) =>
            item.titulo.toLowerCase().includes(termo) ||
            grupo.tituloSecao.toLowerCase().includes(termo)
        );
        return {
          ...grupo,
          itens: itensFiltrados,
        };
      })
      .filter((grupo) => grupo.itens.length > 0);
  }, [grupos, busca]);

  const abrirModalCriacao = () => {
    setAbaAtiva('link');
    setLinkDrive('');
    setTituloLocal('');
    setArquivoCompactado(null);
    setErro(null);
    setModalVisible(true);
  };

  const handlePublicarLinkDrive = async () => {
    if (!linkDrive.trim()) {
      setErro('Informe o link da pasta ou arquivo do Google Drive.');
      return;
    }

    setSalvando(true);
    setErro(null);

    try {
      await documentosService.publicarLinkDrive(
        {
          link: linkDrive.trim(),
        },
        'coordenacao'
      );

      setModalVisible(false);
      await carregarDocumentos();
    } catch (err: any) {
      setErro(err?.message || 'Falha ao publicar link do Google Drive.');
    } finally {
      setSalvando(false);
    }
  };

  const handlePublicarArquivoLocal = async () => {
    if (!tituloLocal.trim()) {
      setErro('Informe o título do documento.');
      return;
    }

    if (!arquivoCompactado) {
      setErro('Selecione uma imagem ou arquivo PDF do seu aparelho.');
      return;
    }

    setSalvando(true);
    setErro(null);

    try {
      await documentosService.publicarArquivoLocalCompactado(
        {
          titulo: tituloLocal.trim(),
          resultadoCompressao: arquivoCompactado,
        },
        'coordenacao'
      );

      setModalVisible(false);
      await carregarDocumentos();
    } catch (err: any) {
      setErro(err?.message || 'Falha ao publicar arquivo local.');
    } finally {
      setSalvando(false);
    }
  };

  // Funções de Renomeação e Exclusão de Seção (Pasta)
  const abrirModalRenomearSecao = (secaoId: string, tituloAtual: string) => {
    setSecaoEmEdicao({ id: secaoId, titulo: tituloAtual });
    setNovoTituloSecao(tituloAtual);
    setModalRenomearSecaoVisible(true);
  };

  const salvarRenomearSecao = async () => {
    if (!secaoEmEdicao || !novoTituloSecao.trim()) {
      return;
    }

    setSalvandoRenomearSecao(true);
    try {
      await documentosService.renomearSecao(
        secaoEmEdicao.id,
        novoTituloSecao.trim(),
        'coordenacao'
      );
      setModalRenomearSecaoVisible(false);
      await carregarDocumentos();
    } catch (err: any) {
      Alert.alert('Erro', err?.message || 'Falha ao renomear seção.');
    } finally {
      setSalvandoRenomearSecao(false);
    }
  };

  const handleExcluirSecao = (secaoId: string, tituloSecao: string) => {
    Alert.alert(
      'Excluir Seção de Documentos',
      `Tem certeza de que deseja remover a seção "${tituloSecao}" e desvincular todos os seus documentos?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir Seção',
          style: 'destructive',
          onPress: async () => {
            try {
              await documentosService.excluirDocumento(secaoId, 'coordenacao');
              await carregarDocumentos();
            } catch (err: any) {
              Alert.alert('Erro', err?.message || 'Falha ao excluir a seção.');
            }
          },
        },
      ]
    );
  };

  // Funções de Edição e Exclusão de Arquivo Individual
  const abrirModalRenomearArquivo = (secaoId: string, item: ItemDocumentoVisualizacao) => {
    setArquivoEmEdicao({ secaoId, id: item.id, titulo: item.titulo });
    setNovoNomeArquivo(item.titulo);
    setModalRenomearArquivoVisible(true);
  };

  const salvarRenomearArquivo = async () => {
    if (!arquivoEmEdicao || !novoNomeArquivo.trim()) {
      return;
    }

    setSalvandoRenomearArquivo(true);
    try {
      await documentosService.renomearArquivo(
        arquivoEmEdicao.secaoId,
        arquivoEmEdicao.id,
        novoNomeArquivo.trim(),
        'coordenacao'
      );
      setModalRenomearArquivoVisible(false);
      await carregarDocumentos();
    } catch (err: any) {
      Alert.alert('Erro', err?.message || 'Falha ao renomear arquivo.');
    } finally {
      setSalvandoRenomearArquivo(false);
    }
  };

  const handleExcluirArquivo = (secaoId: string, arquivoId: string, tituloArquivo: string) => {
    Alert.alert(
      'Remover Arquivo',
      `Deseja remover o arquivo "${tituloArquivo}" desta listagem? Ele deixará de aparecer para a coordenação e para os responsáveis.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: async () => {
            try {
              await documentosService.removerArquivoDeSecao(secaoId, arquivoId, 'coordenacao');
              await carregarDocumentos();
            } catch (err: any) {
              Alert.alert('Erro', err?.message || 'Falha ao remover arquivo.');
            }
          },
        },
      ]
    );
  };

  const isPasta = tipoLinkDetectado === 'pasta_drive';
  const textoBotaoPublicar = isPasta
    ? 'Publicar Documentos da Pasta'
    : 'Publicar Documento';

  return (
    <View style={styles.container}>
      {/* Barra de Navegação Superior Fixa */}
      <HeaderBar
        title="Documentos Oficiais"
        onBack={() => router.back()}
      />

      {loading ? (
        <LoadingOverlay message="Carregando repositório de documentos..." />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Theme.colors.primary]}
              tintColor={Theme.colors.primary}
            />
          }
        >
          {/* MUDANÇA 1: Header e Instruções dentro do Scroll para economizar espaço de tela */}
          <View style={styles.scrollHeaderBox}>
            <Text style={styles.headerTitle}>Gerenciar Documentos</Text>
            <Text style={styles.headerSubtitle}>
              Publique pastas completas ou arquivos do Google Drive acessíveis a toda a comunidade escolar.
            </Text>

            {/* Barra de Pesquisa */}
            <View style={styles.searchBar}>
              <Ionicons
                name="search-outline"
                size={20}
                color={Theme.colors.placeholder}
                style={styles.searchIcon}
              />
              <TextInput
                placeholder="Buscar por documentos ou seções..."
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

          {/* Listagem de Seções */}
          <View style={styles.listContainer}>
            {gruposFiltrados.length === 0 ? (
              <EmptyState
                title="Nenhum documento encontrado"
                description="Toque no botão flutuante abaixo para publicar novos documentos ou pastas do Google Drive."
                iconName="folder-open-outline"
              />
            ) : (
              gruposFiltrados.map((grupo) => {
                const isSecaoPasta = grupo.tipoOrigem === 'pasta_drive';
                const isMinimizada = secoesMinimizadas.has(grupo.secaoId);

                return (
                  // MUDANÇA 2: Seção envolvida em View com tom intermediário entre o background e o branco dos cards
                  <View key={grupo.secaoId} style={styles.sectionContainerBox}>
                    {/* Cabeçalho da Seção */}
                    <View style={styles.sectionHeaderRow}>
                      <View style={styles.sectionTitleBox}>
                        <Ionicons
                          name={isSecaoPasta ? 'folder-open' : 'documents'}
                          size={20}
                          color={Theme.colors.primary}
                        />
                        <Text style={styles.sectionTitleText} numberOfLines={1}>
                          {grupo.tituloSecao}
                        </Text>
                        <View style={styles.countBadge}>
                          <Text style={styles.countBadgeText}>
                            {grupo.itens.length} {grupo.itens.length === 1 ? 'arquivo' : 'arquivos'}
                          </Text>
                        </View>
                      </View>

                      {/* MUDANÇA 3: Ícone de minimizar no canto superior direito */}
                      <Pressable
                        onPress={() => toggleMinimizarSecao(grupo.secaoId)}
                        accessibilityRole="button"
                        accessibilityLabel={
                          isMinimizada
                            ? `Expandir seção ${grupo.tituloSecao}`
                            : `Minimizar seção ${grupo.tituloSecao}`
                        }
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        style={styles.minimizeBtn}
                      >
                        <Ionicons
                          name={isMinimizada ? 'chevron-down' : 'chevron-up'}
                          size={20}
                          color={Theme.colors.textSecondary}
                        />
                      </Pressable>
                    </View>

                    {/* Conteúdo Expandido da Seção */}
                    {!isMinimizada && (
                      <>
                        {/* MUDANÇA 6: Botões para Renomear Seção e Excluir Seção entre o título e a listagem */}
                        {isSecaoPasta && (
                          <View style={styles.sectionActionsToolbar}>
                            <Pressable
                              onPress={() => abrirModalRenomearSecao(grupo.secaoId, grupo.tituloSecao)}
                              accessibilityRole="button"
                              accessibilityLabel={`Renomear seção ${grupo.tituloSecao}`}
                              style={styles.sectionToolbarBtn}
                            >
                              <Ionicons name="create-outline" size={14} color={Theme.colors.primary} />
                              <Text style={styles.sectionToolbarBtnText}>Renomear Seção</Text>
                            </Pressable>

                            <Pressable
                              onPress={() => handleExcluirSecao(grupo.secaoId, grupo.tituloSecao)}
                              accessibilityRole="button"
                              accessibilityLabel={`Excluir seção ${grupo.tituloSecao}`}
                              style={styles.sectionToolbarDeleteBtn}
                            >
                              <Ionicons name="trash-outline" size={14} color={Theme.colors.urgent} />
                              <Text style={styles.sectionToolbarDeleteText}>Excluir Seção</Text>
                            </Pressable>
                          </View>
                        )}

                        {/* MUDANÇA 4: Cards com botões de Edição e Exclusão no lugar do olho para a coordenação */}
                        <View style={styles.cardsWrapper}>
                          {grupo.itens.map((item) => (
                            <DocumentoCardHorizontal
                              key={item.id}
                              item={item}
                              onPress={() => setDocumentoAtivo(item)}
                              showCoordActions={true}
                              onEdit={() => abrirModalRenomearArquivo(grupo.secaoId, item)}
                              onDelete={() => handleExcluirArquivo(grupo.secaoId, item.id, item.titulo)}
                            />
                          ))}
                        </View>
                      </>
                    )}
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>
      )}

      {/* Botão Flutuante (FAB) */}
      <FloatingActionButton
        label="Novo Documento"
        onPress={abrirModalCriacao}
        accessibilityLabel="Publicar novo documento ou pasta"
      />

      {/* Modal Principal de Publicação */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderTitleRow}>
              <View style={styles.modalIconBox}>
                <Ionicons name="cloud-upload" size={18} color={Theme.colors.primary} />
              </View>
              <Text style={styles.modalTitle}>Novo Documento</Text>
            </View>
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
            {/* Seletor em Pílula (Tabs) */}
            <View style={styles.pillContainer}>
              <Pressable
                onPress={() => {
                  setAbaAtiva('link');
                  setErro(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="Upload de arquivos via link do Google Drive"
                style={[
                  styles.pillButton,
                  abaAtiva === 'link' && styles.pillButtonActive,
                ]}
              >
                <Ionicons
                  name="link"
                  size={16}
                  color={abaAtiva === 'link' ? '#FFFFFF' : Theme.colors.textSecondary}
                />
                <Text
                  style={[
                    styles.pillButtonText,
                    abaAtiva === 'link' && styles.pillButtonTextActive,
                  ]}
                >
                  Link do Google Drive
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setAbaAtiva('local');
                  setErro(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="Upload de arquivos locais"
                style={[
                  styles.pillButton,
                  abaAtiva === 'local' && styles.pillButtonActive,
                ]}
              >
                <Ionicons
                  name="folder-outline"
                  size={16}
                  color={abaAtiva === 'local' ? '#FFFFFF' : Theme.colors.textSecondary}
                />
                <Text
                  style={[
                    styles.pillButtonText,
                    abaAtiva === 'local' && styles.pillButtonTextActive,
                  ]}
                >
                  Arquivo Local
                </Text>
              </Pressable>
            </View>

            {Boolean(erro) && (
              <View style={styles.errorAlert} accessibilityRole="alert">
                <Ionicons
                  name="alert-circle"
                  size={18}
                  color={Theme.colors.urgent}
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.errorAlertText}>{erro}</Text>
              </View>
            )}

            {/* ABA 1: LINK DO GOOGLE DRIVE */}
            {abaAtiva === 'link' && (
              <View style={styles.tabContent}>
                <View style={styles.contentCardBox}>
                  <Text style={styles.tabDescription}>
                    Insira o link de uma pasta compartilhada ou arquivo do Google Drive. O sistema detectará o conteúdo, sincronizará os arquivos e extrairá os títulos automaticamente.
                  </Text>

                  <View style={styles.linkInputContainer}>
                    <AppInput
                      label="Link do Google Drive (Pasta ou Arquivo)"
                      placeholder="https://drive.google.com/drive/folders/... ou /file/d/..."
                      value={linkDrive}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                      onChangeText={(text) => {
                        setLinkDrive(text);
                        if (erro) setErro(null);
                      }}
                    />

                    {Boolean(linkDrive.trim()) && (
                      <View style={styles.linkDetectionBadge}>
                        <Ionicons
                          name={isPasta ? 'folder' : 'document-text'}
                          size={14}
                          color={Theme.colors.primary}
                        />
                        <Text style={styles.linkDetectionText}>
                          {isPasta
                            ? 'Pasta detectada: os arquivos serão agrupados em uma seção própria'
                            : 'Arquivo individual detectado: será agrupado em Arquivos Avulsos'}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Botões de Ação com Altura Fixa Rigorosa */}
                <View style={styles.modalActionButtons}>
                  <View style={styles.buttonCol}>
                    <AppButton
                      title="Cancelar"
                      variant="outline"
                      onPress={() => setModalVisible(false)}
                      style={styles.fixedHeightButton}
                      textStyle={styles.buttonTextNormal}
                    />
                  </View>
                  <View style={styles.buttonCol}>
                    <AppButton
                      title={textoBotaoPublicar}
                      onPress={handlePublicarLinkDrive}
                      loading={salvando}
                      style={styles.fixedHeightButton}
                      textStyle={isPasta ? styles.buttonTextFolder : styles.buttonTextNormal}
                    />
                  </View>
                </View>
              </View>
            )}

            {/* ABA 2: ARQUIVO LOCAL COM COMPRESSÃO ON-DEVICE */}
            {abaAtiva === 'local' && (
              <View style={styles.tabContent}>
                <View style={styles.contentCardBox}>
                  <Text style={styles.tabDescription}>
                    Selecione uma imagem (flyer, comunicado, cartaz) ou PDF do seu aparelho.
                  </Text>

                  <SeletorArquivoCompactado
                    label="Arquivo para Upload (Imagem ou PDF)"
                    arquivoCompactado={arquivoCompactado}
                    onArquivoSelecionado={(res) => {
                      setArquivoCompactado(res);
                      if (res) {
                        setTituloLocal(res.nomeArquivo.replace(/\.[^/.]+$/, ''));
                      } else {
                        setTituloLocal('');
                      }
                      if (erro) setErro(null);
                    }}
                    onErro={(msg) => setErro(msg)}
                  />

                  <AppInput
                    label="Título do Documento"
                    placeholder="Ex: Flyer da Feira de Ciências 2026"
                    value={tituloLocal}
                    onChangeText={(text) => {
                      setTituloLocal(text);
                      if (erro) setErro(null);
                    }}
                  />
                </View>

                <View style={styles.modalActionButtons}>
                  <View style={styles.buttonCol}>
                    <AppButton
                      title="Cancelar"
                      variant="outline"
                      onPress={() => setModalVisible(false)}
                      style={styles.fixedHeightButton}
                      textStyle={styles.buttonTextNormal}
                    />
                  </View>
                  <View style={styles.buttonCol}>
                    <AppButton
                      title="Publicar Arquivo"
                      onPress={handlePublicarArquivoLocal}
                      loading={salvando}
                      style={styles.fixedHeightButton}
                      textStyle={styles.buttonTextNormal}
                    />
                  </View>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Modal: Renomear Seção */}
      <Modal
        visible={modalRenomearSecaoVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setModalRenomearSecaoVisible(false)}
      >
        <View style={styles.dialogOverlay}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>Renomear Seção</Text>
            <Text style={styles.dialogSubtitle}>
              Altere o título exibido para esta seção de documentos.
            </Text>

            <AppInput
              label="Nome da Seção"
              placeholder="Ex: Documentos de Junho"
              value={novoTituloSecao}
              onChangeText={setNovoTituloSecao}
            />

            <View style={styles.dialogButtonsRow}>
              <View style={styles.buttonCol}>
                <AppButton
                  title="Cancelar"
                  variant="outline"
                  onPress={() => setModalRenomearSecaoVisible(false)}
                  style={styles.dialogActionBtn}
                  textStyle={styles.buttonTextNormal}
                />
              </View>
              <View style={styles.buttonCol}>
                <AppButton
                  title="Salvar"
                  onPress={salvarRenomearSecao}
                  loading={salvandoRenomearSecao}
                  style={styles.dialogActionBtn}
                  textStyle={styles.buttonTextNormal}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal: Renomear Arquivo */}
      <Modal
        visible={modalRenomearArquivoVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setModalRenomearArquivoVisible(false)}
      >
        <View style={styles.dialogOverlay}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>Renomear Documento</Text>
            <Text style={styles.dialogSubtitle}>
              Este nome personalizado será exibido para todos os responsáveis.
            </Text>

            <AppInput
              label="Nome do Arquivo"
              placeholder="Ex: Edital 01_2026.pdf"
              value={novoNomeArquivo}
              onChangeText={setNovoNomeArquivo}
            />

            <View style={styles.dialogButtonsRow}>
              <View style={styles.buttonCol}>
                <AppButton
                  title="Cancelar"
                  variant="outline"
                  onPress={() => setModalRenomearArquivoVisible(false)}
                  style={styles.dialogActionBtn}
                  textStyle={styles.buttonTextNormal}
                />
              </View>
              <View style={styles.buttonCol}>
                <AppButton
                  title="Salvar"
                  onPress={salvarRenomearArquivo}
                  loading={salvandoRenomearArquivo}
                  style={styles.dialogActionBtn}
                  textStyle={styles.buttonTextNormal}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Visualizador Integrado Limpo em Tela Cheia */}
      <DocumentoViewerModal
        visible={Boolean(documentoAtivo)}
        titulo={documentoAtivo?.titulo || 'Documento Oficial'}
        previewUrl={documentoAtivo?.previewUrl || ''}
        categoria={documentoAtivo?.categoria}
        documento={documentoAtivo}
        onClose={() => setDocumentoAtivo(null)}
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
    paddingBottom: 110,
  },
  scrollHeaderBox: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: Theme.spacing.md,
    paddingTop: Theme.spacing.md,
    paddingBottom: Theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
    width: '100%',
  },
  listContainer: {
    paddingHorizontal: Theme.spacing.md,
    paddingTop: Theme.spacing.md,
  },
  headerTitle: {
    fontSize: Theme.typography.sizes.xl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    marginBottom: Theme.spacing.sm,
    lineHeight: 19,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.borderRadius.md,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 4,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textPrimary,
  },
  // MUDANÇA 2: View envolvente da seção com tom intermediário
  sectionContainerBox: {
    backgroundColor: '#EDF2F7',
    borderRadius: Theme.borderRadius.lg,
    padding: 12,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  sectionTitleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
    marginRight: 8,
  },
  sectionTitleText: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    flexShrink: 1,
  },
  countBadge: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Theme.borderRadius.pill,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  countBadgeText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.typography.weights.medium,
  },
  minimizeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  // MUDANÇA 6: Toolbar de ações da seção expandida
  sectionActionsToolbar: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    marginBottom: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  sectionToolbarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  sectionToolbarBtnText: {
    fontSize: 11,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.primary,
  },
  sectionToolbarDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.sm,
  },
  sectionToolbarDeleteText: {
    fontSize: 11,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.urgent,
  },
  cardsWrapper: {
    marginTop: 4,
  },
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
    gap: 8,
  },
  modalIconBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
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
  pillContainer: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 9999,
    padding: 5,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginBottom: Theme.spacing.lg,
  },
  pillButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: Theme.borderRadius.pill,
    gap: 6,
  },
  pillButtonActive: {
    backgroundColor: Theme.colors.primary,
    ...Theme.shadows.button,
  },
  pillButtonText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textSecondary,
  },
  pillButtonTextActive: {
    color: '#FFFFFF',
    fontWeight: Theme.typography.weights.bold,
  },
  tabContent: {
    marginTop: 2,
  },
  contentCardBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.card,
  },
  tabDescription: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    lineHeight: 20,
    marginBottom: Theme.spacing.md,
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
  linkInputContainer: {
    marginBottom: 0,
  },
  linkDetectionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Theme.colors.informativeBg,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.sm,
    marginTop: -8,
  },
  linkDetectionText: {
    fontSize: 11,
    color: Theme.colors.primary,
    fontWeight: Theme.typography.weights.medium,
    flex: 1,
    lineHeight: 16,
  },
  modalActionButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginTop: Theme.spacing.sm,
  },
  buttonCol: {
    flex: 1,
  },
  fixedHeightButton: {
    width: '100%',
    height: 48,
    minHeight: 48,
    maxHeight: 48,
    paddingHorizontal: 6,
    paddingVertical: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonTextNormal: {
    fontSize: 13,
    fontWeight: Theme.typography.weights.semiBold,
    textAlign: 'center',
  },
  buttonTextFolder: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: Theme.typography.weights.bold,
    textAlign: 'center',
  },
  // Diálogos de Renomeação
  dialogOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Theme.spacing.lg,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    ...Theme.shadows.card,
  },
  dialogTitle: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    marginBottom: 4,
  },
  dialogSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginBottom: Theme.spacing.md,
    lineHeight: 16,
  },
  dialogButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: Theme.spacing.md,
  },
  dialogActionBtn: {
    width: '100%',
    height: 44,
    minHeight: 44,
    maxHeight: 44,
    paddingHorizontal: 4,
    paddingVertical: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
