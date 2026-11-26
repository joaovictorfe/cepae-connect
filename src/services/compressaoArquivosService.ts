/**
 * src/services/compressaoArquivosService.ts
 * Serviço reutilizável para seleção, compressão on-device (imagens e PDFs)
 * e persistência otimizada em Base64 (com suporte a fragmentação/chunks) no Cloud Firestore.
 *
 * Pode ser utilizado em qualquer módulo do aplicativo (Documentos Oficiais, Comunicados,
 * Eventos do Calendário, Boletins, etc.).
 */

import * as DocumentPicker from 'expo-document-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured, sanitizeFirestoreData } from '../config/firebase';
import {
  ArquivoLocalSelecionado,
  ModoArmazenamentoBase64,
  OpcoesCompressaoArquivo,
  ResultadoCompressaoArquivo,
  ResultadoPersistenciaBase64,
  TipoMidiaCompactavel,
} from '../types/arquivoCompactado';

/**
 * Tamanho máximo seguro de caracteres Base64 por documento/chunk no Firestore (~650 KB),
 * mantendo ampla margem abaixo do limite rígido de 1 MiB (1.048.576 bytes) por documento do Firestore.
 */
export const FIRESTORE_MAX_CHUNK_CHARS = 650_000;

const PADRAO_OPCOES: Required<OpcoesCompressaoArquivo> = {
  maxWidth: 1200,
  qualidadeInicial: 0.68,
  qualidadeSecundaria: 0.48,
  tamanhoAlvoImagemBytes: 350 * 1024, // 350 KB
  tamanhoMaximoPdfBytes: Math.round(2.5 * 1024 * 1024), // 2.5 MB
  gerarThumbnail: true,
  larguraThumbnail: 160,
};

// Cache em memória da sessão para evitar re-downloads repetidos do mesmo Base64
const cacheConteudoMemoria = new Map<string, string>();

/**
 * Formata uma quantidade de bytes em string legível (KB ou MB).
 */
export function formatarBytes(bytes?: number | null): string {
  if (bytes === undefined || bytes === null || isNaN(bytes) || bytes <= 0) {
    return '0 KB';
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Estima o tamanho binário em bytes a partir de uma string Base64 pura.
 */
export function estimarBytesDeBase64(base64Limpo: string): number {
  if (!base64Limpo) return 0;
  const padding = base64Limpo.endsWith('==') ? 2 : base64Limpo.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64Limpo.length * 3) / 4) - padding);
}

/**
 * Identifica se um arquivo local é uma imagem suportada ou um PDF.
 */
export function identificarTipoMidiaArquivo(
  nomeArquivo: string,
  mimeType?: string
): TipoMidiaCompactavel | null {
  const nomeLower = (nomeArquivo || '').toLowerCase().trim();
  const mimeLower = (mimeType || '').toLowerCase().trim();

  if (
    mimeLower.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|heic|heif|bmp)$/i.test(nomeLower)
  ) {
    return 'imagem';
  }

  if (mimeLower === 'application/pdf' || nomeLower.endsWith('.pdf')) {
    return 'pdf';
  }

  return null;
}

/**
 * Lê qualquer arquivo local a partir de sua URI e retorna a string Base64 pura (sem prefixo data:).
 */
export async function lerUriComoBase64(fileUri: string): Promise<string> {
  if (fileUri.startsWith('data:')) {
    const idx = fileUri.indexOf(',');
    return idx >= 0 ? fileUri.slice(idx + 1) : fileUri;
  }

  try {
    const file = new File(fileUri);
    const base64 = await file.base64();
    if (base64 && base64.length > 0) {
      return base64.includes(',') ? base64.split(',')[1] : base64;
    }
  } catch (err) {
    console.warn('Fallback na leitura Base64 via expo-file-system, tentando FileReader:', err);
  }

  const response = await fetch(fileUri);
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (!result) {
        reject(new Error('Não foi possível converter o arquivo selecionado para Base64.'));
        return;
      }
      const clean = result.includes(',') ? result.split(',')[1] : result;
      resolve(clean);
    };
    reader.onerror = () => reject(new Error('Erro ao ler os bytes do arquivo no dispositivo.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Divide uma string Base64 longa em blocos seguros para documentos do Firestore.
 */
export function dividirBase64EmChunks(
  base64: string,
  maxCharsPorChunk: number = FIRESTORE_MAX_CHUNK_CHARS
): string[] {
  if (!base64) return [];
  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += maxCharsPorChunk) {
    chunks.push(base64.slice(i, i + maxCharsPorChunk));
  }
  return chunks;
}

/**
 * Comprime uma imagem diretamente no dispositivo usando expo-image-manipulator
 * em até 2 passagens adaptativas e gera uma miniatura Base64 super leve para cards.
 */
export async function comprimirImagemOnDevice(
  arquivo: ArquivoLocalSelecionado,
  opcoes?: OpcoesCompressaoArquivo
): Promise<ResultadoCompressaoArquivo> {
  const cfg = { ...PADRAO_OPCOES, ...opcoes };

  // 1ª Passagem: Redimensionamento para largura máxima legível (ex: 1200px) + compressão JPEG
  let resultadoManipulacao = await manipulateAsync(
    arquivo.uri,
    [{ resize: { width: cfg.maxWidth } }],
    {
      compress: cfg.qualidadeInicial,
      format: SaveFormat.JPEG,
      base64: true,
    }
  );

  let base64Final = resultadoManipulacao.base64 || '';
  if (!base64Final) {
    base64Final = await lerUriComoBase64(resultadoManipulacao.uri);
  }

  let bytesFinais = estimarBytesDeBase64(base64Final);

  // 2ª Passagem adaptativa caso a imagem ainda tenha ficado acima do alvo (ex: > 350 KB)
  if (bytesFinais > cfg.tamanhoAlvoImagemBytes) {
    const larguraReduzida = Math.min(960, cfg.maxWidth);
    const segundaPassagem = await manipulateAsync(
      arquivo.uri,
      [{ resize: { width: larguraReduzida } }],
      {
        compress: cfg.qualidadeSecundaria,
        format: SaveFormat.JPEG,
        base64: true,
      }
    );

    if (segundaPassagem.base64) {
      base64Final = segundaPassagem.base64;
      bytesFinais = estimarBytesDeBase64(base64Final);
      resultadoManipulacao = segundaPassagem;
    }
  }

  // Geração de miniatura super leve (~5 KB - 10 KB) para exibição imediata em listas
  let thumbnailDataUri: string | undefined;
  if (cfg.gerarThumbnail) {
    try {
      const thumb = await manipulateAsync(
        resultadoManipulacao.uri,
        [{ resize: { width: cfg.larguraThumbnail } }],
        {
          compress: 0.45,
          format: SaveFormat.JPEG,
          base64: true,
        }
      );
      if (thumb.base64) {
        thumbnailDataUri = `data:image/jpeg;base64,${thumb.base64}`;
      }
    } catch (err) {
      console.warn('Não foi possível gerar thumbnail da imagem:', err);
    }
  }

  const bytesOriginais = arquivo.size && arquivo.size > 0 ? arquivo.size : bytesFinais;
  const economia =
    bytesOriginais > bytesFinais
      ? Math.min(99, Math.max(1, Math.round(((bytesOriginais - bytesFinais) / bytesOriginais) * 100)))
      : 0;

  const nomeBase = (arquivo.name || 'imagem').replace(/\.[^/.]+$/, '');
  const nomeFinal = `${nomeBase}.jpg`;
  const mimeType = 'image/jpeg';
  const dataUri = `data:${mimeType};base64,${base64Final}`;
  const chunks = dividirBase64EmChunks(base64Final);

  return {
    nomeArquivo: nomeFinal,
    mimeType,
    tipoMidia: 'imagem',
    tamanhoOriginalBytes: bytesOriginais,
    tamanhoFinalBytes: bytesFinais,
    tamanhoOriginalFormatado: formatarBytes(bytesOriginais),
    tamanhoFinalFormatado: formatarBytes(bytesFinais),
    economiaPercentual: economia,
    foiCompactado: true,
    base64: base64Final,
    dataUri,
    thumbnailDataUri,
    largura: resultadoManipulacao.width,
    altura: resultadoManipulacao.height,
    quantidadeChunks: Math.max(1, chunks.length),
  };
}

/**
 * Processa um arquivo PDF local para armazenamento em Base64 no Firestore,
 * validando limites de tamanho para manter o banco leve e rápido.
 */
export async function processarPdfOnDevice(
  arquivo: ArquivoLocalSelecionado,
  opcoes?: OpcoesCompressaoArquivo
): Promise<ResultadoCompressaoArquivo> {
  const cfg = { ...PADRAO_OPCOES, ...opcoes };

  if (arquivo.size && arquivo.size > cfg.tamanhoMaximoPdfBytes) {
    const limiteFormatado = formatarBytes(cfg.tamanhoMaximoPdfBytes);
    const atualFormatado = formatarBytes(arquivo.size);
    throw new Error(
      `O PDF selecionado possui ${atualFormatado}, acima do limite de ${limiteFormatado} para armazenamento direto. Para arquivos grandes, utilize a opção "Link do Google Drive" ou exporte uma imagem/versão reduzida.`
    );
  }

  const base64Limpo = await lerUriComoBase64(arquivo.uri);
  const bytesFinais = estimarBytesDeBase64(base64Limpo);

  if (bytesFinais > cfg.tamanhoMaximoPdfBytes) {
    const limiteFormatado = formatarBytes(cfg.tamanhoMaximoPdfBytes);
    const atualFormatado = formatarBytes(bytesFinais);
    throw new Error(
      `O PDF selecionado possui ${atualFormatado}, acima do limite de ${limiteFormatado} para armazenamento direto. Utilize a aba "Link do Google Drive" para arquivos extensos.`
    );
  }

  const bytesOriginais = arquivo.size && arquivo.size > 0 ? arquivo.size : bytesFinais;
  const nomeFinal = arquivo.name?.toLowerCase().endsWith('.pdf')
    ? arquivo.name
    : `${arquivo.name || 'documento'}.pdf`;
  const mimeType = 'application/pdf';
  const dataUri = `data:${mimeType};base64,${base64Limpo}`;
  const chunks = dividirBase64EmChunks(base64Limpo);

  return {
    nomeArquivo: nomeFinal,
    mimeType,
    tipoMidia: 'pdf',
    tamanhoOriginalBytes: bytesOriginais,
    tamanhoFinalBytes: bytesFinais,
    tamanhoOriginalFormatado: formatarBytes(bytesOriginais),
    tamanhoFinalFormatado: formatarBytes(bytesFinais),
    economiaPercentual: 0,
    foiCompactado: false,
    base64: base64Limpo,
    dataUri,
    quantidadeChunks: Math.max(1, chunks.length),
  };
}

export const compressaoArquivosService = {
  /**
   * Compacta ou converte um arquivo local já selecionado (Imagem ou PDF) para Base64 otimizado.
   */
  async compactarArquivoLocal(
    arquivo: ArquivoLocalSelecionado,
    opcoes?: OpcoesCompressaoArquivo
  ): Promise<ResultadoCompressaoArquivo> {
    const tipo = identificarTipoMidiaArquivo(arquivo.name, arquivo.mimeType);

    if (tipo === 'imagem') {
      return comprimirImagemOnDevice(arquivo, opcoes);
    }

    if (tipo === 'pdf') {
      return processarPdfOnDevice(arquivo, opcoes);
    }

    throw new Error(
      'Formato de arquivo não suportado. Selecione uma imagem (JPG, PNG, WEBP) ou um documento PDF.'
    );
  },

  /**
   * Abre o seletor de documentos do sistema (DocumentPicker) e já executa a
   * compactação on-device automaticamente. Retorna `null` se o usuário cancelar.
   */
  async selecionarECompactarArquivo(params?: {
    tiposPermitidos?: TipoMidiaCompactavel[];
    opcoesCompressao?: OpcoesCompressaoArquivo;
  }): Promise<ResultadoCompressaoArquivo | null> {
    const permitidos = params?.tiposPermitidos || ['imagem', 'pdf'];
    const mimeTypes: string[] = [];

    if (permitidos.includes('imagem')) {
      mimeTypes.push('image/*');
    }
    if (permitidos.includes('pdf')) {
      mimeTypes.push('application/pdf');
    }

    const res = await DocumentPicker.getDocumentAsync({
      type: mimeTypes.length > 0 ? mimeTypes : ['image/*', 'application/pdf'],
      copyToCacheDirectory: true,
    });

    if (res.canceled || !res.assets || res.assets.length === 0) {
      return null;
    }

    const asset = res.assets[0];
    return this.compactarArquivoLocal(
      {
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
        size: asset.size,
      },
      params?.opcoesCompressao
    );
  },

  /**
   * Persiste o conteúdo Base64 (em fragmentos seguros de até 650 KB) no Firestore,
   * mantendo o documento principal de metadados leve para listagens rápidas.
   */
  async salvarConteudoNoFirestore(params: {
    docId: string;
    colecao: string;
    resultado: ResultadoCompressaoArquivo;
  }): Promise<ResultadoPersistenciaBase64> {
    const { docId, colecao, resultado } = params;
    const chunks = dividirBase64EmChunks(resultado.base64);
    const totalChunks = Math.max(1, chunks.length);

    // Guarda em memória imediatamente para abertura instantânea na sessão atual
    cacheConteudoMemoria.set(docId, resultado.dataUri);

    if (!isFirebaseConfigured()) {
      return {
        modoArmazenamento: 'inline',
        quantidadeChunks: totalChunks,
        inlineDataUri: resultado.dataUri,
      };
    }

    let modoArmazenamento: ModoArmazenamentoBase64 = 'subcolecao';

    try {
      // Tenta gravar em subcoleção `${colecao}/${docId}/chunks/{index}` (não pesa na listagem principal)
      for (let i = 0; i < chunks.length; i++) {
        await setDoc(
          doc(db, colecao, docId, 'chunks', String(i)),
          sanitizeFirestoreData({
            docId,
            index: i,
            totalChunks,
            mimeType: resultado.mimeType,
            data: chunks[i],
            criadoEm: serverTimestamp(),
          })
        );
      }
    } catch (subErr) {
      // Fallback automático caso as regras de subcoleção ainda não tenham sido publicadas no console:
      // armazena em documentos de chunk na própria coleção autorizada (`chunk_${docId}_${i}`)
      console.warn(
        `Subcoleção ${colecao}/${docId}/chunks indisponível nas rules atuais, usando fallback de chunks na coleção:`,
        subErr
      );
      modoArmazenamento = 'colecao_chunks';

      for (let i = 0; i < chunks.length; i++) {
        await setDoc(
          doc(db, colecao, `chunk_${docId}_${i}`),
          sanitizeFirestoreData({
            id: `chunk_${docId}_${i}`,
            isChunkInterno: true,
            parentDocId: docId,
            index: i,
            totalChunks,
            mimeType: resultado.mimeType,
            data: chunks[i],
            criadoEm: serverTimestamp(),
          })
        );
      }
    }

    return {
      modoArmazenamento,
      quantidadeChunks: totalChunks,
      // Se o arquivo for super compacto (<= 180 KB Base64), também pode fornecer inlineDataUri opcional
      inlineDataUri: resultado.base64.length <= 180_000 ? resultado.dataUri : undefined,
    };
  },

  /**
   * Recupera e remonta o Data URI completo (`data:<mimeType>;base64,...`) sob demanda
   * quando o usuário clica para visualizar o documento ou imagem.
   */
  async carregarConteudoDoFirestore(params: {
    docId: string;
    colecao: string;
    mimeType?: string;
    inlineDataUri?: string;
    quantidadeChunks?: number;
  }): Promise<string> {
    const {
      docId,
      colecao,
      mimeType = 'image/jpeg',
      inlineDataUri,
      quantidadeChunks = 1,
    } = params;

    // 1. Verifica cache em memória
    const emCache = cacheConteudoMemoria.get(docId);
    if (emCache) {
      return emCache;
    }

    // 2. Se já veio inline completo
    if (inlineDataUri && inlineDataUri.startsWith('data:')) {
      cacheConteudoMemoria.set(docId, inlineDataUri);
      return inlineDataUri;
    }

    if (!isFirebaseConfigured()) {
      throw new Error('Conteúdo local não encontrado na sessão atual.');
    }

    const partes: string[] = [];
    let mimeDetectado = mimeType;

    // 3. Tenta ler da subcoleção `${colecao}/${docId}/chunks/{i}`
    try {
      for (let i = 0; i < quantidadeChunks; i++) {
        const snap = await getDoc(doc(db, colecao, docId, 'chunks', String(i)));
        if (!snap.exists()) {
          partes.length = 0;
          break;
        }
        const d = snap.data();
        if (d?.mimeType) mimeDetectado = d.mimeType;
        partes.push(d?.data || '');
      }
    } catch {
      partes.length = 0;
    }

    // 4. Fallback: lê de `${colecao}/chunk_${docId}_${i}`
    if (partes.length === 0) {
      for (let i = 0; i < quantidadeChunks; i++) {
        const snap = await getDoc(doc(db, colecao, `chunk_${docId}_${i}`));
        if (!snap.exists()) {
          throw new Error('Os fragmentos do arquivo não foram encontrados no servidor.');
        }
        const d = snap.data();
        if (d?.mimeType) mimeDetectado = d.mimeType;
        partes.push(d?.data || '');
      }
    }

    const base64Completo = partes.join('');
    const dataUriCompleto = base64Completo.startsWith('data:')
      ? base64Completo
      : `data:${mimeDetectado};base64,${base64Completo}`;

    cacheConteudoMemoria.set(docId, dataUriCompleto);
    return dataUriCompleto;
  },

  /**
   * Remove todos os fragmentos (chunks) associados a um documento quando ele é excluído.
   */
  async excluirConteudoDoFirestore(params: {
    docId: string;
    colecao: string;
    quantidadeChunks?: number;
  }): Promise<void> {
    const { docId, colecao, quantidadeChunks = 5 } = params;
    cacheConteudoMemoria.delete(docId);

    if (!isFirebaseConfigured()) return;

    for (let i = 0; i < quantidadeChunks; i++) {
      try {
        await deleteDoc(doc(db, colecao, docId, 'chunks', String(i)));
      } catch {
        // Ignora caso não exista na subcoleção
      }
      try {
        await deleteDoc(doc(db, colecao, `chunk_${docId}_${i}`));
      } catch {
        // Ignora caso não exista no fallback
      }
    }
  },
};
