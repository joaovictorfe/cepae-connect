/**
 * src/components/calendario/CalendarioMensalCard.tsx
 * Componente visual de calendário clássico em formato de grid (Dom a Sáb) para um mês,
 * com navegação entre meses, identificação visual de feriados, recessos, avaliações,
 * seleção interativa de dia e legenda explicativa conforme protótipo aprovado.
 */

import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Theme } from '../../constants/theme';
import { EventoCalendario, TipoEvento } from '../../types/eventoCalendario';
import { NOMES_MESES } from '../../services/calendarioService';

export interface CalendarioMensalCardProps {
  anoLetivo: number;
  mesNumero: number; // 1 a 12
  eventosDoMes: EventoCalendario[];
  diasLetivosMes?: number;
  diaSelecionado: number | null;
  onSelectDia: (dia: number | null) => void;
  onChangeMes: (novoMes: number) => void;
  onEditarDiasLetivos?: () => void;
}

const DIAS_SEMANA_SIGLAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

interface DiaInfo {
  diaNumero: number;
  diaIso: string;
  diaSemanaIdx: number; // 0 = Dom, 6 = Sáb
  eventos: EventoCalendario[];
  temFeriadoOuRecesso: boolean;
  temAvaliacao: boolean;
  temOutroEvento: boolean;
  corTexto: string;
}

export function CalendarioMensalCard({
  anoLetivo,
  mesNumero,
  eventosDoMes,
  diasLetivosMes,
  diaSelecionado,
  onSelectDia,
  onChangeMes,
  onEditarDiasLetivos,
}: CalendarioMensalCardProps) {
  const nomeMes = NOMES_MESES[mesNumero] || 'Mês';

  // Cálculos do grid mensal
  const { totalDiasNoMes, primeiroDiaSemana, diasDoMes } = useMemo(() => {
    const totalDias = new Date(anoLetivo, mesNumero, 0).getDate();
    const primeiroSemana = new Date(anoLetivo, mesNumero - 1, 1).getDay();

    const dias: DiaInfo[] = [];
    const mesPad = String(mesNumero).padStart(2, '0');

    for (let d = 1; d <= totalDias; d++) {
      const dPad = String(d).padStart(2, '0');
      const diaIso = `${anoLetivo}-${mesPad}-${dPad}`;
      const diaSemanaIdx = new Date(anoLetivo, mesNumero - 1, d).getDay();

      // Encontra eventos ativos neste dia (seja dataInicio exata ou intervalo dataInicio..dataFim)
      const eventosNesteDia = eventosDoMes.filter((ev) => {
        const ini = ev.dataInicio;
        const fim = ev.dataFim || ev.dataInicio;
        return diaIso >= ini && diaIso <= fim;
      });

      const temFeriadoOuRecesso = eventosNesteDia.some(
        (ev) => ev.tipo === 'feriado' || ev.tipo === 'recesso'
      );
      const temAvaliacao = eventosNesteDia.some((ev) => ev.tipo === 'avaliacao');
      const temOutroEvento = eventosNesteDia.some(
        (ev) => ev.tipo !== 'feriado' && ev.tipo !== 'recesso' && ev.tipo !== 'avaliacao'
      );

      // Definição da cor do número do dia conforme o protótipo:
      // Domingos e Feriados/Recessos em Vermelho; Avaliações em Verde; Dias normais em Preto/Escuro
      let corTexto = '#1F2937';
      if (diaSemanaIdx === 0 || temFeriadoOuRecesso) {
        corTexto = '#DC2626'; // Vermelho
      } else if (temAvaliacao) {
        corTexto = '#059669'; // Verde
      }

      dias.push({
        diaNumero: d,
        diaIso,
        diaSemanaIdx,
        eventos: eventosNesteDia,
        temFeriadoOuRecesso,
        temAvaliacao,
        temOutroEvento,
        corTexto,
      });
    }

    return {
      totalDiasNoMes: totalDias,
      primeiroDiaSemana: primeiroSemana,
      diasDoMes: dias,
    };
  }, [anoLetivo, mesNumero, eventosDoMes]);

  const irParaMesAnterior = () => {
    if (mesNumero > 1) {
      onChangeMes(mesNumero - 1);
    } else {
      onChangeMes(12);
    }
  };

  const irParaProximoMes = () => {
    if (mesNumero < 12) {
      onChangeMes(mesNumero + 1);
    } else {
      onChangeMes(1);
    }
  };

  const alternarDiaSelecionado = (dia: number) => {
    if (diaSelecionado === dia) {
      onSelectDia(null); // Desmarca para ver todos do mês
    } else {
      onSelectDia(dia);
    }
  };

  return (
    <View style={styles.card}>
      {/* 1. TOPO: NAVEGAÇÃO DE MÊS / ANO */}
      <View style={styles.headerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mês anterior"
          onPress={irParaMesAnterior}
          hitSlop={12}
          style={({ pressed }) => [styles.navButton, pressed && styles.buttonPressed]}
        >
          <Ionicons name="chevron-back" size={22} color="#1F2937" />
        </Pressable>

        <View style={styles.titleWrapper}>
          <Text style={styles.monthTitle}>
            {nomeMes} {anoLetivo}
          </Text>
          {diasLetivosMes !== undefined && (
            <Pressable
              disabled={!onEditarDiasLetivos}
              onPress={onEditarDiasLetivos}
              style={({ pressed }) => [
                styles.diasLetivosPill,
                onEditarDiasLetivos && pressed && styles.pillPressed,
              ]}
            >
              <Ionicons
                name="school-outline"
                size={12}
                color="#15803D"
                style={{ marginRight: 4 }}
              />
              <Text style={styles.diasLetivosText}>
                {diasLetivosMes} {diasLetivosMes === 1 ? 'dia letivo' : 'dias letivos'}
              </Text>
              {Boolean(onEditarDiasLetivos) && (
                <Ionicons
                  name="create-outline"
                  size={12}
                  color="#15803D"
                  style={{ marginLeft: 4 }}
                />
              )}
            </Pressable>
          )}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Próximo mês"
          onPress={irParaProximoMes}
          hitSlop={12}
          style={({ pressed }) => [styles.navButton, pressed && styles.buttonPressed]}
        >
          <Ionicons name="chevron-forward" size={22} color="#1F2937" />
        </Pressable>
      </View>

      <View style={styles.divider} />

      {/* 2. CABEÇALHO DOS DIAS DA SEMANA (Dom a Sáb) */}
      <View style={styles.weekdaysRow}>
        {DIAS_SEMANA_SIGLAS.map((sigla, idx) => (
          <View key={sigla} style={styles.cellWrapper}>
            <Text
              style={[
                styles.weekdayText,
                idx === 0 && styles.weekdaySundayText,
              ]}
            >
              {sigla}
            </Text>
          </View>
        ))}
      </View>

      {/* 3. GRID DOS DIAS */}
      <View style={styles.daysGrid}>
        {/* Células vazias que antecedem o dia 1 do mês */}
        {Array.from({ length: primeiroDiaSemana }).map((_, idx) => (
          <View key={`empty-${idx}`} style={styles.dayCellContainer} />
        ))}

        {/* Dias do mês (1 a 28..31) */}
        {diasDoMes.map((diaInfo) => {
          const isSelected = diaSelecionado === diaInfo.diaNumero;
          const temEventos = diaInfo.eventos.length > 0;

          return (
            <View key={`day-${diaInfo.diaNumero}`} style={styles.dayCellContainer}>
              <Pressable
                onPress={() => alternarDiaSelecionado(diaInfo.diaNumero)}
                style={({ pressed }) => [
                  styles.dayButton,
                  isSelected && styles.dayButtonSelected,
                  pressed && styles.dayButtonPressed,
                ]}
              >
                <Text
                  style={[
                    styles.dayNumberText,
                    { color: diaInfo.corTexto },
                    diaInfo.temFeriadoOuRecesso && styles.dayBoldText,
                    isSelected && styles.dayNumberSelected,
                  ]}
                >
                  {diaInfo.diaNumero}
                </Text>

                {/* Marcador / Ponto de evento abaixo do dia */}
                <View style={styles.dotsRow}>
                  {diaInfo.temFeriadoOuRecesso && (
                    <View style={[styles.dotIndicator, { backgroundColor: '#DC2626' }]} />
                  )}
                  {diaInfo.temAvaliacao && (
                    <View style={[styles.dotIndicator, { backgroundColor: '#059669' }]} />
                  )}
                  {diaInfo.temOutroEvento && !diaInfo.temFeriadoOuRecesso && !diaInfo.temAvaliacao && (
                    <View style={[styles.dotIndicator, { backgroundColor: '#3B82F6' }]} />
                  )}
                  {!temEventos && (
                    <View style={styles.dotPlaceholder} />
                  )}
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>

      {/* 4. LEGENDA INFERIOR DO CARD (Conforme Mockup) */}
      <View style={styles.legendContainer}>
        <View style={styles.legendItem}>
          <View style={[styles.legendCircle, { backgroundColor: '#DC2626' }]} />
          <Text style={styles.legendLabel}>Feriados / Recessos</Text>
        </View>

        <View style={styles.legendItem}>
          <View style={[styles.legendCircle, { backgroundColor: '#111827' }]} />
          <Text style={styles.legendLabel}>Dias Letivos</Text>
        </View>

        <View style={styles.legendItem}>
          <View style={[styles.legendCircle, { backgroundColor: '#059669' }]} />
          <Text style={styles.legendLabel}>Provas / PEI</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingTop: 16,
    paddingBottom: 14,
    paddingHorizontal: 12,
    marginHorizontal: 16,
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginBottom: 12,
  },
  titleWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  diasLetivosPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    marginTop: 4,
  },
  pillPressed: {
    opacity: 0.75,
  },
  diasLetivosText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#15803D',
  },
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: {
    backgroundColor: '#E5E7EB',
  },
  divider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginBottom: 10,
  },
  weekdaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 6,
  },
  cellWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
    textAlign: 'center',
  },
  weekdaySundayText: {
    color: '#DC2626',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  dayCellContainer: {
    width: '14.285%', // 7 colunas exatas (100% / 7)
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  dayButton: {
    width: '88%',
    height: '88%',
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 2,
  },
  dayButtonSelected: {
    backgroundColor: '#EEF2FF', // Destaque circular azul suave como no mockup
    borderWidth: 1.5,
    borderColor: '#6366F1',
  },
  dayButtonPressed: {
    opacity: 0.7,
  },
  dayNumberText: {
    fontSize: 15,
    fontWeight: '500',
    textAlign: 'center',
  },
  dayBoldText: {
    fontWeight: '700',
  },
  dayNumberSelected: {
    color: '#4338CA',
    fontWeight: '800',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 4,
    marginTop: 2,
    gap: 2,
  },
  dotIndicator: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  dotPlaceholder: {
    width: 4,
    height: 4,
  },
  legendContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 12,
    marginTop: 8,
    paddingHorizontal: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendCircle: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 6,
  },
  legendLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#4B5563',
  },
});
