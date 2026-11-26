import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured, sanitizeFirestoreData } from '../config/firebase';
import { Turma } from '../types/turma';
import { UserRole } from '../types/auth';

let turmasStore: Turma[] = [];

export const turmasService = {
  async getTurmas(): Promise<Turma[]> {
    if (isFirebaseConfigured()) {
      try {
        const snapshot = await getDocs(collection(db, 'turmas'));
        return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Turma, 'id'>) }));
      } catch (err) {
        console.warn('Erro ao consultar turmas no Firestore:', err);
        return [];
      }
    }
    return turmasStore;
  },

  async getTurmaById(id: string): Promise<Turma | null> {
    if (isFirebaseConfigured()) {
      const snap = await getDoc(doc(db, 'turmas', id));
      if (snap.exists()) {
        return { id: snap.id, ...(snap.data() as Omit<Turma, 'id'>) };
      }
      return null;
    }
    return turmasStore.find((t) => t.id === id) || null;
  },

  /**
   * Busca uma turma pela identidade lógica combinada: Turma (nome) + Ano Letivo + Nível
   */
  async getTurmaPorIdentidade(nome: string, anoLetivo: number, nivel: string): Promise<Turma | null> {
    if (isFirebaseConfigured()) {
      try {
        const q = query(
          collection(db, 'turmas'),
          where('nome', '==', nome.trim()),
          where('anoLetivo', '==', anoLetivo),
          where('nivel', '==', nivel.trim())
        );
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          const d = snapshot.docs[0];
          return { id: d.id, ...(d.data() as Omit<Turma, 'id'>) };
        }
        return null;
      } catch (err) {
        console.warn('Erro ao consultar turma por identidade no Firestore:', err);
        return null;
      }
    }
    return (
      turmasStore.find(
        (t) =>
          t.nome.trim().toUpperCase() === nome.trim().toUpperCase() &&
          t.anoLetivo === anoLetivo &&
          (t.nivel || '').trim().toUpperCase() === nivel.trim().toUpperCase()
      ) || null
    );
  },

  async criarTurma(turma: Omit<Turma, 'id'> & { id?: string }, role: UserRole): Promise<Turma> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para cadastrar turmas.');
    }

    const id = turma.id || `turma-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const nova: Turma = {
      ...turma,
      id,
    };

    if (isFirebaseConfigured()) {
      await setDoc(
        doc(db, 'turmas', id),
        sanitizeFirestoreData({
          ...turma,
          criadoEm: serverTimestamp(),
          atualizadoEm: serverTimestamp(),
        })
      );
      return nova;
    }

    turmasStore.push(nova);
    return nova;
  },

  async atualizarTurma(id: string, dados: Partial<Turma>, role: UserRole): Promise<Turma> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para editar turmas.');
    }

    if (isFirebaseConfigured()) {
      const ref = doc(db, 'turmas', id);
      await updateDoc(
        ref,
        sanitizeFirestoreData({
          ...dados,
          atualizadoEm: serverTimestamp(),
        })
      );
      const atualizado = await getDoc(ref);
      return { id, ...(atualizado.data() as Omit<Turma, 'id'>) };
    }

    const index = turmasStore.findIndex((t) => t.id === id);
    if (index === -1) throw new Error('Turma não encontrada.');
    turmasStore[index] = { ...turmasStore[index], ...dados };
    return turmasStore[index];
  },

  /**
   * Remove uma turma e todos os alunos e horário vinculados a ela.
   * Apenas permitido para a Coordenação (RN04).
   */
  async excluirTurma(id: string, role: UserRole): Promise<void> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para excluir turmas.');
    }

    if (isFirebaseConfigured()) {
      // 1. Busca todos os alunos vinculados a esta turma para remoção em lote
      const alunosSnap = await getDocs(
        query(collection(db, 'alunos'), where('turmaId', '==', id))
      );

      // Prepara referências para exclusão: discentes, turma e grade de horários (RN12)
      const refsParaExcluir = alunosSnap.docs.map((d) => d.ref);
      refsParaExcluir.push(doc(db, 'turmas', id));
      refsParaExcluir.push(doc(db, 'horariosEscolares', `horario-${id}`));

      // Executa deleção em lotes de até 400 documentos (limite Firestore: 500)
      const CHUNK_SIZE = 400;
      for (let i = 0; i < refsParaExcluir.length; i += CHUNK_SIZE) {
        const chunk = refsParaExcluir.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const r of chunk) {
          batch.delete(r);
        }
        await batch.commit();
      }

      return;
    }

    const turma = turmasStore.find((t) => t.id === id);
    if (!turma) {
      throw new Error('Turma não encontrada.');
    }

    turmasStore = turmasStore.filter((t) => t.id !== id);
  },
};
