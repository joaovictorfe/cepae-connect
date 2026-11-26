import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, sanitizeFirestoreData } from '../config/firebase';
import { Comunicado } from '../types/comunicado';
import { UserRole } from '../types/auth';

let comunicadosStore: Comunicado[] = [];

function parseFirestoreTimestamp(valor: any): number | null {
  if (!valor) return null;
  if (typeof valor?.toMillis === 'function') {
    return valor.toMillis();
  }
  if (typeof valor?.toDate === 'function') {
    return valor.toDate().getTime();
  }
  if (typeof valor?.seconds === 'number') {
    return valor.seconds * 1000;
  }
  if (valor instanceof Date) {
    return valor.getTime();
  }
  if (typeof valor === 'number' && valor > 0) {
    return valor;
  }
  if (typeof valor === 'string') {
    const matchBarra = valor.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (matchBarra) {
      const dia = parseInt(matchBarra[1], 10);
      const mes = parseInt(matchBarra[2], 10) - 1;
      const ano = parseInt(matchBarra[3], 10);
      return new Date(ano, mes, dia).getTime();
    }
    const parsed = Date.parse(valor);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  return null;
}

export function extrairTimestampComunicado(c: Comunicado): number {
  // 1. Prioriza atualizadoEm ou criadoEm do Firestore
  const tsAtualizado = parseFirestoreTimestamp(c.atualizadoEm);
  const tsCriado = parseFirestoreTimestamp(c.criadoEm);

  if (tsAtualizado && tsCriado) {
    return Math.max(tsAtualizado, tsCriado);
  }
  if (tsAtualizado) return tsAtualizado;
  if (tsCriado) return tsCriado;

  // 2. ID gerado via Date.now(): `com-1740000000000`
  if (c.id && c.id.startsWith('com-')) {
    const rawIdNum = Number(c.id.replace('com-', ''));
    if (!isNaN(rawIdNum) && rawIdNum > 1_000_000_000_000) {
      return rawIdNum;
    }
  }

  return 0;
}

/**
 * Formata programaticamente a data do comunicado com base em atualizadoEm ou criadoEm.
 * Retorna apenas "Hoje", "Ontem" ou "dd/mm/aaaa" (sem horário).
 */
export function formatarDataComunicado(c: Comunicado): string {
  const ts = extrairTimestampComunicado(c);
  if (!ts) {
    return 'Hoje';
  }

  const dataRef = new Date(ts);
  const agora = new Date();

  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const inicioOntem = new Date(
    agora.getFullYear(),
    agora.getMonth(),
    agora.getDate() - 1
  );
  const inicioDataRef = new Date(
    dataRef.getFullYear(),
    dataRef.getMonth(),
    dataRef.getDate()
  );

  if (inicioDataRef.getTime() === inicioHoje.getTime()) {
    return 'Hoje';
  }

  if (inicioDataRef.getTime() === inicioOntem.getTime()) {
    return 'Ontem';
  }

  const dia = String(dataRef.getDate()).padStart(2, '0');
  const mes = String(dataRef.getMonth() + 1).padStart(2, '0');
  const ano = dataRef.getFullYear();

  return `${dia}/${mes}/${ano}`;
}

export function ordenarComunicadosMaisRecentesPrimeiro(comunicados: Comunicado[]): Comunicado[] {
  return [...comunicados].sort(
    (a, b) => extrairTimestampComunicado(b) - extrairTimestampComunicado(a)
  );
}

export const comunicadosService = {
  /**
   * Busca comunicados segmentados (RN02, RN03) em ordem cronológica (mais recentes primeiro).
   * Executa consultas filtradas compatíveis com as Security Rules do Firestore:
   * - Consulta 1: escopo == 'Geral'
   * - Consulta 2: turmaId == turmaId (quando o dependente possui turma vinculada)
   */
  async getComunicados(turmaId?: string): Promise<Comunicado[]> {
    if (isFirebaseConfigured()) {
      const mapaComunicados = new Map<string, Comunicado>();

      // 1. Comunicados de escopo Geral (permitido para qualquer usuário autenticado nas rules)
      try {
        const qGeral = query(collection(db, 'comunicados'), where('escopo', '==', 'Geral'));
        const snapGeral = await getDocs(qGeral);
        for (const d of snapGeral.docs) {
          mapaComunicados.set(d.id, {
            ...(d.data() as Omit<Comunicado, 'id'>),
            id: d.id,
          });
        }
      } catch (err) {
        console.warn('Erro ao consultar comunicados gerais no Firestore:', err);
      }

      // 2. Comunicados específicos da turma do dependente ativo (RN03)
      if (turmaId) {
        const buscarComunicadosDaTurma = async () => {
          const qTurma = query(
            collection(db, 'comunicados'),
            where('turmaId', '==', turmaId)
          );
          const snapTurma = await getDocs(qTurma);
          for (const d of snapTurma.docs) {
            const raw = d.data() as Omit<Comunicado, 'id'>;
            if (raw.escopo === 'Turma' || raw.escopo === 'Geral') {
              mapaComunicados.set(d.id, {
                ...raw,
                id: d.id,
              });
            }
          }
        };

        try {
          await buscarComunicadosDaTurma();
        } catch (turmaErr: any) {
          // Se o documento /usuarios/{uid} ainda não estiver sincronizado com o turmaId atual,
          // sincroniza o turmaId do usuário autenticado e tenta novamente
          if (auth.currentUser?.uid) {
            try {
              await setDoc(
                doc(db, 'usuarios', auth.currentUser.uid),
                { turmaId },
                { merge: true }
              );
              await buscarComunicadosDaTurma();
            } catch (retryErr) {
              console.warn('Aviso ao consultar comunicados da turma:', retryErr);
            }
          }
        }

        // 3. Tenta buscar comunicados com múltiplas turmas (turmasIds array-contains) caso as rules atualizadas estejam publicadas
        try {
          const qMultiTurmas = query(
            collection(db, 'comunicados'),
            where('turmasIds', 'array-contains', turmaId)
          );
          const snapMulti = await getDocs(qMultiTurmas);
          for (const d of snapMulti.docs) {
            const raw = d.data() as Omit<Comunicado, 'id'>;
            if (raw.escopo === 'Turma') {
              mapaComunicados.set(d.id, {
                ...raw,
                id: d.id,
              });
            }
          }
        } catch {
          // Ignora silenciosamente se as rules antigas ainda não tiverem a cláusula turmasIds
        }
      }

      return ordenarComunicadosMaisRecentesPrimeiro(
        Array.from(mapaComunicados.values())
      );
    }

    if (!turmaId) {
      return ordenarComunicadosMaisRecentesPrimeiro(
        comunicadosStore.filter((c) => c.escopo === 'Geral')
      );
    }

    const filtrados = comunicadosStore.filter((c) => {
      if (c.escopo === 'Geral') return true;
      if (c.escopo === 'Turma' && turmaId) {
        if (Array.isArray(c.turmasIds) && c.turmasIds.length > 0) {
          return c.turmasIds.includes(turmaId);
        }
        return c.turmaId === turmaId;
      }
      return false;
    });

    return ordenarComunicadosMaisRecentesPrimeiro(filtrados);
  },

  /**
   * Retorna todos os comunicados (acesso da Coordenação) ordenados do mais recente ao mais antigo
   */
  async getAllComunicados(role?: UserRole): Promise<Comunicado[]> {
    if (isFirebaseConfigured()) {
      try {
        const snapshot = await getDocs(collection(db, 'comunicados'));
        const todos = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<Comunicado, 'id'>),
          id: d.id,
        }));
        return ordenarComunicadosMaisRecentesPrimeiro(todos);
      } catch (err) {
        console.warn('Erro ao consultar todos os comunicados no Firestore:', err);
        return [];
      }
    }
    return ordenarComunicadosMaisRecentesPrimeiro(comunicadosStore);
  },

  /**
   * Criação de novo comunicado (RN04)
   */
  async criarComunicado(
    comunicado: Omit<Comunicado, 'id'>,
    role: UserRole
  ): Promise<Comunicado> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para criar comunicados.');
    }

    const agoraIso = new Date().toISOString();
    const id = `com-${Date.now()}`;

    const novo: Comunicado = {
      ...comunicado,
      id,
      criadoEm: agoraIso,
      atualizadoEm: agoraIso,
    };

    if (isFirebaseConfigured()) {
      const payload = sanitizeFirestoreData({
        ...comunicado,
        id,
        criadoEm: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
      });

      await setDoc(doc(db, 'comunicados', id), payload);
      return novo;
    }

    comunicadosStore.unshift(novo);
    return novo;
  },

  /**
   * Edição de comunicado (RN04, RN08)
   */
  async atualizarComunicado(
    id: string,
    dados: Partial<Comunicado>,
    role: UserRole
  ): Promise<Comunicado> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para editar comunicados.');
    }

    if (isFirebaseConfigured()) {
      const ref = doc(db, 'comunicados', id);
      const sanitized: Record<string, any> = sanitizeFirestoreData(dados);

      // Remove atributo legado dataPublicacao caso exista no documento antigo
      sanitized.dataPublicacao = deleteField();

      // Se o escopo mudou para Geral, remove referências anteriores de turmas
      if (dados.escopo === 'Geral') {
        sanitized.turmaId = deleteField();
        sanitized.turmaNome = deleteField();
        sanitized.turmasIds = deleteField();
        sanitized.turmasNomes = deleteField();
      }

      // Se a imagem foi removida explicitamente
      if (dados.imagemUrl === null || dados.imagemUrl === '') {
        sanitized.imagemUrl = deleteField();
      }

      await updateDoc(ref, {
        ...sanitized,
        atualizadoEm: serverTimestamp(),
      });
      const snap = await getDoc(ref);
      return { id, ...(snap.data() as Omit<Comunicado, 'id'>) };
    }

    const index = comunicadosStore.findIndex((c) => c.id === id);
    if (index === -1) {
      throw new Error('Comunicado não encontrado.');
    }

    if (dados.imagemUrl === null || dados.imagemUrl === '') {
      delete comunicadosStore[index].imagemUrl;
    }

    comunicadosStore[index] = {
      ...comunicadosStore[index],
      ...dados,
      atualizadoEm: new Date().toISOString(),
    };

    return comunicadosStore[index];
  },

  /**
   * Exclusão de comunicado (RN04)
   */
  async excluirComunicado(id: string, role: UserRole): Promise<void> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para excluir comunicados.');
    }

    if (isFirebaseConfigured()) {
      await deleteDoc(doc(db, 'comunicados', id));
      return;
    }

    comunicadosStore = comunicadosStore.filter((c) => c.id !== id);
  },
};
