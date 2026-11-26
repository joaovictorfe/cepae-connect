import { UserRole, FilhoVinculado } from './auth';

export interface UsuarioFirestore {
  uid: string;
  email: string;
  nome: string;
  role: UserRole;
  is_admin: boolean;
  telefone?: string;
  matricula?: string;
  turmaId?: string;
  turmaNome?: string;
  alunoId?: string;
  alunoNome?: string;
  filhos?: FilhoVinculado[];
  matriculasVinculadas?: string[];
  isContaVinculada?: boolean;
  criadoEm?: string;
  atualizadoEm?: string;
}
