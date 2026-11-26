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
import { Boletim } from '../types/boletim';
import { UserRole } from '../types/auth';

let boletinsStore: Boletim[] = [];

export const boletinsService = {
  /**
   * RN01 & RN05: Cada responsável só acessa os dados e o boletim vinculados à matrícula do dependente
   */
  async getBoletimPorMatricula(
    matriculaSolicitante: string,
    role: UserRole,
    matriculaAlunoLogado?: string
  ): Promise<Boletim | null> {
    if (role === 'responsavel') {
      if (matriculaSolicitante !== matriculaAlunoLogado) {
        throw new Error(
          'RN01/RN05: Violação de acesso: Responsável só pode consultar o boletim do seu próprio dependente.'
        );
      }
    }

    if (isFirebaseConfigured()) {
      try {
        const q = query(collection(db, 'boletins'), where('matricula', '==', matriculaSolicitante));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          const d = snapshot.docs[0];
          return { id: d.id, ...(d.data() as Omit<Boletim, 'id'>) };
        }
        return null;
      } catch (err) {
        console.warn('Erro ao consultar boletim no Firestore:', err);
        return null;
      }
    }

    const boletim = boletinsStore.find((b) => b.matricula === matriculaSolicitante);
    return boletim || null;
  },

  async getBoletinsPorMatricula(
    matriculaSolicitante: string,
    role: UserRole,
    matriculaAlunoLogado?: string
  ): Promise<Boletim[]> {
    if (role === 'responsavel') {
      if (matriculaSolicitante !== matriculaAlunoLogado) {
        throw new Error(
          'RN01/RN05: Violação de acesso: Responsável só pode consultar o boletim do seu próprio dependente.'
        );
      }
    }

    if (isFirebaseConfigured()) {
      try {
        const q = query(collection(db, 'boletins'), where('matricula', '==', matriculaSolicitante));
        const snapshot = await getDocs(q);
        return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Boletim, 'id'>) }));
      } catch (err) {
        console.warn('Erro ao consultar boletins no Firestore:', err);
        return [];
      }
    }

    return boletinsStore.filter((b) => b.matricula === matriculaSolicitante);
  },

  /**
   * RN04 & RN09: Processamento e upload de boletins pela coordenação vinculado à matrícula
   */
  async salvarBoletim(
    boletim: Omit<Boletim, 'id' | 'atualizadoEm'>,
    role: UserRole
  ): Promise<Boletim> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para processar boletins.');
    }

    const id = `bol-${boletim.matricula}`;
    const dataHoje = new Date().toISOString().split('T')[0];
    const novo: Boletim = {
      ...boletim,
      id,
      atualizadoEm: dataHoje,
    };

    if (isFirebaseConfigured()) {
      await setDoc(doc(db, 'boletins', id), {
        ...novo,
        timestampAtualizacao: serverTimestamp(),
      });
      return novo;
    }

    const index = boletinsStore.findIndex((b) => b.matricula === boletim.matricula);
    if (index >= 0) {
      boletinsStore[index] = novo;
    } else {
      boletinsStore.push(novo);
    }

    return novo;
  },
};
