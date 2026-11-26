import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';
import { Contato } from '../types/contato';
import { UserRole } from '../types/auth';

let contatosStore: Contato[] = [];

export const contatosService = {
  /**
   * Retorna todos os contatos administrativos cadastrados
   */
  async getContatos(): Promise<Contato[]> {
    if (isFirebaseConfigured()) {
      try {
        const snapshot = await getDocs(collection(db, 'contatos'));
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Contato, 'id'>),
        }));
        return list.sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
      } catch (err) {
        console.warn('Erro ao consultar contatos no Firestore:', err);
        return [];
      }
    }

    return [...contatosStore].sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  },

  /**
   * RN04: Apenas a coordenação pode cadastrar novos contatos administrativos
   */
  async salvarContato(contato: Omit<Contato, 'id'>, role: UserRole): Promise<Contato> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para cadastrar contatos.');
    }

    const id = `cont-${Date.now()}`;
    const novo: Contato = {
      ...contato,
      id,
    };

    if (isFirebaseConfigured()) {
      await setDoc(doc(db, 'contatos', id), {
        ...novo,
        criadoEm: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
      });
      return novo;
    }

    contatosStore.unshift(novo);
    return novo;
  },

  /**
   * RN04: Apenas a coordenação pode editar contatos administrativos
   */
  async atualizarContato(id: string, dados: Partial<Contato>, role: UserRole): Promise<Contato> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para editar contatos.');
    }

    if (isFirebaseConfigured()) {
      const ref = doc(db, 'contatos', id);
      await updateDoc(ref, {
        ...dados,
        atualizadoEm: serverTimestamp(),
      });
      const snap = await getDoc(ref);
      return { id, ...(snap.data() as Omit<Contato, 'id'>) };
    }

    const index = contatosStore.findIndex((c) => c.id === id);
    if (index === -1) {
      throw new Error('Contato administrativo não encontrado.');
    }
    contatosStore[index] = { ...contatosStore[index], ...dados };
    return contatosStore[index];
  },

  /**
   * RN04: Apenas a coordenação pode excluir contatos administrativos
   */
  async excluirContato(id: string, role: UserRole): Promise<void> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para excluir contatos.');
    }

    if (isFirebaseConfigured()) {
      await deleteDoc(doc(db, 'contatos', id));
      return;
    }

    contatosStore = contatosStore.filter((c) => c.id !== id);
  },
};
