export type TurnoEscolar = 'Matutino' | 'Vespertino' | 'Integral';

export interface Turma {
  id: string; // Identificador único da turma (turmaId)
  nome: string; // Ex: "1° ANO - A" (nomeTurma no modelo conceitual)
  nomeTurma?: string; // Alias conceitual de domínio
  anoLetivo: number; // Ano letivo (ex: 2026)
  nivel: string; // Nível de ensino (ex: "Fundamental", "Médio") - compõe a identidade lógica
  turno?: TurnoEscolar; // Opcional
  sala?: string; // Sala de aula opcional
  horarioId?: string; // Vínculo com grade de horários (RN12)
  quantidadeAlunos: number; // Quantidade de alunos vinculados para controle de integridade (RN10)
  ativo: boolean;
  horarioPdf?: string;
  horarioData?: string;
  notasPdf?: string;
  notasData?: string;
  criadoEm?: any;
  atualizadoEm?: any;
}

