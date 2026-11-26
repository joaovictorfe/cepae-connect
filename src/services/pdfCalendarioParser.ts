/**
 * src/services/pdfCalendarioParser.ts
 * Extrator vetorial puro em TypeScript (sem dependências nativas) para o PDF do
 * Calendário Acadêmico do CEPAE/UFG.
 *
 * Responsabilidades:
 * 1. Decodificar o PDF a partir de Base64 e descompactar streams `/FlateDecode` (RFC 1950/1951).
 * 2. Ler as tabelas `ToUnicode` CMap (`/F1`, `/F2`, `/F3`, `/F4`, etc.) do PDF.
 * 3. Reconstruir os blocos de texto `BT ... ET` com suas coordenadas `(x, y)` e saltos de coluna (`TJ`).
 * 4. Extrair exclusivamente a 3ª coluna ("Ens. Fundamental - Anos Iniciais") e células mescladas que a abrangem,
 *    estruturando os 12 meses com `diasLetivos` e `eventos`.
 */

import { TipoEvento } from '../types/eventoCalendario';

export interface PdfEventoExtraidoVetorial {
  diaTexto: string;
  dataInicio: string;
  dataFim?: string;
  titulo: string;
  descricao?: string;
  tipo: TipoEvento;
}

export interface PdfMesExtraidoVetorial {
  mesNumero: number;
  mesNome: string;
  diasLetivos: number;
  eventos: PdfEventoExtraidoVetorial[];
}

export interface PdfCalendarioVetorialResponse {
  anoLetivo: number;
  versaoDocumento: string;
  totalDiasLetivosAnual: number;
  meses: PdfMesExtraidoVetorial[];
}

const NOMES_MESES: Record<number, string> = {
  1: 'Janeiro',
  2: 'Fevereiro',
  3: 'Março',
  4: 'Abril',
  5: 'Maio',
  6: 'Junho',
  7: 'Julho',
  8: 'Agosto',
  9: 'Setembro',
  10: 'Outubro',
  11: 'Novembro',
  12: 'Dezembro',
};

const MAPA_MES_POR_NOME: Record<string, number> = {
  JANEIRO: 1,
  FEVEREIRO: 2,
  MARCO: 3,
  MARÇO: 3,
  ABRIL: 4,
  MAIO: 5,
  JUNHO: 6,
  JULHO: 7,
  AGOSTO: 8,
  SETEMBRO: 9,
  OUTUBRO: 10,
  NOVEMBRO: 11,
  DEZEMBRO: 12,
};

// ============================================================================
// 1. DECODIFICADOR BASE64 E DESCOMPACTADOR DEFLATE / ZLIB (RFC 1950 / 1951)
// ============================================================================

const BASE64_LOOKUP = (() => {
  const table = new Int16Array(256).fill(-1);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < chars.length; i++) {
    table[chars.charCodeAt(i)] = i;
  }
  table['-'.charCodeAt(0)] = 62;
  table['_'.charCodeAt(0)] = 63;
  return table;
})();

export function base64ParaUint8Array(base64: string): Uint8Array {
  const len = base64.length;
  const maxOut = Math.floor((len * 3) / 4) + 4;
  const out = new Uint8Array(maxOut);
  let outIdx = 0;
  let buffer = 0;
  let bitsCollected = 0;

  for (let i = 0; i < len; i++) {
    const code = base64.charCodeAt(i);
    if (code === 61) break; // '='
    const val = code < 256 ? BASE64_LOOKUP[code] : -1;
    if (val === -1) continue;
    buffer = (buffer << 6) | val;
    bitsCollected += 6;
    if (bitsCollected >= 8) {
      bitsCollected -= 8;
      out[outIdx++] = (buffer >> bitsCollected) & 0xff;
    }
  }

  return out.subarray(0, outIdx);
}

const FIXED_LIT_LENGTHS = (() => {
  const lengths = new Uint8Array(288);
  for (let i = 0; i <= 143; i++) lengths[i] = 8;
  for (let i = 144; i <= 255; i++) lengths[i] = 9;
  for (let i = 256; i <= 279; i++) lengths[i] = 7;
  for (let i = 280; i <= 287; i++) lengths[i] = 8;
  return lengths;
})();

const FIXED_DIST_LENGTHS = new Uint8Array(32).fill(5);

const LENGTH_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31,
  35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258,
];

const LENGTH_EXTRA = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
  3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
];

const DIST_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193,
  257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577,
];

const DIST_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
  7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
];

const CLEN_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

interface HuffmanTable {
  counts: Uint16Array;
  symbols: Uint16Array;
}

function buildHuffmanTable(lengths: Uint8Array, numSymbols: number): HuffmanTable {
  const counts = new Uint16Array(16);
  for (let i = 0; i < numSymbols; i++) {
    const l = lengths[i];
    if (l > 0 && l < 16) counts[l]++;
  }

  const offsets = new Uint16Array(16);
  let total = 0;
  for (let i = 1; i < 16; i++) {
    offsets[i] = total;
    total += counts[i];
  }

  const symbols = new Uint16Array(numSymbols);
  for (let i = 0; i < numSymbols; i++) {
    const l = lengths[i];
    if (l > 0 && l < 16) {
      symbols[offsets[l]++] = i;
    }
  }

  return { counts, symbols };
}

const FIXED_LIT_TABLE = buildHuffmanTable(FIXED_LIT_LENGTHS, 288);
const FIXED_DIST_TABLE = buildHuffmanTable(FIXED_DIST_LENGTHS, 32);

/**
 * Descompacta um buffer Zlib (RFC 1950) ou DEFLATE bruto (RFC 1951).
 */
export function inflateFlateStream(input: Uint8Array): Uint8Array {
  let pos = 0;

  // Verifica cabeçalho Zlib (2 bytes: CMF + FLG)
  if (
    input.length >= 2 &&
    (input[0] & 0x0f) === 8 &&
    ((input[0] << 8) | input[1]) % 31 === 0
  ) {
    pos = 2;
    if (input[1] & 0x20) {
      pos += 4; // FDICT
    }
  }

  let bitBuf = 0;
  let bitCount = 0;

  function bits(n: number): number {
    while (bitCount < n) {
      const byte = pos < input.length ? input[pos++] : 0;
      bitBuf |= byte << bitCount;
      bitCount += 8;
    }
    const val = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n;
    bitCount -= n;
    return val;
  }

  function decodeSymbol(table: HuffmanTable): number {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len <= 15; len++) {
      code |= bits(1);
      const count = table.counts[len];
      if (code - count < first) {
        return table.symbols[index + (code - first)];
      }
      index += count;
      first += count;
      first <<= 1;
      code <<= 1;
    }
    throw new Error('Código Huffman inválido no stream PDF.');
  }

  let out = new Uint8Array(Math.max(input.length * 4, 32768));
  let outPos = 0;

  function ensureCapacity(extra: number) {
    if (outPos + extra <= out.length) return;
    let newLen = out.length * 2;
    while (newLen < outPos + extra) newLen *= 2;
    const next = new Uint8Array(newLen);
    next.set(out.subarray(0, outPos));
    out = next;
  }

  let isFinal = 0;
  while (!isFinal) {
    isFinal = bits(1);
    const type = bits(2);

    if (type === 0) {
      // Bloco não comprimido
      bitBuf = 0;
      bitCount = 0;
      if (pos + 4 > input.length) break;
      const len = input[pos] | (input[pos + 1] << 8);
      pos += 4; // pula LEN e NLEN
      ensureCapacity(len);
      out.set(input.subarray(pos, pos + len), outPos);
      pos += len;
      outPos += len;
    } else if (type === 1 || type === 2) {
      let litTable: HuffmanTable;
      let distTable: HuffmanTable;

      if (type === 1) {
        litTable = FIXED_LIT_TABLE;
        distTable = FIXED_DIST_TABLE;
      } else {
        const hlit = bits(5) + 257;
        const hdist = bits(5) + 1;
        const hclen = bits(4) + 4;

        const clenLengths = new Uint8Array(19);
        for (let i = 0; i < hclen; i++) {
          clenLengths[CLEN_ORDER[i]] = bits(3);
        }
        const clenTable = buildHuffmanTable(clenLengths, 19);

        const totalCodes = hlit + hdist;
        const codeLengths = new Uint8Array(totalCodes);
        let idx = 0;
        while (idx < totalCodes) {
          const sym = decodeSymbol(clenTable);
          if (sym < 16) {
            codeLengths[idx++] = sym;
          } else if (sym === 16) {
            const prev = idx > 0 ? codeLengths[idx - 1] : 0;
            let rep = bits(2) + 3;
            while (rep-- > 0 && idx < totalCodes) codeLengths[idx++] = prev;
          } else if (sym === 17) {
            let rep = bits(3) + 3;
            while (rep-- > 0 && idx < totalCodes) codeLengths[idx++] = 0;
          } else {
            let rep = bits(7) + 11;
            while (rep-- > 0 && idx < totalCodes) codeLengths[idx++] = 0;
          }
        }

        litTable = buildHuffmanTable(codeLengths.subarray(0, hlit), hlit);
        distTable = buildHuffmanTable(codeLengths.subarray(hlit, totalCodes), hdist);
      }

      while (true) {
        const sym = decodeSymbol(litTable);
        if (sym < 256) {
          ensureCapacity(1);
          out[outPos++] = sym;
        } else if (sym === 256) {
          break;
        } else {
          const lenIdx = sym - 257;
          const length = LENGTH_BASE[lenIdx] + bits(LENGTH_EXTRA[lenIdx]);
          const distSym = decodeSymbol(distTable);
          const dist = DIST_BASE[distSym] + bits(DIST_EXTRA[distSym]);
          ensureCapacity(length);
          for (let i = 0; i < length; i++) {
            out[outPos] = out[outPos - dist];
            outPos++;
          }
        }
      }
    } else {
      throw new Error('Tipo de bloco DEFLATE inválido.');
    }
  }

  return out.subarray(0, outPos);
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

// ============================================================================
// 2. PARSER DE CMap (ToUnicode) E OBJETOS DO PDF
// ============================================================================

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

/**
 * Classifica automaticamente o tipo do evento a partir do seu título no calendário do CEPAE.
 */
export function classificarTipoEventoCalendario(titulo: string): TipoEvento {
  const lower = titulo.toLowerCase();

  if (lower.includes('feriado') || lower.includes('ponto facultativo') || lower.includes('confraternização') || lower.includes('natal') || lower.includes('tiradentes') || lower.includes('paixão de cristo') || lower.includes('corpus christi') || lower.includes('independência') || lower.includes('aparecida') || lower.includes('finados') || lower.includes('proclamação') || lower.includes('consciência negra')) {
    return 'feriado';
  }

  if (lower.includes('recesso') || lower.includes('férias') || lower.includes('ferias') || lower.includes('carnaval')) {
    return 'recesso';
  }

  if (lower.includes('conselho') || lower.includes('reunião') || lower.includes('reuniao') || lower.includes('reuniões')) {
    return 'reuniao';
  }

  if (lower.includes('planejamento') || lower.includes('planej.')) {
    return 'planejamento';
  }

  if (lower.includes('escala') || lower.includes('início das aulas') || lower.includes('inicio das aulas') || lower.includes('início do ano letivo') || lower.includes('término do') || lower.includes('termino do') || lower.includes('sábado letivo') || lower.includes('sabado letivo')) {
    return 'letivo';
  }

  if (lower.includes('avaliação') || lower.includes('avaliacao') || lower.includes('prova') || lower.includes('simulado') || lower.includes('pei')) {
    return 'avaliacao';
  }

  return 'evento';
}

/**
 * Analisa uma linha da 3ª coluna no formato `"01 = Confraternização Universal"`
 * ou `"02-06 = Planej. Pedagógico..."` e converte em `PdfEventoExtraidoVetorial`.
 */
function parseLinhaEventoColuna3(
  linha: string,
  anoLetivo: number,
  mesNumero: number
): PdfEventoExtraidoVetorial | null {
  const limpo = linha.replace(/\s+/g, ' ').trim();
  const match = limpo.match(/^(\d{1,2})(?:\s*[-–a]\s*(\d{1,2}))?\s*=\s*(.+)$/i);
  if (!match) return null;

  const diaIniNum = parseInt(match[1], 10);
  const diaFimNum = match[2] ? parseInt(match[2], 10) : diaIniNum;
  const titulo = match[3]
    .replace(/\b1\s*a\s+escala\b/gi, '1ª escala')
    .replace(/\bConsellhos\b/gi, 'Conselhos')
    .replace(/\bTrabalhado\b/gi, 'Trabalhador')
    .replace(/\s+/g, ' ')
    .trim();

  if (!titulo || isNaN(diaIniNum) || diaIniNum < 1 || diaIniNum > 31) {
    return null;
  }

  const mesStr = String(mesNumero).padStart(2, '0');
  const dIniStr = String(diaIniNum).padStart(2, '0');
  const dFimStr = String(Math.max(diaIniNum, Math.min(31, diaFimNum))).padStart(2, '0');

  const dataInicio = `${anoLetivo}-${mesStr}-${dIniStr}`;
  const dataFim = `${anoLetivo}-${mesStr}-${dFimStr}`;
  const diaTexto = diaFimNum > diaIniNum ? `${dIniStr} a ${dFimStr}` : dIniStr;

  return {
    diaTexto,
    dataInicio,
    dataFim,
    titulo,
    tipo: classificarTipoEventoCalendario(titulo),
  };
}

interface SpanPosicionado {
  col: 1 | 2 | 3 | 4;
  x: number;
  y: number;
  text: string;
  seq: number;
}

/**
 * Extrai de forma determinística todos os 12 meses e os eventos da 3ª coluna
 * ("Ens. Fundamental - Anos Iniciais") diretamente dos streams vetoriais do PDF.
 * Retorna `null` caso o PDF seja apenas imagem digitalizada (sem texto vetorial).
 */
export function extrairCalendarioVetorialDePdfBase64(
  base64Pdf: string
): PdfCalendarioVetorialResponse | null {
  const bytes = base64ParaUint8Array(base64Pdf);
  if (bytes.length < 100) return null;

  const pdfStr = bytesParaLatin1(bytes);

  // 1. Indexa todos os objetos indirectos "N 0 obj ... endobj"
  const objMap = new Map<number, string>();
  const objRe = /(\d+)\s+0\s+obj([\s\S]*?)endobj/g;
  let m: RegExpExecArray | null;
  while ((m = objRe.exec(pdfStr)) !== null) {
    objMap.set(Number(m[1]), m[2]);
  }

  if (objMap.size === 0) return null;

  // 2. Localiza páginas (/Type /Page) e seus respectivos /Resources e /Contents
  const paginas: { contentObjIds: number[]; fontMap: Map<string, Map<number, string>> }[] = [];

  // Mapa global de objetos de fonte -> CMap decodificado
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

  for (const [, body] of objMap.entries()) {
    if (!/\/Type\s*\/Page\b/.test(body)) continue;

    // Extrai IDs de /Contents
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

    // Resolve /Resources (direto ou indireto) para mapear /F1 -> objId
    let resBody = body;
    const resRef = body.match(/\/Resources\s+(\d+)\s+0\s+R/);
    if (resRef) {
      resBody = objMap.get(Number(resRef[1])) || body;
    }

    const fontMap = new Map<string, Map<number, string>>();
    const fontEntryRe = /\/(F\d+)\s+(\d+)\s+0\s+R/g;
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

  const mesesMap = new Map<number, PdfMesExtraidoVetorial>();
  let anoDetectado = 2026;
  let seqGlobal = 0;

  for (const pagina of paginas) {
    let pageStream = '';
    for (const cid of pagina.contentObjIds) {
      const cBody = objMap.get(cid);
      if (cBody) pageStream += '\n' + extrairStreamTextoObjeto(cBody);
    }
    if (!pageStream) continue;

    // Primeira passagem rápida para descobrir o X do cabeçalho da 3ª e 4ª colunas nesta página
    // ("Ens. Fundamental - Anos Iniciais" e "Anos Finais e Ens. Médio")
    let xHeaderCol3 = 340;
    let xHeaderCol4 = 520;

    const btRe = /BT([\s\S]*?)ET/g;
    const rawBlocks: { font: string; fontSize: number; x: number; y: number; tjInner: string }[] = [];
    let btm: RegExpExecArray | null;

    while ((btm = btRe.exec(pageStream)) !== null) {
      const block = btm[1];
      const fm = block.match(/\/(F\d+)\s+([\d.]+)\s+Tf/);
      const tm = block.match(/([\d.-]+)\s+([\d.-]+)\s+Tm/);
      const tjMatch = block.match(/\[([\s\S]*?)\]\s*TJ/);
      if (!fm || !tm || !tjMatch) continue;

      const font = fm[1];
      const fontSize = parseFloat(fm[2]);
      const x = parseFloat(tm[1]);
      const y = parseFloat(tm[2]);
      const cmap = pagina.fontMap.get(font);

      if (cmap) {
        let fullText = '';
        const hexRe = /<([0-9A-Fa-f]+)>/g;
        let hm: RegExpExecArray | null;
        while ((hm = hexRe.exec(tjMatch[1])) !== null) {
          const hex = hm[1];
          for (let i = 0; i < hex.length; i += 4) {
            const cid = parseInt(hex.slice(i, i + 4), 16);
            fullText += cmap.get(cid) ?? '';
          }
        }
        if (fullText.includes('Anos Iniciais')) {
          xHeaderCol3 = x;
        } else if (fullText.includes('Anos Finais')) {
          xHeaderCol4 = x;
        }
      }

      rawBlocks.push({ font, fontSize, x, y, tjInner: tjMatch[1] });
    }

    // Limites horizontais das colunas na página:
    // Col 1 (Calendário numérico): x < 150
    // Col 2 (DEI): 150 <= x < col3Min
    // Col 3 (Ens. Fundamental - Anos Iniciais): col3Min <= x < col4Min
    // Col 4 (Anos Finais e Ens. Médio): x >= col4Min
    const col3Min = Math.min(xHeaderCol3 - 25, 330);
    const col4Min = Math.max(xHeaderCol3 + 95, xHeaderCol4 - 105);

    const xToCol = (xVal: number): 1 | 2 | 3 | 4 => {
      if (xVal < 150) return 1;
      if (xVal < col3Min) return 2;
      if (xVal < col4Min) return 3;
      return 4;
    };

    const spans: SpanPosicionado[] = [];
    for (const b of rawBlocks) {
      const cmap = pagina.fontMap.get(b.font);
      if (!cmap) continue;

      let curCol = xToCol(b.x);
      let curText = '';
      const tokenRe = /<([0-9A-Fa-f]+)>|(-?\d+(?:\.\d+)?)/g;
      let tm2: RegExpExecArray | null;

      while ((tm2 = tokenRe.exec(b.tjInner)) !== null) {
        if (tm2[1]) {
          const hex = tm2[1];
          for (let i = 0; i < hex.length; i += 4) {
            const cid = parseInt(hex.slice(i, i + 4), 16);
            curText += cmap.get(cid) ?? '';
          }
        } else if (tm2[2]) {
          const kern = parseFloat(tm2[2]);
          // No PDF do CEPAE, saltos horizontais entre as colunas DEI -> Anos Iniciais -> Anos Finais
          // possuem kerning negativo grande (< -200), enquanto espaçamentos normais ficam entre -40 e +40.
          if (kern < -200) {
            if (curText) {
              spans.push({ col: curCol, x: b.x, y: b.y, text: curText, seq: seqGlobal++ });
            }
            curText = '';
            curCol = Math.min(4, curCol + 1) as 1 | 2 | 3 | 4;
          }
        }
      }

      if (curText) {
        spans.push({ col: curCol, x: b.x, y: b.y, text: curText, seq: seqGlobal++ });
      }
    }

    // Ordena os fragmentos por linha Y (tolerância de 3.5pt para unir caracteres sobrescritos como 1ª e 2°)
    spans.sort((a, b) => (Math.abs(a.y - b.y) < 3.5 ? a.seq - b.seq : a.y - b.y));

    const rows: SpanPosicionado[] = [];
    for (const s of spans) {
      const last = rows[rows.length - 1];
      if (last && Math.abs(last.y - s.y) < 3.5 && last.col === s.col) {
        last.text += s.text;
      } else {
        rows.push({ ...s });
      }
    }

    let mesAtualNumero: number | null = null;

    for (const r of rows) {
      const texto = r.text.replace(/\s+/g, ' ').trim();
      if (!texto) continue;

      // Verifica cabeçalho de mês: ex: "FEVEREIRO DE 2026 / / Dias Letivos = 12"
      const headerMatch = texto.match(
        /^(JANEIRO|FEVEREIRO|MAR[CÇ]O|ABRIL|MAIO|JUNHO|JULHO|AGOSTO|SETEMBRO|OUTUBRO|NOVEMBRO|DEZEMBRO)\s+DE\s+(20\d{2})(?:.*?Dias\s+Letivos\s*=\s*(\d+))?/i
      );

      if (headerMatch) {
        const nomeMesUpper = headerMatch[1].toUpperCase();
        const mesNum = MAPA_MES_POR_NOME[nomeMesUpper];
        const ano = parseInt(headerMatch[2], 10);
        const diasLetivos = headerMatch[3] ? parseInt(headerMatch[3], 10) : 0;

        if (mesNum) {
          anoDetectado = ano;
          mesAtualNumero = mesNum;
          if (!mesesMap.has(mesNum)) {
            mesesMap.set(mesNum, {
              mesNumero: mesNum,
              mesNome: NOMES_MESES[mesNum],
              diasLetivos: isNaN(diasLetivos) ? 0 : diasLetivos,
              eventos: [],
            });
          }
        }
        continue;
      }

      // Ignora rodapés de legenda ("## 1ª Escala..."), cabeçalhos de coluna e outras colunas
      if (
        r.col !== 3 ||
        !mesAtualNumero ||
        texto.includes('Anos Iniciais') ||
        texto.startsWith('##') ||
        texto.startsWith('Universidade') ||
        texto.startsWith('Centro de Ensino') ||
        texto.startsWith('Calendário Letivo')
      ) {
        continue;
      }

      const mesObj = mesesMap.get(mesAtualNumero);
      if (!mesObj) continue;

      const ev = parseLinhaEventoColuna3(texto, anoDetectado, mesAtualNumero);
      if (ev) {
        mesObj.eventos.push(ev);
      }
    }
  }

  // Se não encontrou pelo menos 6 meses com estrutura válida, retorna null indicando falha na identificação do calendário
  if (mesesMap.size < 6) {
    return null;
  }

  const mesesOrdenados: PdfMesExtraidoVetorial[] = [];
  let totalDiasLetivosAnual = 0;

  for (let mNum = 1; mNum <= 12; mNum++) {
    const existente = mesesMap.get(mNum) || {
      mesNumero: mNum,
      mesNome: NOMES_MESES[mNum],
      diasLetivos: 0,
      eventos: [],
    };
    totalDiasLetivosAnual += existente.diasLetivos;
    mesesOrdenados.push(existente);
  }

  return {
    anoLetivo: anoDetectado,
    versaoDocumento: `Calendário Letivo ${anoDetectado}`,
    totalDiasLetivosAnual,
    meses: mesesOrdenados,
  };
}
