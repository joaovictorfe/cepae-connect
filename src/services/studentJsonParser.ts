/**
 * src/services/studentJsonParser.ts
 * Parser e validador estrito para o arquivo JSON de discentes exportado pela plataforma da escola.
 *
 * Formato oficial esperado:
 * [
 *   {
 *     "Matrícula": "2.022.300.120",
 *     "Nome": "ALICE SOARES DE OLIVEIRA VIANA",
 *     "Turma": "1° ANO - A",
 *     "Ano": "2.026",
 *     "Nível": "Fundamental"
 *   }
 * ]
 *
 * IMPORTANTE:
 * Este módulo NÃO acessa o Firestore e NÃO executa mutações no banco.
 * Apenas lê o arquivo, decodifica o JSON, valida os registros e retorna objetos tipados.
 */

export interface RawAlunoJson {
  'Matrícula'?: unknown;
  'Nome'?: unknown;
  'Turma'?: unknown;
  'Ano'?: unknown;
  'Nível'?: unknown;
}

export interface AlunoImportado {
  matricula: string;
  nome: string;
  turma: string;
  anoLetivo: number;
  nivel: string;
}

export class JsonValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'JsonValidationError';
  }
}

/**
 * Normaliza o campo "Ano" fornecido no arquivo (ex: "2.026" -> 2026).
 * Preserva números inteiros válidos e trata strings formatadas com separador de milhar.
 */
export function normalizarAnoLetivo(anoRaw: unknown): number {
  if (typeof anoRaw === 'number' && Number.isInteger(anoRaw) && anoRaw >= 1900 && anoRaw <= 2200) {
    return anoRaw;
  }

  const str = String(anoRaw ?? '').trim();
  if (!str) {
    throw new JsonValidationError('O campo "Ano" está vazio.');
  }

  // Remove pontos de formatação (ex: "2.026" -> "2026") e espaços
  const clean = str.replace(/\./g, '').trim();
  const parsed = parseInt(clean, 10);

  if (isNaN(parsed) || parsed < 1900 || parsed > 2200) {
    throw new JsonValidationError(
      `O ano letivo "${str}" é inválido. Esperado um ano válido como "2.026" ou 2026.`
    );
  }

  return parsed;
}

/**
 * Decodifica e valida os registros de uma string JSON.
 * Garante tipagem estrita, presença de todas as propriedades e formato correto da matrícula.
 */
export function parseAndValidateStudentJson(jsonContent: string): AlunoImportado[] {
  if (!jsonContent || !jsonContent.trim()) {
    throw new JsonValidationError('O arquivo selecionado está vazio.');
  }

  // Remove eventual BOM (Byte Order Mark) UTF-8
  const cleanContent = jsonContent.trim().replace(/^\uFEFF/, '');

  let rawList: unknown;
  try {
    rawList = JSON.parse(cleanContent);
  } catch {
    throw new JsonValidationError(
      'O arquivo selecionado não contém uma estrutura JSON válida. Verifique se o arquivo está corrompido ou mal formatado.'
    );
  }

  if (!Array.isArray(rawList)) {
    throw new JsonValidationError(
      'Estrutura inválida: o arquivo JSON deve conter uma lista (array) de alunos no nível raiz.'
    );
  }

  if (rawList.length === 0) {
    throw new JsonValidationError(
      'A lista de alunos no arquivo JSON está vazia. Nenhum registro foi encontrado para importação.'
    );
  }

  const alunos: AlunoImportado[] = [];

  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i] as RawAlunoJson;
    const linha = i + 1;

    if (!item || typeof item !== 'object') {
      throw new JsonValidationError(
        `Registro ${linha} inválido: cada elemento da lista deve ser um objeto com os dados do aluno.`
      );
    }

    // 1. Validação da Matrícula (SEMPRE string, pontos preservados, sem operações matemáticas)
    const rawMatricula = item['Matrícula'];
    if (rawMatricula === undefined || rawMatricula === null || String(rawMatricula).trim() === '') {
      throw new JsonValidationError(
        `Registro ${linha}: O campo obrigatório "Matrícula" está ausente ou vazio.`
      );
    }
    const matricula = String(rawMatricula).trim();

    // 2. Validação do Nome
    const rawNome = item['Nome'];
    if (rawNome === undefined || rawNome === null || String(rawNome).trim() === '') {
      throw new JsonValidationError(
        `Registro ${linha} (Matrícula: ${matricula}): O campo obrigatório "Nome" está ausente ou vazio.`
      );
    }
    const nome = String(rawNome).trim().toUpperCase();

    // 3. Validação da Turma
    const rawTurma = item['Turma'];
    if (rawTurma === undefined || rawTurma === null || String(rawTurma).trim() === '') {
      throw new JsonValidationError(
        `Registro ${linha} (${nome}): O campo obrigatório "Turma" está ausente ou vazio.`
      );
    }
    const turma = String(rawTurma).trim();

    // 4. Validação do Ano
    const rawAno = item['Ano'];
    if (rawAno === undefined || rawAno === null || String(rawAno).trim() === '') {
      throw new JsonValidationError(
        `Registro ${linha} (${nome}): O campo obrigatório "Ano" está ausente ou vazio.`
      );
    }
    let anoLetivo: number;
    try {
      anoLetivo = normalizarAnoLetivo(rawAno);
    } catch (anoErr: any) {
      throw new JsonValidationError(`Registro ${linha} (${nome}): ${anoErr.message}`);
    }

    // 5. Validação do Nível (string genérica, ex: "Fundamental", "Médio")
    const rawNivel = item['Nível'];
    if (rawNivel === undefined || rawNivel === null || String(rawNivel).trim() === '') {
      throw new JsonValidationError(
        `Registro ${linha} (${nome}): O campo obrigatório "Nível" está ausente ou vazio.`
      );
    }
    const nivel = String(rawNivel).trim();

    alunos.push({
      matricula,
      nome,
      turma,
      anoLetivo,
      nivel,
    });
  }

  return alunos;
}

/**
 * Lê o arquivo local através da URI retornada pelo DocumentPicker e valida o JSON.
 */
export async function readAndParseStudentJsonFile(fileUri: string): Promise<AlunoImportado[]> {
  try {
    const response = await fetch(fileUri);
    const content = await response.text();
    return parseAndValidateStudentJson(content);
  } catch (err: any) {
    if (err instanceof JsonValidationError) {
      throw err;
    }
    throw new Error(`Falha ao ler o arquivo JSON selecionado: ${err?.message || 'Erro de leitura'}`);
  }
}
