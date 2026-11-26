import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAlunos } from '../../../hooks/useAlunos';
import { useTurmas } from '../../../hooks/useTurmas';
import { alunosService } from '../../../services/alunosService';
import { Header } from '../../../components/Header';
import { Card } from '../../../components/Card';
import { Button } from '../../../components/Button';
import { Input } from '../../../components/Input';
import { Modal } from '../../../components/Modal';
import { LoadingIndicator } from '../../../components/LoadingIndicator';
import { EmptyState } from '../../../components/EmptyState';
import { AlunoInfoModal } from '../../../components/alunos/AlunoInfoModal';
import { Aluno } from '../../../types/aluno';
import { Colors } from '../../../constants/colors';
import { Spacing } from '../../../constants/spacing';
import { Typography } from '../../../constants/typography';

export default function GestaoAlunosScreen() {
  const router = useRouter();
  const { alunos, isLoading, refetch } = useAlunos();
  const { turmas } = useTurmas();

  const [busca, setBusca] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [alunoSelecionado, setAlunoSelecionado] = useState<Aluno | null>(null);
  const [matricula, setMatricula] = useState('');
  const [nomeCompleto, setNomeCompleto] = useState('');
  const [responsavelNome, setResponsavelNome] = useState('');
  const [responsavelContato, setResponsavelContato] = useState('');
  const [turmaSelecionada, setTurmaSelecionada] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const alunosFiltrados = alunos.filter((a) => {
    const termo = busca.toLowerCase();
    return (
      a.nomeCompleto.toLowerCase().includes(termo) ||
      a.matricula.toLowerCase().includes(termo) ||
      (a.responsavelNome && a.responsavelNome.toLowerCase().includes(termo))
    );
  });

  const handleCadastrarAluno = async () => {
    if (!matricula.trim() || !nomeCompleto.trim() || !responsavelNome.trim()) {
      setErro('Preencha os campos obrigatórios (Matrícula, Nome e Responsável).');
      return;
    }

    if (!turmaSelecionada && turmas.length > 0) {
      setErro('Selecione uma turma para vincular o aluno.');
      return;
    }

    setSubmitting(true);
    setErro(null);

    try {
      const turmaObj = turmas.find((t) => t.id === turmaSelecionada);
      await alunosService.criarAluno(
        {
          matricula: matricula.trim(), // RN11: unicidade de matrícula
          nomeCompleto: nomeCompleto.trim().toUpperCase(),
          responsavelNome: responsavelNome.trim(),
          responsavelContato: responsavelContato.trim(),
          turmaId: turmaSelecionada,
          turmaNome: turmaObj?.nome,
          ativo: true,
        },
        'coordenacao'
      );
      setModalVisible(false);
      setMatricula('');
      setNomeCompleto('');
      setResponsavelNome('');
      setResponsavelContato('');
      await refetch();
    } catch (err: any) {
      setErro(err?.message || 'Erro ao cadastrar discente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <Header
        title="Gestão de Alunos"
        subtitle="Vínculo de Turmas e Matrículas (RF19, RN11)"
        onBack={() => router.back()}
        rightAction={
          <Button
            title="+ Aluno"
            onPress={() => {
              setErro(null);
              if (turmas.length > 0 && !turmaSelecionada) {
                setTurmaSelecionada(turmas[0].id);
              }
              setModalVisible(true);
            }}
            variant="secondary"
            style={styles.headerBtn}
            textStyle={styles.headerBtnText}
          />
        }
      />

      <View style={styles.searchBox}>
        <Input
          label="Pesquisar Aluno"
          placeholder="Busque por nome, matrícula ou responsável..."
          value={busca}
          onChangeText={setBusca}
        />
      </View>

      {isLoading ? (
        <LoadingIndicator message="Carregando estudantes..." />
      ) : (
        <FlatList
          data={alunosFiltrados}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              title="Nenhum aluno encontrado"
              description={
                busca
                  ? 'Nenhum resultado com o termo pesquisado.'
                  : 'Cadastre os alunos para vincular às turmas escolares.'
              }
              actionTitle={busca ? undefined : '+ Cadastrar Aluno'}
              onAction={busca ? undefined : () => setModalVisible(true)}
            />
          }
          renderItem={({ item }) => (
            <Card
              style={styles.card}
              onPress={() => setAlunoSelecionado(item)}
              accessibilityLabel={`Ver informações e credenciais do aluno ${item.nomeCompleto}`}
            >
              <View style={styles.cardTop}>
                <Text style={styles.nomeAluno}>{item.nomeCompleto}</Text>
                <View style={styles.matriculaTag}>
                  <Text style={styles.matriculaText}>Matrícula: {item.matricula}</Text>
                </View>
              </View>

              <Text style={styles.infoRow}>
                Turma: <Text style={styles.infoHighlight}>{item.turmaNome || item.turmaId}</Text>
              </Text>
              <Text style={styles.infoRow}>
                Responsável: <Text style={styles.infoHighlight}>{item.responsavelNome || 'Aguardando cadastro'}</Text>
              </Text>
              {Boolean(item.responsavelContato) && (
                <Text style={styles.infoRow}>Contato: {item.responsavelContato}</Text>
              )}
            </Card>
          )}
        />
      )}

      {/* Modal Cadastro de Aluno */}
      <Modal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title="Cadastrar Aluno"
      >
        {Boolean(erro) && (
          <View style={styles.modalError}>
            <Text style={styles.modalErrorText}>{erro}</Text>
          </View>
        )}

        <Input
          label="Número de Matrícula (Chave Única RN11)"
          placeholder="Ex: 2026001"
          keyboardType="numeric"
          value={matricula}
          onChangeText={setMatricula}
        />

        <Input
          label="Nome Completo do Aluno"
          placeholder="Ex: LUCAS SILVA PEREIRA"
          value={nomeCompleto}
          onChangeText={setNomeCompleto}
          autoCapitalize="characters"
        />

        <Input
          label="Nome do Responsável Legal"
          placeholder="Ex: Sônia Maria Pereira"
          value={responsavelNome}
          onChangeText={setResponsavelNome}
        />

        <Input
          label="Telefone / Contato do Responsável"
          placeholder="(62) 99888-7766"
          keyboardType="phone-pad"
          value={responsavelContato}
          onChangeText={setResponsavelContato}
        />

        <Text style={styles.selectTurmaLabel}>Turma do Aluno:</Text>
        <View style={styles.turmasList}>
          {turmas.map((t) => (
            <Button
              key={t.id}
              title={`${t.nome} (${t.turno})`}
              variant={turmaSelecionada === t.id ? 'secondary' : 'outline'}
              onPress={() => setTurmaSelecionada(t.id)}
              style={styles.turmaBtn}
            />
          ))}
        </View>

        <View style={styles.modalActions}>
          <Button
            title="Salvar Cadastro"
            onPress={handleCadastrarAluno}
            loading={submitting}
          />
        </View>
      </Modal>

      {/* Modal Genérica de Informações do Aluno */}
      <AlunoInfoModal
        visible={Boolean(alunoSelecionado)}
        aluno={alunoSelecionado}
        onClose={() => setAlunoSelecionado(null)}
        onAlunoAtualizado={async () => {
          await refetch();
        }}
        onAlunoExcluido={async () => {
          setAlunoSelecionado(null);
          await refetch();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.neutral.background,
    position: 'relative',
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
  searchBox: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
  },
  list: {
    padding: Spacing.md,
  },
  card: {
    marginBottom: Spacing.md,
    padding: Spacing.md,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.xs,
  },
  nomeAluno: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
    flex: 1,
  },
  matriculaTag: {
    backgroundColor: Colors.neutral.divider,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Spacing.borderRadius.sm,
  },
  matriculaText: {
    fontSize: Typography.sizes.xs,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textSecondary,
  },
  infoRow: {
    fontSize: Typography.sizes.sm,
    color: Colors.neutral.textSecondary,
    marginTop: 2,
  },
  infoHighlight: {
    color: Colors.neutral.textPrimary,
    fontWeight: Typography.weights.medium,
  },
  selectTurmaLabel: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  turmasList: {
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  turmaBtn: {
    minHeight: 38,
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
