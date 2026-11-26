export type DiaSemana =
  | 'Segunda-feira'
  | 'Terça-feira'
  | 'Quarta-feira'
  | 'Quinta-feira'
  | 'Sexta-feira';

export interface AulaHorario {
  horarioInicio: string; // Ex: "07:15"
  horarioFim: string; // Ex: "08:00"
  disciplina: string;
  professor: string;
  sala?: string;
}

export interface GradeDia {
  diaSemana: DiaSemana;
  aulas: AulaHorario[];
}

export interface HorarioEscolar {
  id: string;
  turmaId: string; // Vínculo obrigatório a uma turma (RN12)
  turmaNome?: string;
  anoLetivo: number;
  grade: GradeDia[];
  atualizadoEm?: string;
}
