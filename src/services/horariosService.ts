import {
  collection,
  doc,
  getDocs,
  setDoc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';
import { DiaSemana, HorarioEscolar } from '../types/horarioEscolar';
import { UserRole } from '../types/auth';

/**
 * Retorna o dia da semana atual compatível com a grade escolar (Segunda a Sexta).
 * Utiliza o objeto Date() para extrair o dia da semana atual (getDay()).
 * Se hoje for fim de semana (Sábado ou Domingo), inicia na 'Segunda-feira'.
 */
export function obterDiaSemanaAtual(): DiaSemana {
  const diaSemanaIndex = new Date().getDay(); // 0 = Domingo, 1 = Segunda, 2 = Terça, 3 = Quarta, 4 = Quinta, 5 = Sexta, 6 = Sábado
  const mapaDias: Record<number, DiaSemana> = {
    1: 'Segunda-feira',
    2: 'Terça-feira',
    3: 'Quarta-feira',
    4: 'Quinta-feira',
    5: 'Sexta-feira',
  };
  return mapaDias[diaSemanaIndex] || 'Segunda-feira';
}

let horariosStore: HorarioEscolar[] = [];

export const horariosService = {
  /**
   * RN12: O Horário depende obrigatoriamente de uma Turma
   */
  async getHorarioPorTurma(turmaId: string): Promise<HorarioEscolar | null> {
    if (isFirebaseConfigured()) {
      try {
        const q = query(collection(db, 'horariosEscolares'), where('turmaId', '==', turmaId));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          const d = snapshot.docs[0];
          return { id: d.id, ...(d.data() as Omit<HorarioEscolar, 'id'>) };
        }
        return null;
      } catch (err) {
        console.warn('Erro ao consultar horários no Firestore:', err);
        return null;
      }
    }

    const horario = horariosStore.find((h) => h.turmaId === turmaId);
    return horario || null;
  },

  async salvarHorario(
    horario: Omit<HorarioEscolar, 'id'>,
    role: UserRole
  ): Promise<HorarioEscolar> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação pode salvar grades de horários.');
    }

    if (!horario.turmaId) {
      throw new Error('RN12: Vínculo de Horário obrigatório: O horário deve estar associado a uma Turma.');
    }

    const id = `horario-${horario.turmaId}`;
    const novo: HorarioEscolar = {
      ...horario,
      id,
      atualizadoEm: new Date().toISOString().split('T')[0],
    };

    if (isFirebaseConfigured()) {
      await setDoc(doc(db, 'horariosEscolares', id), {
        ...novo,
        timestampAtualizacao: serverTimestamp(),
      });
      return novo;
    }

    const index = horariosStore.findIndex((h) => h.turmaId === horario.turmaId);
    if (index >= 0) {
      horariosStore[index] = novo;
    } else {
      horariosStore.push(novo);
    }

    return novo;
  },
};
