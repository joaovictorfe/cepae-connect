export type TipoEvento =
  | 'letivo'
  | 'feriado'
  | 'recesso'
  | 'reuniao'
  | 'evento'
  | 'avaliacao'
  | 'planejamento';

export interface EventoCalendario {
  id: string;
  titulo: string;
  descricao?: string;
  dataInicio: string; // ISO String: YYYY-MM-DD (ex: "2026-08-03")
  dataFim?: string; // ISO String: YYYY-MM-DD (ex: "2026-08-07")
  diaTexto?: string; // Ex: "03", "10 a 14", "22"
  hora?: string;
  tipo: TipoEvento;
  publicoAlvo: 'Geral' | 'Turma';
  segmento?: string; // Ex: "Ensino Fundamental - Anos Iniciais"
  turmaId?: string;
  local?: string;
  mesNumero?: number; // 1 a 12
  anoLetivo?: number; // Ex: 2026
}

export interface CalendarioMes {
  id: string; // Ex: "calendario-2026-08"
  tipoDocumento: 'calendario_mes';
  anoLetivo: number; // Ex: 2026
  mesNumero: number; // 1 a 12
  mesNome: string; // Ex: "Agosto"
  diasLetivos?: number; // Total de dias letivos do mês para Anos Iniciais
  segmento: string; // "Ensino Fundamental - Anos Iniciais"
  eventos: EventoCalendario[];
  arquivoOrigem?: string;
  dataAtualizacaoPdf?: string;
  atualizadoEm?: any;
  criadoEm?: any;
}
