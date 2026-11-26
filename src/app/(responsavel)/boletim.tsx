import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../hooks/useAuth';
import { boletinsService } from '../../services/boletinsService';
import { Boletim } from '../../types/boletim';
import { HeaderBar } from '../../components/common/HeaderBar';
import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { FileViewer } from '../../components/FileViewer';
import { LoadingIndicator } from '../../components/LoadingIndicator';
import { EmptyState } from '../../components/EmptyState';
import { Colors } from '../../constants/colors';
import { Spacing } from '../../constants/spacing';
import { Typography } from '../../constants/typography';

export default function BoletimScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [boletim, setBoletim] = useState<Boletim | null>(null);
  const [loading, setLoading] = useState(true);
  const [pdfVisible, setPdfVisible] = useState(false);

  useEffect(() => {
    async function carregarBoletim() {
      if (!user?.matricula) {
        setBoletim(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        // RN01 & RN05: Consulta restrita à matrícula do aluno dependente logado
        const dados = await boletinsService.getBoletimPorMatricula(
          user.matricula,
          'responsavel',
          user.matricula
        );
        setBoletim(dados);
      } catch (err) {
        console.error('Erro ao consultar boletim:', err);
      } finally {
        setLoading(false);
      }
    }
    carregarBoletim();
  }, [user?.matricula]);

  return (
    <View style={styles.container}>
      <HeaderBar
        title="Boletim Escolar"
        subtitle={`Matrícula: ${user?.matricula || '---'}`}
        onBack={() => router.replace('/(responsavel)/turma')}
      />

      {loading ? (
        <LoadingIndicator message="Carregando notas e frequências..." />
      ) : !boletim ? (
        <EmptyState
          icon="📊"
          title="Boletim ainda não disponível"
          description="Os lançamentos de notas deste período letivo ainda estão em fase de processamento pela coordenação."
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Card style={styles.headerCard}>
            <Text style={styles.alunoNome}>{boletim.alunoNome}</Text>
            <Text style={styles.headerInfo}>
              Ano Letivo: {boletim.anoLetivo} • Período: {boletim.periodo}
            </Text>
            <Text style={styles.headerInfo}>
              Última atualização: {boletim.atualizadoEm}
            </Text>

            <View style={styles.pdfActionContainer}>
              <Button
                title="📄 Visualizar PDF Oficial do Boletim"
                variant="outline"
                onPress={() => setPdfVisible(true)}
                accessibilityLabel="Abrir visualização integrada do boletim escolar em PDF"
                style={styles.pdfButton}
              />
            </View>
          </Card>

          <Text style={styles.sectionTitle}>Rendimento por Disciplina:</Text>

          {boletim.disciplinas.map((disc, idx) => (
            <Card key={idx} style={styles.disciplinaCard}>
              <View style={styles.disciplinaTop}>
                <Text style={styles.disciplinaNome}>{disc.disciplina}</Text>
                <View
                  style={[
                    styles.situacaoBadge,
                    disc.situacao === 'Aprovado'
                      ? styles.badgeAprovado
                      : styles.badgeAtencao,
                  ]}
                >
                  <Text style={styles.situacaoText}>{disc.situacao}</Text>
                </View>
              </View>

              <View style={styles.notasRow}>
                <View style={styles.notaItem}>
                  <Text style={styles.notaLabel}>Notas Lançadas</Text>
                  <Text style={styles.notaValor}>
                    {disc.notas.length > 0 ? disc.notas.join(' • ') : '---'}
                  </Text>
                </View>

                <View style={styles.notaItem}>
                  <Text style={styles.notaLabel}>Média Bimestral</Text>
                  <Text style={styles.mediaValor}>{disc.media.toFixed(1)}</Text>
                </View>

                <View style={styles.notaItem}>
                  <Text style={styles.notaLabel}>Faltas</Text>
                  <Text style={styles.faltasValor}>{disc.faltas}</Text>
                </View>
              </View>
            </Card>
          ))}
        </ScrollView>
      )}

      {/* Visualizador integrado e transparente do PDF escolar */}
      <FileViewer
        visible={pdfVisible}
        fileName={`Boletim-${user?.matricula || 'Escolar'}.pdf`}
        fileUrl="https://cepae.ufg.br/boletins/exemplo-boletim.pdf"
        fileType="Boletim Oficial CEPAE / UFG"
        onClose={() => setPdfVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.neutral.background,
  },
  content: {
    padding: Spacing.md,
  },
  headerCard: {
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    backgroundColor: '#FFFFFF',
  },
  alunoNome: {
    fontSize: Typography.sizes.lg,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
  },
  headerInfo: {
    fontSize: Typography.sizes.xs,
    color: Colors.neutral.textSecondary,
    marginTop: 2,
  },
  pdfActionContainer: {
    marginTop: Spacing.md,
  },
  pdfButton: {
    minHeight: Spacing.minTouchTarget,
  },
  sectionTitle: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
    marginBottom: Spacing.sm,
    marginTop: Spacing.xs,
  },
  disciplinaCard: {
    marginBottom: Spacing.sm,
    padding: Spacing.md,
  },
  disciplinaTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  disciplinaNome: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
    flex: 1,
  },
  situacaoBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Spacing.borderRadius.sm,
  },
  badgeAprovado: {
    backgroundColor: Colors.feedback.successBackground,
  },
  badgeAtencao: {
    backgroundColor: Colors.feedback.warningBackground,
  },
  situacaoText: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
  },
  notasRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: Spacing.borderRadius.sm,
    padding: Spacing.sm,
  },
  notaItem: {
    alignItems: 'center',
  },
  notaLabel: {
    fontSize: Typography.sizes.xs - 2,
    color: Colors.neutral.textMuted,
    marginBottom: 2,
  },
  notaValor: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.medium,
    color: Colors.neutral.textPrimary,
  },
  mediaValor: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.bold,
    color: Colors.primary.main,
  },
  faltasValor: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.medium,
    color: Colors.feedback.error,
  },
});
