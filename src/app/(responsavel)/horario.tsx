import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  Pressable,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../hooks/useAuth';
import { horariosService, obterDiaSemanaAtual } from '../../services/horariosService';
import { HorarioEscolar, DiaSemana } from '../../types/horarioEscolar';
import { HeaderBar } from '../../components/common/HeaderBar';
import { Card } from '../../components/Card';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { EmptyState } from '../../components/EmptyState';
import { Colors } from '../../constants/colors';
import { Spacing } from '../../constants/spacing';
import { Typography } from '../../constants/typography';

const diasSemana: { dia: DiaSemana; sigla: string }[] = [
  { dia: 'Segunda-feira', sigla: 'SEG' },
  { dia: 'Terça-feira', sigla: 'TER' },
  { dia: 'Quarta-feira', sigla: 'QUA' },
  { dia: 'Quinta-feira', sigla: 'QUI' },
  { dia: 'Sexta-feira', sigla: 'SEX' },
];

export default function HorarioScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [horario, setHorario] = useState<HorarioEscolar | null>(null);
  const [loading, setLoading] = useState(true);
  const [diaSelecionado, setDiaSelecionado] = useState<DiaSemana>(obterDiaSemanaAtual());

  useEffect(() => {
    async function carregarHorario() {
      if (!user?.turmaId) {
        setHorario(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        // RN12: O horário escolar depende da turma do dependente
        const dados = await horariosService.getHorarioPorTurma(user.turmaId);
        setHorario(dados);
      } catch (err) {
        console.error('Erro ao carregar grade horária:', err);
      } finally {
        setLoading(false);
      }
    }
    carregarHorario();
  }, [user?.turmaId]);

  const gradeDoDia = horario?.grade.find((g) => g.diaSemana === diaSelecionado);

  return (
    <View style={styles.container}>
      <HeaderBar
        title="Horário das Aulas"
        subtitle={horario?.turmaNome ? `Turma: ${horario.turmaNome}` : 'Grade semanal'}
        onBack={() => router.replace('/(responsavel)/turma')}
      />

      {loading ? (
        <LoadingIndicator message="Carregando grade horária da turma..." />
      ) : !horario ? (
        <EmptyState
          icon="🕒"
          title="Grade horária não disponível"
          description="A grade de horários da turma ainda está em elaboração pela coordenação."
        />
      ) : (
        <View style={styles.content}>
          {/* Seletor compacto de dia da semana (SEG, TER, QUA, QUI, SEX) com tamanhos iguais */}
          <View style={styles.daysRow}>
            {diasSemana.map(({ dia, sigla }) => {
              const isActive = diaSelecionado === dia;
              return (
                <Pressable
                  key={dia}
                  onPress={() => setDiaSelecionado(dia)}
                  accessible={true}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={`Visualizar aulas de ${dia}`}
                  style={[styles.dayTab, isActive && styles.dayTabActive]}
                >
                  <Text style={[styles.dayTabText, isActive && styles.dayTabTextActive]}>
                    {sigla}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView contentContainerStyle={styles.aulasList}>
            <Text style={styles.diaHeader}>{diaSelecionado}:</Text>

            {!gradeDoDia || gradeDoDia.aulas.length === 0 ? (
              <EmptyState
                title="Sem aulas neste dia"
                description="Não há atividades curriculares agendadas para esta data."
              />
            ) : (
              gradeDoDia.aulas.map((aula, idx) => (
                <Card key={idx} style={styles.aulaCard}>
                  <View style={styles.horarioBox}>
                    <Text style={styles.horarioInicio}>{aula.horarioInicio}</Text>
                    <Text style={styles.horarioDiv}>até</Text>
                    <Text style={styles.horarioFim}>{aula.horarioFim}</Text>
                  </View>
                  <View style={styles.aulaInfo}>
                    <Text style={styles.disciplina}>{aula.disciplina}</Text>
                    {Boolean(aula.professor) && (
                      <Text style={styles.professor}>Docente: {aula.professor}</Text>
                    )}
                    {Boolean(aula.sala) && (
                      <Text style={styles.sala}>Sala: {aula.sala}</Text>
                    )}
                  </View>
                </Card>
              ))
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.neutral.background,
  },
  content: {
    flex: 1,
  },
  daysRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.neutral.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral.divider,
    gap: 8,
  },
  dayTab: {
    flex: 1,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Spacing.borderRadius.md,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: Colors.neutral.border,
  },
  dayTabActive: {
    backgroundColor: Colors.primary.main,
    borderColor: Colors.primary.dark,
  },
  dayTabText: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textSecondary,
  },
  dayTabTextActive: {
    color: Colors.primary.contrastText,
  },
  aulasList: {
    padding: Spacing.md,
  },
  diaHeader: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
    marginBottom: Spacing.sm,
  },
  aulaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    padding: Spacing.md,
  },
  horarioBox: {
    backgroundColor: Colors.feedback.infoBackground,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Spacing.borderRadius.sm,
    alignItems: 'center',
    minWidth: 72,
    marginRight: Spacing.md,
  },
  horarioInicio: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
    color: Colors.primary.main,
  },
  horarioDiv: {
    fontSize: 9,
    color: Colors.neutral.textMuted,
  },
  horarioFim: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textSecondary,
  },
  aulaInfo: {
    flex: 1,
  },
  disciplina: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
  },
  professor: {
    fontSize: Typography.sizes.xs,
    color: Colors.neutral.textSecondary,
    marginTop: 2,
  },
  sala: {
    fontSize: Typography.sizes.xs,
    color: Colors.neutral.textMuted,
    marginTop: 2,
  },
});
