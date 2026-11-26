/**
 * src/services/importacaoTurmasService.ts
 * Serviço orquestrador da importação em lote de Turmas e Alunos a partir de arquivo JSON.
 *
 * Responsabilidades:
 * 1. Identificar combinações únicas de Turma + Ano + Nível.
 * 2. Criar turmas inexistentes ou reutilizar turmas existentes no Firestore.
 * 3. Identificar discentes pela matrícula lógica (preservando pontos).
 * 4. Criar discentes novos e atualizar existentes (tratando progressão de ano letivo e transferências).
 * 5. Associar cada discente à sua respectiva turma.
 * 6. Atualizar a quantidade consolidada de discentes em cada turma.
 * 7. Reportar progresso detalhado em tempo real para a interface de usuário.
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../config/firebase';
import { Turma } from '../types/turma';
import { Aluno } from '../types/aluno';
import { UserRole } from '../types/auth';
import { AlunoImportado } from './studentJsonParser';
import { turmasService } from './turmasService';
import { alunosService } from './alunosService';

export interface ImportacaoProgress {
  etapa: 1 | 2 | 3 | 4; // 1: Turmas, 2: Discentes, 3: Associação/Gravação, 4: Concluído
  tituloEtapa: string;
  mensagem: string;
  turmasIdentificadas: number;
  turmasProcessadas: number;
  alunosTotal: number;
  alunosProcessados: number;
  alunosNovos: number;
  alunosExistentes: number;
  percentual: number; // 0 a 100
}

export interface ImportacaoResultado {
  sucesso: boolean;
  turmasIdentificadas: number;
  turmasCriadas: number;
  turmasReutilizadas: number;
  alunosTotal: number;
  alunosNovos: number;
  alunosAtualizados: number;
  alunosInalterados: number;
  turmasNomes: string[];
}

/**
 * Constrói a chave lógica da turma: Turma + Ano + Nível
 * Garante que variações de caixa alta/baixa ou espaços sejam normalizadas.
 */
export function buildTurmaIdentityKey(nome: string, anoLetivo: number, nivel: string): string {
  return `${nome.trim().toUpperCase()}__${anoLetivo}__${nivel.trim().toUpperCase()}`;
}

export const importacaoTurmasService = {
  /**
   * Executa o processo completo de importação de turmas e alunos com relatório de progresso.
   */
  async importarTurmasEAlunos(
    alunosImportados: AlunoImportado[],
    onProgress?: (progress: ImportacaoProgress) => void,
    role: UserRole = 'coordenacao'
  ): Promise<ImportacaoResultado> {
    if (role !== 'coordenacao') {
      throw new Error('RN04: Apenas a coordenação possui permissão para realizar importação de turmas e alunos.');
    }

    if (!alunosImportados || alunosImportados.length === 0) {
      throw new Error('Nenhum discente válido foi fornecido para importação.');
    }

    // Auto-validação e auto-correção de sessão e permissões no Firebase
    if (isFirebaseConfigured()) {
      if (!auth.currentUser) {
        throw new Error(
          'Sessão não autenticada no Firebase Authentication. Por favor, encerre a sessão e realize login novamente com seu e-mail institucional.'
        );
      }

      const userDocRef = doc(db, 'usuarios', auth.currentUser.uid);
      const userDocSnap = await getDoc(userDocRef);
      if (!userDocSnap.exists() || userDocSnap.data()?.is_admin !== true) {
        throw new Error(
          'RN04: Apenas contas de coordenação (is_admin = true no Firebase) podem importar turmas e alunos.'
        );
      }
    }

    // ============================================================
    // ETAPA 1: IDENTIFICAÇÃO E CRIAÇÃO/REUTILIZAÇÃO DAS TURMAS
    // ============================================================
    onProgress?.({
      etapa: 1,
      tituloEtapa: 'Identificando turmas...',
      mensagem: 'Mapeando combinações únicas de Turma, Ano e Nível no arquivo...',
      turmasIdentificadas: 0,
      turmasProcessadas: 0,
      alunosTotal: alunosImportados.length,
      alunosProcessados: 0,
      alunosNovos: 0,
      alunosExistentes: 0,
      percentual: 5,
    });

    // 1.1 Extrair combinações únicas de Turma + Ano + Nível
    const uniqueTurmasMap = new Map<string, { nome: string; anoLetivo: number; nivel: string }>();
    for (const a of alunosImportados) {
      const key = buildTurmaIdentityKey(a.turma, a.anoLetivo, a.nivel);
      if (!uniqueTurmasMap.has(key)) {
        uniqueTurmasMap.set(key, {
          nome: a.turma.trim(),
          anoLetivo: a.anoLetivo,
          nivel: a.nivel.trim(),
        });
      }
    }

    const totalTurmasIdentificadas = uniqueTurmasMap.size;

    onProgress?.({
      etapa: 1,
      tituloEtapa: 'Processando turmas...',
      mensagem: `${totalTurmasIdentificadas} turma(s) identificada(s). Consultando existência no sistema...`,
      turmasIdentificadas: totalTurmasIdentificadas,
      turmasProcessadas: 0,
      alunosTotal: alunosImportados.length,
      alunosProcessados: 0,
      alunosNovos: 0,
      alunosExistentes: 0,
      percentual: 15,
    });

    // 1.2 Pré-carregar todas as turmas para evitar queries redundantes
    const todasTurmasAtuais = await turmasService.getTurmas();
    const existingTurmaByKey = new Map<string, Turma>();
    for (const t of todasTurmasAtuais) {
      if (t.nome && t.anoLetivo && t.nivel) {
        const k = buildTurmaIdentityKey(t.nome, t.anoLetivo, t.nivel);
        existingTurmaByKey.set(k, t);
      }
    }

    const turmaKeyToId = new Map<string, string>();
    const turmaKeyToNome = new Map<string, string>();
    let turmasCriadas = 0;
    let turmasReutilizadas = 0;
    let turmasProcessadasCount = 0;

    for (const [key, tInfo] of uniqueTurmasMap.entries()) {
      let turmaId: string;
      const turmaExistente = existingTurmaByKey.get(key);

      if (turmaExistente) {
        turmaId = turmaExistente.id;
        turmasReutilizadas++;
      } else {
        const novaTurma = await turmasService.criarTurma(
          {
            nome: tInfo.nome,
            anoLetivo: tInfo.anoLetivo,
            nivel: tInfo.nivel,
            ativo: true,
            quantidadeAlunos: 0,
          },
          'coordenacao'
        );
        turmaId = novaTurma.id;
        turmasCriadas++;
        // Atualiza cache local
        existingTurmaByKey.set(key, novaTurma);
      }

      turmaKeyToId.set(key, turmaId);
      turmaKeyToNome.set(key, tInfo.nome);
      turmasProcessadasCount++;

      onProgress?.({
        etapa: 1,
        tituloEtapa: 'Processando turmas...',
        mensagem: `Turmas: ${turmasProcessadasCount} de ${totalTurmasIdentificadas} processadas (${turmasCriadas} novas, ${turmasReutilizadas} reutilizadas).`,
        turmasIdentificadas: totalTurmasIdentificadas,
        turmasProcessadas: turmasProcessadasCount,
        alunosTotal: alunosImportados.length,
        alunosProcessados: 0,
        alunosNovos: 0,
        alunosExistentes: 0,
        percentual: Math.round(15 + (turmasProcessadasCount / totalTurmasIdentificadas) * 15),
      });
    }

    // ============================================================
    // ETAPA 2: VERIFICAÇÃO E PROCESSAMENTO DOS ALUNOS
    // ============================================================
    onProgress?.({
      etapa: 2,
      tituloEtapa: 'Verificando alunos...',
      mensagem: 'Consultando matrículas existentes no banco de dados...',
      turmasIdentificadas: totalTurmasIdentificadas,
      turmasProcessadas: turmasProcessadasCount,
      alunosTotal: alunosImportados.length,
      alunosProcessados: 0,
      alunosNovos: 0,
      alunosExistentes: 0,
      percentual: 35,
    });

    // 2.1 Deduplicação lógica por matrícula no próprio lote recebido
    const mapaAlunosPorMatricula = new Map<string, AlunoImportado>();
    for (const item of alunosImportados) {
      const mat = item.matricula.trim();
      if (!mapaAlunosPorMatricula.has(mat)) {
        mapaAlunosPorMatricula.set(mat, item);
      }
    }

    const totalAlunosUnicos = mapaAlunosPorMatricula.size;

    // 2.2 Pré-carregar alunos existentes para garantir O(1) e evitar centenas de requisições
    const todosAlunosExistentes = await alunosService.getAlunos();
    const existingAlunosByMatricula = new Map<string, Aluno>();
    for (const al of todosAlunosExistentes) {
      if (al.matricula) {
        existingAlunosByMatricula.set(al.matricula.trim(), al);
      }
    }

    let alunosNovosCount = 0;
    let alunosExistentesCount = 0;
    let alunosVerificadosCount = 0;

    for (const [matricula] of mapaAlunosPorMatricula.entries()) {
      if (existingAlunosByMatricula.has(matricula)) {
        alunosExistentesCount++;
      } else {
        alunosNovosCount++;
      }
      alunosVerificadosCount++;

      if (alunosVerificadosCount % 20 === 0 || alunosVerificadosCount === totalAlunosUnicos) {
        onProgress?.({
          etapa: 2,
          tituloEtapa: 'Verificando alunos...',
          mensagem: `Verificados ${alunosVerificadosCount} de ${totalAlunosUnicos} discentes (${alunosExistentesCount} existentes, ${alunosNovosCount} novos).`,
          turmasIdentificadas: totalTurmasIdentificadas,
          turmasProcessadas: turmasProcessadasCount,
          alunosTotal: totalAlunosUnicos,
          alunosProcessados: alunosVerificadosCount,
          alunosNovos: alunosNovosCount,
          alunosExistentes: alunosExistentesCount,
          percentual: Math.round(35 + (alunosVerificadosCount / totalAlunosUnicos) * 20),
        });
      }
    }

    // ============================================================
    // ETAPA 3: ASSOCIAÇÃO DOS ALUNOS ÀS TURMAS E GRAVAÇÃO
    // ============================================================
    onProgress?.({
      etapa: 3,
      tituloEtapa: 'Associando alunos às turmas...',
      mensagem: 'Gravando dados e vinculando turmas...',
      turmasIdentificadas: totalTurmasIdentificadas,
      turmasProcessadas: turmasProcessadasCount,
      alunosTotal: totalAlunosUnicos,
      alunosProcessados: 0,
      alunosNovos: alunosNovosCount,
      alunosExistentes: alunosExistentesCount,
      percentual: 60,
    });

    let alunosAtualizadosCount = 0;
    let alunosInalteradosCount = 0;
    let gravadosCount = 0;

    // Prepara operações de gravação
    interface OpGravacao {
      tipo: 'set' | 'update';
      docId: string;
      dados: Record<string, any>;
    }

    const operacoes: OpGravacao[] = [];

    for (const [matricula, item] of mapaAlunosPorMatricula.entries()) {
      const turmaKey = buildTurmaIdentityKey(item.turma, item.anoLetivo, item.nivel);
      const targetTurmaId = turmaKeyToId.get(turmaKey);
      const targetTurmaNome = turmaKeyToNome.get(turmaKey) || item.turma;

      if (!targetTurmaId) {
        continue;
      }

      const existente = existingAlunosByMatricula.get(matricula);

      if (!existente) {
        // Aluno novo: Cria documento determinístico aluno-{matricula}
        const docId = `aluno-${matricula}`;
        operacoes.push({
          tipo: 'set',
          docId,
          dados: {
            id: docId,
            matricula,
            nomeCompleto: item.nome.trim().toUpperCase(),
            turmaId: targetTurmaId,
            turmaNome: targetTurmaNome,
            anoLetivo: item.anoLetivo,
            ativo: true,
            criadoEm: serverTimestamp(),
            atualizadoEm: serverTimestamp(),
          },
        });
      } else {
        // Aluno existente: analisa ano letivo e turma
        const anoAtualAluno = existente.anoLetivo ?? 0;

        if (item.anoLetivo > anoAtualAluno) {
          // Progressão de ano letivo
          operacoes.push({
            tipo: 'update',
            docId: existente.id,
            dados: {
              anoLetivo: item.anoLetivo,
              turmaId: targetTurmaId,
              turmaNome: targetTurmaNome,
              nomeCompleto: item.nome.trim().toUpperCase(),
              ativo: true,
              atualizadoEm: serverTimestamp(),
            },
          });
          alunosAtualizadosCount++;
        } else if (item.anoLetivo === anoAtualAluno) {
          // Mesmo ano letivo: verifica mudança de turma
          if (existente.turmaId !== targetTurmaId) {
            operacoes.push({
              tipo: 'update',
              docId: existente.id,
              dados: {
                turmaId: targetTurmaId,
                turmaNome: targetTurmaNome,
                nomeCompleto: item.nome.trim().toUpperCase(),
                ativo: true,
                atualizadoEm: serverTimestamp(),
              },
            });
            alunosAtualizadosCount++;
          } else {
            alunosInalteradosCount++;
          }
        } else {
          // Ano importado é anterior ao ano atual do discente: preservar registro mais recente
          alunosInalteradosCount++;
        }
      }
    }

    // Execução das gravações em lotes (Firestore WriteBatch de até 250 operações por lote)
    const BATCH_SIZE = 250;
    if (isFirebaseConfigured()) {
      for (let i = 0; i < operacoes.length; i += BATCH_SIZE) {
        const chunk = operacoes.slice(i, i + BATCH_SIZE);
        const batch = writeBatch(db);

        for (const op of chunk) {
          const docRef = doc(db, 'alunos', op.docId);
          if (op.tipo === 'set') {
            batch.set(docRef, op.dados);
          } else {
            batch.update(docRef, op.dados);
          }
        }

        await batch.commit();
        gravadosCount += chunk.length;

        onProgress?.({
          etapa: 3,
          tituloEtapa: 'Associando alunos às turmas...',
          mensagem: `Gravando discentes: ${gravadosCount} de ${operacoes.length}...`,
          turmasIdentificadas: totalTurmasIdentificadas,
          turmasProcessadas: turmasProcessadasCount,
          alunosTotal: totalAlunosUnicos,
          alunosProcessados: gravadosCount,
          alunosNovos: alunosNovosCount,
          alunosExistentes: alunosExistentesCount,
          percentual: Math.round(60 + (gravadosCount / (operacoes.length || 1)) * 30),
        });
      }
    } else {
      // Modo Mock Local
      for (const op of operacoes) {
        if (op.tipo === 'set') {
          await alunosService.criarAluno(
            {
              matricula: op.dados.matricula,
              nomeCompleto: op.dados.nomeCompleto,
              turmaId: op.dados.turmaId,
              turmaNome: op.dados.turmaNome,
              anoLetivo: op.dados.anoLetivo,
              ativo: true,
            },
            'coordenacao'
          );
        } else {
          await alunosService.atualizarAluno(op.docId, op.dados, 'coordenacao');
        }
        gravadosCount++;
      }
    }

    // ============================================================
    // ETAPA 4: RECALCULAR QUANTIDADE DE ALUNOS NAS TURMAS
    // ============================================================
    onProgress?.({
      etapa: 4,
      tituloEtapa: 'Finalizando cadastro...',
      mensagem: 'Atualizando quantitativo consolidado das turmas...',
      turmasIdentificadas: totalTurmasIdentificadas,
      turmasProcessadas: turmasProcessadasCount,
      alunosTotal: totalAlunosUnicos,
      alunosProcessados: totalAlunosUnicos,
      alunosNovos: alunosNovosCount,
      alunosExistentes: alunosExistentesCount,
      percentual: 95,
    });

    // Recalcula quantidade de alunos para cada turma afetada
    const todasTurmasIds = Array.from(new Set(turmaKeyToId.values()));
    const todosAlunosAtualizados = await alunosService.getAlunos();

    for (const tId of todasTurmasIds) {
      const totalAlunosTurma = todosAlunosAtualizados.filter(
        (al) => al.turmaId === tId && al.ativo !== false
      ).length;

      try {
        await turmasService.atualizarTurma(tId, { quantidadeAlunos: totalAlunosTurma }, 'coordenacao');
      } catch (err) {
        console.warn(`Erro ao atualizar quantidadeAlunos da turma ${tId}:`, err);
      }
    }

    // Sucesso final
    onProgress?.({
      etapa: 4,
      tituloEtapa: 'Concluído!',
      mensagem: 'Importação concluída com sucesso!',
      turmasIdentificadas: totalTurmasIdentificadas,
      turmasProcessadas: turmasProcessadasCount,
      alunosTotal: totalAlunosUnicos,
      alunosProcessados: totalAlunosUnicos,
      alunosNovos: alunosNovosCount,
      alunosExistentes: alunosExistentesCount,
      percentual: 100,
    });

    return {
      sucesso: true,
      turmasIdentificadas: totalTurmasIdentificadas,
      turmasCriadas,
      turmasReutilizadas,
      alunosTotal: totalAlunosUnicos,
      alunosNovos: alunosNovosCount,
      alunosAtualizados: alunosAtualizadosCount,
      alunosInalterados: alunosInalteradosCount,
      turmasNomes: Array.from(uniqueTurmasMap.values()).map((t) => t.nome),
    };
  },
};
