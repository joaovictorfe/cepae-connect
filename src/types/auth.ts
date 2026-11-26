export type UserRole = 'coordenacao' | 'responsavel';

export interface FilhoVinculado {
  id: string;
  nome: string;
  matricula?: string;
  turmaId?: string;
  turmaNome?: string;
}

export interface UserSession {
  uid: string;
  role: UserRole;
  is_admin: boolean;
  nome: string;
  email?: string;
  telefone?: string;
  matricula?: string;
  turmaId?: string;
  turmaNome?: string;
  alunoId?: string;
  alunoNome?: string;
  filhos?: FilhoVinculado[];
  matriculasVinculadas?: string[];
  /**
   * Indica se o responsável já criou e autenticou uma conta própria (E-mail + Senha).
   * - false: Acesso rápido temporário apenas com Matrícula + PRIMEIRO NOME (não persiste ao fechar o app).
   * - true: Conta registrada de responsável (persiste login e permite vincular múltiplos filhos).
   */
  isContaVinculada?: boolean;
}

export interface RegistrarResponsavelPayload {
  nome: string;
  telefone: string;
  email: string;
  senha: string;
}

export interface VincularFilhoPayload {
  matricula: string;
  primeiroNome: string;
}

export interface ResponsavelLoginPayload {
  matricula: string;
  senhaPrimeiroNome: string; // Nome em maiúsculo (RN06)
}

export interface CoordenacaoLoginPayload {
  email: string;
  senha: string;
}

export interface LoginPayload {
  identificador: string;
  senha: string;
}
