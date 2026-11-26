export type EscopoComunicado = 'Geral' | 'Turma';
export type CategoriaComunicado = 'Urgente' | 'Informativo' | 'Evento' | 'Aviso';

export interface Comunicado {
  id: string;
  titulo: string;
  conteudo: string;
  escopo: EscopoComunicado; // RN02, RN03
  categoria?: CategoriaComunicado;
  turmaId?: string; // Legado / primeira turma para compatibilidade retroativa
  turmaNome?: string;
  turmasIds?: string[]; // IDs das turmas específicas selecionadas (uma ou mais)
  turmasNomes?: string[]; // Nomes legíveis das turmas selecionadas
  autorId: string; // Restrito à Coordenação (RN04)
  autorNome: string;
  imagemUrl?: string | null; // Data URI Base64 compactado ou URL da imagem ilustrativa
  anexoUrl?: string;
  anexoNome?: string;
  importante?: boolean;
  criadoEm?: any;
  atualizadoEm?: any;
}
