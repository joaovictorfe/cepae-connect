import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { HeaderBar } from '../../components/common/HeaderBar';
import { SeletorFilhoBadge } from '../../components/common/SeletorFilhoModal';
import { Theme } from '../../constants/theme';
import { horariosService } from '../../services/horariosService';
import { boletinsService } from '../../services/boletinsService';

export default function TurmaResponsavelScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const alunoNome = user?.alunoNome;
  const turmaNome = user?.turmaNome;

  const [gradeHoje, setGradeHoje] = useState<{ hora: string; materia: string; isIntervalo: boolean }[]>([]);
  const [boletins, setBoletins] = useState<{ id: string; titulo: string; data: string }[]>([]);

  useEffect(() => {
    let isMounted = true;
    async function carregarDados() {
      try {
        if (user?.turmaId) {
          const horario = await horariosService.getHorarioPorTurma(user.turmaId);
          if (horario && horario.grade && horario.grade.length > 0) {
            const diasSemana = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
            const diaHoje = diasSemana[new Date().getDay()];
            const diaEncontrado = horario.grade.find((g) => g.diaSemana === diaHoje) || horario.grade[0];
            if (diaEncontrado && diaEncontrado.aulas && diaEncontrado.aulas.length > 0) {
              const aulasMapeadas = diaEncontrado.aulas.map((a) => ({
                hora: a.horarioInicio,
                materia: a.disciplina,
                isIntervalo: a.disciplina.toLowerCase().includes('intervalo'),
              }));
              if (isMounted) setGradeHoje(aulasMapeadas);
            } else if (isMounted) {
              setGradeHoje([]);
            }
          } else if (isMounted) {
            setGradeHoje([]);
          }
        } else if (isMounted) {
          setGradeHoje([]);
        }

        if (user?.matricula) {
          const listaBoletins = await boletinsService.getBoletinsPorMatricula(
            user.matricula,
            user.role || 'responsavel',
            user.matricula
          );
          if (listaBoletins && listaBoletins.length > 0) {
            const bolsMapeados = listaBoletins.map((b) => ({
              id: b.id,
              titulo: b.periodo,
              data: b.atualizadoEm ? `Disponível desde ${b.atualizadoEm}` : 'Disponível',
            }));
            if (isMounted) setBoletins(bolsMapeados);
          } else if (isMounted) {
            setBoletins([]);
          }
        } else if (isMounted) {
          setBoletins([]);
        }
      } catch (err) {
        console.warn('Erro ao carregar dados da turma:', err);
      }
    }
    carregarDados();
    return () => {
      isMounted = false;
    };
  }, [user?.turmaId, user?.matricula, user?.role]);

  return (
    <View style={styles.container}>
      <HeaderBar showLogo />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Context Header */}
        <View style={styles.contextHeader}>
          <Text style={styles.screenTitle}>Turma</Text>
          <SeletorFilhoBadge variant="pill" />
        </View>

        {/* Bento Grid */}
        <View style={styles.bentoGrid}>
          {/* Card: Horário de Hoje */}
          <View style={styles.bentoCard}>
            <View style={styles.cardHeader}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="time" size={20} color={Theme.colors.primary} />
                <Text style={styles.cardTitle}>Horário de Hoje</Text>
              </View>
            </View>

            {gradeHoje.length > 0 ? (
              <View style={styles.scheduleList}>
                {gradeHoje.map((item, index) => (
                  <View
                    key={index}
                    style={[
                      styles.scheduleRow,
                      item.isIntervalo && styles.intervaloRow,
                    ]}
                  >
                    <Text
                      style={[
                        styles.scheduleTime,
                        item.isIntervalo && styles.intervaloText,
                      ]}
                    >
                      {item.hora}
                    </Text>
                    <Text
                      style={[
                        styles.scheduleSubject,
                        item.isIntervalo && styles.intervaloText,
                      ]}
                    >
                      {item.materia}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.emptyNoticeContainer}>
                <Ionicons name="calendar-outline" size={20} color={Theme.colors.placeholder} />
                <Text style={styles.emptyNoticeText}>Nenhum horário cadastrado para hoje.</Text>
              </View>
            )}

            <Pressable
              onPress={() => router.push('/(responsavel)/horario')}
              accessibilityRole="button"
              accessibilityLabel="Ver horário completo semanal"
              style={({ pressed }) => [
                styles.viewMoreBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.viewMoreText}>Ver horário completo</Text>
              <Ionicons name="chevron-forward" size={16} color={Theme.colors.primary} />
            </Pressable>
          </View>

          {/* Card: Boletim do Aluno */}
          <View style={styles.bentoCard}>
            <View style={styles.cardHeader}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="document-text" size={20} color={Theme.colors.primary} />
                <Text style={styles.cardTitle}>Boletim do Aluno</Text>
              </View>
            </View>

            {boletins.length > 0 ? (
              <View style={styles.boletinsList}>
                {boletins.map((b) => (
                  <Pressable
                    key={b.id}
                    onPress={() => router.push('/(responsavel)/boletim')}
                    accessibilityRole="button"
                    accessibilityLabel={`Visualizar boletim do ${b.titulo}`}
                    style={({ pressed }) => [
                      styles.boletimItem,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.boletimIconBox}>
                      <Ionicons name="document-attach" size={20} color={Theme.colors.primary} />
                    </View>
                    <View style={styles.boletimInfo}>
                      <Text style={styles.boletimTitle}>{b.titulo}</Text>
                      <Text style={styles.boletimDate}>{b.data}</Text>
                    </View>
                    <Ionicons name="download-outline" size={20} color={Theme.colors.textSecondary} />
                  </Pressable>
                ))}
              </View>
            ) : (
              <View style={styles.emptyNoticeContainer}>
                <Ionicons name="document-outline" size={20} color={Theme.colors.placeholder} />
                <Text style={styles.emptyNoticeText}>Nenhum boletim disponível no momento.</Text>
              </View>
            )}
          </View>

          {/* Featured Banner: Comunicados da Turma (Figma 16:256) */}
          <Pressable
            onPress={() => router.push('/(responsavel)/comunicados')}
            accessibilityRole="button"
            accessibilityLabel="Acessar comunicados específicos da turma"
            style={({ pressed }) => [styles.turmaBanner, pressed && styles.pressed]}
          >
            <View style={styles.turmaBannerContent}>
              <View style={styles.turmaBannerIcon}>
                <Ionicons name="megaphone" size={28} color="#FFFFFF" />
              </View>
              <View style={styles.turmaBannerTexts}>
                <Text style={styles.turmaBannerTitle}>Comunicados da Turma</Text>
                <Text style={styles.turmaBannerSubtitle}>
                  Veja os avisos e recados importantes direcionados {turmaNome ? `ao ${turmaNome}` : 'à sua turma'}
                </Text>
              </View>
            </View>
            <Ionicons name="arrow-forward-circle" size={28} color="#FFFFFF" />
          </Pressable>
        </View>
      </ScrollView>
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
  contextHeader: {
    marginBottom: Theme.spacing.md,
  },
  screenTitle: {
    fontSize: Theme.typography.sizes.xxl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    marginBottom: 6,
  },
  turmaBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.eventBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Theme.borderRadius.pill,
    gap: 6,
  },
  turmaBadgeText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
  },
  bentoGrid: {
    gap: 16,
  },
  bentoCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  cardHeader: {
    marginBottom: Theme.spacing.sm,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  scheduleList: {
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderLight,
    marginTop: 4,
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
  },
  intervaloRow: {
    backgroundColor: Theme.colors.surfaceMuted,
    paddingHorizontal: 8,
    borderRadius: Theme.borderRadius.sm,
    marginVertical: 4,
  },
  scheduleTime: {
    width: 60,
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textSecondary,
  },
  scheduleSubject: {
    flex: 1,
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textPrimary,
  },
  intervaloText: {
    color: Theme.colors.textMuted,
    fontStyle: 'italic',
  },
  viewMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: Theme.spacing.md,
    gap: 4,
  },
  viewMoreText: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.primary,
  },
  boletinsList: {
    gap: 8,
  },
  boletimItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    padding: Theme.spacing.sm,
    borderRadius: Theme.borderRadius.md,
  },
  boletimIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Theme.spacing.sm,
  },
  boletimInfo: {
    flex: 1,
  },
  boletimTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
  },
  boletimDate: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  turmaBanner: {
    backgroundColor: Theme.colors.primary,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...Theme.shadows.card,
  },
  turmaBannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  turmaBannerIcon: {
    marginRight: Theme.spacing.md,
  },
  turmaBannerTexts: {
    flex: 1,
  },
  turmaBannerTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: '#FFFFFF',
    marginBottom: 2,
  },
  turmaBannerSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.primaryTint,
    lineHeight: 18,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  emptyNoticeContainer: {
    paddingVertical: Theme.spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emptyNoticeText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textMuted,
    textAlign: 'center',
  },
});
