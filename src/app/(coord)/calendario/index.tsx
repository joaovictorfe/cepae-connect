import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { HeaderBar } from '../../../components/common/HeaderBar';
import { AppButton } from '../../../components/common/AppButton';
import { AppInput } from '../../../components/common/AppInput';
import { FloatingActionButton } from '../../../components/common/FloatingActionButton';
import { EmptyState } from '../../../components/common/EmptyState';
import { CalendarioMensalCard } from '../../../components/calendario/CalendarioMensalCard';
import { Theme } from '../../../constants/theme';
import {
  calendarioService,
  NOMES_MESES,
} from '../../../services/calendarioService';
import {
  importacaoCalendarioService,
  ImportacaoCalendarioProgress,
  ImportacaoCalendarioResultado,
} from '../../../services/importacaoCalendarioService';
import {
  CalendarioMes,
  EventoCalendario,
  TipoEvento,
} from '../../../types/eventoCalendario';

/**
 * Aplica máscara de data DD/MM/AAAA conforme digitação numérica
 */
function formatarDataDigitada(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 8);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4, 8)}`;
}

/**
 * Converte data ISO (AAAA-MM-DD) para formato brasileiro (DD/MM/AAAA)
 */
function converterIsoParaDataBr(dataIso?: string): string {
  if (!dataIso) return '';
  const match = dataIso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return dataIso;
  const [_, y, m, d] = match;
  return `${d}/${m}/${y}`;
}

/**
 * Converte data brasileira (DD/MM/AAAA) para formato ISO (AAAA-MM-DD)
 */
function converterDataBrParaIso(dataBr: string): string | null {
  const match = dataBr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [_, d, m, y] = match;
  const dia = parseInt(d, 10);
  const mes = parseInt(m, 10);
  const ano = parseInt(y, 10);
  if (dia < 1 || dia > 31 || mes < 1 || mes > 12 || ano < 2000 || ano > 2100) {
    return null;
  }
  return `${y}-${m}-${d}`;
}

const TIPOS_EVENTO_CONFIG: Record<
  TipoEvento,
  { label: string; bg: string; color: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  feriado: {
    label: 'Feriado',
    bg: '#FEE2E2',
    color: '#B91C1C',
    icon: 'flag-outline',
  },
  recesso: {
    label: 'Recesso / Férias',
    bg: '#FEF3C7',
    color: '#B45309',
    icon: 'sunny-outline',
  },
  letivo: {
    label: 'Dia Letivo',
    bg: '#DCFCE7',
    color: '#15803D',
    icon: 'school-outline',
  },
  reuniao: {
    label: 'Reunião / Conselho',
    bg: '#E0E7FF',
    color: '#4338CA',
    icon: 'people-outline',
  },
  planejamento: {
    label: 'Planejamento',
    bg: '#F3E8FF',
    color: '#6D28D9',
    icon: 'clipboard-outline',
  },
  avaliacao: {
    label: 'Avaliação / PEI',
    bg: '#FCE7F3',
    color: '#BE185D',
    icon: 'document-text-outline',
  },
  evento: {
    label: 'Evento Escolar',
    bg: Theme.colors.informativeBg,
    color: Theme.colors.primary,
    icon: 'calendar-outline',
  },
};

export default function GestaoCalendarioScreen() {
  const router = useRouter();
  const anoLetivoAtual = 2026;

  const [mesesCalendario, setMesesCalendario] = useState<CalendarioMes[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Navegação e seleção de dia
  const [mesVisualizado, setMesVisualizado] = useState<number>(() => {
    const mesHoje = new Date().getMonth() + 1;
    return mesHoje >= 1 && mesHoje <= 12 ? mesHoje : 8;
  });
  const [diaSelecionado, setDiaSelecionado] = useState<number | null>(null);

  // Menu de Ações do Botão Flutuante (FAB)
  const [fabMenuVisible, setFabMenuVisible] = useState(false);

  // Modal de Criar / Editar Evento Individual
  const [eventoModalVisible, setEventoModalVisible] = useState(false);
  const [editandoEventoId, setEditandoEventoId] = useState<string | null>(null);
  const [mesOriginalEdicao, setMesOriginalEdicao] = useState<number>(mesVisualizado);
  const [titulo, setTitulo] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [tipo, setTipo] = useState<TipoEvento>('evento');
  const [descricao, setDescricao] = useState('');
  const [salvandoEvento, setSalvandoEvento] = useState(false);
  const [erroEventoModal, setErroEventoModal] = useState<string | null>(null);

  // Modal de Editar Dias Letivos do Mês
  const [diasLetivosModalVisible, setDiasLetivosModalVisible] = useState(false);
  const [mesEditandoDias, setMesEditandoDias] = useState<CalendarioMes | null>(null);
  const [novoDiasLetivos, setNovoDiasLetivos] = useState('');
  const [salvandoDiasLetivos, setSalvandoDiasLetivos] = useState(false);

  // Modal de Importação do PDF (URL ou Arquivo Local)
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [urlPdfInput, setUrlPdfInput] = useState('');
  const [importProgress, setImportProgress] = useState<ImportacaoCalendarioProgress | null>(null);
  const [importResultado, setImportResultado] = useState<ImportacaoCalendarioResultado | null>(null);
  const [importErro, setImportErro] = useState<string | null>(null);
  const [ultimaOrigemImportacao, setUltimaOrigemImportacao] = useState<{
    fileUri?: string;
    fileName?: string;
    pdfUrl?: string;
  } | null>(null);

  const carregarCalendario = useCallback(async () => {
    try {
      const dados = await calendarioService.getCalendarioAnual(anoLetivoAtual);
      setMesesCalendario(dados);
    } catch (err) {
      console.error('Erro ao carregar calendário anual:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [anoLetivoAtual]);

  useEffect(() => {
    carregarCalendario();
  }, [carregarCalendario]);

  const onRefresh = () => {
    setRefreshing(true);
    carregarCalendario();
  };

  // Mês atual selecionado no calendário
  const mesAtualObj = useMemo(() => {
    const encontrado = mesesCalendario.find((m) => m.mesNumero === mesVisualizado);
    if (encontrado) return encontrado;
    return {
      id: `calendario-${anoLetivoAtual}-${String(mesVisualizado).padStart(2, '0')}`,
      tipoDocumento: 'calendario_mes' as const,
      anoLetivo: anoLetivoAtual,
      mesNumero: mesVisualizado,
      mesNome: NOMES_MESES[mesVisualizado] || 'Mês',
      diasLetivos: 0,
      segmento: 'Ensino Fundamental - Anos Iniciais',
      eventos: [],
    };
  }, [mesesCalendario, mesVisualizado, anoLetivoAtual]);

  // Lista de eventos exibidos (do mês ou filtrados pelo dia clicado)
  const eventosExibidos = useMemo(() => {
    const todosDoMes = mesAtualObj.eventos || [];
    if (diaSelecionado === null) {
      return todosDoMes;
    }
    const dPad = String(diaSelecionado).padStart(2, '0');
    const diaIso = `${anoLetivoAtual}-${String(mesVisualizado).padStart(2, '0')}-${dPad}`;

    return todosDoMes.filter((ev) => {
      const ini = ev.dataInicio;
      const fim = ev.dataFim || ev.dataInicio;
      return diaIso >= ini && diaIso <= fim;
    });
  }, [mesAtualObj, diaSelecionado, anoLetivoAtual, mesVisualizado]);

  // ============================================================
  // HANDLERS: CRIAR / EDITAR / EXCLUIR EVENTO
  // ============================================================
  const handleAbrirCriarEvento = (mesPreSelecionado?: number, diaPreSelecionado?: number | null) => {
    const mesAlvo = mesPreSelecionado || mesVisualizado;
    const mesPad = String(mesAlvo).padStart(2, '0');
    const diaAlvo = diaPreSelecionado ? String(diaPreSelecionado).padStart(2, '0') : '01';

    setEditandoEventoId(null);
    setMesOriginalEdicao(mesAlvo);
    setTitulo('');
    setDataInicio(`${diaAlvo}/${mesPad}/${anoLetivoAtual}`);
    setDataFim('');
    setTipo('evento');
    setDescricao('');
    setErroEventoModal(null);
    setEventoModalVisible(true);
  };

  const handleAbrirEditarEvento = (ev: EventoCalendario, mesNumero: number) => {
    setEditandoEventoId(ev.id);
    setMesOriginalEdicao(mesNumero);
    setTitulo(ev.titulo);
    setDataInicio(converterIsoParaDataBr(ev.dataInicio));
    setDataFim(ev.dataFim ? converterIsoParaDataBr(ev.dataFim) : '');
    setTipo(ev.tipo || 'evento');
    setDescricao(ev.descricao || '');
    setErroEventoModal(null);
    setEventoModalVisible(true);
  };

  const handleSalvarEvento = async () => {
    const tituloLimpo = titulo.trim();
    const dataInicioLimpa = dataInicio.trim();
    const dataFimLimpa = dataFim.trim();

    if (!tituloLimpo) {
      setErroEventoModal('Informe o título ou descrição do evento.');
      return;
    }

    const dataInicioIso = converterDataBrParaIso(dataInicioLimpa);
    if (!dataInicioIso) {
      setErroEventoModal('Informe a data de início completa no formato DD/MM/AAAA (ex: 03/08/2026).');
      return;
    }

    let dataFimIso: string | undefined = undefined;
    if (dataFimLimpa) {
      const convertida = converterDataBrParaIso(dataFimLimpa);
      if (!convertida) {
        setErroEventoModal('Informe a data de término no formato DD/MM/AAAA (ex: 07/08/2026).');
        return;
      }
      if (convertida < dataInicioIso) {
        setErroEventoModal('A data de término não pode ser anterior à data de início.');
        return;
      }
      dataFimIso = convertida;
    }

    // Cálculo automático de dia ou período exibido
    const diaIni = dataInicioLimpa.slice(0, 2);
    const mesIni = dataInicioLimpa.slice(3, 5);
    let diaTextoCalculado = diaIni;

    if (dataFimLimpa && dataFimLimpa.length === 10) {
      const diaFim = dataFimLimpa.slice(0, 2);
      const mesFim = dataFimLimpa.slice(3, 5);
      if (diaIni === diaFim && mesIni === mesFim) {
        diaTextoCalculado = diaIni;
      } else if (mesIni === mesFim) {
        diaTextoCalculado = `${diaIni} a ${diaFim}`;
      } else {
        diaTextoCalculado = `${diaIni}/${mesIni} a ${diaFim}/${mesFim}`;
      }
    }

    setSalvandoEvento(true);
    setErroEventoModal(null);

    try {
      const payloadEvento: Omit<EventoCalendario, 'id'> = {
        titulo: tituloLimpo,
        diaTexto: diaTextoCalculado,
        dataInicio: dataInicioIso,
        dataFim: dataFimIso,
        tipo,
        descricao: descricao.trim() || undefined,
        publicoAlvo: 'Geral',
        segmento: 'Ensino Fundamental - Anos Iniciais',
      };

      if (editandoEventoId) {
        await calendarioService.atualizarEvento(
          editandoEventoId,
          payloadEvento,
          mesOriginalEdicao,
          anoLetivoAtual,
          'coordenacao'
        );
      } else {
        await calendarioService.criarEvento(payloadEvento, 'coordenacao');
      }

      setEventoModalVisible(false);
      await carregarCalendario();
    } catch (err: any) {
      setErroEventoModal(err?.message || 'Não foi possível salvar o evento.');
    } finally {
      setSalvandoEvento(false);
    }
  };

  const handleConfirmarExcluirEvento = (ev: EventoCalendario, mesNumero: number) => {
    Alert.alert(
      'Excluir Evento',
      `Deseja remover "${ev.titulo}" do mês de ${NOMES_MESES[mesNumero]}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              await calendarioService.excluirEvento(
                ev.id,
                mesNumero,
                anoLetivoAtual,
                'coordenacao'
              );
              await carregarCalendario();
            } catch (err: any) {
              Alert.alert('Erro', err?.message || 'Falha ao excluir evento.');
            }
          },
        },
      ]
    );
  };

  // ============================================================
  // HANDLERS: EDITAR DIAS LETIVOS DO MÊS
  // ============================================================
  const handleAbrirEditarDiasLetivos = (mes: CalendarioMes) => {
    setMesEditandoDias(mes);
    setNovoDiasLetivos(String(mes.diasLetivos || 0));
    setDiasLetivosModalVisible(true);
  };

  const handleSalvarDiasLetivos = async () => {
    if (!mesEditandoDias) return;
    const qtd = Math.max(0, parseInt(novoDiasLetivos.replace(/\D/g, ''), 10) || 0);
    setSalvandoDiasLetivos(true);
    try {
      await calendarioService.atualizarDiasLetivosMes(
        mesEditandoDias.anoLetivo,
        mesEditandoDias.mesNumero,
        qtd,
        'coordenacao'
      );
      setDiasLetivosModalVisible(false);
      await carregarCalendario();
    } catch (err: any) {
      Alert.alert('Erro', err?.message || 'Não foi possível atualizar os dias letivos.');
    } finally {
      setSalvandoDiasLetivos(false);
    }
  };

  // ============================================================
  // HANDLERS: IMPORTAÇÃO DO PDF
  // ============================================================
  const handleAbrirModalImportacao = () => {
    setImportProgress(null);
    setImportResultado(null);
    setImportErro(null);
    setImportModalVisible(true);
  };

  const executarImportacao = async (opcoes: {
    fileUri?: string;
    fileName?: string;
    pdfUrl?: string;
  }) => {
    setUltimaOrigemImportacao(opcoes);
    setImportProgress({
      etapa: 1,
      tituloEtapa: 'Iniciando importação...',
      mensagem: 'Preparando leitura do PDF do Calendário Escolar...',
      mesesProcessados: 0,
      totalMeses: 12,
      eventosExtraidos: 0,
      percentual: 5,
    });
    setImportResultado(null);
    setImportErro(null);

    try {
      const resultado = await importacaoCalendarioService.importarCalendarioDePdf({
        ...opcoes,
        onProgress: (prog) => setImportProgress(prog),
        role: 'coordenacao',
      });
      setImportResultado(resultado);
      await carregarCalendario();
    } catch (err: any) {
      setImportErro(
        err?.message || 'Falha ao processar o PDF do calendário escolar.'
      );
    }
  };

  const handleImportarViaLink = async () => {
    const linkLimpo = urlPdfInput.trim();
    if (!linkLimpo) {
      setImportErro('Informe a URL do arquivo PDF do calendário escolar.');
      return;
    }
    await executarImportacao({ pdfUrl: linkLimpo, fileName: 'Calendario_CEPAE_Link.pdf' });
  };

  const handleImportarViaArquivoLocal = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf'],
        copyToCacheDirectory: true,
      });

      if (res.canceled || !res.assets || res.assets.length === 0) {
        return;
      }

      const file = res.assets[0];
      await executarImportacao({
        fileUri: file.uri,
        fileName: file.name || 'Calendario_CEPAE.pdf',
      });
    } catch (err: any) {
      setImportErro(err?.message || 'Não foi possível selecionar o arquivo PDF.');
    }
  };

  const isProcessandoImportacao = Boolean(importProgress && !importResultado && !importErro);

  return (
    <View style={styles.container}>
      {/* 1. HEADER BAR LIMPO (Sem input de busca e sem scroll de meses) */}
      <HeaderBar
        title="Calendário Escolar"
        subtitle="Ensino Fundamental - Anos Iniciais"
        onBack={() => router.back()}
      />

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Theme.colors.primary} />
          <Text style={styles.loadingText}>Carregando calendário escolar...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Theme.colors.primary}
            />
          }
        >
          {/* 2. CARD DO CALENDÁRIO MENSAL CLÁSSICO COM GRID (Dom a Sáb) */}
          <CalendarioMensalCard
            anoLetivo={anoLetivoAtual}
            mesNumero={mesVisualizado}
            eventosDoMes={mesAtualObj.eventos}
            diasLetivosMes={mesAtualObj.diasLetivos}
            diaSelecionado={diaSelecionado}
            onSelectDia={(dia) => setDiaSelecionado(dia)}
            onChangeMes={(novoMes) => {
              setMesVisualizado(novoMes);
              setDiaSelecionado(null); // Reseta filtro de dia ao trocar de mês
            }}
            onEditarDiasLetivos={() => handleAbrirEditarDiasLetivos(mesAtualObj)}
          />

          {/* 3. SEÇÃO INFERIOR: EVENTOS DO MÊS / DIA SELECIONADO */}
          <View style={styles.eventsSection}>
            <View style={styles.eventsSectionHeader}>
              <View>
                <Text style={styles.eventsSectionTitle}>
                  Eventos de {mesAtualObj.mesNome}
                </Text>
                <Text style={styles.eventsSectionSubtitle}>
                  {eventosExibidos.length}{' '}
                  {eventosExibidos.length === 1 ? 'registro encontrado' : 'registros encontrados'}
                </Text>
              </View>

              {/* Chip de filtro ativo por dia com opção de limpar */}
              {diaSelecionado !== null && (
                <Pressable
                  onPress={() => setDiaSelecionado(null)}
                  style={styles.activeDayFilterChip}
                >
                  <Text style={styles.activeDayFilterText}>
                    Dia {diaSelecionado}
                  </Text>
                  <Ionicons name="close-circle" size={16} color="#4338CA" />
                </Pressable>
              )}
            </View>

            {/* Lista de Eventos */}
            {eventosExibidos.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons
                  name="calendar-outline"
                  size={42}
                  color={Theme.colors.textMuted}
                />
                <Text style={styles.emptyTitle}>
                  {diaSelecionado !== null
                    ? `Nenhum evento no dia ${diaSelecionado} de ${mesAtualObj.mesNome}`
                    : `Nenhum evento registrado em ${mesAtualObj.mesNome}`}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {diaSelecionado !== null
                    ? 'Toque no botão "Limpar" para visualizar todos os eventos do mês.'
                    : 'Toque no botão flutuante (+) para adicionar um evento ou importar o calendário PDF.'}
                </Text>

                {diaSelecionado !== null ? (
                  <AppButton
                    title={`Ver todos os eventos de ${mesAtualObj.mesNome}`}
                    variant="outline"
                    onPress={() => setDiaSelecionado(null)}
                    style={{ marginTop: 8 }}
                  />
                ) : (
                  <View style={styles.emptyActionsRow}>
                    <AppButton
                      title="Adicionar Evento"
                      onPress={() => handleAbrirCriarEvento(mesVisualizado)}
                      style={{ flex: 1 }}
                    />
                    <AppButton
                      title="Importar PDF"
                      variant="outline"
                      onPress={handleAbrirModalImportacao}
                      style={{ flex: 1 }}
                    />
                  </View>
                )}
              </View>
            ) : (
              eventosExibidos.map((ev) => {
                const cfg = TIPOS_EVENTO_CONFIG[ev.tipo] || TIPOS_EVENTO_CONFIG.evento;

                return (
                  <View key={ev.id} style={styles.eventCard}>
                    {/* Linha superior: Data + Categoria + Ações (Editar/Excluir) */}
                    <View style={styles.eventCardTop}>
                      <View style={styles.badgesWrapper}>
                        <View style={styles.dateBadge}>
                          <Ionicons
                            name="calendar"
                            size={12}
                            color={Theme.colors.primary}
                          />
                          <Text style={styles.dateBadgeText}>
                            Dia {ev.diaTexto || ev.dataInicio.slice(8, 10)}
                          </Text>
                        </View>

                        <View style={[styles.typeBadge, { backgroundColor: cfg.bg }]}>
                          <Ionicons name={cfg.icon} size={12} color={cfg.color} />
                          <Text style={[styles.typeBadgeText, { color: cfg.color }]}>
                            {cfg.label}
                          </Text>
                        </View>
                      </View>

                      {/* Ações da Coordenação no canto superior direito */}
                      <View style={styles.actionsRow}>
                        <Pressable
                          onPress={() => handleAbrirEditarEvento(ev, mesVisualizado)}
                          accessibilityRole="button"
                          accessibilityLabel={`Editar evento ${ev.titulo}`}
                          style={styles.actionIconBtn}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons
                            name="create-outline"
                            size={16}
                            color={Theme.colors.primary}
                          />
                        </Pressable>

                        <Pressable
                          onPress={() => handleConfirmarExcluirEvento(ev, mesVisualizado)}
                          accessibilityRole="button"
                          accessibilityLabel={`Excluir evento ${ev.titulo}`}
                          style={[styles.actionIconBtn, styles.deleteIconBtn]}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={16}
                            color={Theme.colors.danger}
                          />
                        </Pressable>
                      </View>
                    </View>

                    {/* Título do Evento */}
                    <Text style={styles.eventTitle}>{ev.titulo}</Text>

                    {/* Descrição se houver */}
                    {Boolean(ev.descricao) && (
                      <Text style={styles.eventDesc}>{ev.descricao}</Text>
                    )}
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>
      )}

      {/* 4. BOTÃO FLUTUANTE (FAB) COM AÇÕES MESCLADAS */}
      <FloatingActionButton
        onPress={() => setFabMenuVisible(true)}
        accessibilityLabel="Menu de ações do calendário escolar"
        iconName="add"
      />

      {/* ============================================================ */}
      {/* MODAL / MENU DE AÇÕES DO FAB                                 */}
      {/* ============================================================ */}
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
              <Text style={styles.fabMenuTitle}>Ações do Calendário</Text>
              <Pressable
                onPress={() => setFabMenuVisible(false)}
                hitSlop={8}
                style={styles.fabMenuCloseBtn}
              >
                <Ionicons name="close" size={20} color={Theme.colors.textSecondary} />
              </Pressable>
            </View>

            {/* Opção 1: Novo Evento Manual */}
            <Pressable
              style={({ pressed }) => [
                styles.fabMenuOption,
                pressed && styles.fabMenuOptionPressed,
              ]}
              onPress={() => {
                setFabMenuVisible(false);
                handleAbrirCriarEvento(mesVisualizado, diaSelecionado);
              }}
            >
              <View style={[styles.fabMenuIconCircle, { backgroundColor: '#EEF2FF' }]}>
                <Ionicons name="add" size={24} color={Theme.colors.primary} />
              </View>
              <View style={styles.fabMenuOptionTextWrapper}>
                <Text style={styles.fabMenuOptionTitle}>Cadastrar Evento Manual</Text>
                <Text style={styles.fabMenuOptionSubtitle}>
                  Adicionar feriado, reunião ou atividade em {mesAtualObj.mesNome}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
            </Pressable>

            {/* Opção 2: Importar Calendário PDF */}
            <Pressable
              style={({ pressed }) => [
                styles.fabMenuOption,
                pressed && styles.fabMenuOptionPressed,
              ]}
              onPress={() => {
                setFabMenuVisible(false);
                handleAbrirModalImportacao();
              }}
            >
              <View style={[styles.fabMenuIconCircle, { backgroundColor: '#DCFCE7' }]}>
                <Ionicons name="cloud-download-outline" size={22} color="#15803D" />
              </View>
              <View style={styles.fabMenuOptionTextWrapper}>
                <Text style={styles.fabMenuOptionTitle}>Importar Calendário PDF</Text>
                <Text style={styles.fabMenuOptionSubtitle}>
                  Ler arquivo oficial do CEPAE (link ou PDF salvo no aparelho)
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* ============================================================ */}
      {/* MODAL 1: CRIAR / EDITAR EVENTO DO CALENDÁRIO                 */}
      {/* ============================================================ */}
      <Modal
        visible={eventoModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setEventoModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderTitleRow}>
              <View style={styles.modalIconBox}>
                <Ionicons
                  name={editandoEventoId ? 'create-outline' : 'calendar'}
                  size={18}
                  color={Theme.colors.primary}
                />
              </View>
              <Text style={styles.modalTitle}>
                {editandoEventoId ? 'Editar Evento' : 'Novo Evento no Calendário'}
              </Text>
            </View>
            <Pressable
              onPress={() => setEventoModalVisible(false)}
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
            {Boolean(erroEventoModal) && (
              <View style={styles.errorAlert}>
                <Ionicons
                  name="alert-circle"
                  size={18}
                  color={Theme.colors.urgent}
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.errorAlertText}>{erroEventoModal}</Text>
              </View>
            )}

            <Text style={styles.fieldLabel}>Tipo de Registro *</Text>
            <View style={styles.tiposGrid}>
              {(Object.keys(TIPOS_EVENTO_CONFIG) as TipoEvento[]).map((tKey) => {
                const cfg = TIPOS_EVENTO_CONFIG[tKey];
                const selecionado = tipo === tKey;
                return (
                  <Pressable
                    key={tKey}
                    onPress={() => setTipo(tKey)}
                    style={[
                      styles.tipoSelectChip,
                      selecionado && {
                        backgroundColor: cfg.bg,
                        borderColor: cfg.color,
                      },
                    ]}
                  >
                    <Ionicons
                      name={cfg.icon}
                      size={14}
                      color={selecionado ? cfg.color : Theme.colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.tipoSelectChipText,
                        selecionado && {
                          color: cfg.color,
                          fontWeight: Theme.typography.weights.bold,
                        },
                      ]}
                    >
                      {cfg.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <AppInput
              label="Título do Evento / Feriado *"
              placeholder="Ex: Início do 2º Semestre Letivo"
              value={titulo}
              onChangeText={(t) => {
                setTitulo(t);
                if (erroEventoModal) setErroEventoModal(null);
              }}
            />

            <AppInput
              label="Data de Início (DD/MM/AAAA) *"
              placeholder="Ex: 03/08/2026"
              keyboardType="numeric"
              maxLength={10}
              value={dataInicio}
              onChangeText={(t) => {
                setDataInicio(formatarDataDigitada(t));
                if (erroEventoModal) setErroEventoModal(null);
              }}
            />

            <AppInput
              label="Data de Término (Opcional - DD/MM/AAAA)"
              placeholder="Ex: 07/08/2026"
              keyboardType="numeric"
              maxLength={10}
              value={dataFim}
              onChangeText={(t) => {
                setDataFim(formatarDataDigitada(t));
                if (erroEventoModal) setErroEventoModal(null);
              }}
            />

            {/* Indicador Informativo Dinâmico de Duração */}
            <View style={styles.duracaoEventoBadge}>
              <Ionicons
                name={dataFim.trim().length === 10 ? 'calendar' : 'today-outline'}
                size={16}
                color={Theme.colors.primary}
              />
              <Text style={styles.duracaoEventoText}>
                {dataFim.trim().length === 10
                  ? `Período do evento: ${dataInicio || 'Data inicial'} até ${dataFim}`
                  : `Evento de apenas um dia${dataInicio.length === 10 ? `: ${dataInicio}` : ' (preencha apenas a data de início)'}`}
              </Text>
            </View>

            <AppInput
              label="Observações / Detalhes (Opcional)"
              placeholder="Ex: Referente ao Ensino Fundamental - Anos Iniciais"
              multiline
              numberOfLines={3}
              value={descricao}
              onChangeText={setDescricao}
            />

            <View style={styles.modalButtonsRow}>
              <View style={styles.modalButtonCol}>
                <AppButton
                  title="Cancelar"
                  variant="outline"
                  onPress={() => setEventoModalVisible(false)}
                />
              </View>
              <View style={styles.modalButtonCol}>
                <AppButton
                  title={editandoEventoId ? 'Salvar' : 'Cadastrar'}
                  onPress={handleSalvarEvento}
                  loading={salvandoEvento}
                />
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* ============================================================ */}
      {/* MODAL 2: EDITAR DIAS LETIVOS DO MÊS                          */}
      {/* ============================================================ */}
      <Modal
        visible={diasLetivosModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDiasLetivosModalVisible(false)}
      >
        <View style={styles.centerOverlay}>
          <View style={styles.smallDialogCard}>
            <Text style={styles.smallDialogTitle}>
              Dias Letivos — {mesEditandoDias?.mesNome}
            </Text>
            <Text style={styles.smallDialogSub}>
              Informe o total de dias letivos deste mês para o Ensino Fundamental - Anos Iniciais:
            </Text>

            <AppInput
              label="Quantidade de Dias Letivos"
              placeholder="Ex: 21"
              keyboardType="numeric"
              value={novoDiasLetivos}
              onChangeText={setNovoDiasLetivos}
            />

            <View style={styles.modalButtonsRow}>
              <View style={styles.modalButtonCol}>
                <AppButton
                  title="Cancelar"
                  variant="outline"
                  onPress={() => setDiasLetivosModalVisible(false)}
                />
              </View>
              <View style={styles.modalButtonCol}>
                <AppButton
                  title="Salvar"
                  onPress={handleSalvarDiasLetivos}
                  loading={salvandoDiasLetivos}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* ============================================================ */}
      {/* MODAL 3: IMPORTAÇÃO DO PDF DO CALENDÁRIO                     */}
      {/* ============================================================ */}
      <Modal
        visible={importModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          if (!isProcessandoImportacao) {
            setImportModalVisible(false);
          }
        }}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderTitleRow}>
              <View style={styles.modalIconBox}>
                <Ionicons
                  name="cloud-download"
                  size={18}
                  color={Theme.colors.primary}
                />
              </View>
              <Text style={styles.modalTitle}>Importar Calendário (PDF)</Text>
            </View>
            {!isProcessandoImportacao && (
              <Pressable
                onPress={() => setImportModalVisible(false)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={24} color={Theme.colors.textPrimary} />
              </Pressable>
            )}
          </View>

          <ScrollView
            contentContainerStyle={styles.modalScroll}
            keyboardShouldPersistTaps="handled"
          >
            {/* ESTADO 1: PROCESSANDO */}
            {isProcessandoImportacao && importProgress && (
              <View style={styles.progressBox}>
                <ActivityIndicator size="large" color={Theme.colors.primary} />
                <Text style={styles.progressTitle}>
                  {importProgress.tituloEtapa}
                </Text>
                <Text style={styles.progressDesc}>{importProgress.mensagem}</Text>

                <View style={styles.progressBarTrack}>
                  <View
                    style={[
                      styles.progressBarFill,
                      { width: `${importProgress.percentual}%` },
                    ]}
                  />
                </View>
                <Text style={styles.progressPercent}>
                  {importProgress.percentual}% concluído
                </Text>

                <View style={styles.infoColumnNotice}>
                  <Ionicons
                    name="funnel-outline"
                    size={16}
                    color={Theme.colors.primary}
                  />
                  <Text style={styles.infoColumnNoticeText}>
                    Filtrando exclusivamente a 3ª coluna: Ensino Fundamental - Anos Iniciais (ignorando eventos exclusivos de DEI e Ensino Médio).
                  </Text>
                </View>
              </View>
            )}

            {/* ESTADO 2: SUCESSO */}
            {!isProcessandoImportacao && importResultado && (
              <View style={styles.resultSuccessBox}>
                <View style={styles.successIconCircle}>
                  <Ionicons
                    name="checkmark-circle"
                    size={42}
                    color={Theme.colors.success}
                  />
                </View>
                <Text style={styles.resultTitle}>
                  Calendário Importado com Sucesso!
                </Text>
                <Text style={styles.resultSub}>
                  Os 12 documentos mensais foram criados no banco de dados com os eventos da coluna de Ensino Fundamental - Anos Iniciais.
                </Text>

                <View style={styles.statsRow}>
                  <View style={styles.statCard}>
                    <Text style={styles.statValue}>
                      {importResultado.mesesSalvos}
                    </Text>
                    <Text style={styles.statLabel}>Meses Criados</Text>
                  </View>
                  <View style={styles.statCard}>
                    <Text style={styles.statValue}>
                      {importResultado.totalEventos}
                    </Text>
                    <Text style={styles.statLabel}>Eventos Extraídos</Text>
                  </View>
                  <View style={styles.statCard}>
                    <Text style={styles.statValue}>
                      {importResultado.totalDiasLetivosAno}
                    </Text>
                    <Text style={styles.statLabel}>Dias Letivos</Text>
                  </View>
                </View>

                <AppButton
                  title="Concluir e Ver Calendário"
                  onPress={() => setImportModalVisible(false)}
                  style={{ width: '100%', marginTop: Theme.spacing.md }}
                />
              </View>
            )}

            {/* ESTADO 3: FORMULÁRIO DE SELEÇÃO */}
            {!isProcessandoImportacao && !importResultado && (
              <View>
                <View style={styles.infoColumnNotice}>
                  <Ionicons
                    name="information-circle"
                    size={20}
                    color={Theme.colors.primary}
                  />
                  <Text style={styles.infoColumnNoticeText}>
                    O leitor analisa as 4 colunas de cada mês no PDF oficial do CEPAE e extrai apenas os eventos, feriados e dias letivos da 3ª coluna (Ensino Fundamental - Anos Iniciais).
                  </Text>
                </View>

                {Boolean(importErro) && (
                  <View style={styles.errorAlert}>
                    <Ionicons
                      name="alert-circle"
                      size={18}
                      color={Theme.colors.urgent}
                      style={{ marginRight: 8 }}
                    />
                    <Text style={styles.errorAlertText}>{importErro}</Text>
                  </View>
                )}

                {/* Opção 1: Link direto */}
                <View style={styles.importOptionCard}>
                  <Text style={styles.importOptionTitle}>
                    Opção 1: Baixar via Link do PDF Oficial
                  </Text>
                  <Text style={styles.importOptionDesc}>
                    Informe ou confirme o link direto para o PDF do Calendário Acadêmico do CEPAE/UFG:
                  </Text>

                  <AppInput
                    label="URL do PDF do Calendário"
                    placeholder="https://files.cercomp.ufg.br/..."
                    value={urlPdfInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    onChangeText={(t) => {
                      setUrlPdfInput(t);
                      if (importErro) setImportErro(null);
                    }}
                  />

                  <AppButton
                    title="Baixar PDF e Extrair Meses"
                    onPress={handleImportarViaLink}
                  />
                </View>

                {/* Opção 2: Arquivo local */}
                <View style={styles.importOptionCard}>
                  <Text style={styles.importOptionTitle}>
                    Opção 2: Selecionar PDF do Aparelho
                  </Text>
                  <Text style={styles.importOptionDesc}>
                    Caso já tenha baixado o arquivo PDF do calendário no seu celular, selecione-o abaixo:
                  </Text>

                  <AppButton
                    title="Escolher Arquivo PDF"
                    variant="outline"
                    onPress={handleImportarViaArquivoLocal}
                  />
                </View>

                {Boolean(importErro && ultimaOrigemImportacao) && (
                  <AppButton
                    title="Tentar Novamente"
                    onPress={() => executarImportacao(ultimaOrigemImportacao!)}
                    style={{ marginTop: Theme.spacing.sm }}
                  />
                )}
              </View>
            )}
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
  scrollContent: {
    paddingTop: 12,
    paddingBottom: 96,
  },
  eventsSection: {
    paddingHorizontal: 16,
    gap: 10,
  },
  eventsSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
    paddingHorizontal: 2,
  },
  eventsSectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  eventsSectionSubtitle: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  activeDayFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    gap: 6,
  },
  activeDayFilterText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4338CA',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 24,
    alignItems: 'center',
    gap: 10,
    marginVertical: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  emptyActionsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 8,
  },
  eventCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  eventCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  badgesWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  dateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  dateBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteIconBtn: {
    backgroundColor: '#FEE2E2',
  },
  eventTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    lineHeight: 20,
  },
  eventDesc: {
    fontSize: 12,
    color: '#4B5563',
    marginTop: 4,
    lineHeight: 18,
  },
  // Modal de Ações do FAB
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
  // Estilos das Modais de Cadastro / Edição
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
  fieldLabel: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textPrimary,
    marginBottom: Theme.spacing.xs,
  },
  tiposGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: Theme.spacing.md,
  },
  tipoSelectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Theme.borderRadius.md,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  tipoSelectChipText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: Theme.spacing.md,
  },
  modalButtonCol: {
    flex: 1,
  },
  centerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Theme.spacing.md,
  },
  smallDialogCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    ...Theme.shadows.card,
  },
  smallDialogTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    marginBottom: 4,
  },
  smallDialogSub: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    lineHeight: 18,
    marginBottom: Theme.spacing.md,
  },
  infoColumnNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Theme.colors.informativeBg,
    padding: Theme.spacing.sm,
    borderRadius: Theme.borderRadius.md,
    marginBottom: Theme.spacing.md,
  },
  infoColumnNoticeText: {
    flex: 1,
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.primaryDark,
    lineHeight: 18,
  },
  importOptionCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    marginBottom: Theme.spacing.md,
    ...Theme.shadows.card,
  },
  importOptionTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    marginBottom: 4,
  },
  importOptionDesc: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    lineHeight: 18,
    marginBottom: Theme.spacing.sm,
  },
  progressBox: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    gap: 10,
  },
  progressTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    textAlign: 'center',
  },
  progressDesc: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  progressBarTrack: {
    width: '100%',
    height: 10,
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: 5,
    overflow: 'hidden',
    marginTop: 8,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Theme.colors.primary,
  },
  progressPercent: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  resultSuccessBox: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  successIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: Theme.colors.successBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Theme.spacing.sm,
  },
  resultTitle: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    textAlign: 'center',
  },
  resultSub: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 4,
    marginBottom: Theme.spacing.md,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  statCard: {
    flex: 1,
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.sm,
    alignItems: 'center',
  },
  statValue: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  statLabel: {
    fontSize: 10,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  duracaoEventoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EEF2FF',
    borderRadius: Theme.borderRadius.sm,
    paddingHorizontal: Theme.spacing.sm,
    paddingVertical: 8,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  duracaoEventoText: {
    fontSize: 12,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.primary,
    flex: 1,
  },
});
