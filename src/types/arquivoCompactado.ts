/**
 * src/types/arquivoCompactado.ts
 * Tipagens reutilizáveis para selección, compressão on-device e armazenamento
 * em Base64 (inline ou fragmentado em chunks) no Cloud Firestore.
 */

export type TipoMidiaCompactavel = 'imagem' | 'pdf';

export interface ArquivoLocalSelecionado {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
}

export interface OpcoesCompressaoArquivo {
  /** Largura máxima em pixels para redimensionamento de imagens (padrão: 1200px) */
  maxWidth?: number;
  /** Qualidade inicial de compressão JPEG entre 0 e 1 (padrão: 0.68) */
  qualidadeInicial?: number;
  /** Qualidade de segunda passagem caso a imagem ainda supere o tamanho alvo (padrão: 0.48) */
  qualidadeSecundaria?: number;
  /** Tamanho alvo máximo ideal para imagens após compressão em bytes (padrão: 350 KB) */
  tamanhoAlvoImagemBytes?: number;
  /** Tamanho máximo permitido para arquivos PDF locais em bytes (padrão: 2.5 MB) */
  tamanhoMaximoPdfBytes?: number;
  /** Se deve gerar miniatura Base64 super leve para listagens (padrão: true) */
  gerarThumbnail?: boolean;
  /** Largura da miniatura em pixels (padrão: 160px) */
  larguraThumbnail?: number;
}

export interface ResultadoCompressaoArquivo {
  nomeArquivo: string;
  mimeType: string;
  tipoMidia: TipoMidiaCompactavel;
  tamanhoOriginalBytes: number;
  tamanhoFinalBytes: number;
  tamanhoOriginalFormatado: string;
  tamanhoFinalFormatado: string;
  /** Percentual de redução obtido na compressão (0 a 99) */
  economiaPercentual: number;
  foiCompactado: boolean;
  /** String Base64 pura (sem prefixo data:...) */
  base64: string;
  /** Data URI completa (data:<mimeType>;base64,...) */
  dataUri: string;
  /** Data URI da miniatura super leve (~5-12 KB) para exibição rápida em cards */
  thumbnailDataUri?: string;
  largura?: number;
  altura?: number;
  /** Quantidade de fragmentos (chunks) de ~650 KB necessários no Firestore */
  quantidadeChunks: number;
}

export type ModoArmazenamentoBase64 = 'inline' | 'subcolecao' | 'colecao_chunks';

export interface ResultadoPersistenciaBase64 {
  modoArmazenamento: ModoArmazenamentoBase64;
  quantidadeChunks: number;
  /** Preenchido quando o arquivo cabe de forma segura inline ou em cache imediato */
  inlineDataUri?: string;
}
