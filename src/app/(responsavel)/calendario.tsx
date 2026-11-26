import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { HeaderBar } from '../../components/common/HeaderBar';
import { CalendarioMensalCard } from '../../components/calendario/CalendarioMensalCard';
import { Theme } from '../../constants/theme';
import {
  calendarioService,
  NOMES_MESES,
} from '../../services/calendarioService';
import {
  CalendarioMes,
  EventoCalendario,
  TipoEvento,
} from '../../types/eventoCalendario';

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

export default function CalendarioResponsavelScreen() {
  const router = useRouter();
  const anoLetivoAtual = 2026;

  const [mesesCalendario, setMesesCalendario] = useState<CalendarioMes[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Navegação do mês e seleção de dia
  const [mesVisualizado, setMesVisualizado] = useState<number>(() => {
    const mesHoje = new Date().getMonth() + 1;
    return mesHoje >= 1 && mesHoje <= 12 ? mesHoje : 8;
  });
  const [diaSelecionado, setDiaSelecionado] = useState<number | null>(null);

  const carregarCalendario = useCallback(async () => {
    try {
      const dados = await calendarioService.getCalendarioAnual(anoLetivoAtual);
      setMesesCalendario(dados);
    } catch (err) {
      console.error('Erro ao carregar calendário escolar:', err);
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

  // Mês selecionado no calendário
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
          <Text style={styles.loadingText}>Consultando calendário oficial...</Text>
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
              setDiaSelecionado(null);
            }}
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

            {/* Lista de Eventos (Modo Leitura) */}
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
                    ? 'Toque no botão "Limpar" acima para visualizar todos os eventos do mês.'
                    : 'Não há atividades escolares agendadas para este mês até o momento.'}
                </Text>

                {diaSelecionado !== null && (
                  <Pressable
                    onPress={() => setDiaSelecionado(null)}
                    style={styles.clearFilterButton}
                  >
                    <Text style={styles.clearFilterButtonText}>
                      Ver todos os eventos de {mesAtualObj.mesNome}
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : (
              eventosExibidos.map((ev) => {
                const cfg = TIPOS_EVENTO_CONFIG[ev.tipo] || TIPOS_EVENTO_CONFIG.evento;

                return (
                  <View key={ev.id} style={styles.eventCard}>
                    {/* Linha superior: Data + Categoria */}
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
    paddingBottom: 40,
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
  clearFilterButton: {
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: '#EEF2FF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  clearFilterButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4338CA',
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
});
