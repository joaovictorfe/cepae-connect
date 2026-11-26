/**
 * src/services/importacaoHorariosService.ts
 * Serviço orquestrador para leitura de arquivos PDF de Horários de Aulas do CEPAE/UFG
 * utilizando extração vetorial on-device e persistência estruturada no Firestore.
 *
 * Responsabilidades:
 * 1. Ler o arquivo PDF selecionado no dispositivo e convertê-lo para Base64.
 * 2. Extrair as grades das turmas via parser vetorial de streams PDF diretamente no dispositivo.
 * 3. Normalizar os nomes das turmas do PDF (ex: "1º ano A") para casar com as turmas do banco (ex: "1° ANO - A").
 * 4. Salvar os documentos na coleção `horariosEscolares` (respeitando RN04 e RN12).
 * 5. Atualizar os metadados de horário (`horarioId`, `horarioPdf`, `horarioData`) em cada `Turma`.
 */

import { File } from 'expo-file-system';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../config/firebase';
import { UserRole } from '../types/auth';
import { AulaHorario, DiaSemana, GradeDia } from '../types/horarioEscolar';
import { Turma } from '../types/turma';
import { horariosService } from './horariosService';
import { extrairHorariosVetorialDePdfBase64 } from './pdfHorariosParser';
import { turmasService } from './turmasService';

export interface ImportacaoHorariosProgress {
  etapa: 1 | 2 | 3 | 4; // 1: Leitura PDF, 2: Extração Vetorial, 3: Gravação Firestore, 4: Concluído
  tituloEtapa: string;
  mensagem: string;
  turmasNoPdf: number;
  turmasProcessadas: number;
  turmasVinculadas: number;
  percentual: number; // 0 a 100
}

export interface ImportacaoHorariosResultado {
  sucesso: boolean;
  dataAtualizacaoPdf: string;
  turmasNoPdf: number;
  turmasVinculadas: number;
  turmasNaoEncontradas: string[];
  turmasAtualizadasNomes: string[];
}

interface PdfTurmaExtraida {
  turmaNome: string;
  anoLetivo?: number;
  grade: {
    diaSemana: DiaSemana;
    aulas: {
      horarioInicio: string;
      horarioFim: string;
      disciplina: string;
      professor: string;
    }[];
  }[];
}

interface PdfHorariosResponse {
  dataAtualizacao?: string;
  anoLetivo?: number;
  turmas: PdfTurmaExtraida[];
}

const DIAS_SEMANA_VALIDOS: DiaSemana[] = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
];

/**
 * Normaliza identificadores de turma para comparação tolerante a formatação.
 * Exemplos que produzem a mesma chave `"1ANOA"`:
 * - `"1° ANO - A"` (formato do arquivo JSON de discentes)
 * - `"1º ano A"` (formato do PDF de horários)
 * - `"Sala / Turma: 1º Ano A"`
 */
export function normalizarIdentificadorTurma(nomeBruto: string): string {
  return nomeBruto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove acentos
    .toUpperCase()
    .replace(/SALA\s*\/?\s*TURMA\s*:?/g, '') // Remove prefixo "Sala / Turma:" se houver
    .replace(/SERIE/g, 'ANO')
    .replace(/[º°ª\-–—_.:/\\]/g, ' ') // Substitui símbolos ordinais e hífens por espaço
    .replace(/\s+/g, '') // Remove todos os espaços para gerar token canônico (ex: "1ANOA")
    .trim();
}

/**
 * Converte um arquivo local (URI retornada pelo DocumentPicker) para string Base64.
 */
async function lerPdfComoBase64(fileUri: string): Promise<string> {
  try {
    const file = new File(fileUri);
    const base64 = await file.base64();
    if (base64 && base64.length > 0) {
      return base64;
    }
  } catch (err) {
    console.warn('Fallback na leitura Base64 via File(uri), tentando via fetch/FileReader:', err);
  }

  // Fallback compatível com Web / URIs especiais
  const response = await fetch(fileUri);
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (!result) {
        reject(new Error('Não foi possível converter o arquivo PDF para Base64.'));
        return;
      }
      const base64Clean = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64Clean);
    };
    reader.onerror = () => reject(new Error('Erro ao ler os bytes do arquivo PDF.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Calcula o horário de término padrão de 45 min caso não venha preenchido.
 */
function garantirHorarioFim(inicio: string, fim?: string): string {
  if (fim && /^\d{2}:\d{2}$/.test(fim.trim())) {
    return fim.trim();
  }
  const mapaPadrao: Record<string, string> = {
    '07:30': '08:15',
    '08:15': '09:00',
    '09:00': '09:45',
    '10:15': '11:00',
    '11:00': '11:45',
  };
  const limpo = inicio.trim();
  if (mapaPadrao[limpo]) {
    return mapaPadrao[limpo];
  }

  const partes = limpo.split(':');
  if (partes.length === 2) {
    const h = parseInt(partes[0], 10);
    const m = parseInt(partes[1], 10);
    if (!isNaN(h) && !isNaN(m)) {
      const totalMin = h * 60 + m + 45;
      const fimH = String(Math.floor(totalMin / 60) % 24).padStart(2, '0');
      const fimM = String(totalMin % 60).padStart(2, '0');
      return `${fimH}:${fimM}`;
    }
  }
  return '';
}

export const importacaoHorariosService = {
  /**
   * Executa a leitura do PDF de horários, extrai as grades via parser vetorial on-device
   * e salva os documentos na coleção `horariosEscolares` vinculados às turmas cadastradas.
   *
   * @param fileUri URI local do PDF selecionado
   * @param fileName Nome do arquivo PDF selecionado
   * @param onProgress Callback para atualização da interface de progresso
   * @param role Perfil do usuário logado (deve ser 'coordenacao' conforme RN04)
   * @param turmaAlvoId Opcional: se informado, atualiza especificamente a turma indicada
   */
  async importarHorariosDePdf(
    fileUri: string,
    fileName: string,
    onProgress?: (progress: ImportacaoHorariosProgress) => void,
    role: UserRole = 'coordenacao',
    turmaAlvoId?: string
  ): Promise<ImportacaoHorariosResultado> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para importar horários escolares.');
    }

    // Validação de sessão autenticada no Firebase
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
          'RN04: Apenas contas de coordenação (is_admin = true no Firebase) podem importar horários.'
        );
      }
    }

    // ============================================================
    // ETAPA 1: LEITURA DO ARQUIVO PDF E VERIFICAÇÃO DE TURMAS
    // ============================================================
    onProgress?.({
      etapa: 1,
      tituloEtapa: 'Lendo arquivo PDF...',
      mensagem: `Carregando "${fileName}" e consultando turmas cadastradas...`,
      turmasNoPdf: 0,
      turmasProcessadas: 0,
      turmasVinculadas: 0,
      percentual: 10,
    });

    const todasTurmasBanco = await turmasService.getTurmas();
    if (todasTurmasBanco.length === 0) {
      throw new Error(
        'Nenhuma turma está cadastrada no sistema. Cadastre primeiro as turmas via arquivo JSON antes de importar os horários.'
      );
    }

    const base64Pdf = await lerPdfComoBase64(fileUri);

    // ============================================================
    // ETAPA 2: EXTRAÇÃO ESTRUTURADA (VETORIAL ON-DEVICE)
    // ============================================================
    onProgress?.({
      etapa: 2,
      tituloEtapa: 'Extraindo quadros de horários...',
      mensagem: 'Analisando tabelas de aulas, disciplinas e docentes do PDF...',
      turmasNoPdf: 0,
      turmasProcessadas: 0,
      turmasVinculadas: 0,
      percentual: 35,
    });

    let dadosExtraidos: PdfHorariosResponse | null = null;

    try {
      const resultadoVetorial = extrairHorariosVetorialDePdfBase64(base64Pdf);
      if (resultadoVetorial && resultadoVetorial.turmas.length > 0) {
        dadosExtraidos = resultadoVetorial;
      }
    } catch (vecErr) {
      console.warn('[ImportacaoHorarios] Erro na extração vetorial do PDF:', vecErr);
    }

    if (!dadosExtraidos?.turmas || dadosExtraidos.turmas.length === 0) {
      throw new Error(
        'Não foi possível extrair as grades de horários escolares deste arquivo PDF. O procedimento não pode ser concluído porque o arquivo não possui camadas de texto vetoriais identificáveis ou não corresponde ao documento oficial de Horários de Aulas do CEPAE/UFG.'
      );
    }

    const totalTurmasPdf = dadosExtraidos.turmas.length;
    const dataAtualizacaoTexto = dadosExtraidos.dataAtualizacao?.trim() || new Date().toLocaleDateString('pt-BR');

    // ============================================================
    // ETAPA 3: VINCULAÇÃO ÀS TURMAS E GRAVAÇÃO NO FIRESTORE
    // ============================================================
    onProgress?.({
      etapa: 3,
      tituloEtapa: 'Vinculando horários às turmas...',
      mensagem: `${totalTurmasPdf} grade(s) extraída(s). Gravando no Firestore...`,
      turmasNoPdf: totalTurmasPdf,
      turmasProcessadas: 0,
      turmasVinculadas: 0,
      percentual: 65,
    });

    // Indexa as turmas do banco pela chave normalizada (ex: "1ANOA" -> Turma[])
    const mapaTurmasPorChave = new Map<string, Turma[]>();
    for (const t of todasTurmasBanco) {
      if (turmaAlvoId && t.id !== turmaAlvoId) {
        continue;
      }
      const chave = normalizarIdentificadorTurma(t.nome);
      const lista = mapaTurmasPorChave.get(chave) || [];
      lista.push(t);
      mapaTurmasPorChave.set(chave, lista);
    }

    let turmasProcessadasCount = 0;
    let turmasVinculadasCount = 0;
    const turmasNaoEncontradas: string[] = [];
    const turmasAtualizadasNomes: string[] = [];

    for (const turmaPdf of dadosExtraidos.turmas) {
      const chavePdf = normalizarIdentificadorTurma(turmaPdf.turmaNome);
      let turmasCorrespondentes = mapaTurmasPorChave.get(chavePdf) || [];

      // Se houver filtro de turma única e o PDF tiver apenas 1 turma ou correspondente direto
      if (turmasCorrespondentes.length === 0 && turmaAlvoId && totalTurmasPdf === 1) {
        const alvo = todasTurmasBanco.find((t) => t.id === turmaAlvoId);
        if (alvo) {
          turmasCorrespondentes = [alvo];
        }
      }

      if (turmasCorrespondentes.length === 0) {
        turmasNaoEncontradas.push(turmaPdf.turmaNome);
      } else {
        // Se houver mais de uma turma de mesmo nome em anos letivos diferentes, prioriza a mais recente
        const turmasOrdenadas = [...turmasCorrespondentes].sort(
          (a, b) => (b.anoLetivo || 0) - (a.anoLetivo || 0)
        );
        const turmaDestino = turmasOrdenadas[0];

        // Higieniza e ordena a grade horária
        const gradeLimpa: GradeDia[] = DIAS_SEMANA_VALIDOS.map((dia) => {
          const diaExtraido = turmaPdf.grade?.find((g) => g.diaSemana === dia);
          const aulasLimpa: AulaHorario[] = (diaExtraido?.aulas || []).map((a) => ({
            horarioInicio: a.horarioInicio.trim(),
            horarioFim: garantirHorarioFim(a.horarioInicio, a.horarioFim),
            disciplina: a.disciplina.trim(),
            professor: a.professor.trim(),
            ...(turmaDestino.sala ? { sala: turmaDestino.sala } : {}),
          }));

          return {
            diaSemana: dia,
            aulas: aulasLimpa,
          };
        });

        // 1. Salva na coleção `horariosEscolares` (respeitando RN12)
        const horarioSalvo = await horariosService.salvarHorario(
          {
            turmaId: turmaDestino.id,
            turmaNome: turmaDestino.nome,
            anoLetivo: turmaDestino.anoLetivo || dadosExtraidos.anoLetivo || new Date().getFullYear(),
            grade: gradeLimpa,
            atualizadoEm: dataAtualizacaoTexto,
          },
          'coordenacao'
        );

        // 2. Atualiza metadados na coleção `turmas`
        await turmasService.atualizarTurma(
          turmaDestino.id,
          {
            horarioId: horarioSalvo.id,
            horarioPdf: fileName,
            horarioData: `Atualizado em ${dataAtualizacaoTexto}`,
          },
          'coordenacao'
        );

        turmasVinculadasCount++;
        turmasAtualizadasNomes.push(turmaDestino.nome);
      }

      turmasProcessadasCount++;

      onProgress?.({
        etapa: 3,
        tituloEtapa: 'Vinculando horários às turmas...',
        mensagem: `Processando ${turmasProcessadasCount} de ${totalTurmasPdf} turma(s) do PDF (${turmasVinculadasCount} vinculada(s))...`,
        turmasNoPdf: totalTurmasPdf,
        turmasProcessadas: turmasProcessadasCount,
        turmasVinculadas: turmasVinculadasCount,
        percentual: Math.round(65 + (turmasProcessadasCount / totalTurmasPdf) * 30),
      });
    }

    if (turmasVinculadasCount === 0) {
      throw new Error(
        `Foram extraídas ${totalTurmasPdf} turma(s) do PDF (${dadosExtraidos.turmas
          .map((t) => t.turmaNome)
          .join(', ')}), mas nenhuma delas corresponde às turmas cadastradas no aplicativo.`
      );
    }

    // ============================================================
    // ETAPA 4: CONCLUÍDO
    // ============================================================
    onProgress?.({
      etapa: 4,
      tituloEtapa: 'Concluído!',
      mensagem: 'Grades de horários importadas com sucesso!',
      turmasNoPdf: totalTurmasPdf,
      turmasProcessadas: totalTurmasPdf,
      turmasVinculadas: turmasVinculadasCount,
      percentual: 100,
    });

    return {
      sucesso: true,
      dataAtualizacaoPdf: dataAtualizacaoTexto,
      turmasNoPdf: totalTurmasPdf,
      turmasVinculadas: turmasVinculadasCount,
      turmasNaoEncontradas,
      turmasAtualizadasNomes,
    };
  },
};
