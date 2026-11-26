import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { HeaderBar } from '../../components/common/HeaderBar';
import { AppButton } from '../../components/common/AppButton';
import { AppInput } from '../../components/common/AppInput';
import { CardapioViewerModal } from '../../components/common/CardapioViewerModal';
import { cardapioService } from '../../services/cardapioService';
import { ArquivoDriveCardapio, ConfiguracaoCardapio } from '../../types/documento';
import { Theme } from '../../constants/theme';

interface DashboardCardProps {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBgColor: string;
  onPress: () => void;
  accessibilityLabel: string;
  cardWidth: number;
}

function DashboardCard({
  title,
  subtitle,
  icon,
  iconColor,
  iconBgColor,
  onPress,
  accessibilityLabel,
  cardWidth,
}: DashboardCardProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.card,
        { width: cardWidth },
        pressed && styles.pressed,
      ]}
    >
      {/* Top Row: <icon> titulo */}
      <View style={styles.cardHeaderRow}>
        <View style={[styles.cardIconBox, { backgroundColor: iconBgColor }]}>
          <Ionicons name={icon} size={18} color={iconColor} />
        </View>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {title}
        </Text>
      </View>

      {/* Bottom Row: subtitulo <icon> */}
      <View style={styles.cardFooterRow}>
        <Text style={styles.cardSubtitle} numberOfLines={2}>
          {subtitle}
        </Text>
        <Ionicons name="arrow-forward-circle" size={18} color={iconColor} />
      </View>
    </Pressable>
  );
}

export default function PainelCoordScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();

  // Estados do Cardápio Semanal (Coordenação)
  const [configCardapio, setConfigCardapio] = useState<ConfiguracaoCardapio | null>(null);
  const [cardapioAtual, setCardapioAtual] = useState<ArquivoDriveCardapio | null>(null);
  const [cardapioModalVisible, setCardapioModalVisible] = useState(false);
  const [linkPastaDrive, setLinkPastaDrive] = useState('');
  const [salvandoLink, setSalvandoLink] = useState(false);
  const [removendoLink, setRemovendoLink] = useState(false);
  const [carregandoPreview, setCarregandoPreview] = useState(false);
  const [erroModalCardapio, setErroModalCardapio] = useState<string | null>(null);
  const [erroPreviewCardapio, setErroPreviewCardapio] = useState<string | null>(null);

  // Modal de Visualização Limpa do PDF (idêntica à visão dos responsáveis)
  const [viewerModalVisible, setViewerModalVisible] = useState(false);
  const [reabrirConfigAoFecharViewer, setReabrirConfigAoFecharViewer] = useState(false);

  // Calcula a largura dos cards para 2 colunas com espaçamento uniforme
  const cardWidth = Math.floor((width - Theme.spacing.md * 2 - 12) / 2);

  const carregarPreviewCardapio = useCallback(
    async (pastaUrlOuId?: string, forceRefresh = false) => {
      setCarregandoPreview(true);
      setErroPreviewCardapio(null);
      try {
        const arquivo = await cardapioService.obterCardapioAtual({
          pastaDriveUrlOuId: pastaUrlOuId,
          forceRefresh,
        });
        setCardapioAtual(arquivo);
      } catch (err: any) {
        setCardapioAtual(null);
        setErroPreviewCardapio(
          err?.message || 'Não foi possível localizar o PDF do cardápio na pasta informada.'
        );
      } finally {
        setCarregandoPreview(false);
      }
    },
    []
  );

  const inicializarDadosCardapio = useCallback(async () => {
    try {
      const config = await cardapioService.getConfiguracaoCardapio();
      if (config) {
        setConfigCardapio(config);
        setLinkPastaDrive(config.pastaDriveUrl);
        await carregarPreviewCardapio(config.pastaDriveId, false);
      }
    } catch (err) {
      console.warn('Aviso ao inicializar cardápio no painel da coordenação:', err);
    }
  }, [carregarPreviewCardapio]);

  useEffect(() => {
    inicializarDadosCardapio();
  }, [inicializarDadosCardapio]);

  const abrirModalCardapio = async () => {
    setErroModalCardapio(null);
    const config = await cardapioService.getConfiguracaoCardapio();
    if (config) {
      setConfigCardapio(config);
      setLinkPastaDrive(config.pastaDriveUrl);
      setCardapioModalVisible(true);
      await carregarPreviewCardapio(config.pastaDriveId, false);
    } else {
      setLinkPastaDrive('');
      setCardapioAtual(null);
      setErroPreviewCardapio(null);
      setCardapioModalVisible(true);
    }
  };

  const persistirConfiguracaoPasta = async (
    urlLimpa: string,
    arquivoEncontrado?: any
  ) => {
    setSalvandoLink(true);
    setErroModalCardapio(null);
    try {
      const novaConfig = await cardapioService.salvarLinkPastaCardapio(
        urlLimpa,
        'coordenacao',
        arquivoEncontrado || null
      );
      setConfigCardapio(novaConfig);
      await carregarPreviewCardapio(novaConfig.pastaDriveId, true);
      Alert.alert(
        'Sucesso',
        'O link da pasta do Cardápio Semanal foi salvo e atualizado para os responsáveis.'
      );
    } catch (err: any) {
      setErroModalCardapio(
        err?.message || 'Falha ao salvar o link da pasta do cardápio.'
      );
    } finally {
      setSalvandoLink(false);
    }
  };

  const handleSalvarLinkCardapio = async () => {
    const urlLimpa = linkPastaDrive.trim();
    if (!urlLimpa) {
      setErroModalCardapio('Informe o link da pasta compartilhada do Google Drive.');
      return;
    }

    setSalvandoLink(true);
    setErroModalCardapio(null);

    try {
      // 1. Faz a checagem prévia na pasta do Google Drive antes de salvar
      const { arquivosReais, arquivoMaisRecente } =
        await cardapioService.verificarArquivosNaPasta(urlLimpa);

      if (arquivosReais.length === 0 || !arquivoMaisRecente) {
        setSalvandoLink(false);
        // Pasta sem arquivos PDF ou apenas com subpastas vazias: pergunta ao coordenador
        Alert.alert(
          'Nenhum Cardápio Encontrado',
          'Nenhum arquivo PDF foi encontrado nesta pasta no momento (ou há apenas subpastas).\n\nDeseja salvar este link mesmo assim? (Você ou a equipe poderão adicionar o PDF do cardápio na pasta posteriormente).',
          [
            {
              text: 'Não, revisar link',
              style: 'cancel',
            },
            {
              text: 'Sim, salvar pasta',
              onPress: () => {
                persistirConfiguracaoPasta(urlLimpa, null);
              },
            },
          ]
        );
        return;
      }

      // 2. Arquivo encontrado com sucesso: salva a pasta e registra o arquivo inicial
      await persistirConfiguracaoPasta(urlLimpa, arquivoMaisRecente);
    } catch (err: any) {
      setSalvandoLink(false);
      setErroModalCardapio(
        err?.message || 'Falha ao verificar os arquivos na pasta do Google Drive.'
      );
    }
  };

  const handleRemoverLinkCardapio = () => {
    if (!configCardapio?.pastaDriveId && !linkPastaDrive.trim()) {
      setLinkPastaDrive('');
      setCardapioAtual(null);
      setErroModalCardapio(null);
      setErroPreviewCardapio(null);
      return;
    }

    Alert.alert(
      'Remover Link da Pasta',
      'Tem certeza de que deseja desvincular a pasta do Cardápio Semanal? Os responsáveis não terão acesso ao cardápio até que um novo link seja cadastrado.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: async () => {
            setRemovendoLink(true);
            setErroModalCardapio(null);
            try {
              await cardapioService.removerLinkPastaCardapio('coordenacao');
              setConfigCardapio(null);
              setCardapioAtual(null);
              setLinkPastaDrive('');
              setErroPreviewCardapio(null);
              Alert.alert('Sucesso', 'O link da pasta do cardápio foi removido.');
            } catch (err: any) {
              setErroModalCardapio(
                err?.message || 'Falha ao remover o link do cardápio.'
              );
            } finally {
              setRemovendoLink(false);
            }
          },
        },
      ]
    );
  };

  const handleAbrirVisualizacaoCompleta = () => {
    setReabrirConfigAoFecharViewer(true);
    setCardapioModalVisible(false);
    setTimeout(() => {
      setViewerModalVisible(true);
    }, 150);
  };

  const handleFecharVisualizacaoCompleta = () => {
    setViewerModalVisible(false);
    if (reabrirConfigAoFecharViewer) {
      setReabrirConfigAoFecharViewer(false);
      setTimeout(() => {
        setCardapioModalVisible(true);
      }, 150);
    }
  };

  const subtituloCardapio = cardapioAtual?.modifiedDateFormatted
    ? `Atual: ${cardapioAtual.modifiedDateFormatted}`
    : configCardapio?.atualizadoEm
    ? `Configurado: ${configCardapio.atualizadoEm}`
    : 'Alimentação escolar';

  return (
    <View style={styles.container}>
      <HeaderBar showLogo />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Greeting Section */}
        <View style={styles.greetingSection}>
          <Text style={styles.greetingTitle}>Olá, Coordenação CEPAE</Text>
          <Text style={styles.greetingSubtitle}>
            Bem-vindo ao seu painel de gestão.
          </Text>
        </View>

        {/* Ações Rápidas: 2 Cards em Grid */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionTitle}>Ações Rápidas</Text>
          <View style={styles.grid}>
            <DashboardCard
              title="Novo Comunicado"
              subtitle="Criar e enviar avisos"
              icon="megaphone"
              iconColor={Theme.colors.primary}
              iconBgColor={Theme.colors.informativeBg}
              onPress={() => router.push('/(coord)/comunicados')}
              accessibilityLabel="Criar novo comunicado"
              cardWidth={cardWidth}
            />
            <DashboardCard
              title="Gerenciar Turmas"
              subtitle="Turmas e horários"
              icon="people"
              iconColor={Theme.colors.success}
              iconBgColor={Theme.colors.successBg}
              onPress={() => router.push('/(coord)/turma')}
              accessibilityLabel="Gerenciar turmas e horários"
              cardWidth={cardWidth}
            />
          </View>
        </View>

        {/* Gestão de Informações: Cards em Grid de 2 Colunas */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionTitle}>Gestão de Informações</Text>
          <View style={styles.grid}>
            <DashboardCard
              title="Documentos Oficiais"
              subtitle="Regimentos e editais"
              icon="folder-open"
              iconColor={Theme.colors.primary}
              iconBgColor={Theme.colors.informativeBg}
              onPress={() => router.push('/(coord)/documentos')}
              accessibilityLabel="Acessar documentos oficiais"
              cardWidth={cardWidth}
            />
            <DashboardCard
              title="Cardápio Semanal"
              subtitle={subtituloCardapio}
              icon="restaurant"
              iconColor="#D97706"
              iconBgColor="#FEF3C7"
              onPress={abrirModalCardapio}
              accessibilityLabel="Gerenciar link e visualizar cardápio semanal"
              cardWidth={cardWidth}
            />
            <DashboardCard
              title="Calendário Escolar"
              subtitle="Eventos, feriados e dias letivos"
              icon="calendar"
              iconColor="#4338CA"
              iconBgColor="#E0E7FF"
              onPress={() => router.push('/(coord)/calendario')}
              accessibilityLabel="Acessar e importar calendário escolar"
              cardWidth={cardWidth}
            />
          </View>
        </View>

        {/* Diretório e Contatos: Cards em Grid de 2 Colunas */}
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionTitle}>Diretório e Contatos</Text>
          <View style={styles.grid}>
            <DashboardCard
              title="Contatos Administrativos"
              subtitle="Setores, ramais e e-mails"
              icon="call"
              iconColor="#0284C7"
              iconBgColor="#E0F2FE"
              onPress={() => router.push('/(coord)/contatos')}
              accessibilityLabel="Acessar lista de contatos administrativos cadastrados"
              cardWidth={cardWidth}
            />
            <DashboardCard
              title="Contatos de Responsáveis"
              subtitle="Famílias com acesso no app"
              icon="people-circle"
              iconColor="#0D9488"
              iconBgColor="#CCFBF1"
              onPress={() => router.push('/(coord)/responsaveis')}
              accessibilityLabel="Acessar lista de contatos dos responsáveis que já entraram na plataforma"
              cardWidth={cardWidth}
            />
          </View>
        </View>
      </ScrollView>

      {/* Modal de Gestão do Cardápio Semanal (Coordenação) */}
      <Modal
        visible={cardapioModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setCardapioModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderTitleRow}>
              <View style={styles.modalIconBox}>
                <Ionicons name="restaurant" size={18} color="#D97706" />
              </View>
              <Text style={styles.modalTitle}>Cardápio Semanal</Text>
            </View>
            <Pressable
              onPress={() => setCardapioModalVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Fechar modal de cardápio semanal"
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
            <Text style={styles.modalDescription}>
              Informe o link da pasta pública do Google Drive onde os cardápios semanais são publicados. O aplicativo exibirá sempre o arquivo PDF mais recente da pasta automaticamente.
            </Text>

            {Boolean(erroModalCardapio) && (
              <View style={styles.errorAlert} accessibilityRole="alert">
                <Ionicons
                  name="alert-circle"
                  size={18}
                  color={Theme.colors.urgent}
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.errorAlertText}>{erroModalCardapio}</Text>
              </View>
            )}

            {/* Seção de Edição do Link da Pasta */}
            <View style={styles.sectionBox}>
              <AppInput
                label="Link da Pasta do Google Drive"
                placeholder="Ex: https://drive.google.com/drive/folders/..."
                value={linkPastaDrive}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                onChangeText={(text) => {
                  setLinkPastaDrive(text);
                  if (erroModalCardapio) setErroModalCardapio(null);
                }}
              />

              <Text style={styles.helperText}>
                Caso a pasta compartilhada mude anualmente, basta atualizar o link acima e salvar.
              </Text>

              <View style={styles.modalActionButtons}>
                <View style={styles.buttonCol}>
                  <AppButton
                    title="Remover Link"
                    variant="outline"
                    onPress={handleRemoverLinkCardapio}
                    loading={removendoLink}
                    style={styles.fullWidthButton}
                    textStyle={styles.removeButtonText}
                  />
                </View>
                <View style={styles.buttonCol}>
                  <AppButton
                    title="Salvar Link"
                    onPress={handleSalvarLinkCardapio}
                    loading={salvandoLink}
                    style={styles.fullWidthButton}
                    textStyle={styles.actionButtonText}
                  />
                </View>
              </View>
            </View>

            {/* Complemento da Modal: Card de Pré-visualização do Cardápio Atual */}
            <View style={styles.previewSection}>
              <View style={styles.previewSectionHeader}>
                <Text style={styles.previewSectionTitle}>
                  Cardápio Atual na Pasta
                </Text>
                {Boolean(configCardapio?.pastaDriveId || linkPastaDrive.trim()) && (
                  <Pressable
                    onPress={() =>
                      carregarPreviewCardapio(
                        linkPastaDrive.trim() || configCardapio?.pastaDriveId,
                        true
                      )
                    }
                    disabled={carregandoPreview}
                    accessibilityRole="button"
                    accessibilityLabel="Atualizar pré-visualização do cardápio"
                    style={styles.refreshBtn}
                  >
                    <Ionicons
                      name="refresh"
                      size={16}
                      color={Theme.colors.primary}
                    />
                    <Text style={styles.refreshBtnText}>Sincronizar</Text>
                  </Pressable>
                )}
              </View>

              {carregandoPreview ? (
                <View style={styles.previewLoadingCard}>
                  <ActivityIndicator size="small" color={Theme.colors.primary} />
                  <Text style={styles.previewLoadingText}>
                    Verificando o cardápio mais recente na pasta do Drive...
                  </Text>
                </View>
              ) : cardapioAtual ? (
                <Pressable
                  onPress={handleAbrirVisualizacaoCompleta}
                  accessibilityRole="button"
                  accessibilityLabel={`Visualizar cardápio atual: ${cardapioAtual.fileName}`}
                  style={({ pressed }) => [
                    styles.previewCard,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.previewCardTop}>
                    <View style={styles.previewIconBox}>
                      <Ionicons
                        name="document-text"
                        size={24}
                        color="#D97706"
                      />
                    </View>
                    <View style={styles.previewInfo}>
                      <View style={styles.previewBadgeRow}>
                        <View style={styles.activeBadge}>
                          <Text style={styles.activeBadgeText}>PDF Ativo</Text>
                        </View>
                        {Boolean(cardapioAtual.sizeFormatted) && (
                          <Text style={styles.previewMetaText}>
                            {cardapioAtual.sizeFormatted}
                          </Text>
                        )}
                      </View>
                      <Text style={styles.previewFileName} numberOfLines={2}>
                        {cardapioAtual.fileName}
                      </Text>
                      <Text style={styles.previewDateText}>
                        Atualizado no Drive em {cardapioAtual.modifiedDateFormatted}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.previewCardFooter}>
                    <View style={styles.previewActionRow}>
                      <Ionicons
                        name="eye-outline"
                        size={18}
                        color={Theme.colors.primary}
                      />
                      <Text style={styles.previewActionText}>
                        Toque para abrir a visualização do cardápio
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={Theme.colors.primary}
                    />
                  </View>
                </Pressable>
              ) : erroPreviewCardapio ? (
                <View style={styles.previewEmptyCard}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={26}
                    color={Theme.colors.urgent}
                  />
                  <Text style={styles.previewEmptyTitle}>
                    Não foi possível carregar a pré-visualização
                  </Text>
                  <Text style={styles.previewEmptyDesc}>
                    {erroPreviewCardapio}
                  </Text>
                </View>
              ) : (
                <View style={styles.previewEmptyCard}>
                  <Ionicons
                    name="folder-open-outline"
                    size={26}
                    color={Theme.colors.placeholder}
                  />
                  <Text style={styles.previewEmptyTitle}>
                    Nenhuma pasta vinculada
                  </Text>
                  <Text style={styles.previewEmptyDesc}>
                    Salve o link da pasta do Google Drive acima para visualizar e conferir o cardápio semanal atual.
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Modal de Visualização Limpa do PDF (mesma visão dos responsáveis) */}
      <CardapioViewerModal
        visible={viewerModalVisible}
        onClose={handleFecharVisualizacaoCompleta}
        cardapioPreCarregado={cardapioAtual}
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
    marginBottom: Theme.spacing.lg,
  },
  greetingTitle: {
    fontSize: Theme.typography.sizes.xl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  greetingSubtitle: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    marginTop: 4,
    lineHeight: 20,
  },
  sectionContainer: {
    marginBottom: Theme.spacing.xl,
  },
  sectionTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    marginBottom: Theme.spacing.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  card: {
    minHeight: 112,
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cardIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    flex: 1,
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: Theme.spacing.sm,
  },
  cardSubtitle: {
    flex: 1,
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    lineHeight: 16,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  // Estilos da Modal de Cardápio Semanal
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
    backgroundColor: '#FEF3C7',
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
  modalDescription: {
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
  sectionBox: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.card,
  },
  helperText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    lineHeight: 18,
    marginTop: -4,
    marginBottom: Theme.spacing.md,
  },
  modalActionButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  buttonCol: {
    flex: 1,
  },
  fullWidthButton: {
    width: '100%',
    paddingHorizontal: 4,
  },
  actionButtonText: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
  },
  removeButtonText: {
    color: Theme.colors.urgent,
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
  },
  previewSection: {
    marginTop: Theme.spacing.xs,
  },
  previewSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.sm,
  },
  previewSectionTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: Theme.borderRadius.sm,
    backgroundColor: Theme.colors.informativeBg,
  },
  refreshBtnText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.primary,
  },
  previewLoadingCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.xl,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  previewLoadingText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
  },
  previewCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  previewCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  previewIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewInfo: {
    flex: 1,
  },
  previewBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  activeBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Theme.borderRadius.pill,
  },
  activeBadgeText: {
    fontSize: 11,
    fontWeight: Theme.typography.weights.bold,
    color: '#15803D',
  },
  previewMetaText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
  },
  previewFileName: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    marginBottom: 2,
  },
  previewDateText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
  },
  previewCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Theme.spacing.md,
    paddingTop: Theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderLight,
  },
  previewActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  previewActionText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.primary,
  },
  previewEmptyCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  previewEmptyTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    textAlign: 'center',
    marginTop: 2,
  },
  previewEmptyDesc: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
});
