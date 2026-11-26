import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlunoInfoModal } from '../../../components/alunos/AlunoInfoModal';
import { NovoAlunoModal } from '../../../components/alunos/NovoAlunoModal';
import { NovoHorarioModal } from '../../../components/turmas/NovoHorarioModal';
import { AppInput } from '../../../components/common/AppInput';
import { Theme } from '../../../constants/theme';
import { alunosService } from '../../../services/alunosService';
import { authService } from '../../../services/authService';
import { horariosService, obterDiaSemanaAtual } from '../../../services/horariosService';
import { turmasService } from '../../../services/turmasService';
import { Aluno } from '../../../types/aluno';
import { AulaHorario, DiaSemana, GradeDia, HorarioEscolar } from '../../../types/horarioEscolar';
import { Turma } from '../../../types/turma';

const DIAS_SEMANA_ABAS: { dia: DiaSemana; sigla: string }[] = [
  { dia: 'Segunda-feira', sigla: 'SEG' },
  { dia: 'Terça-feira', sigla: 'TER' },
  { dia: 'Quarta-feira', sigla: 'QUA' },
  { dia: 'Quinta-feira', sigla: 'QUI' },
  { dia: 'Sexta-feira', sigla: 'SEX' },
];

/**
 * Extrai as 2 iniciais do aluno (primeiro nome e segundo nome) para o avatar.
 */
function extrairIniciaisAluno(nomeCompleto?: string): string {
  if (!nomeCompleto) return 'AL';
  const preposicoes = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);
  const partes = nomeCompleto
    .trim()
    .split(/\s+/)
    .filter((p) => Boolean(p) && !preposicoes.has(p.toLowerCase()));

  if (partes.length === 0) return 'AL';
  if (partes.length === 1) {
    const limpo = partes[0].replace(/[^a-zA-ZÀ-ÿ]/g, '');
    return (limpo.slice(0, 2) || 'AL').toUpperCase();
  }
  const p1 = partes[0][0] || '';
  const p2 = partes[1][0] || '';
  return (p1 + p2).toUpperCase();
}

export default function TurmaDetalhesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [turma, setTurma] = useState<Turma | null>(null);
  const [loading, setLoading] = useState(true);

  // Campos de edição da turma (auto-salvos no blur)
  const [nomeEdit, setNomeEdit] = useState('');
  const [salaEdit, setSalaEdit] = useState('');
  const [salvandoCampo, setSalvandoCampo] = useState(false);

  // Grade de Horários
  const [horarioDaTurma, setHorarioDaTurma] = useState<HorarioEscolar | null>(null);
  const [diaSelecionado, setDiaSelecionado] = useState<DiaSemana>(obterDiaSemanaAtual());

  // Edição inline de uma aula
  const [aulaIndexEmEdicao, setAulaIndexEmEdicao] = useState<number | null>(null);
  const [disciplinaAulaEdit, setDisciplinaAulaEdit] = useState('');
  const [professorAulaEdit, setProfessorAulaEdit] = useState('');
  const [salvandoHorario, setSalvandoHorario] = useState(false);

  // Alunos da Turma
  const [alunosDaTurma, setAlunosDaTurma] = useState<Aluno[]>([]);
  const [loadingAlunos, setLoadingAlunos] = useState(false);
  const [buscaAluno, setBuscaAluno] = useState('');
  const [expandirAlunos, setExpandirAlunos] = useState(false);

  // Modal padrão de Informações do Aluno (modal nativo normal)
  const [alunoModalSelecionado, setAlunoModalSelecionado] = useState<Aluno | null>(null);

  // Modais de Criação e Estados de Gestão
  const [modalNovoAlunoVisible, setModalNovoAlunoVisible] = useState(false);
  const [modalNovoHorarioVisible, setModalNovoHorarioVisible] = useState(false);
  const [excluindoTurma, setExcluindoTurma] = useState(false);
  const [isCoordenacao, setIsCoordenacao] = useState(true);

  useEffect(() => {
    const verificarRole = async () => {
      try {
        const sessao = await authService.getCurrentSession();
        if (sessao) {
          setIsCoordenacao(sessao.is_admin === true);
        }
      } catch {
        // Mantém padrão true para rota da coordenação
      }
    };
    verificarRole();
  }, []);

  useEffect(() => {
    if (id) {
      carregarDadosTurma(id);
    }
  }, [id]);

  const carregarDadosTurma = async (turmaId: string) => {
    setLoading(true);
    setLoadingAlunos(true);
    try {
      const [turmaData, horario, alunos] = await Promise.all([
        turmasService.getTurmaById(turmaId),
        horariosService.getHorarioPorTurma(turmaId),
        alunosService.getAlunos(turmaId),
      ]);

      if (turmaData) {
        setTurma(turmaData);
        setNomeEdit(turmaData.nome);
        setSalaEdit(turmaData.sala || '');
      }

      setHorarioDaTurma(horario);

      const alunosOrdenados = [...alunos].sort((a, b) =>
        (a.nomeCompleto || a.nome || '').localeCompare(b.nomeCompleto || b.nome || '')
      );
      setAlunosDaTurma(alunosOrdenados);
    } catch (err) {
      console.warn('Erro ao carregar detalhes da turma:', err);
      Alert.alert('Erro', 'Não foi possível carregar os dados desta turma.');
    } finally {
      setLoading(false);
      setLoadingAlunos(false);
    }
  };

  /**
   * Auto-salva o nome da turma ao perder o foco (onBlur)
   */
  const handleBlurNome = async () => {
    if (!turma) return;
    const limpo = nomeEdit.trim();
    if (!limpo || limpo === turma.nome) return;

    setSalvandoCampo(true);
    try {
      await turmasService.atualizarTurma(turma.id, { nome: limpo }, 'coordenacao');
      setTurma((prev) => (prev ? { ...prev, nome: limpo } : prev));
    } catch (err: any) {
      Alert.alert('Erro', err.message || 'Falha ao atualizar o nome da turma.');
    } finally {
      setSalvandoCampo(false);
    }
  };

  /**
   * Auto-salva a sala da turma ao perder o foco (onBlur)
   */
  const handleBlurSala = async () => {
    if (!turma) return;
    const limpo = salaEdit.trim();
    if (limpo === (turma.sala || '')) return;

    setSalvandoCampo(true);
    try {
      await turmasService.atualizarTurma(
        turma.id,
        { sala: limpo || undefined },
        'coordenacao'
      );
      setTurma((prev) => (prev ? { ...prev, sala: limpo } : prev));
    } catch (err: any) {
      Alert.alert('Erro', err.message || 'Falha ao atualizar a sala da turma.');
    } finally {
      setSalvandoCampo(false);
    }
  };

  // Filtro de alunos
  const alunosFiltrados = useMemo(() => {
    const termo = buscaAluno.trim().toLowerCase();
    if (!termo) return alunosDaTurma;
    return alunosDaTurma.filter((aluno) => {
      const nomeCompleto = (aluno.nomeCompleto || aluno.nome || '').toLowerCase();
      const mat = (aluno.matricula || '').toLowerCase();
      const resp = (aluno.responsavelNome || '').toLowerCase();
      return (
        nomeCompleto.includes(termo) ||
        mat.includes(termo) ||
        resp.includes(termo)
      );
    });
  }, [alunosDaTurma, buscaAluno]);

  const alunosVisiveis = useMemo(() => {
    if (buscaAluno.trim() || expandirAlunos) {
      return alunosFiltrados;
    }
    return alunosFiltrados.slice(0, 5);
  }, [alunosFiltrados, buscaAluno, expandirAlunos]);

  // Aulas do dia selecionado
  const aulasDoDia = useMemo(() => {
    if (!horarioDaTurma) return [];
    const diaGrade = horarioDaTurma.grade.find(
      (g) => g.diaSemana === diaSelecionado
    );
    return diaGrade ? diaGrade.aulas : [];
  }, [horarioDaTurma, diaSelecionado]);

  // Edição inline de aulas
  const iniciarEdicaoAula = (index: number, disciplinaAtual: string, professorAtual: string) => {
    setAulaIndexEmEdicao(index);
    setDisciplinaAulaEdit(disciplinaAtual);
    setProfessorAulaEdit(professorAtual);
  };

  const cancelarEdicaoAula = () => {
    setAulaIndexEmEdicao(null);
    setDisciplinaAulaEdit('');
    setProfessorAulaEdit('');
  };

  const persistirHorarioDaTurma = async (novoHorario: HorarioEscolar) => {
    if (!turma) return;
    setSalvandoHorario(true);
    try {
      await horariosService.salvarHorario(
        {
          turmaId: turma.id,
          turmaNome: nomeEdit.trim() || turma.nome,
          anoLetivo: novoHorario.anoLetivo || turma.anoLetivo,
          grade: novoHorario.grade,
        },
        'coordenacao'
      );
      const dataHoje = `Atualizado em ${new Date().toLocaleDateString('pt-BR')}`;
      await turmasService.atualizarTurma(
        turma.id,
        { horarioData: dataHoje },
        'coordenacao'
      );
      setTurma((prev) => (prev ? { ...prev, horarioData: dataHoje } : prev));
    } catch (err: any) {
      Alert.alert('Erro', err?.message || 'Não foi possível salvar o horário da turma.');
    } finally {
      setSalvandoHorario(false);
    }
  };

  const confirmarEdicaoAula = async (indexAula: number) => {
    if (!horarioDaTurma) return;
    const discLimpa = disciplinaAulaEdit.trim();
    const profLimpo = professorAulaEdit.trim();

    if (!discLimpa) {
      Alert.alert('Campo Obrigatório', 'Informe o nome da matéria/disciplina.');
      return;
    }

    const novaGrade = horarioDaTurma.grade.map((g) => {
      if (g.diaSemana !== diaSelecionado) return g;
      const novasAulas = g.aulas.map((a, idx) =>
        idx === indexAula
          ? {
            ...a,
            disciplina: discLimpa,
            professor: profLimpo || 'Não informado',
          }
          : a
      );
      return { ...g, aulas: novasAulas };
    });

    const atualizado: HorarioEscolar = {
      ...horarioDaTurma,
      grade: novaGrade,
    };

    setHorarioDaTurma(atualizado);
    setAulaIndexEmEdicao(null);
    await persistirHorarioDaTurma(atualizado);
  };

  const confirmarExclusaoAula = (indexAula: number, disciplinaNome: string, horarioInicio: string) => {
    if (!horarioDaTurma) return;

    Alert.alert(
      'Remover Aula do Horário',
      `Deseja remover a aula de "${disciplinaNome}" (${horarioInicio}) de ${diaSelecionado}?\n\nAtenção: Esta alteração atualizará o horário oficial da turma.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover Aula',
          style: 'destructive',
          onPress: async () => {
            const novaGrade = horarioDaTurma.grade.map((g) => {
              if (g.diaSemana !== diaSelecionado) return g;
              return {
                ...g,
                aulas: g.aulas.filter((_, idx) => idx !== indexAula),
              };
            });

            const atualizado: HorarioEscolar = {
              ...horarioDaTurma,
              grade: novaGrade,
            };

            setHorarioDaTurma(atualizado);
            if (aulaIndexEmEdicao === indexAula) {
              setAulaIndexEmEdicao(null);
            }
            await persistirHorarioDaTurma(atualizado);
          },
        },
      ]
    );
  };

  const handleSalvarNovoHorario = async (novaAula: AulaHorario, diaAlvo: DiaSemana) => {
    if (!turma) return;

    // Se ainda não existir horário estruturado para a turma, inicializa grade semanal completa
    let horarioBase = horarioDaTurma;
    if (!horarioBase) {
      const gradePadrao: GradeDia[] = DIAS_SEMANA_ABAS.map((d) => ({
        diaSemana: d.dia,
        aulas: [],
      }));
      horarioBase = {
        id: `horario-${turma.id}`,
        turmaId: turma.id,
        turmaNome: turma.nome,
        anoLetivo: turma.anoLetivo,
        grade: gradePadrao,
      };
    }

    let diaEncontrado = false;
    const novaGrade = horarioBase.grade.map((g) => {
      if (g.diaSemana !== diaAlvo) return g;
      diaEncontrado = true;
      const aulasAtualizadas = [...g.aulas, novaAula].sort((a, b) =>
        a.horarioInicio.localeCompare(b.horarioInicio)
      );
      return { ...g, aulas: aulasAtualizadas };
    });

    if (!diaEncontrado) {
      novaGrade.push({
        diaSemana: diaAlvo,
        aulas: [novaAula],
      });
    }

    const horarioAtualizado: HorarioEscolar = {
      ...horarioBase,
      grade: novaGrade,
    };

    setHorarioDaTurma(horarioAtualizado);
    await persistirHorarioDaTurma(horarioAtualizado);
    Alert.alert(
      'Horário Adicionado',
      `A aula de "${novaAula.disciplina}" (${novaAula.horarioInicio}) em ${diaAlvo} foi adicionada com sucesso!`
    );
  };

  const handleExcluirTurma = () => {
    if (!turma) return;

    const nomeTurma = turma.nome;
    const totalAlunos = alunosDaTurma.length;

    Alert.alert(
      'Excluir Turma',
      `Tem certeza que deseja excluir a turma "${nomeTurma}"?\n\n` +
        (totalAlunos > 0
          ? `Atenção: Todos os ${totalAlunos} ${totalAlunos === 1 ? 'aluno vinculado será removido' : 'alunos vinculados serão removidos'} desta turma e a grade de horários será excluída permanentemente.`
          : 'A grade de horários associada também será excluída permanentemente.') +
        '\n\nEsta operação é irreversível e não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sim, Excluir Turma',
          style: 'destructive',
          onPress: async () => {
            setExcluindoTurma(true);
            try {
              await turmasService.excluirTurma(turma.id, 'coordenacao');
              Alert.alert(
                'Turma Excluída',
                `A turma "${nomeTurma}" e todos os registros vinculados foram excluídos com sucesso.`,
                [
                  {
                    text: 'OK',
                    onPress: () => {
                      router.replace('/(coord)/turma');
                    },
                  },
                ]
              );
            } catch (err: any) {
              Alert.alert('Erro ao excluir', err?.message || 'Falha ao excluir a turma.');
              setExcluindoTurma(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Theme.colors.primary} />
        <Text style={styles.loadingText}>Carregando dados da turma...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Top Header Bar com Salvaguarda de Área Segura (Safe Area) */}
      <View style={[styles.topHeader, { paddingTop: insets.top + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel="Voltar para a lista de turmas"
        >
          <Ionicons name="arrow-back" size={24} color={Theme.colors.textPrimary} />
        </Pressable>
        <View style={styles.topHeaderTexts}>
          <Text style={styles.topHeaderTitle}>Detalhes da Turma</Text>
          <Text style={styles.topHeaderSub}>{turma?.nome || 'Turma'}</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Heading Card */}
        <View style={styles.turmaHeadingBox}>
          <Text style={styles.turmaMainHeading}>{nomeEdit || turma?.nome || 'Turma'}</Text>
          <Text style={styles.turmaMainSub}>
            Gerencie as informações, discentes e horário escolar desta turma.
          </Text>
        </View>

        {/* 1. Informações Básicas com auto-salvamento no Blur */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderWithBadge}>
            <Text style={styles.sectionHeading}>Informações Básicas</Text>
            {salvandoCampo && (
              <View style={styles.salvandoBox}>
                <ActivityIndicator size="small" color={Theme.colors.primary} />
                <Text style={styles.salvandoText}>Salvando...</Text>
              </View>
            )}
          </View>

          <AppInput
            label="Nome da Turma"
            placeholder="Ex: 6º Ano B"
            value={nomeEdit}
            onChangeText={setNomeEdit}
            onBlur={handleBlurNome}
          />

          <AppInput
            label="Sala de Aula (Opcional)"
            placeholder="Ex: Sala 14 - Bloco C"
            value={salaEdit}
            onChangeText={setSalaEdit}
            onBlur={handleBlurSala}
          />
        </View>

        {/* 2. Lista de Alunos da Turma */}
        <View style={styles.sectionCard}>
          <View style={styles.alunosHeaderRow}>
            <Text style={styles.sectionHeading}>Alunos da Turma</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>
                {alunosDaTurma.length} {alunosDaTurma.length === 1 ? 'aluno' : 'alunos'}
              </Text>
            </View>
          </View>
          <Text style={styles.alunosSectionDesc}>
            Estudantes matriculados nesta turma. Toque em um aluno para ver credenciais.
          </Text>

          {loadingAlunos ? (
            <View style={styles.alunosLoadingBox}>
              <ActivityIndicator size="small" color={Theme.colors.primary} />
              <Text style={styles.alunosLoadingText}>Carregando discentes...</Text>
            </View>
          ) : alunosDaTurma.length === 0 ? (
            <View style={styles.emptyAlunosBox}>
              <Ionicons name="people-outline" size={32} color={Theme.colors.placeholder} />
              <Text style={styles.emptyAlunosText}>
                Nenhum discente vinculado a esta turma no momento.
              </Text>
            </View>
          ) : (
            <>
              {alunosDaTurma.length > 5 && (
                <View style={styles.buscaAlunoBar}>
                  <Ionicons
                    name="search-outline"
                    size={16}
                    color={Theme.colors.placeholder}
                    style={{ marginRight: 6 }}
                  />
                  <TextInput
                    placeholder="Buscar aluno ou matrícula..."
                    placeholderTextColor={Theme.colors.placeholder}
                    value={buscaAluno}
                    onChangeText={setBuscaAluno}
                    style={styles.buscaAlunoInput}
                  />
                  {Boolean(buscaAluno) && (
                    <Pressable
                      onPress={() => setBuscaAluno('')}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="close-circle" size={16} color={Theme.colors.placeholder} />
                    </Pressable>
                  )}
                </View>
              )}

              {alunosFiltrados.length === 0 ? (
                <View style={styles.emptyAlunosBuscaBox}>
                  <Text style={styles.emptyAlunosBuscaText}>
                    Nenhum aluno encontrado para "{buscaAluno}".
                  </Text>
                </View>
              ) : (
                <View style={styles.alunosTableContainer}>
                  {/* Cabeçalho da Tabela */}
                  <View style={styles.alunosTableHeaderRow}>
                    <View style={styles.tableHeaderNomeCol}>
                      <Text style={styles.tableHeaderLabel}>NOME</Text>
                    </View>
                    <View style={styles.tableHeaderMatriculaCol}>
                      <Text style={styles.tableHeaderLabel}>MATRÍCULA</Text>
                    </View>
                  </View>

                  <View style={styles.alunosListContainer}>
                    {alunosVisiveis.map((aluno) => {
                      const iniciais = extrairIniciaisAluno(aluno.nomeCompleto || aluno.nome);
                      return (
                        <Pressable
                          key={aluno.id}
                          style={({ pressed }) => [
                            styles.alunoItemCard,
                            pressed && styles.alunoItemCardPressed,
                          ]}
                          onPress={() => setAlunoModalSelecionado(aluno)}
                          accessibilityRole="button"
                          accessibilityLabel={`Ver informações e credenciais do aluno ${aluno.nomeCompleto || aluno.nome}`}
                        >
                          <View style={styles.alunoItemRow}>
                            {/* Coluna 1: Avatar 2 letras + Nome em até 2 linhas */}
                            <View style={styles.alunoNomeCol}>
                              <View style={styles.alunoAvatarCircle}>
                                <Text style={styles.alunoAvatarText}>{iniciais}</Text>
                              </View>

                              <View style={styles.alunoNomeTexts}>
                                <Text style={styles.alunoNomeText} numberOfLines={2}>
                                  {aluno.nomeCompleto || aluno.nome}
                                </Text>
                                {Boolean(aluno.responsavelNome) && (
                                  <Text style={styles.alunoRespText} numberOfLines={1}>
                                    Resp: {aluno.responsavelNome}
                                  </Text>
                                )}
                              </View>
                            </View>

                            {/* Coluna 2: Matrícula + Indicador */}
                            <View style={styles.alunoMatriculaCol}>
                              <View style={styles.matriculaBadge}>
                                <Text style={styles.matriculaBadgeText}>
                                  {aluno.matricula}
                                </Text>
                              </View>
                              <Ionicons
                                name="chevron-forward"
                                size={14}
                                color={Theme.colors.placeholder}
                              />
                            </View>
                          </View>
                        </Pressable>
                      );
                    })}

                    {!buscaAluno.trim() && alunosDaTurma.length > 5 && (
                      <Pressable
                        onPress={() => setExpandirAlunos((prev) => !prev)}
                        style={styles.expandirAlunosBtn}
                        accessibilityRole="button"
                      >
                        <Text style={styles.expandirAlunosBtnText}>
                          {expandirAlunos
                            ? 'Mostrar menos'
                            : `Ver todos os ${alunosDaTurma.length} alunos`}
                        </Text>
                        <Ionicons
                          name={expandirAlunos ? 'chevron-up' : 'chevron-down'}
                          size={16}
                          color={Theme.colors.primary}
                        />
                      </Pressable>
                    )}
                  </View>
                </View>
              )}
            </>
          )}

          {/* Botão fixo na parte inferior do card de alunos */}
          <View style={styles.cardBottomActionBox}>
            <Pressable
              onPress={() => setModalNovoAlunoVisible(true)}
              style={({ pressed }) => [
                styles.cardBottomActionBtn,
                pressed && styles.cardBottomActionBtnPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Adicionar novo aluno a esta turma"
            >
              <Ionicons name="person-add-outline" size={17} color={Theme.colors.primary} />
              <Text style={styles.cardBottomActionBtnText}>Adicionar Aluno</Text>
            </Pressable>
          </View>
        </View>

        {/* 3. Grade de Horários */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionHeading}>Grade de Horários</Text>
          <Text style={styles.sectionDesc}>
            Selecione o dia da semana para visualizar ou ajustar as aulas.
          </Text>

          <View style={styles.gradePreviewContainer}>
            {/* Seletor de Dias */}
            <View style={styles.diasTabsRow}>
              {DIAS_SEMANA_ABAS.map((item) => {
                const ativo = diaSelecionado === item.dia;
                return (
                  <Pressable
                    key={item.dia}
                    onPress={() => {
                      setDiaSelecionado(item.dia);
                      setAulaIndexEmEdicao(null);
                    }}
                    style={[styles.diaTabChip, ativo && styles.diaTabChipActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ativo }}
                  >
                    <Text style={[styles.diaTabChipText, ativo && styles.diaTabChipTextActive]}>
                      {item.sigla}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Cabeçalho da Grade */}
            <View style={styles.tableHeaderRow}>
              <View style={styles.tableHeaderTimeCol}>
                <Text style={styles.tableHeaderLabel}>HORÁRIO</Text>
              </View>
              <View style={styles.tableHeaderSubjectCol}>
                <Text style={styles.tableHeaderLabel}>MATÉRIA / DOCENTE</Text>
              </View>
              <View style={styles.tableHeaderActionsCol}>
                <Text style={styles.tableHeaderLabel}>EDITAR</Text>
              </View>
            </View>

            {/* Lista de Aulas */}
            {aulasDoDia.length === 0 ? (
              <View style={styles.emptyAulasDiaBox}>
                <Ionicons name="cafe-outline" size={24} color={Theme.colors.placeholder} />
                <Text style={styles.emptyAlunosText}>
                  Nenhuma aula cadastrada para {diaSelecionado}.
                </Text>
              </View>
            ) : (
              <View style={styles.aulasPreviewList}>
                {aulasDoDia.map((aula, idx) => {
                  const emEdicao = aulaIndexEmEdicao === idx;
                  return (
                    <View key={`${aula.horarioInicio}-${idx}`} style={styles.aulaPreviewCard}>
                      <View style={styles.aulaPreviewRow}>
                        <View style={styles.aulaTimeColumn}>
                          <Text style={styles.aulaTimeText}>
                            {aula.horarioInicio}
                          </Text>
                        </View>

                        <View style={styles.aulaPreviewTexts}>
                          <Text style={styles.aulaDisciplinaText} numberOfLines={1}>
                            {aula.disciplina}
                          </Text>
                          <Text style={styles.aulaProfessorText} numberOfLines={1}>
                            {aula.professor || 'Não informado'}
                          </Text>
                        </View>

                        <View style={styles.aulaActionsCol}>
                          <Pressable
                            onPress={() => {
                              if (emEdicao) {
                                cancelarEdicaoAula();
                              } else {
                                iniciarEdicaoAula(idx, aula.disciplina, aula.professor || '');
                              }
                            }}
                            style={[styles.aulaActionBtn, emEdicao && styles.aulaActionBtnActive]}
                            accessibilityRole="button"
                            accessibilityLabel={`Editar aula ${aula.disciplina}`}
                          >
                            <Ionicons
                              name={emEdicao ? 'close' : 'create-outline'}
                              size={15}
                              color={emEdicao ? '#FFFFFF' : Theme.colors.primary}
                            />
                          </Pressable>

                          <Pressable
                            onPress={() =>
                              confirmarExclusaoAula(idx, aula.disciplina, aula.horarioInicio)
                            }
                            style={styles.aulaDeleteBtn}
                            accessibilityRole="button"
                            accessibilityLabel={`Remover aula ${aula.disciplina}`}
                          >
                            <Ionicons name="trash-outline" size={15} color={Theme.colors.danger} />
                          </Pressable>
                        </View>
                      </View>

                      {/* Box de Edição Inline */}
                      {emEdicao && (
                        <View style={styles.aulaInlineEditBox}>
                          <Text style={styles.inlineEditNotice}>
                            Editando aula de {diaSelecionado} ({aula.horarioInicio}):
                          </Text>

                          <Text style={styles.inlineInputLabel}>Nome da Matéria/Disciplina:</Text>
                          <TextInput
                            value={disciplinaAulaEdit}
                            onChangeText={setDisciplinaAulaEdit}
                            placeholder="Ex: Matemática"
                            style={styles.inlineTextInput}
                            autoCapitalize="sentences"
                          />

                          <Text style={styles.inlineInputLabel}>Nome do Professor/Docente:</Text>
                          <TextInput
                            value={professorAulaEdit}
                            onChangeText={setProfessorAulaEdit}
                            placeholder="Ex: Carlos Oliveira"
                            style={styles.inlineTextInput}
                            autoCapitalize="words"
                          />

                          <View style={styles.inlineEditActions}>
                            <Pressable
                              onPress={cancelarEdicaoAula}
                              style={styles.inlineCancelBtn}
                              disabled={salvandoHorario}
                            >
                              <Text style={styles.inlineCancelBtnText}>Cancelar</Text>
                            </Pressable>

                            <Pressable
                              onPress={() => confirmarEdicaoAula(idx)}
                              style={styles.inlineSaveBtn}
                              disabled={salvandoHorario}
                            >
                              {salvandoHorario ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                              ) : (
                                <>
                                  <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                                  <Text style={styles.inlineSaveBtnText}>Salvar Aula</Text>
                                </>
                              )}
                            </Pressable>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Botão fixo na parte inferior para adicionar horário quando houver menos de 5 horários no dia */}
          {aulasDoDia.length < 5 && (
            <View style={styles.cardBottomActionBox}>
              <Pressable
                onPress={() => setModalNovoHorarioVisible(true)}
                style={({ pressed }) => [
                  styles.cardBottomActionBtn,
                  pressed && styles.cardBottomActionBtnPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Adicionar horário de aula para ${diaSelecionado}`}
              >
                <Ionicons name="add-circle-outline" size={18} color={Theme.colors.primary} />
                <Text style={styles.cardBottomActionBtnText}>Adicionar Horário</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* 4. Excluir Turma (Opção ao final da tela, exclusiva para o perfil de coordenação) */}
        {isCoordenacao && (
          <View style={styles.dangerZoneTurmaCard}>
            <View style={styles.dangerZoneTurmaHeader}>
              <Ionicons name="warning-outline" size={20} color={Theme.colors.danger} />
              <Text style={styles.dangerZoneTurmaTitle}>Excluir Turma</Text>
            </View>
            <Text style={styles.dangerZoneTurmaDesc}>
              A exclusão desta turma removerá permanentemente todos os{' '}
              <Text style={{ fontWeight: 'bold' }}>
                {alunosDaTurma.length} {alunosDaTurma.length === 1 ? 'aluno vinculado' : 'alunos vinculados'}
              </Text>{' '}
              e a grade de horários associada. Esta operação é irreversível.
            </Text>
            <Pressable
              onPress={handleExcluirTurma}
              disabled={excluindoTurma}
              style={({ pressed }) => [
                styles.excluirTurmaBtn,
                pressed && styles.excluirTurmaBtnPressed,
                excluindoTurma && styles.excluirTurmaBtnDisabled,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Excluir turma ${turma?.nome}`}
            >
              {excluindoTurma ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="trash-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.excluirTurmaBtnText}>Excluir esta Turma</Text>
                </>
              )}
            </Pressable>
          </View>
        )}
      </ScrollView>

      {/* Modal Genérica e Padrão de Informações do Aluno (Modal Nativo Normal) */}
      <AlunoInfoModal
        visible={Boolean(alunoModalSelecionado)}
        aluno={alunoModalSelecionado}
        onClose={() => setAlunoModalSelecionado(null)}
        onAlunoAtualizado={(alunoAtualizado) => {
          setAlunosDaTurma((prev) =>
            prev.map((a) => (a.id === alunoAtualizado.id ? alunoAtualizado : a))
          );
          setAlunoModalSelecionado(alunoAtualizado);
        }}
        onAlunoExcluido={(alunoIdExcluido) => {
          setAlunosDaTurma((prev) => prev.filter((a) => a.id !== alunoIdExcluido));
          setTurma((prev) =>
            prev
              ? {
                  ...prev,
                  quantidadeAlunos: Math.max(0, (prev.quantidadeAlunos ?? 1) - 1),
                }
              : prev
          );
          setAlunoModalSelecionado(null);
        }}
      />

      {/* Modal de Cadastro de Novo Aluno (Padrão JSON) */}
      <NovoAlunoModal
        visible={modalNovoAlunoVisible}
        turma={turma}
        onClose={() => setModalNovoAlunoVisible(false)}
        onAlunoAdicionado={(novoAluno) => {
          setAlunosDaTurma((prev) =>
            [...prev, novoAluno].sort((a, b) =>
              (a.nomeCompleto || a.nome || '').localeCompare(b.nomeCompleto || b.nome || '')
            )
          );
          setTurma((prev) =>
            prev
              ? {
                  ...prev,
                  quantidadeAlunos: (prev.quantidadeAlunos ?? 0) + 1,
                }
              : prev
          );
        }}
      />

      {/* Modal de Cadastro de Novo Horário de Aula (Padrão PDF) */}
      <NovoHorarioModal
        visible={modalNovoHorarioVisible}
        diaSemana={diaSelecionado}
        turmaNome={turma?.nome}
        aulasExistentesNoDia={aulasDoDia}
        onClose={() => setModalNovoHorarioVisible(false)}
        onSalvar={handleSalvarNovoHorario}
      />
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
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Theme.colors.background,
    gap: 12,
  },
  loadingText: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Theme.spacing.md,
    paddingBottom: Theme.spacing.md,
    backgroundColor: Theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
    gap: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
  },
  topHeaderTexts: {
    flex: 1,
  },
  topHeaderTitle: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  topHeaderSub: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textMuted,
  },
  scrollContent: {
    padding: Theme.spacing.lg,
    paddingBottom: Theme.spacing.xxl + 20,
  },
  turmaHeadingBox: {
    marginBottom: Theme.spacing.lg,
  },
  turmaMainHeading: {
    fontSize: Theme.typography.sizes.xxl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  turmaMainSub: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    marginTop: 4,
  },
  sectionCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.lg,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  sectionHeading: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  sectionDesc: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginBottom: Theme.spacing.md,
    lineHeight: 18,
  },
  sectionHeaderWithBadge: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.sm,
  },
  alunosHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  alunosSectionDesc: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginBottom: Theme.spacing.xs,
    lineHeight: 18,
  },
  salvandoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  salvandoText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.primary,
    fontWeight: Theme.typography.weights.medium,
  },
  countBadge: {
    backgroundColor: Theme.colors.primaryTint,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.borderRadius.pill,
  },
  countBadgeText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.primary,
    fontWeight: Theme.typography.weights.semiBold,
  },
  alunosLoadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: Theme.spacing.lg,
  },
  alunosLoadingText: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
  },
  emptyAlunosBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Theme.spacing.lg,
    gap: 6,
  },
  emptyAlunosText: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.placeholder,
    textAlign: 'center',
  },
  buscaAlunoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.borderRadius.md,
    paddingHorizontal: Theme.spacing.sm,
    height: 38,
    marginBottom: Theme.spacing.sm,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  buscaAlunoInput: {
    flex: 1,
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textPrimary,
    paddingVertical: 4,
  },
  emptyAlunosBuscaBox: {
    paddingVertical: Theme.spacing.md,
    alignItems: 'center',
  },
  emptyAlunosBuscaText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textMuted,
    fontStyle: 'italic',
  },
  alunosTableContainer: {
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.sm,
    backgroundColor: Theme.colors.surfaceAlt,
    marginTop: 4,
  },
  alunosTableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: Theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
    marginBottom: 6,
  },
  tableHeaderNomeCol: {
    flex: 1,
  },
  tableHeaderMatriculaCol: {
    width: 116,
    alignItems: 'flex-end',
    paddingRight: 4,
  },
  tableHeaderLabel: {
    fontSize: 10,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textMuted,
    letterSpacing: 0.4,
  },
  alunosListContainer: {
    marginTop: 2,
    gap: 6,
  },
  alunoItemCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    overflow: 'hidden',
  },
  alunoItemCardPressed: {
    backgroundColor: Theme.colors.surfaceMuted,
    borderColor: Theme.colors.primaryTint,
  },
  alunoItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: Theme.spacing.sm,
  },
  alunoNomeCol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 8,
    minWidth: 0,
    flexShrink: 1,
  },
  alunoAvatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Theme.colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    flexShrink: 0,
  },
  alunoAvatarText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
    letterSpacing: 0.5,
  },
  alunoNomeTexts: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    justifyContent: 'center',
  },
  alunoNomeText: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    lineHeight: 18,
  },
  alunoRespText: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    lineHeight: 14,
  },
  alunoMatriculaCol: {
    width: 116,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    flexShrink: 0,
  },
  matriculaBadge: {
    backgroundColor: Theme.colors.surfaceMuted,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: Theme.borderRadius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  matriculaBadgeText: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.typography.weights.medium,
    fontVariant: ['tabular-nums'],
  },
  expandirAlunosBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    marginTop: 4,
    gap: 4,
  },
  expandirAlunosBtnText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.primary,
    fontWeight: Theme.typography.weights.semiBold,
  },
  gradePreviewContainer: {
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.sm,
    backgroundColor: Theme.colors.surfaceAlt,
  },
  diasTabsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: Theme.spacing.sm,
  },
  diaTabChip: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Theme.borderRadius.md,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  diaTabChipActive: {
    backgroundColor: Theme.colors.primary,
    borderColor: Theme.colors.primary,
  },
  diaTabChipText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textSecondary,
  },
  diaTabChipTextActive: {
    color: '#FFFFFF',
    fontWeight: Theme.typography.weights.bold,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: Theme.spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
    marginBottom: 6,
  },
  tableHeaderTimeCol: {
    width: 62,
    alignItems: 'center',
    paddingRight: Theme.spacing.xs,
  },
  tableHeaderSubjectCol: {
    flex: 1,
    paddingLeft: Theme.spacing.sm,
  },
  tableHeaderActionsCol: {
    width: 68,
    alignItems: 'flex-end',
  },
  aulasPreviewList: {
    gap: 6,
  },
  aulaPreviewCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    overflow: 'hidden',
  },
  aulaPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: Theme.spacing.xs,
  },
  aulaTimeColumn: {
    width: 62,
    paddingRight: Theme.spacing.xs,
    borderRightWidth: 1,
    borderRightColor: Theme.colors.borderLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  aulaTimeText: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
    fontVariant: ['tabular-nums'],
  },
  aulaPreviewTexts: {
    flex: 1,
    paddingLeft: Theme.spacing.sm,
    paddingRight: Theme.spacing.xs,
  },
  aulaDisciplinaText: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  aulaProfessorText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  aulaActionsCol: {
    width: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  aulaActionBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Theme.colors.informativeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aulaActionBtnActive: {
    backgroundColor: Theme.colors.primary,
  },
  aulaDeleteBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Theme.colors.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aulaInlineEditBox: {
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderLight,
    backgroundColor: Theme.colors.surfaceMuted,
    padding: Theme.spacing.sm,
  },
  inlineEditNotice: {
    fontSize: Theme.typography.sizes.xxs,
    color: Theme.colors.textSecondary,
    marginBottom: Theme.spacing.xs,
    lineHeight: 15,
  },
  inlineInputLabel: {
    fontSize: Theme.typography.sizes.xxs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    marginTop: 6,
    marginBottom: 4,
  },
  inlineTextInput: {
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.borderRadius.sm,
    paddingHorizontal: Theme.spacing.sm,
    paddingVertical: 8,
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textPrimary,
  },
  inlineEditActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: Theme.spacing.sm,
  },
  inlineCancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Theme.borderRadius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    backgroundColor: Theme.colors.surface,
  },
  inlineCancelBtnText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textSecondary,
  },
  inlineSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Theme.borderRadius.sm,
    backgroundColor: Theme.colors.primary,
  },
  inlineSaveBtnText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    color: '#FFFFFF',
  },
  emptyAulasDiaBox: {
    paddingVertical: Theme.spacing.md,
    paddingHorizontal: Theme.spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  cardBottomActionBox: {
    marginTop: Theme.spacing.md,
    paddingTop: Theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderLight,
  },
  cardBottomActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Theme.colors.primaryTint,
    borderRadius: Theme.borderRadius.md,
    paddingVertical: 12,
    paddingHorizontal: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.primary + '30',
  },
  cardBottomActionBtnPressed: {
    backgroundColor: Theme.colors.primaryLight + '30',
  },
  cardBottomActionBtnText: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  dangerZoneTurmaCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    marginBottom: Theme.spacing.xl,
    gap: 8,
    ...Theme.shadows.card,
  },
  dangerZoneTurmaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dangerZoneTurmaTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.danger,
  },
  dangerZoneTurmaDesc: {
    fontSize: Theme.typography.sizes.xs,
    color: '#991B1B',
    lineHeight: 18,
  },
  excluirTurmaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Theme.colors.danger,
    borderRadius: Theme.borderRadius.md,
    paddingVertical: 13,
    paddingHorizontal: Theme.spacing.md,
    marginTop: 4,
  },
  excluirTurmaBtnPressed: {
    opacity: 0.85,
  },
  excluirTurmaBtnDisabled: {
    opacity: 0.6,
  },
  excluirTurmaBtnText: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: '#FFFFFF',
  },
});
