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
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';
import { Aluno } from '../types/aluno';
import { UserRole } from '../types/auth';
import { AlunoImportado } from './studentJsonParser';

export interface StatusAcessoResponsavel {
  utilizouApp: boolean;
  dadosResponsavel?: {
    nome?: string;
    email?: string;
    telefone?: string;
    ultimoAcesso?: string;
  };
}

let alunosStore: Aluno[] = [];

export function gerarVariantesMatricula(matriculaInput: string): string[] {
  const matLimpa = (matriculaInput || '').trim();
  if (!matLimpa) return [];

  const digitos = matLimpa.replace(/\D/g, '');
  const variantes = new Set<string>([matLimpa]);

  if (digitos) {
    variantes.add(digitos);
    if (digitos.length === 10) {
      // Padrão CEPAE: X.XXX.XXX.XXX (ex: 2.022.300.120)
      const formatada10 = `${digitos[0]}.${digitos.slice(1, 4)}.${digitos.slice(4, 7)}.${digitos.slice(7, 10)}`;
      variantes.add(formatada10);
    }
  }

  return Array.from(variantes);
}

export function extrairPrimeiroNomeNormalizado(nomeCompleto?: string): string {
  if (!nomeCompleto) return '';
  const primeiro = nomeCompleto.trim().split(/\s+/)[0] || '';
  return primeiro
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

export const alunosService = {
  async getAlunos(turmaId?: string): Promise<Aluno[]> {
    if (isFirebaseConfigured()) {
      try {
        let q = query(collection(db, 'alunos'), where('ativo', '==', true));
        if (turmaId) {
          q = query(collection(db, 'alunos'), where('turmaId', '==', turmaId), where('ativo', '==', true));
        }
        const snapshot = await getDocs(q);
        return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Aluno, 'id'>) }));
      } catch (err) {
        console.warn('Erro ao consultar alunos no Firestore:', err);
        return [];
      }
    }

    if (turmaId) {
      return alunosStore.filter((a) => a.turmaId === turmaId && a.ativo);
    }
    return alunosStore.filter((a) => a.ativo);
  },

  async getAlunoByMatricula(matricula: string): Promise<Aluno | null> {
    const variantes = gerarVariantesMatricula(matricula);
    if (variantes.length === 0) return null;

    if (isFirebaseConfigured()) {
      // 1. Tenta busca direta pelo ID determinístico aluno-{matricula} ou query por variante
      for (const variante of variantes) {
        try {
          const docRef = doc(db, 'alunos', `aluno-${variante}`);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            return { id: docSnap.id, ...(docSnap.data() as Omit<Aluno, 'id'>) };
          }
        } catch {
          // Continua tentando via query caso a regra exija filtro de query
        }

        try {
          const q = query(collection(db, 'alunos'), where('matricula', '==', variante), limit(1));
          const snapshot = await getDocs(q);
          if (!snapshot.empty) {
            const d = snapshot.docs[0];
            return { id: d.id, ...(d.data() as Omit<Aluno, 'id'>) };
          }
        } catch {
          // Continua tentando próxima variante
        }
      }
      return null;
    }

    const digitosBusca = matricula.replace(/\D/g, '');
    return (
      alunosStore.find(
        (a) =>
          variantes.includes(a.matricula) ||
          (Boolean(digitosBusca) && a.matricula.replace(/\D/g, '') === digitosBusca)
      ) || null
    );
  },

  /**
   * RN11: A matrícula é chave única para autenticação e vínculo de notas
   */
  async criarAluno(aluno: Omit<Aluno, 'id'>, role: UserRole): Promise<Aluno> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para cadastrar alunos.');
    }

    if (isFirebaseConfigured()) {
      // Validação de unicidade de matrícula no Firestore (RN11)
      const existente = await this.getAlunoByMatricula(aluno.matricula);
      if (existente) {
        throw new Error('RN11: Já existe um aluno cadastrado com esta matrícula.');
      }

      const id = `aluno-${aluno.matricula}`;
      const novoAluno: Aluno = { ...aluno, id };

      await setDoc(doc(db, 'alunos', id), {
        ...aluno,
        id,
        criadoEm: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
      });

      // Atualiza a quantidade consolidada de discentes da turma
      if (aluno.turmaId) {
        try {
          const alunosSnap = await getDocs(
            query(collection(db, 'alunos'), where('turmaId', '==', aluno.turmaId), where('ativo', '==', true))
          );
          await updateDoc(doc(db, 'turmas', aluno.turmaId), {
            quantidadeAlunos: alunosSnap.size,
            atualizadoEm: serverTimestamp(),
          });
        } catch (e) {
          console.warn('Erro ao atualizar contagem de discentes na turma:', e);
        }
      }

      return novoAluno;
    }

    const jaExiste = alunosStore.some((a) => a.matricula === aluno.matricula);
    if (jaExiste) {
      throw new Error('RN11: Já existe um aluno cadastrado com esta matrícula.');
    }

    const novo: Aluno = {
      ...aluno,
      id: `aluno-${aluno.matricula}`,
    };
    alunosStore.push(novo);
    return novo;
  },

  /**
   * Exclui um aluno do sistema e atualiza a quantidade de alunos da sua turma.
   * RN04: Apenas a coordenação possui permissão para excluir alunos.
   */
  async excluirAluno(id: string, role: UserRole): Promise<void> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para excluir alunos.');
    }

    if (isFirebaseConfigured()) {
      const alunoRef = doc(db, 'alunos', id);
      const snap = await getDoc(alunoRef);
      let turmaId: string | undefined;
      if (snap.exists()) {
        turmaId = snap.data()?.turmaId;
      }

      await deleteDoc(alunoRef);

      if (turmaId) {
        try {
          const alunosRestantes = await getDocs(
            query(collection(db, 'alunos'), where('turmaId', '==', turmaId), where('ativo', '==', true))
          );
          await updateDoc(doc(db, 'turmas', turmaId), {
            quantidadeAlunos: alunosRestantes.size,
            atualizadoEm: serverTimestamp(),
          });
        } catch (e) {
          console.warn('Erro ao atualizar contagem de alunos na turma após exclusão:', e);
        }
      }
      return;
    }

    const index = alunosStore.findIndex((a) => a.id === id);
    if (index !== -1) {
      alunosStore.splice(index, 1);
    }
  },

  async atualizarAluno(id: string, dados: Partial<Aluno>, role: UserRole): Promise<Aluno> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para editar alunos.');
    }

    if (dados.matricula) {
      const matLimpa = dados.matricula.trim();
      const existente = await this.getAlunoByMatricula(matLimpa);
      if (existente && existente.id !== id) {
        throw new Error('RN11: Já existe outro aluno cadastrado com esta matrícula.');
      }
    }

    const payload: Partial<Aluno> = {
      ...dados,
      ...(dados.nomeCompleto ? { nome: dados.nomeCompleto } : {}),
    };

    if (isFirebaseConfigured()) {
      const ref = doc(db, 'alunos', id);
      await setDoc(
        ref,
        {
          ...payload,
          atualizadoEm: serverTimestamp(),
        },
        { merge: true }
      );
      const snap = await getDoc(ref);
      return { id, ...(snap.data() as Omit<Aluno, 'id'>) };
    }

    const index = alunosStore.findIndex((a) => a.id === id);
    if (index === -1) throw new Error('Aluno não encontrado.');
    alunosStore[index] = { ...alunosStore[index], ...payload };
    return alunosStore[index];
  },

  /**
   * Verifica se algum responsável realizou cadastro de conta no aplicativo
   * vinculada à matrícula/aluno.
   */
  async getStatusAcessoResponsavel(
    matricula: string,
    alunoId?: string
  ): Promise<StatusAcessoResponsavel> {
    const matLimpa = (matricula || '').trim();
    const matSemPontos = matLimpa.replace(/\D/g, '');

    if (isFirebaseConfigured()) {
      try {
        const q = query(collection(db, 'usuarios'), where('role', '==', 'responsavel'));
        const snapshot = await getDocs(q);

        for (const d of snapshot.docs) {
          const u = d.data();
          const uEmail = typeof u.email === 'string' ? u.email.toLowerCase() : '';
          const isEmailTecnico =
            uEmail.endsWith('@aluno.cepae.ufg.br') ||
            uEmail.endsWith('@acesso.cepae.ufg.br') ||
            !uEmail;

          if (u.isContaVinculada === false || isEmailTecnico) {
            continue;
          }

          const uMat = typeof u.matricula === 'string' ? u.matricula.trim() : '';
          const uMatSemPontos = uMat.replace(/\D/g, '');

          const bateuMatricula =
            Boolean(uMat) &&
            (uMat === matLimpa || (Boolean(matSemPontos) && uMatSemPontos === matSemPontos));

          const bateuMatriculasVinculadas =
            Array.isArray(u.matriculasVinculadas) &&
            u.matriculasVinculadas.some((m: any) => {
              const mStr = String(m || '').trim();
              return mStr === matLimpa || (Boolean(matSemPontos) && mStr.replace(/\D/g, '') === matSemPontos);
            });

          const bateuAlunoId = Boolean(alunoId) && u.alunoId === alunoId;

          const bateuFilhos =
            Array.isArray(u.filhos) &&
            u.filhos.some(
              (f: any) =>
                (Boolean(alunoId) && f.id === alunoId) ||
                (Boolean(f.matricula) &&
                  (f.matricula === matLimpa ||
                    (Boolean(matSemPontos) && String(f.matricula).replace(/\D/g, '') === matSemPontos)))
            );

          if (bateuMatricula || bateuMatriculasVinculadas || bateuAlunoId || bateuFilhos) {
            let ultimoAcessoStr: string | undefined = undefined;
            if (u.atualizadoEm) {
              if (typeof u.atualizadoEm.toDate === 'function') {
                ultimoAcessoStr = u.atualizadoEm.toDate().toLocaleDateString('pt-BR');
              } else if (typeof u.atualizadoEm === 'string') {
                ultimoAcessoStr = u.atualizadoEm;
              }
            }

            return {
              utilizouApp: true,
              dadosResponsavel: {
                nome: u.nome || 'Responsável Cadastrado',
                email: u.email || '',
                telefone: u.telefone || '',
                ultimoAcesso: ultimoAcessoStr,
              },
            };
          }
        }

        return { utilizouApp: false };
      } catch (err) {
        console.warn('Erro ao consultar status de acesso do responsável no Firestore:', err);
        return { utilizouApp: false };
      }
    }

    return { utilizouApp: false };
  },

  async getResponsaveisDiretorio(): Promise<ResponsavelDiretorio[]> {
    const todosAlunos = await this.getAlunos();
    const mapa = new Map<string, ResponsavelDiretorio>();

    for (const aluno of todosAlunos) {
      const nomeResp = aluno.responsavelNome || 'Responsável';
      const partes = nomeResp.trim().split(/\s+/);
      const iniciais =
        partes.length > 1
          ? `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase()
          : (partes[0] ? partes[0].slice(0, 2).toUpperCase() : 'RP');

      if (!mapa.has(nomeResp)) {
        mapa.set(nomeResp, {
          id: `resp-${aluno.id}`,
          iniciais,
          nome: nomeResp,
          filhos: [],
          telefone: aluno.responsavelContato || '',
          email: '',
        });
      }

      const item = mapa.get(nomeResp)!;
      item.filhos.push({
        nome: aluno.nomeCompleto,
        turma: aluno.turmaNome || 'Turma',
      });
    }

    if (isFirebaseConfigured()) {
      try {
        const uSnap = await getDocs(query(collection(db, 'usuarios'), where('role', '==', 'responsavel')));
        for (const uDoc of uSnap.docs) {
          const uData = uDoc.data();
          const nomeResp = uData.nome || 'Responsável';
          if (mapa.has(nomeResp)) {
            const item = mapa.get(nomeResp)!;
            if (uData.email) item.email = uData.email;
            if (uData.telefone) item.telefone = uData.telefone;
          }
        }
      } catch (err) {
        console.warn('Erro ao sincronizar usuários com responsáveis:', err);
      }
    }

    return Array.from(mapa.values());
  },

  /**
   * Retorna exclusivamente a lista de responsáveis que já criaram conta na plataforma
   * (possuem registro em /usuarios com role === 'responsavel' e e-mail válido)
   */
  async getResponsaveisQueAcessaram(): Promise<ResponsavelDiretorio[]> {
    if (isFirebaseConfigured()) {
      try {
        const q = query(collection(db, 'usuarios'), where('role', '==', 'responsavel'));
        const uSnap = await getDocs(q);

        if (!uSnap.empty) {
          const todosAlunos = await this.getAlunos();
          const resultado: ResponsavelDiretorio[] = [];

          for (const uDoc of uSnap.docs) {
            const u = uDoc.data();
            const uEmail = typeof u.email === 'string' ? u.email.toLowerCase() : '';
            const isEmailTecnico =
              uEmail.endsWith('@aluno.cepae.ufg.br') ||
              uEmail.endsWith('@acesso.cepae.ufg.br') ||
              !uEmail;

            if (u.isContaVinculada === false || isEmailTecnico) {
              continue;
            }

            const nomeResp = (u.nome || 'Responsável').trim();
            const partes = nomeResp.split(/\s+/);
            const iniciais =
              partes.length > 1
                ? `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase()
                : (partes[0] ? partes[0].slice(0, 2).toUpperCase() : 'RP');

            const filhosMap = new Map<string, { nome: string; turma: string }>();

            if (Array.isArray(u.filhos)) {
              for (const f of u.filhos) {
                if (f && f.nome) {
                  filhosMap.set(f.nome, {
                    nome: f.nome,
                    turma: f.turmaNome || f.turma || 'CEPAE',
                  });
                }
              }
            }

            // Busca cruzada com alunos cadastrados
            const matLimpa = (u.matricula || '').trim();
            const matsVinculadas: string[] = Array.isArray(u.matriculasVinculadas)
              ? u.matriculasVinculadas
              : [];
            for (const al of todosAlunos) {
              const bateuMatricula =
                (matLimpa && al.matricula === matLimpa) ||
                matsVinculadas.includes(al.matricula);
              const bateuId = u.alunoId && al.id === u.alunoId;
              const bateuNome =
                al.responsavelNome &&
                al.responsavelNome.trim().toLowerCase() === nomeResp.toLowerCase();

              if (bateuMatricula || bateuId || bateuNome) {
                if (!filhosMap.has(al.nomeCompleto)) {
                  filhosMap.set(al.nomeCompleto, {
                    nome: al.nomeCompleto,
                    turma: al.turmaNome || 'CEPAE',
                  });
                }
              }
            }

            if (filhosMap.size === 0 && u.alunoNome) {
              filhosMap.set(u.alunoNome, {
                nome: u.alunoNome,
                turma: u.turmaNome || 'CEPAE',
              });
            }

            let ultimoAcessoStr: string | undefined = undefined;
            if (u.atualizadoEm) {
              if (typeof u.atualizadoEm.toDate === 'function') {
                ultimoAcessoStr = u.atualizadoEm.toDate().toLocaleDateString('pt-BR');
              } else if (typeof u.atualizadoEm === 'string') {
                ultimoAcessoStr = u.atualizadoEm;
              }
            }

            let tel = u.telefone || '';
            if (!tel) {
              const alMatch = todosAlunos.find(
                (a) => a.matricula === u.matricula || a.responsavelNome === nomeResp
              );
              if (alMatch?.responsavelContato) {
                tel = alMatch.responsavelContato;
              }
            }

            resultado.push({
              id: uDoc.id,
              iniciais,
              nome: nomeResp,
              filhos: Array.from(filhosMap.values()),
              telefone: tel || '',
              email: u.email || '',
              ultimoAcesso: ultimoAcessoStr,
            });
          }

          return resultado;
        }
      } catch (err) {
        console.warn('Erro ao consultar responsáveis que acessaram no Firestore:', err);
      }
    }

    return [];
  },

  /**
   * Sincroniza alunos importados (a partir de extração de PDF) com a Turma.
   * RN04: Apenas coordenação pode sincronizar alunos.
   * RN11: A matrícula é a chave única para identificação lógica.
   * - Se o aluno existir no Firestore: reutiliza o alunoId e atualiza o turmaId.
   * - Se o aluno não existir: cria novo documento de Aluno associado à Turma.
   */
  async sincronizarAlunosTurma(
    turmaId: string,
    alunosImportados: AlunoImportado[],
    role: UserRole,
    turmaNome?: string
  ): Promise<SincronizacaoAlunosResult> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para sincronizar alunos.');
    }

    const resultado: SincronizacaoAlunosResult = {
      total: alunosImportados.length,
      criados: 0,
      reutilizados: 0,
      falhas: [],
      alunosProcessados: [],
    };

    // Deduplicação lógica por matrícula no lote recebido
    const mapaUnicos = new Map<string, AlunoImportado>();
    for (const item of alunosImportados) {
      const mat = item.matricula?.trim();
      if (!mat) {
        resultado.falhas.push({
          matricula: 'indefinida',
          erro: `Aluno sem matrícula válida: ${item.nome || 'Sem nome'}`,
        });
        continue;
      }
      if (!mapaUnicos.has(mat)) {
        mapaUnicos.set(mat, item);
      }
    }

    if (isFirebaseConfigured()) {
      const batch = writeBatch(db);
      let operacoesNoBatch = 0;

      for (const [matricula, item] of mapaUnicos.entries()) {
        try {
          const existente = await this.getAlunoByMatricula(matricula);
          if (existente) {
            // Reutiliza alunoId existente e vincula à nova turma
            const alunoRef = doc(db, 'alunos', existente.id);
            batch.update(alunoRef, {
              turmaId,
              turmaNome: turmaNome || existente.turmaNome || '',
              ativo: true,
              atualizadoEm: serverTimestamp(),
            });
            operacoesNoBatch++;
            resultado.reutilizados++;
            resultado.alunosProcessados.push({
              alunoId: existente.id,
              matricula,
              status: 'reutilizado',
            });
          } else {
            // Cria novo documento de aluno usando o identificador determinístico aluno-{matricula}
            const novoId = `aluno-${matricula}`;
            const alunoRef = doc(db, 'alunos', novoId);
            batch.set(alunoRef, {
              id: novoId,
              matricula,
              nomeCompleto: item.nome.trim().toUpperCase(),
              turmaId,
              turmaNome: turmaNome || '',
              ativo: true,
              criadoEm: serverTimestamp(),
              atualizadoEm: serverTimestamp(),
            });
            operacoesNoBatch++;
            resultado.criados++;
            resultado.alunosProcessados.push({
              alunoId: novoId,
              matricula,
              status: 'criado',
            });
          }
        } catch (err: any) {
          resultado.falhas.push({
            matricula,
            erro: err?.message || 'Erro ao sincronizar discente no Firestore',
          });
        }
      }

      if (operacoesNoBatch > 0) {
        // Atualiza a quantidade consolidada de discentes da turma no Firestore
        const turmaRef = doc(db, 'turmas', turmaId);
        const totalAlunosTurma = resultado.criados + resultado.reutilizados;
        batch.update(turmaRef, {
          quantidadeAlunos: totalAlunosTurma,
          atualizadoEm: serverTimestamp(),
        });

        await batch.commit();
      }

      return resultado;
    }

    // Modo Mock / Persistência Local em Memória
    for (const [matricula, item] of mapaUnicos.entries()) {
      const index = alunosStore.findIndex((a) => a.matricula === matricula);
      if (index !== -1) {
        const existente = alunosStore[index];
        alunosStore[index] = {
          ...existente,
          turmaId,
          turmaNome: turmaNome || existente.turmaNome,
          ativo: true,
          atualizadoEm: new Date().toISOString(),
        };
        resultado.reutilizados++;
        resultado.alunosProcessados.push({
          alunoId: existente.id,
          matricula,
          status: 'reutilizado',
        });
      } else {
        const novoId = `aluno-${matricula}`;
        const novoAluno: Aluno = {
          id: novoId,
          matricula,
          nomeCompleto: item.nome.trim().toUpperCase(),
          turmaId,
          turmaNome,
          ativo: true,
          criadoEm: new Date().toISOString(),
          atualizadoEm: new Date().toISOString(),
        };
        alunosStore.push(novoAluno);
        resultado.criados++;
        resultado.alunosProcessados.push({
          alunoId: novoId,
          matricula,
          status: 'criado',
        });
      }
    }

    return resultado;
  },
};

export interface SincronizacaoAlunosResult {
  total: number;
  criados: number;
  reutilizados: number;
  falhas: { matricula: string; erro: string }[];
  alunosProcessados: { alunoId: string; matricula: string; status: 'criado' | 'reutilizado' }[];
}

export interface ResponsavelDiretorio {
  id: string;
  iniciais: string;
  nome: string;
  filhos: { nome: string; turma: string }[];
  telefone: string;
  email: string;
  ultimoAcesso?: string;
}


