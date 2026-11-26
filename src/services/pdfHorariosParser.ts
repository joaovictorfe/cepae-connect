/**
 * src/services/pdfHorariosParser.ts
 * Extrator vetorial puro em TypeScript (sem dependências nativas) para o PDF de
 * Horários de Aulas do CEPAE/UFG.
 *
 * Responsabilidades:
 * 1. Decodificar o PDF a partir de Base64 e descompactar streams `/FlateDecode` (RFC 1950/1951).
 * 2. Ler as tabelas `ToUnicode` CMap (`/Font0`, `/Font1`, `/Font2`, `/F1`, etc.) do PDF.
 * 3. Decodificar strings literais `( ... )` (com sequências de escape PDF e CIDs de 2 bytes) e hexadecimais `< ... >`.
 * 4. Identificar os cabeçalhos `"HORÁRIO ANOS INICIAIS DD/MM/AAAA"` e cada tabela `"Sala / Turma: ..."`.
 * 5. Mapear cada faixa horária (`07:30`, `08:15`, `09:00`, `10:15`, `11:00`) e as 5 colunas (`Seg` a `Sex`),
 *    extraindo `disciplina` (1ª linha da célula) e `professor` (2ª linha da célula) instantaneamente no dispositivo.
 */

import { DiaSemana } from '../types/horarioEscolar';
import { base64ParaUint8Array, inflateFlateStream } from './pdfCalendarioParser';

export interface PdfAulaExtraidaVetorial {
  horarioInicio: string;
  horarioFim: string;
  disciplina: string;
  professor: string;
}

export interface PdfGradeDiaExtraidaVetorial {
  diaSemana: DiaSemana;
  aulas: PdfAulaExtraidaVetorial[];
}

export interface PdfTurmaExtraidaVetorial {
  turmaNome: string;
  anoLetivo?: number;
  grade: PdfGradeDiaExtraidaVetorial[];
}

export interface PdfHorariosVetorialResponse {
  dataAtualizacao?: string;
  anoLetivo?: number;
  turmas: PdfTurmaExtraidaVetorial[];
}

const DIAS_SEMANA_ORDEM: DiaSemana[] = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
];

const MAPA_HORARIO_FIM_PADRAO: Record<string, string> = {
  '07:30': '08:15',
  '08:15': '09:00',
  '09:00': '09:45',
  '10:15': '11:00',
  '11:00': '11:45',
};

function calcularHorarioFim45Min(inicio: string): string {
  const limpo = inicio.trim();
  if (MAPA_HORARIO_FIM_PADRAO[limpo]) {
    return MAPA_HORARIO_FIM_PADRAO[limpo];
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

function bytesParaLatin1(bytes: Uint8Array): string {
  const CHUNK = 8192;
  let result = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    result += String.fromCharCode(...slice);
  }
  return result;
}

function latin1ParaBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function extrairStreamTextoObjeto(objContent: string): string {
  const sm = objContent.match(/stream\r?\n([\s\S]*?)\r?\nendstream/);
  if (!sm) return '';
  const rawBody = sm[1];
  if (objContent.includes('/FlateDecode')) {
    try {
      const inflated = inflateFlateStream(latin1ParaBytes(rawBody));
      return bytesParaLatin1(inflated);
    } catch {
      return '';
    }
  }
  return rawBody;
}

function parseToUnicodeCMap(cmapStr: string): Map<number, string> {
  const map = new Map<number, string>();

  // 1. Blocos beginbfchar ... endbfchar
  const bfcharRe = /beginbfchar([\s\S]*?)endbfchar/g;
  let bm: RegExpExecArray | null;
  while ((bm = bfcharRe.exec(cmapStr)) !== null) {
    const pairRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let pm: RegExpExecArray | null;
    while ((pm = pairRe.exec(bm[1])) !== null) {
      const code = parseInt(pm[1], 16);
      const targetHex = pm[2];
      let chars = '';
      for (let i = 0; i < targetHex.length; i += 4) {
        const cp = parseInt(targetHex.slice(i, i + 4), 16);
        if (!isNaN(cp)) chars += String.fromCodePoint(cp);
      }
      map.set(code, chars);
    }
  }

  // 2. Blocos beginbfrange ... endbfrange
  const bfrangeRe = /beginbfrange([\s\S]*?)endbfrange/g;
  let rm: RegExpExecArray | null;
  while ((rm = bfrangeRe.exec(cmapStr)) !== null) {
    const rangeRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let pm: RegExpExecArray | null;
    while ((pm = rangeRe.exec(rm[1])) !== null) {
      const startCode = parseInt(pm[1], 16);
      const endCode = parseInt(pm[2], 16);
      let targetCode = parseInt(pm[3], 16);
      for (let c = startCode; c <= endCode; c++) {
        map.set(c, String.fromCodePoint(targetCode++));
      }
    }
  }

  return map;
}

/**
 * Converte o conteúdo de uma string literal PDF `(...)` (tratando escapes `\n`, `\r`, `\(`, `\)`, `\\` e octais `\ddd`)
 * em um array de bytes brutos.
 */
function unescapePdfLiteralString(inner: string): number[] {
  const bytes: number[] = [];
  let i = 0;
  while (i < inner.length) {
    const ch = inner[i];
    if (ch === '\\') {
      i++;
      if (i >= inner.length) break;
      const esc = inner[i];
      if (esc === 'n') {
        bytes.push(10);
        i++;
      } else if (esc === 'r') {
        bytes.push(13);
        i++;
      } else if (esc === 't') {
        bytes.push(9);
        i++;
      } else if (esc === 'b') {
        bytes.push(8);
        i++;
      } else if (esc === 'f') {
        bytes.push(12);
        i++;
      } else if (esc === '(') {
        bytes.push(40);
        i++;
      } else if (esc === ')') {
        bytes.push(41);
        i++;
      } else if (esc === '\\') {
        bytes.push(92);
        i++;
      } else if (esc === '\r') {
        i++;
        if (inner[i] === '\n') i++;
      } else if (esc === '\n') {
        i++;
      } else if (esc >= '0' && esc <= '7') {
        let oct = esc;
        i++;
        if (i < inner.length && inner[i] >= '0' && inner[i] <= '7') {
          oct += inner[i++];
          if (i < inner.length && inner[i] >= '0' && inner[i] <= '7') {
            oct += inner[i++];
          }
        }
        bytes.push(parseInt(oct, 8) & 0xff);
      } else {
        bytes.push(esc.charCodeAt(0) & 0xff);
        i++;
      }
    } else {
      bytes.push(ch.charCodeAt(0) & 0xff);
      i++;
    }
  }
  return bytes;
}

function decodeCidBytes(bytes: number[], cmap: Map<number, string>): string {
  let out = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const cid = (bytes[i] << 8) | bytes[i + 1];
    out += cmap.get(cid) ?? '';
  }
  return out;
}

/**
 * Decodifica todos os operandos de texto (`(...)` ou `<...>`) dentro de um bloco `BT ... ET`.
 */
function extrairTextoDeBlocoBt(block: string, cmap: Map<number, string>): string {
  let result = '';
  let i = 0;
  while (i < block.length) {
    if (block[i] === '(') {
      let depth = 1;
      i++;
      let inner = '';
      while (i < block.length && depth > 0) {
        if (block[i] === '\\') {
          inner += block[i] + (block[i + 1] || '');
          i += 2;
          continue;
        }
        if (block[i] === '(') {
          depth++;
        } else if (block[i] === ')') {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
        }
        inner += block[i++];
      }
      const rawBytes = unescapePdfLiteralString(inner);
      result += decodeCidBytes(rawBytes, cmap);
    } else if (block[i] === '<' && block[i + 1] !== '<') {
      i++;
      let hex = '';
      while (i < block.length && block[i] !== '>') {
        const c = block[i++];
        if (/[0-9A-Fa-f]/.test(c)) hex += c;
      }
      if (block[i] === '>') i++;
      for (let k = 0; k + 3 < hex.length; k += 4) {
        const cid = parseInt(hex.slice(k, k + 4), 16);
        if (!isNaN(cid)) {
          result += cmap.get(cid) ?? '';
        }
      }
    } else {
      i++;
    }
  }
  return result;
}

interface BlocoTextoPosicionado {
  x: number;
  y: number;
  text: string;
}

/**
 * Extrai de forma determinística todas as turmas e suas grades horárias diretamente
 * dos streams vetoriais do PDF de Horários de Aulas do CEPAE.
 * Retorna `null` caso o PDF seja digitalizado como imagem (sem texto vetorial).
 */
export function extrairHorariosVetorialDePdfBase64(
  base64Pdf: string
): PdfHorariosVetorialResponse | null {
  const bytes = base64ParaUint8Array(base64Pdf);
  if (bytes.length < 100) return null;

  const pdfStr = bytesParaLatin1(bytes);

  // 1. Indexa objetos "N 0 obj ... endobj"
  const objMap = new Map<number, string>();
  const objRe = /(\d+)\s+0\s+obj([\s\S]*?)endobj/g;
  let m: RegExpExecArray | null;
  while ((m = objRe.exec(pdfStr)) !== null) {
    objMap.set(Number(m[1]), m[2]);
  }

  if (objMap.size === 0) return null;

  // 2. Mapeia fontes que possuem /ToUnicode
  const cmapPorFontObjId = new Map<number, Map<number, string>>();
  for (const [objId, body] of objMap.entries()) {
    const toUniMatch = body.match(/\/ToUnicode\s+(\d+)\s+0\s+R/);
    if (toUniMatch) {
      const cmapObjId = Number(toUniMatch[1]);
      const cmapObjBody = objMap.get(cmapObjId);
      if (cmapObjBody) {
        const cmapText = extrairStreamTextoObjeto(cmapObjBody);
        if (cmapText) {
          cmapPorFontObjId.set(objId, parseToUnicodeCMap(cmapText));
        }
      }
    }
  }

  // 3. Coleta páginas (/Type /Page)
  const paginas: { contentObjIds: number[]; fontMap: Map<string, Map<number, string>> }[] = [];
  for (const [, body] of objMap.entries()) {
    if (!/\/Type\s*\/Page\b/.test(body)) continue;

    const contentIds: number[] = [];
    const arrMatch = body.match(/\/Contents\s*\[\s*([^\]]+)\]/);
    if (arrMatch) {
      const idRe = /(\d+)\s+0\s+R/g;
      let im: RegExpExecArray | null;
      while ((im = idRe.exec(arrMatch[1])) !== null) {
        contentIds.push(Number(im[1]));
      }
    } else {
      const singleMatch = body.match(/\/Contents\s+(\d+)\s+0\s+R/);
      if (singleMatch) contentIds.push(Number(singleMatch[1]));
    }

    if (contentIds.length === 0) continue;

    let resBody = body;
    const resRef = body.match(/\/Resources\s+(\d+)\s+0\s+R/);
    if (resRef) {
      resBody = objMap.get(Number(resRef[1])) || body;
    }

    const fontMap = new Map<string, Map<number, string>>();
    const fontEntryRe = /\/([A-Za-z0-9_]+)\s+(\d+)\s+0\s+R/g;
    let fm: RegExpExecArray | null;
    while ((fm = fontEntryRe.exec(resBody)) !== null) {
      const fName = fm[1];
      const fObjId = Number(fm[2]);
      const cmap = cmapPorFontObjId.get(fObjId);
      if (cmap) fontMap.set(fName, cmap);
    }

    paginas.push({ contentObjIds: contentIds, fontMap });
  }

  if (paginas.length === 0) return null;

  let dataAtualizacaoDetectada: string | undefined;
  let anoLetivoDetectado: number | undefined;
  const turmasExtraidas: PdfTurmaExtraidaVetorial[] = [];

  for (const pagina of paginas) {
    let pageStream = '';
    for (const cid of pagina.contentObjIds) {
      const cBody = objMap.get(cid);
      if (cBody) pageStream += '\n' + extrairStreamTextoObjeto(cBody);
    }
    if (!pageStream) continue;

    const blocos: BlocoTextoPosicionado[] = [];
    const btRe = /BT([\s\S]*?)ET/g;
    let btm: RegExpExecArray | null;

    while ((btm = btRe.exec(pageStream)) !== null) {
      const block = btm[1];
      const tf = block.match(/\/([A-Za-z0-9_]+)\s+([\d.]+)\s+Tf/);
      const tm = block.match(/([\d.-]+)\s+([\d.-]+)\s+Tm/);
      if (!tf || !tm) continue;

      const fontName = tf[1];
      const x = parseFloat(tm[1]);
      const y = parseFloat(tm[2]);
      const cmap = pagina.fontMap.get(fontName);
      if (!cmap) continue;

      const text = extrairTextoDeBlocoBt(block, cmap).replace(/\s+/g, ' ').trim();
      if (!text) continue;

      // Detecta cabeçalho com data (ex: "HORÁRIO ANOS INICIAIS 11/09/2026")
      if (!dataAtualizacaoDetectada) {
        const dataMatch = text.match(/(\d{2}\/\d{2}\/(20\d{2}))/);
        if (dataMatch) {
          dataAtualizacaoDetectada = dataMatch[1];
          anoLetivoDetectado = parseInt(dataMatch[2], 10);
        }
      }

      blocos.push({ x, y, text });
    }

    // Localiza todos os inícios de tabela "Sala / Turma: ..." na página
    const indicesCabecalhosTurma: number[] = [];
    for (let i = 0; i < blocos.length; i++) {
      if (/Sala\s*\/?\s*Turma\s*:/i.test(blocos[i].text)) {
        indicesCabecalhosTurma.push(i);
      }
    }

    for (let tIdx = 0; tIdx < indicesCabecalhosTurma.length; tIdx++) {
      const startIdx = indicesCabecalhosTurma[tIdx];
      const endIdx =
        tIdx + 1 < indicesCabecalhosTurma.length
          ? indicesCabecalhosTurma[tIdx + 1]
          : blocos.length;

      const cabecalhoBloco = blocos[startIdx];
      const turmaNomeBruto = cabecalhoBloco.text
        .replace(/^.*Sala\s*\/?\s*Turma\s*:\s*/i, '')
        .trim();

      if (!turmaNomeBruto) continue;

      const fatiaTabela = blocos.slice(startIdx + 1, endIdx);

      // Localiza coordenadas X dos cabeçalhos de dias ("Seg", "Ter", "Qua", "Qui", "Sex")
      const xHeaderDia: Record<number, number> = {
        0: 95,
        1: 219,
        2: 339,
        3: 465,
        4: 587,
      };

      for (const b of fatiaTabela) {
        const lower = b.text.toLowerCase();
        if (lower === 'seg') xHeaderDia[0] = b.x;
        else if (lower === 'ter') xHeaderDia[1] = b.x;
        else if (lower === 'qua') xHeaderDia[2] = b.x;
        else if (lower === 'qui') xHeaderDia[3] = b.x;
        else if (lower === 'sex') xHeaderDia[4] = b.x;
      }

      // Divisores horizontais entre as 5 colunas de dias da semana
      const div01 = (xHeaderDia[0] + xHeaderDia[1]) / 2 + 12; // ~169
      const div12 = (xHeaderDia[1] + xHeaderDia[2]) / 2 + 12; // ~291
      const div23 = (xHeaderDia[2] + xHeaderDia[3]) / 2 + 12; // ~414
      const div34 = (xHeaderDia[3] + xHeaderDia[4]) / 2 + 12; // ~538

      const obterIndiceDiaPorX = (xVal: number): number => {
        if (xVal < div01) return 0; // Segunda-feira
        if (xVal < div12) return 1; // Terça-feira
        if (xVal < div23) return 2; // Quarta-feira
        if (xVal < div34) return 3; // Quinta-feira
        return 4; // Sexta-feira
      };

      // Localiza todas as linhas de horário ("07:30", "08:15", "09:00", "10:15", "11:00") na coluna esquerda (x < 45)
      const linhasHorario: { horarioInicio: string; y: number }[] = [];
      for (const b of fatiaTabela) {
        if (b.x < 45 && /^\d{2}:\d{2}$/.test(b.text)) {
          linhasHorario.push({ horarioInicio: b.text, y: b.y });
        }
      }

      linhasHorario.sort((a, b) => a.y - b.y);

      const gradeDias: PdfGradeDiaExtraidaVetorial[] = DIAS_SEMANA_ORDEM.map((diaSemana) => ({
        diaSemana,
        aulas: [],
      }));

      // Filtra apenas blocos de conteúdo dentro das 5 colunas (x >= 45), ignorando cabeçalhos de dia e "Intervalo"
      const blocosConteudo = fatiaTabela.filter((b) => {
        if (b.x < 45) return false;
        const lower = b.text.toLowerCase();
        if (
          lower === 'seg' ||
          lower === 'ter' ||
          lower === 'qua' ||
          lower === 'qui' ||
          lower === 'sex' ||
          lower.startsWith('intervalo') ||
          lower.includes('horário anos iniciais')
        ) {
          return false;
        }
        return true;
      });

      // Para cada faixa de horário (ex: 07:30 em y=142.6), a disciplina fica em ~y-19 e o professor em ~y
      for (const slot of linhasHorario) {
        const yMin = slot.y - 28;
        const yMax = slot.y + 10;
        const horarioFim = calcularHorarioFim45Min(slot.horarioInicio);

        for (let diaIdx = 0; diaIdx < 5; diaIdx++) {
          const itensCelula = blocosConteudo
            .filter(
              (b) =>
                b.y >= yMin &&
                b.y <= yMax &&
                obterIndiceDiaPorX(b.x) === diaIdx
            )
            .sort((a, b) => a.y - b.y);

          if (itensCelula.length > 0) {
            const disciplina = itensCelula[0].text.trim();
            const professor =
              itensCelula.length > 1
                ? itensCelula
                    .slice(1)
                    .map((it) => it.text.trim())
                    .join(' ')
                : '';

            gradeDias[diaIdx].aulas.push({
              horarioInicio: slot.horarioInicio,
              horarioFim,
              disciplina,
              professor,
            });
          }
        }
      }

      turmasExtraidas.push({
        turmaNome: turmaNomeBruto,
        anoLetivo: anoLetivoDetectado,
        grade: gradeDias,
      });
    }
  }

  if (turmasExtraidas.length === 0) {
    return null;
  }

  return {
    dataAtualizacao: dataAtualizacaoDetectada,
    anoLetivo: anoLetivoDetectado,
    turmas: turmasExtraidas,
  };
}
