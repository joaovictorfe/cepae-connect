export interface Contato {
  id: string;
  setor: string; // Ex: "Coordenação Pedagógica", "Secretaria Escolar", "Diretoria"
  responsavel?: string;
  telefone: string;
  ramal?: string;
  email: string;
  horarioAtendimento?: string;
  descricao?: string;
  ordem?: number;
  criadoEm?: any;
  atualizadoEm?: any;
}
