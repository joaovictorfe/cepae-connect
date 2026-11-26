import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';
import { UserRole } from '../types/auth';
import { CalendarioMes, EventoCalendario } from '../types/eventoCalendario';

export const NOMES_MESES: Record<number, string> = {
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

export const MESES_ABREV: Record<number, string> = {
  1: 'Jan',
  2: 'Fev',
  3: 'Mar',
  4: 'Abr',
  5: 'Mai',
  6: 'Jun',
  7: 'Jul',
  8: 'Ago',
  9: 'Set',
  10: 'Out',
  11: 'Nov',
  12: 'Dez',
};

const SEGMENTO_PADRAO = 'Ensino Fundamental - Anos Iniciais';

function criarEstruturaVaziaAno(anoLetivo: number): CalendarioMes[] {
  return Array.from({ length: 12 }, (_, idx) => {
    const mesNumero = idx + 1;
    const mesPad = String(mesNumero).padStart(2, '0');
    return {
      id: `calendario-${anoLetivo}-${mesPad}`,
      tipoDocumento: 'calendario_mes',
      anoLetivo,
      mesNumero,
      mesNome: NOMES_MESES[mesNumero],
      diasLetivos: 0,
      segmento: SEGMENTO_PADRAO,
      eventos: [],
    };
  });
}

let calendarioStore: Map<string, CalendarioMes> = new Map();

function garantirStoreInicializado(anoLetivo: number) {
  const meses = criarEstruturaVaziaAno(anoLetivo);
  for (const m of meses) {
    if (!calendarioStore.has(m.id)) {
      calendarioStore.set(m.id, m);
    }
  }
}

export function extrairAnoEMesDeData(dataIso: string): { ano: number; mes: number; diaTexto: string } {
  const limpa = (dataIso || '').trim();
  const match = limpa.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return {
      ano: parseInt(match[1], 10),
      mes: parseInt(match[2], 10),
      diaTexto: match[3],
    };
  }
  const hoje = new Date();
  return {
    ano: hoje.getFullYear(),
    mes: hoje.getMonth() + 1,
    diaTexto: String(hoje.getDate()).padStart(2, '0'),
  };
}

export function ordenarEventosCronologicamente(eventos: EventoCalendario[]): EventoCalendario[] {
  return [...eventos].sort((a, b) => {
    const dA = a.dataInicio || '';
    const dB = b.dataInicio || '';
    if (dA !== dB) {
      return dA.localeCompare(dB);
    }
    return (a.titulo || '').localeCompare(b.titulo || '');
  });
}

export const calendarioService = {
  /**
   * Retorna os 12 documentos mensais do calendário escolar para o ano letivo.
   */
  async getCalendarioAnual(anoLetivo = 2026): Promise<CalendarioMes[]> {
    const mapaMeses = new Map<number, CalendarioMes>();
    for (const m of criarEstruturaVaziaAno(anoLetivo)) {
      mapaMeses.set(m.mesNumero, m);
    }

    if (isFirebaseConfigured()) {
      try {
        const snapshot = await getDocs(collection(db, 'eventosCalendario'));
        const eventosAvulsos: EventoCalendario[] = [];

        for (const d of snapshot.docs) {
          const data = d.data() as any;
          if (data.tipoDocumento === 'calendario_mes' || d.id.startsWith('calendario-')) {
            const docAno = Number(data.anoLetivo || anoLetivo);
            const docMes = Number(data.mesNumero || 1);
            if (docAno === anoLetivo && docMes >= 1 && docMes <= 12) {
              const eventosOrdenados = ordenarEventosCronologicamente(
                Array.isArray(data.eventos) ? data.eventos : []
              );
              mapaMeses.set(docMes, {
                id: d.id,
                tipoDocumento: 'calendario_mes',
                anoLetivo: docAno,
                mesNumero: docMes,
                mesNome: data.mesNome || NOMES_MESES[docMes],
                diasLetivos: typeof data.diasLetivos === 'number' ? data.diasLetivos : undefined,
                segmento: data.segmento || SEGMENTO_PADRAO,
                eventos: eventosOrdenados,
                arquivoOrigem: data.arquivoOrigem,
                dataAtualizacaoPdf: data.dataAtualizacaoPdf,
                atualizadoEm: data.atualizadoEm,
              });
            }
          } else if (data.titulo && data.dataInicio) {
            // Compatibilidade com documentos legados de eventos individuais na coleção
            eventosAvulsos.push({
              id: d.id,
              ...(data as Omit<EventoCalendario, 'id'>),
            });
          }
        }

        // Mescla eventos avulsos caso existam e ainda não estejam dentro do mês correspondente
        for (const ev of eventosAvulsos) {
          const { ano, mes, diaTexto } = extrairAnoEMesDeData(ev.dataInicio);
          if (ano === anoLetivo && mapaMeses.has(mes)) {
            const mesAlvo = mapaMeses.get(mes)!;
            const jaExiste = mesAlvo.eventos.some((e) => e.id === ev.id);
            if (!jaExiste) {
              mesAlvo.eventos = ordenarEventosCronologicamente([
                ...mesAlvo.eventos,
                {
                  ...ev,
                  diaTexto: ev.diaTexto || diaTexto,
                  mesNumero: mes,
                  anoLetivo: ano,
                },
              ]);
            }
          }
        }

        return Array.from(mapaMeses.values()).sort((a, b) => a.mesNumero - b.mesNumero);
      } catch (err) {
        console.warn('Erro ao consultar calendário anual no Firestore:', err);
      }
    }

    garantirStoreInicializado(anoLetivo);
    const resultadoLocal: CalendarioMes[] = [];
    for (let m = 1; m <= 12; m++) {
      const id = `calendario-${anoLetivo}-${String(m).padStart(2, '0')}`;
      const item = calendarioStore.get(id) || mapaMeses.get(m)!;
      resultadoLocal.push({
        ...item,
        eventos: ordenarEventosCronologicamente(item.eventos),
      });
    }
    return resultadoLocal;
  },

  /**
   * Retorna lista plana de todos os eventos (compatibilidade com telas que listam eventos diretamente)
   */
  async getEventos(turmaId?: string, anoLetivo = 2026): Promise<EventoCalendario[]> {
    const meses = await this.getCalendarioAnual(anoLetivo);
    const todosEventos = meses.flatMap((m) => m.eventos);
    const filtrados = todosEventos.filter(
      (e) =>
        !e.publicoAlvo ||
        e.publicoAlvo === 'Geral' ||
        (e.publicoAlvo === 'Turma' && Boolean(turmaId) && e.turmaId === turmaId)
    );
    return ordenarEventosCronologicamente(filtrados);
  },

  /**
   * Salva ou substitui o documento de um mês específico no Firestore (`eventosCalendario/calendario-{ano}-{mes}`)
   */
  async salvarCalendarioMes(
    dadosMes: Omit<CalendarioMes, 'id' | 'tipoDocumento'>,
    role: UserRole
  ): Promise<CalendarioMes> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para atualizar o calendário escolar.');
    }

    const mesPad = String(dadosMes.mesNumero).padStart(2, '0');
    const docId = `calendario-${dadosMes.anoLetivo}-${mesPad}`;

    const documentoFinal: CalendarioMes = {
      ...dadosMes,
      id: docId,
      tipoDocumento: 'calendario_mes',
      mesNome: dadosMes.mesNome || NOMES_MESES[dadosMes.mesNumero] || `Mês ${dadosMes.mesNumero}`,
      segmento: dadosMes.segmento || SEGMENTO_PADRAO,
      eventos: ordenarEventosCronologicamente(dadosMes.eventos || []),
    };

    if (isFirebaseConfigured()) {
      const payloadFirestore: Record<string, any> = {
        id: documentoFinal.id,
        tipoDocumento: 'calendario_mes',
        anoLetivo: documentoFinal.anoLetivo,
        mesNumero: documentoFinal.mesNumero,
        mesNome: documentoFinal.mesNome,
        diasLetivos: typeof documentoFinal.diasLetivos === 'number' ? documentoFinal.diasLetivos : 0,
        segmento: documentoFinal.segmento,
        eventos: documentoFinal.eventos,
        ...(documentoFinal.arquivoOrigem ? { arquivoOrigem: documentoFinal.arquivoOrigem } : {}),
        ...(documentoFinal.dataAtualizacaoPdf
          ? { dataAtualizacaoPdf: documentoFinal.dataAtualizacaoPdf }
          : {}),
        atualizadoEm: serverTimestamp(),
      };

      await setDoc(doc(db, 'eventosCalendario', docId), payloadFirestore);
      return documentoFinal;
    }

    garantirStoreInicializado(dadosMes.anoLetivo);
    calendarioStore.set(docId, documentoFinal);
    return documentoFinal;
  },

  /**
   * Adiciona um novo evento manualmente no documento do mês correspondente
   */
  async criarEvento(
    evento: Omit<EventoCalendario, 'id'>,
    role: UserRole
  ): Promise<EventoCalendario> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação pode registrar eventos no calendário.');
    }

    const { ano, mes, diaTexto } = extrairAnoEMesDeData(evento.dataInicio);
    const anoAlvo = evento.anoLetivo || ano;
    const mesAlvo = evento.mesNumero || mes;

    let diaFormatado = evento.diaTexto?.trim();
    if (!diaFormatado) {
      if (evento.dataFim && evento.dataFim !== evento.dataInicio) {
        const fimInfo = extrairAnoEMesDeData(evento.dataFim);
        diaFormatado = `${diaTexto} a ${fimInfo.diaTexto}`;
      } else {
        diaFormatado = diaTexto;
      }
    }

    const novoEvento: EventoCalendario = {
      ...evento,
      id: `evt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      diaTexto: diaFormatado,
      mesNumero: mesAlvo,
      anoLetivo: anoAlvo,
      publicoAlvo: evento.publicoAlvo || 'Geral',
      segmento: evento.segmento || SEGMENTO_PADRAO,
    };

    const mesesAtuais = await this.getCalendarioAnual(anoAlvo);
    const docMes =
      mesesAtuais.find((m) => m.mesNumero === mesAlvo) ||
      criarEstruturaVaziaAno(anoAlvo)[mesAlvo - 1];

    const novosEventos = ordenarEventosCronologicamente([...docMes.eventos, novoEvento]);

    await this.salvarCalendarioMes(
      {
        anoLetivo: anoAlvo,
        mesNumero: mesAlvo,
        mesNome: docMes.mesNome,
        diasLetivos: docMes.diasLetivos,
        segmento: docMes.segmento,
        eventos: novosEventos,
        arquivoOrigem: docMes.arquivoOrigem,
        dataAtualizacaoPdf: docMes.dataAtualizacaoPdf,
      },
      role
    );

    return novoEvento;
  },

  /**
   * Atualiza um evento existente dentro do documento do mês (ou move de mês se a data mudou)
   */
  async atualizarEvento(
    eventoId: string,
    dadosAtualizados: Omit<EventoCalendario, 'id'>,
    mesOriginal: number,
    anoOriginal: number,
    role: UserRole
  ): Promise<void> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação pode editar eventos do calendário.');
    }

    const { ano: novoAno, mes: novoMes, diaTexto } = extrairAnoEMesDeData(
      dadosAtualizados.dataInicio
    );
    const anoDestino = dadosAtualizados.anoLetivo || novoAno;
    const mesDestino = dadosAtualizados.mesNumero || novoMes;

    let diaFormatado = dadosAtualizados.diaTexto?.trim();
    if (!diaFormatado) {
      if (
        dadosAtualizados.dataFim &&
        dadosAtualizados.dataFim !== dadosAtualizados.dataInicio
      ) {
        const fimInfo = extrairAnoEMesDeData(dadosAtualizados.dataFim);
        diaFormatado = `${diaTexto} a ${fimInfo.diaTexto}`;
      } else {
        diaFormatado = diaTexto;
      }
    }

    const eventoEditado: EventoCalendario = {
      ...dadosAtualizados,
      id: eventoId,
      diaTexto: diaFormatado,
      mesNumero: mesDestino,
      anoLetivo: anoDestino,
      publicoAlvo: dadosAtualizados.publicoAlvo || 'Geral',
      segmento: dadosAtualizados.segmento || SEGMENTO_PADRAO,
    };

    const meses = await this.getCalendarioAnual(anoOriginal);

    if (mesOriginal === mesDestino && anoOriginal === anoDestino) {
      const docMes = meses.find((m) => m.mesNumero === mesDestino);
      if (!docMes) return;

      const listaAtualizada = docMes.eventos.map((e) =>
        e.id === eventoId ? eventoEditado : e
      );
      await this.salvarCalendarioMes(
        {
          anoLetivo: docMes.anoLetivo,
          mesNumero: docMes.mesNumero,
          mesNome: docMes.mesNome,
          diasLetivos: docMes.diasLetivos,
          segmento: docMes.segmento,
          eventos: ordenarEventosCronologicamente(listaAtualizada),
          arquivoOrigem: docMes.arquivoOrigem,
          dataAtualizacaoPdf: docMes.dataAtualizacaoPdf,
        },
        role
      );
    } else {
      // Remove do mês antigo e adiciona no mês novo
      const docAntigo = meses.find((m) => m.mesNumero === mesOriginal);
      if (docAntigo) {
        await this.salvarCalendarioMes(
          {
            anoLetivo: docAntigo.anoLetivo,
            mesNumero: docAntigo.mesNumero,
            mesNome: docAntigo.mesNome,
            diasLetivos: docAntigo.diasLetivos,
            segmento: docAntigo.segmento,
            eventos: docAntigo.eventos.filter((e) => e.id !== eventoId),
            arquivoOrigem: docAntigo.arquivoOrigem,
            dataAtualizacaoPdf: docAntigo.dataAtualizacaoPdf,
          },
          role
        );
      }

      const mesesDestino =
        anoDestino === anoOriginal ? meses : await this.getCalendarioAnual(anoDestino);
      const docNovo =
        mesesDestino.find((m) => m.mesNumero === mesDestino) ||
        criarEstruturaVaziaAno(anoDestino)[mesDestino - 1];

      await this.salvarCalendarioMes(
        {
          anoLetivo: anoDestino,
          mesNumero: mesDestino,
          mesNome: docNovo.mesNome,
          diasLetivos: docNovo.diasLetivos,
          segmento: docNovo.segmento,
          eventos: ordenarEventosCronologicamente([
            ...docNovo.eventos.filter((e) => e.id !== eventoId),
            eventoEditado,
          ]),
          arquivoOrigem: docNovo.arquivoOrigem,
          dataAtualizacaoPdf: docNovo.dataAtualizacaoPdf,
        },
        role
      );
    }
  },

  /**
   * Remove um evento de um mês específico (e também remove documento avulso legado, se existir)
   */
  async excluirEvento(
    eventoId: string,
    mesNumero: number,
    anoLetivo: number,
    role: UserRole
  ): Promise<void> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação pode excluir eventos do calendário.');
    }

    const meses = await this.getCalendarioAnual(anoLetivo);
    const docMes = meses.find((m) => m.mesNumero === mesNumero);
    if (docMes) {
      const filtrados = docMes.eventos.filter((e) => e.id !== eventoId);
      await this.salvarCalendarioMes(
        {
          anoLetivo: docMes.anoLetivo,
          mesNumero: docMes.mesNumero,
          mesNome: docMes.mesNome,
          diasLetivos: docMes.diasLetivos,
          segmento: docMes.segmento,
          eventos: filtrados,
          arquivoOrigem: docMes.arquivoOrigem,
          dataAtualizacaoPdf: docMes.dataAtualizacaoPdf,
        },
        role
      );
    }

    // Se existir documento legado avulso com esse ID no Firestore, remove também
    if (isFirebaseConfigured() && !eventoId.startsWith('calendario-')) {
      try {
        const refAvulso = doc(db, 'eventosCalendario', eventoId);
        const snap = await getDoc(refAvulso);
        if (snap.exists()) {
          await deleteDoc(refAvulso);
        }
      } catch {
        // Ignora caso não exista documento avulso
      }
    }
  },

  /**
   * Atualiza a quantidade de dias letivos de um mês específico
   */
  async atualizarDiasLetivosMes(
    anoLetivo: number,
    mesNumero: number,
    diasLetivos: number,
    role: UserRole
  ): Promise<void> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação pode atualizar os dias letivos.');
    }

    const meses = await this.getCalendarioAnual(anoLetivo);
    const docMes =
      meses.find((m) => m.mesNumero === mesNumero) ||
      criarEstruturaVaziaAno(anoLetivo)[mesNumero - 1];

    await this.salvarCalendarioMes(
      {
        anoLetivo,
        mesNumero,
        mesNome: docMes.mesNome,
        diasLetivos,
        segmento: docMes.segmento,
        eventos: docMes.eventos,
        arquivoOrigem: docMes.arquivoOrigem,
        dataAtualizacaoPdf: docMes.dataAtualizacaoPdf,
      },
      role
    );
  },
};
