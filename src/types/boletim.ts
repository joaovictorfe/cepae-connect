export type SituacaoDisciplina = 'Aprovado' | 'Em Andamento' | 'Recuperação' | 'Reprovado';

export interface DisciplinaNota {
  disciplina: string;
  notas: number[];
  media: number;
  faltas: number;
  situacao: SituacaoDisciplina;
}

export interface Boletim {
  id: string;
  alunoId: string; // Restrito à matrícula do dependente (RN01, RN05)
  matricula: string;
  alunoNome: string;
  anoLetivo: number;
  periodo: string; // Ex: "1º Bimestre", "Anual"
  disciplinas: DisciplinaNota[];
  arquivoPdfUrl?: string; // Visualizador transparente integrado
  atualizadoEm: string;
}
