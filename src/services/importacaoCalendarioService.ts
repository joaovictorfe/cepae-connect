/**
 * src/services/importacaoCalendarioService.ts
 * Serviço orquestrador para download/leitura do PDF do Calendário Acadêmico do CEPAE/UFG,
 * extração estruturada da 3ª coluna ("Ensino Fundamental - Anos Iniciais") via parser vetorial on-device
 * e criação dos documentos mensais no Cloud Firestore (`eventosCalendario/calendario-{ano}-{mes}`).
 */

import { File, Paths } from 'expo-file-system';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../config/firebase';
import { UserRole } from '../types/auth';
import { EventoCalendario, TipoEvento } from '../types/eventoCalendario';
import { calendarioService, NOMES_MESES } from './calendarioService';
import {
  extrairCalendarioVetorialDePdfBase64,
  PdfMesExtraidoVetorial,
} from './pdfCalendarioParser';

export const URL_CALENDARIO_CEPAE_EXEMPLO =
  'https://files.cercomp.ufg.br/weby/up/80/o/Calendario_CEPAE_%28versao_de_agosto_2026%29.pdf?1786126467';

export interface ImportacaoCalendarioProgress {
  etapa: 1 | 2 | 3 | 4; // 1: Download/Leitura PDF, 2: Extração Vetorial (3ª Coluna), 3: Gravação Mensal Firestore, 4: Concluído
  tituloEtapa: string;
  mensagem: string;
  mesesProcessados: number;
  totalMeses: number;
  eventosExtraidos: number;
  percentual: number; // 0 a 100
}

export interface ImportacaoCalendarioResultado {
  sucesso: boolean;
  anoLetivo: number;
  versaoDocumento: string;
  mesesSalvos: number;
  totalEventos: number;
  totalDiasLetivosAno: number;
  mesesComEventosNomes: string[];
}

const TIPOS_EVENTO_VALIDOS: TipoEvento[] = [
  'letivo',
  'feriado',
  'recesso',
  'reuniao',
  'evento',
  'avaliacao',
  'planejamento',
];

/**
 * Converte um Blob/Response em string Base64 limpa.
 */
async function blobParaBase64(blob: Blob): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (!result) {
        reject(new Error('Não foi possível converter os dados do PDF para Base64.'));
        return;
      }
      const base64Clean = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64Clean.replace(/\s/g, ''));
    };
    reader.onerror = () => reject(new Error('Erro ao ler os bytes do arquivo PDF.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Obtém o Base64 do PDF priorizando a API nativa `File` do `expo-file-system`
 * (idêntica à usada no `importacaoHorariosService.ts`), evitando corrupção ou queda
 * de sessão HTTP no iOS.
 */
async function obterPdfComoBase64(opcoes: {
  fileUri?: string;
  pdfUrl?: string;
}): Promise<string> {
  const { fileUri, pdfUrl } = opcoes;

  // 1. Arquivo local selecionado no dispositivo via DocumentPicker
  if (fileUri) {
    try {
      const file = new File(fileUri);
      const base64 = await file.base64();
      if (base64 && base64.length > 0) {
        return base64.replace(/\s/g, '');
      }
    } catch (err) {
      console.warn('Fallback na leitura local via File(uri), tentando via fetch:', err);
    }

    const response = await fetch(fileUri);
    if (!response.ok) {
      throw new Error(`Falha ao ler arquivo local (status ${response.status}).`);
    }
    const blob = await response.blob();
    return await blobParaBase64(blob);
  }

  // 2. Download via URL remota: Prioriza download nativo para arquivo em cache + leitura via File.base64()
  if (pdfUrl) {
    const urlLimpa = pdfUrl.trim();

    try {
      const destino = new File(Paths.cache, `calendario_cepae_${Date.now()}.pdf`);
      const arquivoBaixado = await File.downloadFileAsync(urlLimpa, destino);
      const b64 = (await arquivoBaixado.base64()).replace(/\s/g, '');
      try {
        arquivoBaixado.delete();
      } catch {
        // Ignora falha ao remover arquivo temporário do cache
      }
      if (b64 && b64.startsWith('JVBERi')) {
        return b64;
      }
    } catch (nativeErr) {
      console.warn('Fallback do File.downloadFileAsync para fetch:', nativeErr);
    }

    // Fallback via fetch caso esteja rodando na Web
    try {
      const response = await fetch(urlLimpa);
      if (!response.ok) {
        throw new Error(`Servidor retornou status ${response.status} ao baixar o PDF.`);
      }
      const blob = await response.blob();
      const b64 = await blobParaBase64(blob);
      if (b64 && b64.length > 100) {
        return b64;
      }
    } catch (fetchErr) {
      console.error('Erro ao baixar PDF por URL:', fetchErr);
      throw new Error(
        'Não foi possível baixar o PDF a partir do link informado. Verifique sua conexão ou selecione o arquivo PDF salvo no aparelho.'
      );
    }
  }

  throw new Error('Nenhum arquivo ou link de PDF foi informado para importação.');
}

function normalizarDataIso(
  dataBruta: string | undefined,
  anoLetivo: number,
  mesNumero: number,
  diaTexto?: string
): string {
  const limpa = (dataBruta || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpa)) {
    return limpa;
  }

  const matchDia = (diaTexto || limpa).match(/(\d{1,2})/);
  const dia = matchDia ? Math.min(31, Math.max(1, parseInt(matchDia[1], 10))) : 1;
  const mesPad = String(Math.min(12, Math.max(1, mesNumero))).padStart(2, '0');
  const diaPad = String(dia).padStart(2, '0');
  return `${anoLetivo}-${mesPad}-${diaPad}`;
}

export const importacaoCalendarioService = {
  /**
   * Baixa ou lê o PDF do Calendário Acadêmico do CEPAE/UFG, extrai via parser vetorial
   * exclusivamente os eventos da 3ª coluna ("Ensino Fundamental - Anos Iniciais")
   * e cria os 12 documentos mensais no Firestore.
   */
  async importarCalendarioDePdf(opcoes: {
    fileUri?: string;
    fileName?: string;
    pdfUrl?: string;
    onProgress?: (progress: ImportacaoCalendarioProgress) => void;
    role?: UserRole;
  }): Promise<ImportacaoCalendarioResultado> {
    const {
      fileUri,
      fileName = 'Calendario_CEPAE.pdf',
      pdfUrl,
      onProgress,
      role = 'coordenacao',
    } = opcoes;

    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para importar o calendário escolar.');
    }

    if (isFirebaseConfigured()) {
      if (!auth.currentUser) {
        throw new Error(
          'Sessão não autenticada no Firebase Authentication. Por favor, saia e entre novamente com seu e-mail institucional.'
        );
      }

      const userDocRef = doc(db, 'usuarios', auth.currentUser.uid);
      const userDocSnap = await getDoc(userDocRef);
      if (!userDocSnap.exists() || userDocSnap.data()?.is_admin !== true) {
        throw new Error(
          'RN04: Apenas contas de coordenação (is_admin = true no Firebase) podem importar o calendário.'
        );
      }
    }

    // ============================================================
    // ETAPA 1: DOWNLOAD OU LEITURA DO ARQUIVO PDF
    // ============================================================
    onProgress?.({
      etapa: 1,
      tituloEtapa: pdfUrl ? 'Baixando PDF do calendário...' : 'Lendo arquivo PDF...',
      mensagem: pdfUrl
        ? 'Baixando o arquivo PDF oficial do servidor da UFG...'
        : `Carregando "${fileName}" para análise...`,
      mesesProcessados: 0,
      totalMeses: 12,
      eventosExtraidos: 0,
      percentual: 12,
    });

    const base64Pdf = await obterPdfComoBase64({ fileUri, pdfUrl });

    // ============================================================
    // ETAPA 2: EXTRAÇÃO DA 3ª COLUNA (VETORIAL ON-DEVICE)
    // ============================================================
    onProgress?.({
      etapa: 2,
      tituloEtapa: 'Analisando colunas do calendário...',
      mensagem:
        'Extraindo eventos e dias letivos da 3ª coluna (Ensino Fundamental - Anos Iniciais)...',
      mesesProcessados: 0,
      totalMeses: 12,
      eventosExtraidos: 0,
      percentual: 35,
    });

    let extracaoVetorial;
    try {
      extracaoVetorial = extrairCalendarioVetorialDePdfBase64(base64Pdf);
    } catch (vecErr) {
      console.warn('[ImportacaoCalendario] Erro na extração vetorial do PDF:', vecErr);
    }

    if (!extracaoVetorial || !extracaoVetorial.meses || extracaoVetorial.meses.length === 0) {
      throw new Error(
        'Não foi possível extrair o calendário escolar deste arquivo PDF. O procedimento não pode ser concluído porque o arquivo não possui camadas de texto vetoriais identificáveis ou não corresponde ao Calendário Acadêmico oficial do CEPAE/UFG.'
      );
    }

    const todosMesesExtraidos: PdfMesExtraidoVetorial[] = extracaoVetorial.meses;
    const anoLetivo = extracaoVetorial.anoLetivo || 2026;
    const versaoDocumento =
      extracaoVetorial.versaoDocumento || `Calendário Letivo ${anoLetivo}`;

    const totalEvVetorial = todosMesesExtraidos.reduce(
      (acc, m) => acc + (m.eventos?.length || 0),
      0
    );

    onProgress?.({
      etapa: 2,
      tituloEtapa: 'Tabelas mensais identificadas!',
      mensagem: `Foram extraídos ${totalEvVetorial} eventos da coluna de Ensino Fundamental - Anos Iniciais.`,
      mesesProcessados: 12,
      totalMeses: 12,
      eventosExtraidos: totalEvVetorial,
      percentual: 60,
    });

    // ============================================================
    // ETAPA 3: CRIAÇÃO DOS DOCUMENTOS MENSAIS NO FIRESTORE
    // ============================================================
    onProgress?.({
      etapa: 3,
      tituloEtapa: 'Criando documentos mensais...',
      mensagem: 'Salvando o calendário de cada mês no banco de dados...',
      mesesProcessados: 0,
      totalMeses: 12,
      eventosExtraidos: 0,
      percentual: 70,
    });

    const mapaExtraidos = new Map<number, PdfMesExtraidoVetorial>();
    for (const m of todosMesesExtraidos) {
      if (m.mesNumero >= 1 && m.mesNumero <= 12) {
        mapaExtraidos.set(m.mesNumero, m);
      }
    }

    let totalEventosSalvos = 0;
    let totalDiasLetivosAno = 0;
    const mesesComEventosNomes: string[] = [];

    for (let mesNum = 1; mesNum <= 12; mesNum++) {
      const mesExtraido = mapaExtraidos.get(mesNum);
      const mesNome = NOMES_MESES[mesNum];
      const diasLetivos =
        typeof mesExtraido?.diasLetivos === 'number' && mesExtraido.diasLetivos >= 0
          ? mesExtraido.diasLetivos
          : 0;

      const eventosBrutos = mesExtraido?.eventos || [];
      const eventosFormatados: EventoCalendario[] = eventosBrutos
        .filter((ev) => Boolean(ev && ev.titulo && ev.titulo.trim()))
        .map((ev, idx) => {
          const dataInicioIso = normalizarDataIso(
            ev.dataInicio,
            anoLetivo,
            mesNum,
            ev.diaTexto
          );
          const dataFimIso = ev.dataFim
            ? normalizarDataIso(ev.dataFim, anoLetivo, mesNum, ev.diaTexto)
            : dataInicioIso;
          const tipoValido: TipoEvento = TIPOS_EVENTO_VALIDOS.includes(ev.tipo)
            ? ev.tipo
            : 'evento';

          return {
            id: `evt-${anoLetivo}-${String(mesNum).padStart(2, '0')}-${String(idx + 1).padStart(2, '0')}`,
            titulo: ev.titulo.trim(),
            diaTexto: (ev.diaTexto || '').trim() || dataInicioIso.slice(8, 10),
            dataInicio: dataInicioIso,
            dataFim: dataFimIso !== dataInicioIso ? dataFimIso : undefined,
            tipo: tipoValido,
            publicoAlvo: 'Geral',
            segmento: 'Ensino Fundamental - Anos Iniciais',
            mesNumero: mesNum,
            anoLetivo,
          };
        });

      await calendarioService.salvarCalendarioMes(
        {
          anoLetivo,
          mesNumero: mesNum,
          mesNome,
          diasLetivos,
          segmento: 'Ensino Fundamental - Anos Iniciais',
          eventos: eventosFormatados,
          arquivoOrigem: pdfUrl || fileName,
          dataAtualizacaoPdf: versaoDocumento,
        },
        'coordenacao'
      );

      totalEventosSalvos += eventosFormatados.length;
      totalDiasLetivosAno += diasLetivos;
      if (eventosFormatados.length > 0) {
        mesesComEventosNomes.push(mesNome);
      }

      onProgress?.({
        etapa: 3,
        tituloEtapa: 'Criando documentos mensais...',
        mensagem: `Mês de ${mesNome} salvo (${eventosFormatados.length} eventos)...`,
        mesesProcessados: mesNum,
        totalMeses: 12,
        eventosExtraidos: totalEventosSalvos,
        percentual: Math.round(70 + (mesNum / 12) * 28),
      });
    }

    // ============================================================
    // ETAPA 4: CONCLUÍDO
    // ============================================================
    onProgress?.({
      etapa: 4,
      tituloEtapa: 'Calendário Importado!',
      mensagem: `${totalEventosSalvos} eventos extraídos da coluna de Ensino Fundamental - Anos Iniciais.`,
      mesesProcessados: 12,
      totalMeses: 12,
      eventosExtraidos: totalEventosSalvos,
      percentual: 100,
    });

    return {
      sucesso: true,
      anoLetivo,
      versaoDocumento,
      mesesSalvos: 12,
      totalEventos: totalEventosSalvos,
      totalDiasLetivosAno,
      mesesComEventosNomes,
    };
  },
};
