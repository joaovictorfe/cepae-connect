/**
 * src/services/cardapioService.ts
 * Serviço dedicado ao gerenciamento do Cardápio Semanal via Google Drive
 * e cache local no dispositivo (expo-file-system + AsyncStorage) com expiração máxima de 7 dias.
 *
 * Regras atendidas:
 * - RN04: Apenas a coordenação pode configurar/atualizar o link da pasta do Google Drive.
 * - O arquivo PDF do cardápio NÃO é salvo no Firestore (apenas o link da pasta em `documentos/cardapio-semanal`).
 * - O PDF é baixado para a pasta de cache do dispositivo (`Paths.cache`) e excluído automaticamente após no máximo 1 semana (7 dias).
 * - Ignora estritamente subpastas na busca do cardápio, selecionando unicamente arquivos (priorizando PDFs).
 * - Usuários responsáveis atualizam silenciosamente em background o `ultimoArquivoId` no Firestore caso identifiquem um novo cardápio na mesma pasta configurada pela coordenação.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db, firebaseConfig, isFirebaseConfigured } from '../config/firebase';
import { UserRole } from '../types/auth';
import { ArquivoDriveCardapio, ConfiguracaoCardapio } from '../types/documento';

export const CARDAPIO_DOC_ID = 'cardapio-semanal';
const CARDAPIO_CACHE_STORAGE_KEY = '@cepae:cardapio_semanal_cache_v1';
const CARDAPIO_CONFIG_LOCAL_KEY = '@cepae:cardapio_semanal_config_v1';
const CACHE_SUBDIR_NAME = 'cardapio-semanal';

// Tempo máximo de retenção do arquivo em cache no dispositivo: 1 semana (7 dias)
export const CARDAPIO_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface CardapioCacheMetadata {
  folderId: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  modifiedTime: string;
  modifiedDateFormatted: string;
  sizeFormatted?: string;
  localUri: string;
  cachedAt: number; // Timestamp em ms de quando foi salvo no cache
}

export interface DriveApiFileItem {
  id: string;
  name: string;
  mimeType: string;
  isFolder?: boolean;
  modifiedTime?: string;
  modifiedDateLabel?: string;
  size?: string;
}

let memoriaConfigCardapio: ConfiguracaoCardapio | null = null;

/**
 * Extrai o ID da pasta (ou arquivo) a partir de uma URL compartilhada do Google Drive.
 */
export function extrairIdPastaDrive(urlOuId: string): string | null {
  const limpo = (urlOuId || '').trim();
  if (!limpo) return null;

  if (/^[a-zA-Z0-9_-]{20,}$/.test(limpo)) {
    return limpo;
  }

  const matchFolder = limpo.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (matchFolder && matchFolder[1]) {
    return matchFolder[1];
  }

  const matchFile = limpo.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (matchFile && matchFile[1]) {
    return matchFile[1];
  }

  const matchQueryId = limpo.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchQueryId && matchQueryId[1]) {
    return matchQueryId[1];
  }

  return null;
}

function decodificarEntidadesHtml(texto: string): string {
  return texto
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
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

function formatarDataIsoParaBr(isoString?: string, fallbackLabel?: string): string {
  if (fallbackLabel && fallbackLabel.trim().length > 0) {
    return fallbackLabel.trim();
  }
  if (!isoString) {
    return new Date().toLocaleDateString('pt-BR');
  }
  const d = new Date(isoString);
  if (isNaN(d.getTime())) {
    return isoString;
  }
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Obtém o diretório dedicado ao cache do cardápio dentro de `Paths.cache`.
 */
function obterDiretorioCache(): Directory | null {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    const dir = new Directory(Paths.cache, CACHE_SUBDIR_NAME);
    if (!dir.exists) {
      dir.create({ idempotent: true, intermediates: true });
    }
    return dir;
  } catch (err) {
    console.warn('Aviso ao acessar diretório de cache do cardápio:', err);
    return null;
  }
}

/**
 * Remove qualquer arquivo em cache que tenha ultrapassado o limite máximo de 1 semana (7 dias).
 */
export async function limparCacheCardapioExpirado(): Promise<void> {
  const agora = Date.now();

  try {
    const rawMeta = await AsyncStorage.getItem(CARDAPIO_CACHE_STORAGE_KEY);
    if (rawMeta) {
      const meta: CardapioCacheMetadata = JSON.parse(rawMeta);
      const idadeMs = agora - (meta.cachedAt || 0);
      if (idadeMs >= CARDAPIO_CACHE_MAX_AGE_MS) {
        if (Platform.OS !== 'web' && meta.localUri) {
          try {
            const expiredFile = new File(meta.localUri);
            if (expiredFile.exists) {
              expiredFile.delete();
            }
          } catch {
            // Ignora erro caso já tenha sido removido pelo SO
          }
        }
        await AsyncStorage.removeItem(CARDAPIO_CACHE_STORAGE_KEY);
      }
    }
  } catch (err) {
    console.warn('Aviso ao verificar metadados de expiração do cache:', err);
  }

  // Varredura adicional no diretório físico de cache para garantir que nenhum PDF > 7 dias permaneça
  if (Platform.OS !== 'web') {
    try {
      const dir = obterDiretorioCache();
      if (dir && dir.exists) {
        const entries = dir.list();
        for (const entry of entries) {
          if (entry instanceof File && entry.exists) {
            const modTime = entry.lastModified ?? entry.modificationTime;
            if (modTime && agora - modTime >= CARDAPIO_CACHE_MAX_AGE_MS) {
              entry.delete();
            }
          }
        }
      }
    } catch {
      // Silencioso caso o diretório esteja vazio ou inacessível
    }
  }
}

/**
 * Remove todos os arquivos antigos da pasta de cache do cardápio antes de salvar um novo.
 */
async function limparTodosArquivosCacheCardapio(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CARDAPIO_CACHE_STORAGE_KEY);
  } catch {
    // ignore
  }

  if (Platform.OS !== 'web') {
    try {
      const dir = obterDiretorioCache();
      if (dir && dir.exists) {
        const entries = dir.list();
        for (const entry of entries) {
          if (entry instanceof File && entry.exists) {
            entry.delete();
          }
        }
      }
    } catch {
      // ignore
    }
  }
}

/**
 * Determina se um item do Drive é uma pasta/subpasta (que deve ser ignorada).
 */
function isSubpasta(item: { mimeType?: string; name?: string; href?: string }): boolean {
  if (item.mimeType === 'application/vnd.google-apps.folder') {
    return true;
  }
  if (item.href && item.href.includes('/folders/')) {
    return true;
  }
  return false;
}

/**
 * Lê diretamente a visualização pública da pasta do Google Drive (`embeddedfolderview`)
 * sem depender de chave de API, filtrando e ignorando subpastas.
 */
async function buscarArquivoViaEmbeddedFolderPublico(
  folderId: string
): Promise<DriveApiFileItem[]> {
  const embedUrl = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;
  const response = await fetch(embedUrl);

  if (!response.ok) {
    throw new Error(
      'Não foi possível acessar a pasta pública do Google Drive. Verifique se o link está correto e compartilhado como "Qualquer pessoa com o link".'
    );
  }

  const html = await response.text();
  const arquivosEncontrados: DriveApiFileItem[] = [];

  // Extrai blocos <div class="flip-entry" id="entry-{FILE_ID}" ...>
  const entryRegex =
    /id="entry-([a-zA-Z0-9_-]+)"[\s\S]*?<div class="flip-entry-title">([\s\S]*?)<\/div>([\s\S]*?)(?=(?:id="entry-)|$)/g;

  let match: RegExpExecArray | null;
  while ((match = entryRegex.exec(html)) !== null) {
    const fileId = match[1];
    const rawTitle = match[2].replace(/<[^>]+>/g, '');
    const nomeLimpo = decodificarEntidadesHtml(rawTitle);
    const blockContent = match[0] || '';
    const tailBlock = match[3] || '';

    // Verifica se o bloco atual corresponde a uma pasta
    const ePasta =
      blockContent.includes('drive.google.com/drive/folders/') ||
      blockContent.includes('application/vnd.google-apps.folder') ||
      blockContent.includes('flip-entry-folder') ||
      blockContent.includes('folder_icon') ||
      blockContent.includes('shared-drive-icon') ||
      /class="[^"]*folder[^"]*"/.test(blockContent);

    if (ePasta) {
      continue; // Ignora estritamente subpastas
    }

    let modLabel = '';
    const modMatch = tailBlock.match(
      /class="flip-entry-last-modified"[^>]*>\s*<div>([\s\S]*?)<\/div>/
    );
    if (modMatch && modMatch[1]) {
      modLabel = decodificarEntidadesHtml(modMatch[1].replace(/<[^>]+>/g, ''));
    }

    if (fileId && nomeLimpo) {
      const isPdf = nomeLimpo.toLowerCase().endsWith('.pdf');
      arquivosEncontrados.push({
        id: fileId,
        name: nomeLimpo,
        mimeType: isPdf ? 'application/pdf' : 'application/octet-stream',
        isFolder: false,
        ...(modLabel ? { modifiedTime: modLabel, modifiedDateLabel: modLabel } : {}),
      });
    }
  }

  // Fallback caso o HTML retorne links diretos /file/d/{ID}
  if (arquivosEncontrados.length === 0) {
    const linkRegex =
      /href="https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)\/[^"]*"[\s\S]*?<div class="flip-entry-title">([\s\S]*?)<\/div>/g;
    let linkMatch: RegExpExecArray | null;
    while ((linkMatch = linkRegex.exec(html)) !== null) {
      const fileId = linkMatch[1];
      const nomeLimpo = decodificarEntidadesHtml(
        linkMatch[2].replace(/<[^>]+>/g, '')
      );
      if (fileId && nomeLimpo) {
        arquivosEncontrados.push({
          id: fileId,
          name: nomeLimpo,
          mimeType: nomeLimpo.toLowerCase().endsWith('.pdf')
            ? 'application/pdf'
            : 'application/octet-stream',
          isFolder: false,
        });
      }
    }
  }

  return arquivosEncontrados;
}

/**
 * Consulta a pasta pública do Google Drive tentando primeiro a Drive API v3 e,
 * caso a API Key do Firebase tenha restrição de API (403 Blocked), faz fallback
 * automático e transparente para o leitor público `embeddedfolderview`.
 *
 * Filtra para que APENAS arquivos válidos (não pastas) sejam retornados.
 */
export async function listarArquivosReaisDaPasta(
  folderId: string
): Promise<DriveApiFileItem[]> {
  const apiKey =
    process.env.EXPO_PUBLIC_GOOGLE_DRIVE_API_KEY || firebaseConfig.apiKey;

  let rawFiles: DriveApiFileItem[] = [];

  // Tentativa 1: Google Drive API v3 (se houver apiKey sem bloqueio)
  if (apiKey) {
    try {
      const query = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
      const fields = encodeURIComponent('files(id,name,mimeType,modifiedTime,size)');
      const orderBy = encodeURIComponent('modifiedTime desc');
      const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&orderBy=${orderBy}&pageSize=20&key=${apiKey}`;

      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data?.files) && data.files.length > 0) {
          rawFiles = data.files.map((f: any) => ({
            ...f,
            isFolder: f.mimeType === 'application/vnd.google-apps.folder',
          }));
        }
      }
    } catch {
      // Falha na API v3 tratada silenciosamente pelo fallback abaixo
    }
  }

  // Tentativa 2: Leitura pública sem API Key via embeddedfolderview
  if (rawFiles.length === 0) {
    rawFiles = await buscarArquivoViaEmbeddedFolderPublico(folderId);
  }

  // Filtra estritamente: remove pastas e mantém apenas arquivos reais
  return rawFiles.filter((f) => !isSubpasta(f) && !f.isFolder);
}

/**
 * Seleciona o arquivo de cardápio mais recente (priorizando arquivos PDF).
 */
export async function buscarArquivoMaisRecenteNaPastaDrive(
  folderId: string
): Promise<DriveApiFileItem | null> {
  const arquivosReais = await listarArquivosReaisDaPasta(folderId);

  if (arquivosReais.length === 0) {
    return null;
  }

  // Prioriza PDFs
  const pdfFiles = arquivosReais.filter(
    (f) =>
      f.mimeType === 'application/pdf' ||
      f.name.toLowerCase().endsWith('.pdf')
  );

  if (pdfFiles.length > 0) {
    const veioDaApiV3 = Boolean(
      pdfFiles[0].size ||
        (pdfFiles[0].modifiedTime && pdfFiles[0].modifiedTime.includes('T'))
    );
    return veioDaApiV3 ? pdfFiles[0] : pdfFiles[pdfFiles.length - 1];
  }

  return arquivosReais[0];
}

export const cardapioService = {
  /**
   * Obtém a configuração atual do link da pasta do Cardápio Semanal salva no Firestore (`documentos/cardapio-semanal`).
   */
  async getConfiguracaoCardapio(): Promise<ConfiguracaoCardapio | null> {
    if (isFirebaseConfigured()) {
      try {
        const docRef = doc(db, 'documentos', CARDAPIO_DOC_ID);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data();
          const pastaDriveUrl = data.pastaDriveUrl || data.arquivoUrl || '';
          const pastaDriveId =
            data.pastaDriveId || extrairIdPastaDrive(pastaDriveUrl) || '';

          if (pastaDriveUrl && pastaDriveId) {
            const config: ConfiguracaoCardapio = {
              id: CARDAPIO_DOC_ID,
              titulo: data.titulo || 'Cardápio Semanal',
              pastaDriveUrl,
              pastaDriveId,
              atualizadoEm: data.dataUpload || new Date().toLocaleDateString('pt-BR'),
              ultimoArquivoId: data.ultimoArquivoId || null,
              ultimoArquivoNome: data.ultimoArquivoNome || null,
              ultimoArquivoData: data.ultimoArquivoData || null,
            };
            memoriaConfigCardapio = config;
            await AsyncStorage.setItem(
              CARDAPIO_CONFIG_LOCAL_KEY,
              JSON.stringify(config)
            ).catch(() => {});
            return config;
          }
        }
      } catch (err) {
        console.warn('Erro ao buscar configuração do cardápio no Firestore:', err);
      }
    }

    if (memoriaConfigCardapio) {
      return memoriaConfigCardapio;
    }

    try {
      const localRaw = await AsyncStorage.getItem(CARDAPIO_CONFIG_LOCAL_KEY);
      if (localRaw) {
        return JSON.parse(localRaw) as ConfiguracaoCardapio;
      }
    } catch {
      // ignore
    }

    return null;
  },

  /**
   * Executa a checagem prévia na pasta do Google Drive antes de salvar.
   * Retorna os arquivos reais encontrados (ignorando subpastas).
   */
  async verificarArquivosNaPasta(pastaDriveUrlBruta: string): Promise<{
    folderId: string;
    arquivosReais: DriveApiFileItem[];
    arquivoMaisRecente: DriveApiFileItem | null;
  }> {
    const urlLimpa = pastaDriveUrlBruta.trim();
    const folderId = extrairIdPastaDrive(urlLimpa);

    if (!folderId) {
      throw new Error(
        'Link inválido. Insira um link válido de pasta compartilhada do Google Drive (ex: https://drive.google.com/drive/folders/...).'
      );
    }

    const arquivosReais = await listarArquivosReaisDaPasta(folderId);
    let arquivoMaisRecente: DriveApiFileItem | null = null;

    if (arquivosReais.length > 0) {
      const pdfs = arquivosReais.filter(
        (f) =>
          f.mimeType === 'application/pdf' ||
          f.name.toLowerCase().endsWith('.pdf')
      );
      arquivoMaisRecente = pdfs.length > 0 ? pdfs[0] : arquivosReais[0];
    }

    return {
      folderId,
      arquivosReais,
      arquivoMaisRecente,
    };
  },

  /**
   * Salva ou atualiza o link da pasta do Google Drive no documento `documentos/cardapio-semanal` no Firestore.
   * Restrito ao perfil `coordenacao` (RN04).
   */
  async salvarLinkPastaCardapio(
    pastaDriveUrlBruta: string,
    role: UserRole,
    dadosArquivoInicial?: DriveApiFileItem | null
  ): Promise<ConfiguracaoCardapio> {
    if (role !== 'coordenacao') {
      throw new Error(
        'RN04: Apenas a coordenação possui permissão para alterar o link do cardápio semanal.'
      );
    }

    const urlLimpa = pastaDriveUrlBruta.trim();
    const folderId = extrairIdPastaDrive(urlLimpa);

    if (!folderId) {
      throw new Error(
        'Link inválido. Insira um link válido de pasta compartilhada do Google Drive (ex: https://drive.google.com/drive/folders/...).'
      );
    }

    const dataHoje = new Date().toLocaleDateString('pt-BR');
    const config: ConfiguracaoCardapio = {
      id: CARDAPIO_DOC_ID,
      titulo: 'Cardápio Semanal',
      pastaDriveUrl: urlLimpa,
      pastaDriveId: folderId,
      atualizadoEm: dataHoje,
      ultimoArquivoId: dadosArquivoInicial?.id || null,
      ultimoArquivoNome: dadosArquivoInicial?.name || null,
      ultimoArquivoData: dadosArquivoInicial ? dataHoje : null,
    };

    if (isFirebaseConfigured()) {
      await setDoc(
        doc(db, 'documentos', CARDAPIO_DOC_ID),
        {
          id: CARDAPIO_DOC_ID,
          titulo: 'Cardápio Semanal',
          descricao: 'Pasta compartilhada do Google Drive com o cardápio semanal escolar.',
          categoria: 'Cardápio',
          arquivoUrl: urlLimpa,
          pastaDriveUrl: urlLimpa,
          pastaDriveId: folderId,
          nomeArquivo: dadosArquivoInicial?.name || 'Pasta do Google Drive',
          dataUpload: dataHoje,
          ultimoArquivoId: dadosArquivoInicial?.id || null,
          ultimoArquivoNome: dadosArquivoInicial?.name || null,
          ultimoArquivoData: dadosArquivoInicial ? dataHoje : null,
          atualizadoEm: serverTimestamp(),
        },
        { merge: true }
      );
    }

    memoriaConfigCardapio = config;
    await AsyncStorage.setItem(
      CARDAPIO_CONFIG_LOCAL_KEY,
      JSON.stringify(config)
    ).catch(() => {});

    // Se a pasta mudou, invalida o cache antigo para baixar da nova pasta
    try {
      const rawCache = await AsyncStorage.getItem(CARDAPIO_CACHE_STORAGE_KEY);
      if (rawCache) {
        const meta: CardapioCacheMetadata = JSON.parse(rawCache);
        if (meta.folderId !== folderId) {
          await limparTodosArquivosCacheCardapio();
        }
      }
    } catch {
      // ignore
    }

    return config;
  },

  /**
   * Remove o link e a configuração da pasta do Cardápio Semanal do Firestore e do armazenamento local.
   * Restrito ao perfil `coordenacao` (RN04).
   */
  async removerLinkPastaCardapio(role: UserRole): Promise<void> {
    if (role !== 'coordenacao') {
      throw new Error(
        'RN04: Apenas a coordenação possui permissão para remover o link do cardápio semanal.'
      );
    }

    if (isFirebaseConfigured()) {
      await setDoc(
        doc(db, 'documentos', CARDAPIO_DOC_ID),
        {
          id: CARDAPIO_DOC_ID,
          titulo: 'Cardápio Semanal',
          categoria: 'Cardápio',
          arquivoUrl: '',
          pastaDriveUrl: '',
          pastaDriveId: '',
          nomeArquivo: '',
          dataUpload: '',
          ultimoArquivoId: null,
          ultimoArquivoNome: null,
          ultimoArquivoData: null,
          atualizadoEm: serverTimestamp(),
        },
        { merge: true }
      );
    }

    memoriaConfigCardapio = null;
    await AsyncStorage.removeItem(CARDAPIO_CONFIG_LOCAL_KEY).catch(() => {});
    await limparTodosArquivosCacheCardapio().catch(() => {});
  },

  /**
   * Atualização em background do ID do arquivo mais recente.
   * Pode ser executada por usuários autenticados (inclusive responsáveis),
   * garantindo que apenas os campos de arquivo sejam modificados e mantendo o link da pasta intacto.
   */
  async sincronizarNovoArquivoEmBackground(
    novoArquivo: DriveApiFileItem,
    folderIdEsperado: string
  ): Promise<void> {
    if (!novoArquivo?.id || !folderIdEsperado) return;

    try {
      if (isFirebaseConfigured()) {
        const docRef = doc(db, 'documentos', CARDAPIO_DOC_ID);
        const dataHoje = new Date().toLocaleDateString('pt-BR');

        // Atualiza apenas os metadados do arquivo mais recente
        await updateDoc(docRef, {
          ultimoArquivoId: novoArquivo.id,
          ultimoArquivoNome: novoArquivo.name,
          ultimoArquivoData: dataHoje,
          atualizadoEm: serverTimestamp(),
        });
      }

      // Atualiza também a memória local
      if (
        memoriaConfigCardapio &&
        memoriaConfigCardapio.pastaDriveId === folderIdEsperado
      ) {
        memoriaConfigCardapio.ultimoArquivoId = novoArquivo.id;
        memoriaConfigCardapio.ultimoArquivoNome = novoArquivo.name;
        memoriaConfigCardapio.ultimoArquivoData = new Date().toLocaleDateString('pt-BR');
        await AsyncStorage.setItem(
          CARDAPIO_CONFIG_LOCAL_KEY,
          JSON.stringify(memoriaConfigCardapio)
        ).catch(() => {});
      }
    } catch (err) {
      console.warn('Aviso ao sincronizar ID do cardápio em background:', err);
    }
  },

  /**
   * Obtém o Cardápio Semanal atual.
   * - Ignora estritamente subpastas.
   * - Limpa arquivos em cache com mais de 7 dias.
   * - Se o usuário for um responsável e detectar um novo ID de arquivo na pasta configurada,
   *   atualiza o `ultimoArquivoId` no Firestore em background silenciosamente.
   */
  async obterCardapioAtual(options?: {
    pastaDriveUrlOuId?: string;
    forceRefresh?: boolean;
    role?: UserRole;
  }): Promise<ArquivoDriveCardapio> {
    // 1. Garante exclusão de qualquer cache com mais de 7 dias
    await limparCacheCardapioExpirado();

    // 2. Determina a configuração e ID da pasta
    let folderId: string | null = null;
    let configExistente: ConfiguracaoCardapio | null = null;

    if (options?.pastaDriveUrlOuId) {
      folderId = extrairIdPastaDrive(options.pastaDriveUrlOuId);
    } else {
      configExistente = await this.getConfiguracaoCardapio();
      folderId = configExistente?.pastaDriveId || null;
    }

    if (!folderId) {
      throw new Error(
        'O link da pasta do Cardápio Semanal ainda não foi configurado pela coordenação.'
      );
    }

    // 3. Carrega metadados do cache local (se existir e não tiver expirado)
    let cachedMeta: CardapioCacheMetadata | null = null;
    if (!options?.forceRefresh) {
      try {
        const rawMeta = await AsyncStorage.getItem(CARDAPIO_CACHE_STORAGE_KEY);
        if (rawMeta) {
          const parsed: CardapioCacheMetadata = JSON.parse(rawMeta);
          const isMesmaPasta = parsed.folderId === folderId;
          const dentroDaValidadeSemanal =
            Date.now() - (parsed.cachedAt || 0) < CARDAPIO_CACHE_MAX_AGE_MS;

          if (isMesmaPasta && dentroDaValidadeSemanal) {
            if (Platform.OS === 'web') {
              cachedMeta = parsed;
            } else if (parsed.localUri) {
              const cachedFile = new File(parsed.localUri);
              if (cachedFile.exists && cachedFile.size > 0) {
                cachedMeta = parsed;
              }
            }
          }
        }
      } catch {
        cachedMeta = null;
      }
    }

    // 4. Consulta os arquivos reais na pasta do Google Drive (ignorando subpastas)
    let driveFile: DriveApiFileItem | null = null;
    try {
      driveFile = await buscarArquivoMaisRecenteNaPastaDrive(folderId);
    } catch (driveErr) {
      // Se offline mas houver cache válido, entrega o cache local
      if (cachedMeta) {
        let base64Cache: string | undefined;
        if (Platform.OS !== 'web' && cachedMeta.localUri) {
          try {
            const f = new File(cachedMeta.localUri);
            if (f.exists) {
              base64Cache = await f.base64();
            }
          } catch {
            // ignore
          }
        }
        return {
          fileId: cachedMeta.fileId,
          fileName: cachedMeta.fileName,
          mimeType: cachedMeta.mimeType,
          modifiedTime: cachedMeta.modifiedTime,
          modifiedDateFormatted: cachedMeta.modifiedDateFormatted,
          sizeFormatted: cachedMeta.sizeFormatted,
          previewUrl: `https://drive.google.com/file/d/${cachedMeta.fileId}/preview`,
          downloadUrl: `https://drive.google.com/uc?export=download&id=${cachedMeta.fileId}`,
          localUri: cachedMeta.localUri,
          base64: base64Cache,
          fromCache: true,
        };
      }
      throw driveErr;
    }

    if (!driveFile) {
      throw new Error(
        'Nenhum arquivo PDF de cardápio foi encontrado nesta pasta compartilhada.'
      );
    }

    // 5. REGRA ESSENCIAL: Se houver um novo arquivo na mesma pasta,
    // sincroniza silenciosamente em background o `ultimoArquivoId` no Firestore
    const ultimoSalvoId = configExistente?.ultimoArquivoId;
    if (driveFile.id && driveFile.id !== ultimoSalvoId) {
      // Dispara em background sem travar a renderização do cardápio
      this.sincronizarNovoArquivoEmBackground(driveFile, folderId).catch(() => {});
    }

    const previewUrl = `https://drive.google.com/file/d/${driveFile.id}/preview`;
    const directDownloadUrl = `https://drive.google.com/uc?export=download&id=${driveFile.id}`;
    const apiDownloadUrl = `https://www.googleapis.com/drive/v3/files/${driveFile.id}?alt=media&key=${firebaseConfig.apiKey}`;
    const modifiedDateFormatted = formatarDataIsoParaBr(
      driveFile.modifiedTime,
      driveFile.modifiedDateLabel
    );
    let sizeFormatted = formatarTamanhoBytes(driveFile.size);

    // 6. Verifica se o arquivo no cache já é o mesmo
    if (
      cachedMeta &&
      cachedMeta.fileId === driveFile.id &&
      cachedMeta.modifiedTime === (driveFile.modifiedTime || '')
    ) {
      let base64Cache: string | undefined;
      if (Platform.OS !== 'web' && cachedMeta.localUri) {
        try {
          const f = new File(cachedMeta.localUri);
          if (f.exists) {
            base64Cache = await f.base64();
            if (!sizeFormatted && f.size > 0) {
              sizeFormatted = formatarTamanhoBytes(f.size);
            }
          }
        } catch {
          // ignore
        }
      }

      return {
        fileId: cachedMeta.fileId,
        fileName: cachedMeta.fileName,
        mimeType: cachedMeta.mimeType,
        modifiedTime: cachedMeta.modifiedTime,
        modifiedDateFormatted: cachedMeta.modifiedDateFormatted,
        sizeFormatted: cachedMeta.sizeFormatted || sizeFormatted,
        previewUrl,
        downloadUrl: directDownloadUrl,
        localUri: cachedMeta.localUri,
        base64: base64Cache,
        fromCache: true,
      };
    }

    // 7. Baixa o novo PDF para o cache do dispositivo
    let localUri = '';
    let base64Content: string | undefined;

    if (Platform.OS !== 'web') {
      try {
        await limparTodosArquivosCacheCardapio();
        const cacheDir = obterDiretorioCache();
        if (cacheDir) {
          const safeFileName = `cardapio_${driveFile.id.replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`;
          const targetFile = new File(cacheDir, safeFileName);

          let downloadedFile: File | null = null;
          try {
            downloadedFile = await File.downloadFileAsync(
              directDownloadUrl,
              targetFile,
              { idempotent: true }
            );
          } catch {
            downloadedFile = await File.downloadFileAsync(
              apiDownloadUrl,
              targetFile,
              { idempotent: true }
            );
          }

          if (downloadedFile && downloadedFile.exists && downloadedFile.size > 0) {
            localUri = downloadedFile.uri;
            if (!sizeFormatted) {
              sizeFormatted = formatarTamanhoBytes(downloadedFile.size);
            }
            try {
              base64Content = await downloadedFile.base64();
            } catch (b64Err) {
              console.warn('Aviso ao ler base64 do cardápio em cache:', b64Err);
            }
          }
        }
      } catch (downloadErr) {
        console.warn(
          'Aviso: não foi possível baixar o PDF no cache local, usando visualização direta:',
          downloadErr
        );
      }
    }

    const newMeta: CardapioCacheMetadata = {
      folderId,
      fileId: driveFile.id,
      fileName: driveFile.name,
      mimeType: driveFile.mimeType || 'application/pdf',
      modifiedTime: driveFile.modifiedTime || '',
      modifiedDateFormatted,
      sizeFormatted,
      localUri,
      cachedAt: Date.now(),
    };

    await AsyncStorage.setItem(
      CARDAPIO_CACHE_STORAGE_KEY,
      JSON.stringify(newMeta)
    ).catch(() => {});

    return {
      fileId: driveFile.id,
      fileName: driveFile.name,
      mimeType: driveFile.mimeType || 'application/pdf',
      modifiedTime: driveFile.modifiedTime || '',
      modifiedDateFormatted,
      sizeFormatted,
      previewUrl,
      downloadUrl: directDownloadUrl,
      localUri: localUri || undefined,
      base64: base64Content,
      fromCache: false,
    };
  },
};
