/**
 * src/services/documentosService.ts
 * Serviço para gestão de Documentos Institucionais/Oficiais.
 * Suporta publicação via links de pastas do Google Drive (com persistência dos IDs e metadados de arquivos no Firestore),
 * mesclagem inteligente sem sobrescrever arquivos já cadastrados, edição/renomeação e exclusão granular de arquivos.
 */

import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, firebaseConfig, isFirebaseConfigured, sanitizeFirestoreData } from '../config/firebase';
import {
  ArquivoMetaDrive,
  CategoriaDocumento,
  Documento,
  GrupoSecaoDocumentos,
  ItemDocumentoVisualizacao,
  TipoOrigemDocumento,
} from '../types/documento';
import { UserRole } from '../types/auth';
import { ResultadoCompressaoArquivo } from '../types/arquivoCompactado';
import { compressaoArquivosService } from './compressaoArquivosService';
import {
  extrairIdPastaDrive,
  listarArquivosReaisDaPasta,
  DriveApiFileItem,
} from './cardapioService';

let documentosMemoria: Documento[] = [];

/**
 * Identifica se a URL informada aponta para uma pasta ou um arquivo no Google Drive.
 */
export function identificarTipoLinkDrive(urlBruta: string): {
  tipo: TipoOrigemDocumento;
  driveId: string;
} | null {
  const limpo = (urlBruta || '').trim();
  if (!limpo) return null;

  const id = extrairIdPastaDrive(limpo);
  if (!id) return null;

  if (limpo.includes('/folders/') || limpo.includes('folders')) {
    return { tipo: 'pasta_drive', driveId: id };
  }

  if (limpo.includes('/file/d/') || limpo.includes('/file/')) {
    return { tipo: 'arquivo_drive', driveId: id };
  }

  return { tipo: 'pasta_drive', driveId: id };
}

export function gerarThumbnailDriveUrl(fileId?: string): string | undefined {
  if (!fileId) return undefined;
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w200`;
}

export function gerarPreviewDriveUrl(fileId?: string, fallbackUrl?: string): string {
  if (fileId) {
    return `https://drive.google.com/file/d/${fileId}/preview`;
  }
  return fallbackUrl || '';
}

function formatarTamanhoBytes(bytesStr?: string | number): string | undefined {
  if (bytesStr === undefined || bytesStr === null) return undefined;
  const bytes = typeof bytesStr === 'number' ? bytesStr : parseInt(String(bytesStr), 10);
  if (isNaN(bytes) || bytes <= 0) return undefined;
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Obtém o nome da pasta ou arquivo a partir da Google Drive API v3 ou do cabeçalho HTML.
 */
export async function obterNomePastaOuArquivoDrive(
  id: string,
  isFolder: boolean
): Promise<string> {
  const apiKey =
    process.env.EXPO_PUBLIC_GOOGLE_DRIVE_API_KEY || firebaseConfig.apiKey;

  if (apiKey) {
    try {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${id}?fields=name&key=${apiKey}`
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.name && typeof data.name === 'string') {
          return data.name.trim();
        }
      }
    } catch {
      // ignore
    }
  }

  // Fallback para HTML público
  try {
    const url = isFolder
      ? `https://drive.google.com/embeddedfolderview?id=${id}#list`
      : `https://drive.google.com/file/d/${id}/preview`;
    const res = await fetch(url);
    if (res.ok) {
      const html = await res.text();
      const match = html.match(/<title>([^<]+)<\/title>/i);
      if (match && match[1]) {
        const limpo = match[1]
          .replace(/Google Drive\s*[-–]\s*/i, '')
          .replace(/\s*[-–]\s*Google Drive/i, '')
          .trim();
        if (limpo && !limpo.toLowerCase().includes('google drive')) {
          return limpo;
        }
      }
    }
  } catch {
    // ignore
  }

  return isFolder ? 'Pasta de Documentos' : 'Documento';
}

export const documentosService = {
  /**
   * Obtém a lista bruta de documentos/seções cadastrados no Firestore.
   */
  async getDocumentos(): Promise<Documento[]> {
    if (isFirebaseConfigured()) {
      try {
        const snapshot = await getDocs(collection(db, 'documentos'));
        return snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Documento, 'id'>),
          }))
          .filter(
            (d) =>
              d.id !== 'cardapio-semanal' &&
              !d.id.startsWith('chunk_') &&
              !d.isChunkInterno
          );
      } catch (err) {
        console.warn('Erro ao consultar documentos no Firestore:', err);
        return [];
      }
    }

    return documentosMemoria.filter(
      (d) =>
        d.id !== 'cardapio-semanal' &&
        !d.id.startsWith('chunk_') &&
        !d.isChunkInterno
    );
  },

  /**
   * Salva um link do Google Drive (pasta ou arquivo).
   * - Caso a pasta já tenha sido cadastrada anteriormente (link repetido), NÃO sobrescreve os arquivos existentes:
   *   compara os IDs dos arquivos do Drive com os já salvos e adiciona apenas os arquivos que ainda não existiam (5.3).
   * - Restrito à coordenação (RN04).
   */
  async publicarLinkDrive(
    dados: {
      link: string;
      categoria?: CategoriaDocumento;
    },
    role: UserRole
  ): Promise<Documento> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação pode publicar documentos oficiais.');
    }

    const info = identificarTipoLinkDrive(dados.link);
    if (!info) {
      throw new Error(
        'Link do Google Drive inválido. Insira um link válido de pasta compartilhada ou arquivo do Google Drive.'
      );
    }

    const dataHoje = new Date().toLocaleDateString('pt-BR');
    const categoria = dados.categoria || 'Institucional';
    const todosDocs = await this.getDocumentos();

    if (info.tipo === 'pasta_drive') {
      // 5.3: Verifica se a pasta já existe nas seções cadastradas
      const secaoExistente = todosDocs.find(
        (d) =>
          d.tipoOrigem === 'pasta_drive' &&
          (d.pastaDriveId === info.driveId || d.driveId === info.driveId)
      );

      // Busca os arquivos atuais diretamente do Google Drive
      const arquivosReais = await listarArquivosReaisDaPasta(info.driveId);

      if (secaoExistente) {
        // Seção já existe: adiciona apenas os arquivos que NÃO estão no array de arquivos da pasta
        const idsExistentes = new Set(
          secaoExistente.arquivosIds || secaoExistente.arquivos?.map((a) => a.id) || []
        );
        const arquivosAtuais = secaoExistente.arquivos ? [...secaoExistente.arquivos] : [];

        // Filtra os arquivos do Drive cujo ID ainda não está na seção
        const novosDoDrive = arquivosReais.filter((a) => !idsExistentes.has(a.id));

        const novosArquivosMeta: ArquivoMetaDrive[] = novosDoDrive.map((a) => {
          const item: ArquivoMetaDrive = {
            id: a.id || `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            nome: a.name || 'Documento',
            dataModificacao: a.modifiedDateLabel || a.modifiedTime || dataHoje,
          };
          const tam = a.size ? formatarTamanhoBytes(a.size) : null;
          if (tam) item.tamanhoFormatado = tam;
          return item;
        });

        const arquivosAtualizados = [...arquivosAtuais, ...novosArquivosMeta];
        const idsAtualizados = arquivosAtualizados.map((a) => a.id).filter(Boolean);

        const docAtualizado: Documento = {
          ...secaoExistente,
          arquivos: arquivosAtualizados,
          arquivosIds: idsAtualizados,
          totalArquivos: arquivosAtualizados.length,
        };

        if (isFirebaseConfigured()) {
          const payload = sanitizeFirestoreData({
            ...docAtualizado,
            atualizadoEm: serverTimestamp(),
          });
          await setDoc(doc(db, 'documentos', secaoExistente.id), payload, { merge: true });
        } else {
          documentosMemoria = documentosMemoria.map((d) =>
            d.id === secaoExistente.id ? docAtualizado : d
          );
        }

        return docAtualizado;
      }

      // Seção nova: cria a pasta no Firestore com o nome obtido do Drive
      const nomePasta = await obterNomePastaOuArquivoDrive(info.driveId, true);
      const id = `sec-${Date.now()}`;

      const arquivosMeta: ArquivoMetaDrive[] = arquivosReais.map((a) => {
        const item: ArquivoMetaDrive = {
          id: a.id || `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          nome: a.name || 'Documento',
          dataModificacao: a.modifiedDateLabel || a.modifiedTime || dataHoje,
        };
        const tam = a.size ? formatarTamanhoBytes(a.size) : null;
        if (tam) item.tamanhoFormatado = tam;
        return item;
      });
      const arquivosIds = arquivosMeta.map((a) => a.id).filter(Boolean);

      const novoDocumento: Documento = {
        id,
        titulo: nomePasta || 'Pasta de Documentos',
        categoria,
        arquivoUrl: dados.link.trim(),
        pastaDriveUrl: dados.link.trim(),
        pastaDriveId: info.driveId,
        driveId: info.driveId,
        nomeArquivo: nomePasta || 'Pasta Compartilhada',
        dataUpload: dataHoje,
        tipoOrigem: 'pasta_drive',
        arquivosIds,
        arquivos: arquivosMeta,
        totalArquivos: arquivosMeta.length,
      };

      if (isFirebaseConfigured()) {
        const payload = sanitizeFirestoreData({
          ...novoDocumento,
          criadoEm: serverTimestamp(),
        });
        await setDoc(doc(db, 'documentos', id), payload);
      } else {
        documentosMemoria.push(novoDocumento);
      }

      return novoDocumento;
    } else {
      // Arquivo individual
      const nomeArquivo = await obterNomePastaOuArquivoDrive(info.driveId, false);
      const tituloFinal = nomeArquivo || 'Documento Oficial';
      const id = `doc-${Date.now()}`;

      const novoDocumento: Documento = {
        id,
        titulo: tituloFinal,
        categoria,
        arquivoUrl: dados.link.trim(),
        driveId: info.driveId,
        nomeArquivo: tituloFinal.toLowerCase().endsWith('.pdf') ? tituloFinal : `${tituloFinal}.pdf`,
        dataUpload: dataHoje,
        tipoOrigem: 'arquivo_drive',
      };

      if (isFirebaseConfigured()) {
        const payload = sanitizeFirestoreData({
          ...novoDocumento,
          criadoEm: serverTimestamp(),
        });
        await setDoc(doc(db, 'documentos', id), payload);
      } else {
        documentosMemoria.push(novoDocumento);
      }

      return novoDocumento;
    }
  },

  /**
   * Renomeia uma seção (ex: nome da pasta).
   * Restrito à coordenação (RN04).
   */
  async renomearSecao(secaoId: string, novoTitulo: string, role: UserRole): Promise<void> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação pode renomear seções de documentos.');
    }

    const limpo = novoTitulo.trim();
    if (!limpo) {
      throw new Error('O título da seção não pode estar vazio.');
    }

    if (isFirebaseConfigured()) {
      await setDoc(
        doc(db, 'documentos', secaoId),
        sanitizeFirestoreData({
          titulo: limpo,
          nomeArquivo: limpo,
          atualizadoEm: serverTimestamp(),
        }),
        { merge: true }
      );
      return;
    }

    documentosMemoria = documentosMemoria.map((d) =>
      d.id === secaoId ? { ...d, titulo: limpo, nomeArquivo: limpo } : d
    );
  },

  /**
   * Renomeia um arquivo específico de uma seção ou arquivo avulso (5.1).
   * Salva no Firestore para que os responsáveis vejam o nome editado.
   * Restrito à coordenação (RN04).
   */
  async renomearArquivo(
    secaoId: string,
    arquivoId: string,
    novoNome: string,
    role: UserRole
  ): Promise<void> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação pode renomear arquivos.');
    }

    const nomeLimpo = novoNome.trim();
    if (!nomeLimpo) {
      throw new Error('O nome do arquivo não pode estar vazio.');
    }

    if (secaoId === 'secao-avulsos' || secaoId === arquivoId) {
      // Arquivo avulso independente
      if (isFirebaseConfigured()) {
        await setDoc(
          doc(db, 'documentos', arquivoId),
          sanitizeFirestoreData({
            titulo: nomeLimpo,
            nomeArquivo: nomeLimpo,
            atualizadoEm: serverTimestamp(),
          }),
          { merge: true }
        );
        return;
      }
      documentosMemoria = documentosMemoria.map((d) =>
        d.id === arquivoId ? { ...d, titulo: nomeLimpo, nomeArquivo: nomeLimpo } : d
      );
      return;
    }

    // Arquivo dentro de uma seção de pasta
    if (isFirebaseConfigured()) {
      const snap = await getDoc(doc(db, 'documentos', secaoId));
      if (snap.exists()) {
        const data = snap.data() as Documento;
        const arquivosAtualizados = (data.arquivos || []).map((arq) =>
          arq.id === arquivoId ? { ...arq, nome: nomeLimpo } : arq
        );
        await setDoc(
          doc(db, 'documentos', secaoId),
          sanitizeFirestoreData({
            arquivos: arquivosAtualizados,
            atualizadoEm: serverTimestamp(),
          }),
          { merge: true }
        );
      }
      return;
    }

    documentosMemoria = documentosMemoria.map((d) => {
      if (d.id === secaoId) {
        return {
          ...d,
          arquivos: (d.arquivos || []).map((arq) =>
            arq.id === arquivoId ? { ...arq, nome: nomeLimpo } : arq
          ),
        };
      }
      return d;
    });
  },

  /**
   * Remove um arquivo de uma seção (5.2).
   * Deixa de aparecer tanto para a coordenação quanto para os responsáveis.
   * Restrito à coordenação (RN04).
   */
  async removerArquivoDeSecao(
    secaoId: string,
    arquivoId: string,
    role: UserRole
  ): Promise<void> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação pode remover arquivos.');
    }

    if (secaoId === 'secao-avulsos' || secaoId === arquivoId) {
      // Arquivo avulso
      return this.excluirDocumento(arquivoId, role);
    }

    // Arquivo pertencente a uma pasta
    if (isFirebaseConfigured()) {
      const snap = await getDoc(doc(db, 'documentos', secaoId));
      if (snap.exists()) {
        const data = snap.data() as Documento;
        const arquivosFiltrados = (data.arquivos || []).filter((a) => a.id !== arquivoId);
        const idsFiltrados = (data.arquivosIds || []).filter((id) => id !== arquivoId);

        await setDoc(
          doc(db, 'documentos', secaoId),
          sanitizeFirestoreData({
            arquivos: arquivosFiltrados,
            arquivosIds: idsFiltrados,
            totalArquivos: arquivosFiltrados.length,
            atualizadoEm: serverTimestamp(),
          }),
          { merge: true }
        );
      }
      return;
    }

    documentosMemoria = documentosMemoria.map((d) => {
      if (d.id === secaoId) {
        const arqs = (d.arquivos || []).filter((a) => a.id !== arquivoId);
        const ids = (d.arquivosIds || []).filter((id) => id !== arquivoId);
        return {
          ...d,
          arquivos: arqs,
          arquivosIds: ids,
          totalArquivos: arqs.length,
        };
      }
      return d;
    });
  },

  /**
   * Publica um arquivo local (Imagem ou PDF) compactado no dispositivo em formato Base64.
   * Utiliza `compressaoArquivosService` para gravar os fragmentos (chunks) e manter a listagem leve.
   * Restrito à coordenação (RN04).
   */
  async publicarArquivoLocalCompactado(
    dados: {
      titulo: string;
      descricao?: string;
      categoria?: CategoriaDocumento;
      resultadoCompressao: ResultadoCompressaoArquivo;
    },
    role: UserRole
  ): Promise<Documento> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação pode publicar documentos oficiais.');
    }

    const tituloLimpo = dados.titulo.trim();
    if (!tituloLimpo) {
      throw new Error('Informe o título do documento.');
    }

    const id = `doc-${Date.now()}`;
    const dataHoje = new Date().toLocaleDateString('pt-BR');
    const { resultadoCompressao } = dados;

    const persistencia = await compressaoArquivosService.salvarConteudoNoFirestore({
      docId: id,
      colecao: 'documentos',
      resultado: resultadoCompressao,
    });

    const novoDocumento: Documento = {
      id,
      titulo: tituloLimpo,
      descricao: dados.descricao?.trim() || undefined,
      categoria: dados.categoria || 'Institucional',
      arquivoUrl: persistencia.inlineDataUri || `local-firestore://${id}`,
      nomeArquivo: resultadoCompressao.nomeArquivo,
      tamanhoFormatado: resultadoCompressao.tamanhoFinalFormatado,
      dataUpload: dataHoje,
      tipoOrigem: 'upload_local',
      mimeType: resultadoCompressao.mimeType,
      tipoMidia: resultadoCompressao.tipoMidia,
      thumbnailDataUri: resultadoCompressao.thumbnailDataUri,
      conteudoInlineDataUri: persistencia.inlineDataUri,
      quantidadeChunks: persistencia.quantidadeChunks,
      economiaPercentual: resultadoCompressao.economiaPercentual,
    };

    if (isFirebaseConfigured()) {
      const payload = sanitizeFirestoreData({
        ...novoDocumento,
        criadoEm: serverTimestamp(),
      });
      await setDoc(doc(db, 'documentos', id), payload);
      return novoDocumento;
    }

    documentosMemoria.push(novoDocumento);
    return novoDocumento;
  },

  /**
   * Salva um documento tradicional local.
   */
  async salvarDocumento(
    documento: Omit<Documento, 'id'>,
    role: UserRole
  ): Promise<Documento> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação pode fazer upload de documentos.');
    }

    const id = `doc-${Date.now()}`;
    const novo: Documento = {
      ...documento,
      id,
      tipoOrigem: 'upload_local',
    };

    if (isFirebaseConfigured()) {
      const payload = sanitizeFirestoreData({
        ...novo,
        criadoEm: serverTimestamp(),
      });
      await setDoc(doc(db, 'documentos', id), payload);
      return novo;
    }

    documentosMemoria.push(novo);
    return novo;
  },

  /**
   * Exclui uma seção inteira ou documento avulso (limpando também os chunks Base64 se for local).
   * Restrito à coordenação (RN04).
   */
  async excluirDocumento(id: string, role: UserRole): Promise<void> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação pode remover documentos.');
    }

    if (isFirebaseConfigured()) {
      try {
        const snap = await getDoc(doc(db, 'documentos', id));
        if (snap.exists()) {
          const data = snap.data() as Documento;
          if (data.tipoOrigem === 'upload_local') {
            await compressaoArquivosService.excluirConteudoDoFirestore({
              docId: id,
              colecao: 'documentos',
              quantidadeChunks: data.quantidadeChunks || 5,
            });
          }
        }
      } catch {
        // Prossegue com a exclusão do registro principal
      }
      await deleteDoc(doc(db, 'documentos', id));
      return;
    }

    documentosMemoria = documentosMemoria.filter((d) => d.id !== id);
  },

  /**
   * Obtém todos os documentos agrupados por seções de link (pastas) e arquivos avulsos.
   * Respeita as edições de nomes de arquivos e remoções salvas no Firestore.
   */
  async obterDocumentosAgrupados(): Promise<GrupoSecaoDocumentos[]> {
    const todosDocs = await this.getDocumentos();
    const grupos: GrupoSecaoDocumentos[] = [];
    const itensAvulsos: ItemDocumentoVisualizacao[] = [];

    for (const docEntry of todosDocs) {
      const isUploadLocal = docEntry.tipoOrigem === 'upload_local';
      const isPasta =
        !isUploadLocal &&
        (docEntry.tipoOrigem === 'pasta_drive' ||
          Boolean(docEntry.pastaDriveId) ||
          (docEntry.arquivoUrl && docEntry.arquivoUrl.includes('/folders/')));

      const driveId = !isUploadLocal
        ? docEntry.driveId ||
          docEntry.pastaDriveId ||
          extrairIdPastaDrive(docEntry.arquivoUrl)
        : null;

      if (isPasta && driveId) {
        let itensMapeados: ItemDocumentoVisualizacao[] = [];

        // Prioridade absoluta: metadados persistidos no Firestore (contendo nomes editados e arquivos válidos)
        if (Array.isArray(docEntry.arquivos)) {
          itensMapeados = docEntry.arquivos.map((a) => ({
            id: a.id,
            secaoId: docEntry.id,
            titulo: a.nome, // Exibe o nome customizado se tiver sido editado pela coordenação
            dataModificacao: a.dataModificacao || docEntry.dataUpload,
            tamanhoFormatado: a.tamanhoFormatado,
            thumbnailUrl: gerarThumbnailDriveUrl(a.id),
            previewUrl: gerarPreviewDriveUrl(a.id),
            downloadUrl: `https://drive.google.com/uc?export=download&id=${a.id}`,
            categoria: docEntry.categoria,
            nomeArquivo: a.nome,
            tipoOrigem: 'pasta_drive',
          }));
        } else {
          // Fallback para seções legadas sem array de arquivos
          try {
            const arquivosNaPasta = await listarArquivosReaisDaPasta(driveId);
            itensMapeados = arquivosNaPasta.map((item) => ({
              id: item.id,
              secaoId: docEntry.id,
              titulo: item.name,
              dataModificacao: item.modifiedDateLabel || docEntry.dataUpload,
              thumbnailUrl: gerarThumbnailDriveUrl(item.id),
              previewUrl: gerarPreviewDriveUrl(item.id),
              downloadUrl: `https://drive.google.com/uc?export=download&id=${item.id}`,
              categoria: docEntry.categoria,
              nomeArquivo: item.name,
              tamanhoFormatado: item.size ? formatarTamanhoBytes(item.size) : undefined,
              tipoOrigem: 'pasta_drive',
            }));
          } catch (err) {
            console.warn(`Erro ao listar arquivos da pasta ${docEntry.titulo}:`, err);
          }
        }

        grupos.push({
          secaoId: docEntry.id,
          tituloSecao: docEntry.titulo,
          tipoOrigem: 'pasta_drive',
          linkOriginal: docEntry.arquivoUrl,
          driveId,
          itens: itensMapeados,
        });
      } else if (isUploadLocal) {
        // Arquivo enviado localmente (compactado em Base64)
        itensAvulsos.push({
          id: docEntry.id,
          secaoId: docEntry.id,
          titulo: docEntry.titulo,
          dataModificacao: docEntry.dataUpload,
          tamanhoFormatado: docEntry.tamanhoFormatado,
          thumbnailUrl: docEntry.thumbnailDataUri || docEntry.conteudoInlineDataUri,
          previewUrl: docEntry.conteudoInlineDataUri || docEntry.arquivoUrl,
          downloadUrl: docEntry.conteudoInlineDataUri || docEntry.arquivoUrl,
          categoria: docEntry.categoria,
          nomeArquivo: docEntry.nomeArquivo,
          tipoOrigem: 'upload_local',
          mimeType: docEntry.mimeType,
          tipoMidia: docEntry.tipoMidia,
          quantidadeChunks: docEntry.quantidadeChunks,
        });
      } else {
        // Arquivo avulso do Google Drive
        itensAvulsos.push({
          id: docEntry.id,
          secaoId: docEntry.id,
          titulo: docEntry.titulo,
          dataModificacao: docEntry.dataUpload,
          tamanhoFormatado: docEntry.tamanhoFormatado,
          thumbnailUrl: driveId ? gerarThumbnailDriveUrl(driveId) : undefined,
          previewUrl: driveId ? gerarPreviewDriveUrl(driveId) : docEntry.arquivoUrl,
          downloadUrl: driveId
            ? `https://drive.google.com/uc?export=download&id=${driveId}`
            : docEntry.arquivoUrl,
          categoria: docEntry.categoria,
          nomeArquivo: docEntry.nomeArquivo,
          tipoOrigem: 'arquivo_drive',
        });
      }
    }

    if (itensAvulsos.length > 0) {
      grupos.unshift({
        secaoId: 'secao-avulsos',
        tituloSecao: 'Arquivos Avulsos',
        tipoOrigem: 'arquivo_drive',
        itens: itensAvulsos,
      });
    }

    return grupos;
  },
};
