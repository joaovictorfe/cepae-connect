import React, { useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAlunos } from '../../../hooks/useAlunos';
import { boletinsService } from '../../../services/boletinsService';
import { Header } from '../../../components/Header';
import { Card } from '../../../components/Card';
import { Button } from '../../../components/Button';
import { Input } from '../../../components/Input';
import { Modal } from '../../../components/Modal';
import { LoadingIndicator } from '../../../components/LoadingIndicator';
import { EmptyState } from '../../../components/EmptyState';
import { Boletim } from '../../../types/boletim';
import { Colors } from '../../../constants/colors';
import { Spacing } from '../../../constants/spacing';
import { Typography } from '../../../constants/typography';

export default function GestaoBoletinsScreen() {
  const router = useRouter();
  const { alunos, isLoading } = useAlunos();

  const [modalVisible, setModalVisible] = useState(false);
  const [matricula, setMatricula] = useState('');
  const [periodo, setPeriodo] = useState('1º Bimestre');
  const [disciplina, setDisciplina] = useState('');
  const [nota1, setNota1] = useState('');
  const [nota2, setNota2] = useState('');
  const [faltas, setFaltas] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const handleProcessarBoletim = async () => {
    if (!matricula.trim()) {
      setErro('Selecione ou digite a matrícula do aluno.');
      return;
    }

    if (!disciplina.trim()) {
      setErro('Informe o nome da disciplina.');
      return;
    }

    const aluno = alunos.find((a) => a.matricula === matricula.trim());
    if (!aluno) {
      setErro('Aluno não encontrado para a matrícula informada.');
      return;
    }

    setSubmitting(true);
    setErro(null);

    try {
      const n1 = parseFloat(nota1) || 0;
      const n2 = parseFloat(nota2) || 0;
      const media = (n1 + n2) / 2;

      await boletinsService.salvarBoletim(
        {
          alunoId: aluno.id,
          matricula: aluno.matricula,
          alunoNome: aluno.nomeCompleto,
          anoLetivo: 2026,
          periodo,
          disciplinas: [
            {
              disciplina: disciplina.trim(),
              notas: [n1, n2],
              media,
              faltas: parseInt(faltas, 10) || 0,
              situacao: media >= 6.0 ? 'Aprovado' : 'Recuperação',
            },
          ],
        },
        'coordenacao'
      );
      setModalVisible(false);
      setMatricula('');
      setDisciplina('');
      setNota1('');
      setNota2('');
      setFaltas('');
      alert('Boletim processado e vinculado com sucesso ao aluno.');
    } catch (err: any) {
      setErro(err?.message || 'Erro ao processar notas.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <Header
        title="Gestão de Boletins"
        subtitle="Processamento e Upload de Notas (RF12, RN09)"
        onBack={() => router.back()}
        rightAction={
          <Button
            title="+ Lançar"
            onPress={() => {
              setErro(null);
              setModalVisible(true);
            }}
            variant="secondary"
            style={styles.headerBtn}
            textStyle={styles.headerBtnText}
          />
        }
      />

      <View style={styles.bannerInfo}>
        <Text style={styles.bannerTitle}>Módulo de Notas e Rendimento Escolar</Text>
        <Text style={styles.bannerText}>
          Aqui a coordenação processa os lançamentos por matrícula, garantindo que cada responsável acesse exclusivamente o boletim do seu estudante dependente (RN01, RN05).
        </Text>
      </View>

      {isLoading ? (
        <LoadingIndicator message="Carregando dados dos alunos..." />
      ) : (
        <FlatList
          data={alunos}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <Text style={styles.sectionHeader}>Discentes Cadastrados para Vínculo de Notas:</Text>
          }
          ListEmptyComponent={
            <EmptyState
              title="Nenhum aluno disponível"
              description="Cadastre discentes no módulo de Alunos antes de processar os boletins."
            />
          }
          renderItem={({ item }) => (
            <Card style={styles.card}>
              <View style={styles.cardRow}>
                <View style={styles.cardInfo}>
                  <Text style={styles.nomeAluno}>{item.nomeCompleto}</Text>
                  <Text style={styles.matriculaText}>Matrícula: {item.matricula}</Text>
                  <Text style={styles.turmaText}>Turma: {item.turmaNome || item.turmaId}</Text>
                </View>
                <Button
                  title="Lançar Notas"
                  variant="outline"
                  onPress={() => {
                    setMatricula(item.matricula);
                    setErro(null);
                    setModalVisible(true);
                  }}
                  style={styles.lancarBtn}
                  textStyle={styles.lancarBtnText}
                />
              </View>
            </Card>
          )}
        />
      )}

      {/* Modal de Lançamento */}
      <Modal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title="Processar Notas de Boletim"
      >
        {Boolean(erro) && (
          <View style={styles.modalError}>
            <Text style={styles.modalErrorText}>{erro}</Text>
          </View>
        )}

        <Input
          label="Matrícula do Aluno"
          placeholder="Ex: 2026001"
          keyboardType="numeric"
          value={matricula}
          onChangeText={setMatricula}
        />

        <Input
          label="Período Letivo"
          placeholder="1º Bimestre"
          value={periodo}
          onChangeText={setPeriodo}
        />

        <Input
          label="Disciplina"
          placeholder="Ex: Língua Portuguesa"
          value={disciplina}
          onChangeText={setDisciplina}
        />

        <View style={styles.rowInputs}>
          <View style={styles.halfInput}>
            <Input
              label="Nota 1"
              placeholder="0.0"
              keyboardType="numeric"
              value={nota1}
              onChangeText={setNota1}
            />
          </View>
          <View style={styles.halfInput}>
            <Input
              label="Nota 2"
              placeholder="0.0"
              keyboardType="numeric"
              value={nota2}
              onChangeText={setNota2}
            />
          </View>
        </View>

        <Input
          label="Total de Faltas"
          placeholder="0"
          keyboardType="numeric"
          value={faltas}
          onChangeText={setFaltas}
        />

        <View style={styles.modalActions}>
          <Button
            title="Salvar Boletim do Aluno"
            onPress={handleProcessarBoletim}
            loading={submitting}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.neutral.background,
  },
  headerBtn: {
    minHeight: 36,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
  },
  headerBtnText: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.bold,
  },
  bannerInfo: {
    backgroundColor: Colors.feedback.infoBackground,
    padding: Spacing.md,
    margin: Spacing.md,
    borderRadius: Spacing.borderRadius.md,
    borderLeftWidth: 4,
    borderLeftColor: Colors.feedback.info,
  },
  bannerTitle: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.bold,
    color: Colors.feedback.infoText,
    marginBottom: Spacing.xs,
  },
  bannerText: {
    fontSize: Typography.sizes.xs,
    color: Colors.neutral.textSecondary,
    lineHeight: Typography.sizes.xs * Typography.lineHeights.normal,
  },
  list: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  sectionHeader: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
    marginBottom: Spacing.sm,
  },
  card: {
    marginBottom: Spacing.sm,
    padding: Spacing.md,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardInfo: {
    flex: 1,
  },
  nomeAluno: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
  },
  matriculaText: {
    fontSize: Typography.sizes.xs,
    color: Colors.neutral.textMuted,
    marginTop: 2,
  },
  turmaText: {
    fontSize: Typography.sizes.xs,
    color: Colors.neutral.textSecondary,
    marginTop: 2,
  },
  lancarBtn: {
    minHeight: 36,
    paddingHorizontal: Spacing.sm,
    marginLeft: Spacing.sm,
  },
  lancarBtnText: {
    fontSize: Typography.sizes.xs,
  },
  rowInputs: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  halfInput: {
    flex: 1,
  },
  modalActions: {
    marginTop: Spacing.sm,
  },
  modalError: {
    backgroundColor: Colors.feedback.errorBackground,
    padding: Spacing.sm,
    borderRadius: Spacing.borderRadius.sm,
    marginBottom: Spacing.sm,
  },
  modalErrorText: {
    color: Colors.feedback.errorText,
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.medium,
  },
});
