import { TipoMidiaCompactavel } from './arquivoCompactado';

export type CategoriaDocumento =
  | 'Regimento'
  | 'Calendário'
  | 'Cardápio'
  | 'Manual'
  | 'Formulário'
  | 'Institucional'
  | 'Outro';

export interface ArquivoMetaDrive {
  id: string;
  nome: string;
  dataModificacao?: string;
  tamanhoFormatado?: string;
}

export interface Documento {
  id: string;
  titulo: string;
  descricao?: string;
  categoria: CategoriaDocumento;
  arquivoUrl: string;
  nomeArquivo: string;
  tamanhoFormatado?: string; // Ex: "1.2 MB"
  dataUpload: string;
  pastaDriveUrl?: string;
  pastaDriveId?: string;
  tipoOrigem?: TipoOrigemDocumento;
  driveId?: string;
  arquivosIds?: string[];
  arquivos?: ArquivoMetaDrive[];
  totalArquivos?: number;
  // Metadados de arquivos locais compactados em Base64
  mimeType?: string;
  tipoMidia?: TipoMidiaCompactavel;
  thumbnailDataUri?: string;
  conteudoInlineDataUri?: string;
  quantidadeChunks?: number;
  economiaPercentual?: number;
  isChunkInterno?: boolean;
}

export type TipoOrigemDocumento = 'pasta_drive' | 'arquivo_drive' | 'upload_local';

export interface SecaoDocumentoDrive {
  id: string;
  titulo: string;
  descricao?: string;
  categoria: CategoriaDocumento;
  tipoOrigem: TipoOrigemDocumento;
  linkOriginal: string;
  driveId: string;
  ordem?: number;
  criadoEm: string;
  nomeArquivo?: string;
  tamanhoFormatado?: string;
}

export interface ItemDocumentoVisualizacao {
  id: string;
  secaoId: string;
  titulo: string;
  dataModificacao: string;
  tamanhoFormatado?: string;
  thumbnailUrl?: string;
  previewUrl: string;
  downloadUrl?: string;
  categoria?: CategoriaDocumento;
  nomeArquivo?: string;
  tipoOrigem?: TipoOrigemDocumento;
  mimeType?: string;
  tipoMidia?: TipoMidiaCompactavel;
  quantidadeChunks?: number;
}

export interface GrupoSecaoDocumentos {
  secaoId: string;
  tituloSecao: string;
  tipoOrigem: TipoOrigemDocumento;
  linkOriginal?: string;
  driveId?: string;
  itens: ItemDocumentoVisualizacao[];
}

export interface ConfiguracaoCardapio {
  id: string;
  titulo: string;
  pastaDriveUrl: string;
  pastaDriveId: string;
  atualizadoEm: string;
  ultimoArquivoId?: string | null;
  ultimoArquivoNome?: string | null;
  ultimoArquivoData?: string | null;
}

export interface ArquivoDriveCardapio {
  fileId: string;
  fileName: string;
  mimeType: string;
  modifiedTime: string;
  modifiedDateFormatted: string;
  sizeFormatted?: string;
  previewUrl: string;
  downloadUrl: string;
  localUri?: string;
  base64?: string;
  fromCache?: boolean;
}

