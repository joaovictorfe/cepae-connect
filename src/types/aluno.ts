export interface Aluno {
  id: string; // alunoId
  matricula: string; // Chave única lógica (RN11), ex: "2.022.300.120"
  nomeCompleto: string;
  nome?: string; // Alias conceitual do domínio
  senhaAcesso?: string; // Senha personalizada ou RN06 (primeiro nome em maiúsculo)
  turmaId: string; // Vínculo 1:N com Turma
  turmaNome?: string;
  anoLetivo?: number; // Ano letivo do registro/matrícula atual (ex: 2026)
  responsavelNome?: string;
  responsavelContato?: string;
  dataNascimento?: string;
  ativo: boolean;
  criadoEm?: any;
  atualizadoEm?: any;
}

