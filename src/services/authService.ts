import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  deleteUser,
  signOut,
  sendPasswordResetEmail,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  collection,
  query,
  where,
  getDocs,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, sanitizeFirestoreData } from '../config/firebase';
import {
  ResponsavelLoginPayload,
  CoordenacaoLoginPayload,
  LoginPayload,
  UserSession,
  FilhoVinculado,
  RegistrarResponsavelPayload,
  VincularFilhoPayload,
} from '../types/auth';
import { UsuarioFirestore } from '../types/usuario';
import { Aluno } from '../types/aluno';
import {
  alunosService,
  gerarVariantesMatricula,
  extrairPrimeiroNomeNormalizado,
} from './alunosService';

let currentSession: UserSession | null = null;

/**
 * Converte um registro de Aluno em FilhoVinculado completo
 */
function alunoParaFilhoVinculado(aluno: Aluno): FilhoVinculado {
  return {
    id: aluno.id,
    nome: aluno.nomeCompleto || aluno.nome || 'Estudante',
    matricula: aluno.matricula,
    turmaId: aluno.turmaId,
    turmaNome: aluno.turmaNome || 'CEPAE',
  };
}

/**
 * Converte códigos e mensagens de erro do Firebase Auth e Cloud Firestore
 * em mensagens amigáveis, claras e em português para os usuários do CEPAE Connect.
 */
export function traduzirErroAuth(
  erro: unknown,
  mensagemPadrao = 'Não foi possível concluir a operação de autenticação.'
): string {
  if (!erro) return mensagemPadrao;

  const code = (
    typeof erro === 'object' && erro !== null && 'code' in erro
      ? String((erro as any).code)
      : ''
  ).toLowerCase();
  const rawMsg = (erro instanceof Error ? erro.message : typeof erro === 'string' ? erro : '').trim();
  const msgLower = rawMsg.toLowerCase();

  // Erros de permissão do Firestore ou propagação de token assíncrono
  if (
    code === 'permission-denied' ||
    msgLower.includes('missing or insufficient permissions') ||
    msgLower.includes('insufficient permission') ||
    msgLower.includes('permission-denied') ||
    msgLower.includes('unauthenticated')
  ) {
    return 'Permissão insuficiente ou a sessão expirou. Por favor, tente novamente em alguns instantes.';
  }

  // Erros de credencial e senha
  if (
    code === 'auth/wrong-password' ||
    code === 'auth/invalid-credential' ||
    code === 'auth/user-mismatch' ||
    msgLower.includes('invalid-credential') ||
    msgLower.includes('wrong-password')
  ) {
    return 'E-mail ou senha incorretos. Verifique os dados digitados e tente novamente.';
  }

  // Erros de e-mail existente
  if (
    code === 'auth/email-already-in-use' ||
    msgLower.includes('email-already-in-use') ||
    msgLower.includes('email already in use')
  ) {
    return 'Este endereço de e-mail já está cadastrado em outra conta. Faça login com seu e-mail e senha ou informe outro e-mail.';
  }

  // Formato inválido de e-mail
  if (
    code === 'auth/invalid-email' ||
    msgLower.includes('invalid-email') ||
    msgLower.includes('invalid email')
  ) {
    return 'O formato do endereço de e-mail informado é inválido.';
  }

  // Senha fraca
  if (
    code === 'auth/weak-password' ||
    msgLower.includes('weak-password') ||
    msgLower.includes('weak password')
  ) {
    return 'A senha escolhida é muito fraca. Digite pelo menos 6 caracteres.';
  }

  // Usuário não encontrado
  if (
    code === 'auth/user-not-found' ||
    msgLower.includes('user-not-found') ||
    msgLower.includes('user not found')
  ) {
    return 'Usuário não encontrado. Verifique o e-mail ou cadastre-se.';
  }

  // Erros de conexão / rede
  if (
    code === 'auth/network-request-failed' ||
    code === 'unavailable' ||
    msgLower.includes('network request failed') ||
    msgLower.includes('network-request-failed') ||
    msgLower.includes('failed to fetch') ||
    msgLower.includes('offline') ||
    msgLower.includes('timeout')
  ) {
    return 'Falha na conexão com a internet. Verifique sua rede e tente novamente.';
  }

  // Limite de tentativas
  if (
    code === 'auth/too-many-requests' ||
    msgLower.includes('too-many-requests') ||
    msgLower.includes('too many requests')
  ) {
    return 'Muitas tentativas consecutivas. Aguarde cerca de 1 minuto antes de tentar novamente.';
  }

  // Operação não permitida
  if (
    code === 'auth/operation-not-allowed' ||
    msgLower.includes('operation-not-allowed')
  ) {
    return 'O método de autenticação não está habilitado no servidor. Contate a coordenação.';
  }

  // Se a mensagem já for amigável em português e não contiver rastros de erro técnico em inglês
  const isMensagemTecnicaIngles =
    msgLower.includes('firebase:') ||
    msgLower.includes('error (') ||
    msgLower.includes('auth/') ||
    msgLower.includes('firestore') ||
    msgLower.includes('permission');

  if (rawMsg && !isMensagemTecnicaIngles && /[a-záéíóúãõç]/i.test(rawMsg)) {
    return rawMsg;
  }

  return mensagemPadrao;
}

export const authService = {
  /**
   * Busca um aluno pela matrícula garantindo compatibilidade com regras de segurança do Firestore
   */
  async buscarAlunoComContexto(uid: string, matriculaInput: string, matriculaAnterior?: string): Promise<Aluno | null> {
    const variantes = gerarVariantesMatricula(matriculaInput);
    if (variantes.length === 0) return null;

    if (!isFirebaseConfigured()) {
      return alunosService.getAlunoByMatricula(matriculaInput);
    }

    // Tenta buscar diretamente primeiro (compatível com as novas rules)
    const direto = await alunosService.getAlunoByMatricula(matriculaInput);
    if (direto) return direto;

    // Fallback de compatibilidade caso as rules antigas (que exigem getUserData().matricula == resource.data.matricula) estejam ativas
    const userDocRef = doc(db, 'usuarios', uid);
    for (const variante of variantes) {
      try {
        await setDoc(userDocRef, { matricula: variante }, { merge: true });
        const encontrado = await alunosService.getAlunoByMatricula(variante);
        if (encontrado) {
          return encontrado;
        }
      } catch {
        // Continua tentando próxima variante
      }
    }

    // Restaura matrícula anterior se não encontrou
    if (matriculaAnterior) {
      try {
        await setDoc(userDocRef, { matricula: matriculaAnterior }, { merge: true });
      } catch {
        // Ignora erro de restauração
      }
    }

    return null;
  },

  /**
   * Login unificado utilizando Firebase Authentication e Cloud Firestore:
   * 1. Se o identificador contiver '@': autentica conta de Coordenação ou conta de Responsável já cadastrada (E-mail + Senha).
   * 2. Se não contiver '@': valida Matrícula + PRIMEIRO NOME EM MAIÚSCULO e inicia sessão temporária de acesso ao aluno.
   */
  async login(payload: LoginPayload): Promise<UserSession> {
    const { identificador, senha } = payload;
    const idLimpo = identificador.trim();
    const senhaLimpa = senha.trim();

    if (!idLimpo || !senhaLimpa) {
      throw new Error('Identificador e senha são obrigatórios.');
    }

    const isEmailLogin = idLimpo.includes('@');

    // =========================================================================
    // FLUXO 1: LOGIN POR E-MAIL E SENHA (Coordenação ou Responsável Cadastrado)
    // =========================================================================
    if (isEmailLogin) {
      const email = idLimpo.toLowerCase();

      if (isFirebaseConfigured()) {
        try {
          const userCredential = await signInWithEmailAndPassword(auth, email, senhaLimpa);
          const uid = userCredential.user.uid;

          const userDocRef = doc(db, 'usuarios', uid);
          const userDocSnap = await getDoc(userDocRef);

          const dadosUsuario: UsuarioFirestore | null = userDocSnap.exists()
            ? (userDocSnap.data() as UsuarioFirestore)
            : null;

          // Regra estrita: apenas contas configuradas manualmente no Firebase Console
          // com is_admin === true são consideradas perfil de Coordenação.
          const isCoord = dadosUsuario?.is_admin === true;

          if (isCoord) {
            const sessaoCoord: UserSession = {
              uid,
              role: 'coordenacao',
              is_admin: true,
              isContaVinculada: true,
              nome: dadosUsuario?.nome || userCredential.user.displayName || 'Coordenação CEPAE',
              email: dadosUsuario?.email || userCredential.user.email || email,
              telefone: dadosUsuario?.telefone || '',
            };

            try {
              await setDoc(
                userDocRef,
                sanitizeFirestoreData({
                  ...sessaoCoord,
                  atualizadoEm: serverTimestamp(),
                }),
                { merge: true }
              );
            } catch (e) {
              console.warn('Aviso ao sincronizar perfil da coordenação:', e);
            }

            currentSession = sessaoCoord;
            return currentSession;
          }

          // É um Responsável cadastrado entrando com E-mail + Senha
          const filhosSalvos: FilhoVinculado[] = Array.isArray(dadosUsuario?.filhos)
            ? [...dadosUsuario!.filhos]
            : [];

          // Enriquecer dados dos filhos (garantindo turmaId, turmaNome e matrícula atualizados)
          const filhosEnriquecidos: FilhoVinculado[] = [];
          for (const f of filhosSalvos) {
            if (f.matricula || f.id) {
              const matBusca = f.matricula || f.id.replace(/^aluno-/, '');
              const al = await this.buscarAlunoComContexto(uid, matBusca, dadosUsuario?.matricula);
              if (al) {
                filhosEnriquecidos.push(alunoParaFilhoVinculado(al));
                continue;
              }
            }
            filhosEnriquecidos.push(f);
          }

          // Caso não tivesse array filhos mas tivesse matrícula direta
          if (filhosEnriquecidos.length === 0 && dadosUsuario?.matricula) {
            const al = await this.buscarAlunoComContexto(uid, dadosUsuario.matricula);
            if (al) {
              filhosEnriquecidos.push(alunoParaFilhoVinculado(al));
            }
          }

          // Define o filho ativo (mantém o último selecionado ou pega o primeiro da lista)
          const filhoAtivo =
            filhosEnriquecidos.find(
              (f) => f.id === dadosUsuario?.alunoId || (Boolean(f.matricula) && f.matricula === dadosUsuario?.matricula)
            ) || filhosEnriquecidos[0];

          const matriculasVinculadas = Array.from(
            new Set(
              filhosEnriquecidos
                .map((f) => f.matricula)
                .filter((m): m is string => Boolean(m))
            )
          );

          const sessaoResponsavel: UserSession = {
            uid,
            role: 'responsavel',
            is_admin: false,
            isContaVinculada: true,
            nome: dadosUsuario?.nome || userCredential.user.displayName || 'Responsável',
            email: dadosUsuario?.email || email,
            telefone: dadosUsuario?.telefone || '',
            alunoId: filhoAtivo?.id || dadosUsuario?.alunoId,
            alunoNome: filhoAtivo?.nome || dadosUsuario?.alunoNome,
            matricula: filhoAtivo?.matricula || dadosUsuario?.matricula,
            turmaId: filhoAtivo?.turmaId || dadosUsuario?.turmaId,
            turmaNome: filhoAtivo?.turmaNome || dadosUsuario?.turmaNome,
            filhos: filhosEnriquecidos,
            matriculasVinculadas,
          };

          try {
            await setDoc(
              userDocRef,
              sanitizeFirestoreData({
                ...sessaoResponsavel,
                atualizadoEm: serverTimestamp(),
              }),
              { merge: true }
            );
          } catch (setErr) {
            console.warn('Aviso ao sincronizar /usuarios no login do responsável:', setErr);
          }

          currentSession = sessaoResponsavel;
          return currentSession;
        } catch (firebaseError: any) {
          throw new Error(traduzirErroAuth(firebaseError, 'Erro ao realizar login com e-mail.'));
        }
      }

      // Modo Mock / Contingência (quando Firebase não está configurado): usuários criados são sempre 'responsavel'
      currentSession = {
        uid: `resp-${email}`,
        role: 'responsavel',
        is_admin: false,
        isContaVinculada: true,
        nome: 'Responsável',
        email,
        filhos: [],
      };
      return currentSession;
    }

    // =========================================================================
    // FLUXO 2: ACESSO RÁPIDO POR MATRÍCULA + PRIMEIRO NOME EM MAIÚSCULO (RN06)
    // Sessão temporária de consulta aos dados do filho (sem conta pessoal ainda)
    // =========================================================================
    const digitosMatricula = idLimpo.replace(/\D/g, '') || idLimpo.replace(/[^a-zA-Z0-9]/g, '');
    if (!digitosMatricula) {
      throw new Error('Informe um número de matrícula válido.');
    }

    const senhaDigitadaNorm = extrairPrimeiroNomeNormalizado(senhaLimpa);
    if (!senhaDigitadaNorm) {
      throw new Error('Informe o primeiro nome do estudante em maiúsculo como senha.');
    }

    if (isFirebaseConfigured()) {
      const emailTecnico = `${digitosMatricula}@acesso.cepae.ufg.br`;
      const chaveAcessoTemp = process.env.EXPO_PUBLIC_TEMP_AUTH_KEY || 'Cepae#Acesso';
      const senhaTecnica = `${chaveAcessoTemp}#${digitosMatricula}`;

      let uidTecnico = '';
      try {
        try {
          const cred = await signInWithEmailAndPassword(auth, emailTecnico, senhaTecnica);
          uidTecnico = cred.user.uid;
        } catch (signInErr: any) {
          if (
            signInErr.code === 'auth/user-not-found' ||
            signInErr.code === 'auth/invalid-credential'
          ) {
            const novoCred = await createUserWithEmailAndPassword(auth, emailTecnico, senhaTecnica);
            uidTecnico = novoCred.user.uid;
          } else {
            throw signInErr;
          }
        }

        // Busca o aluno no Firestore usando a matrícula (com ou sem pontos)
        const aluno = await this.buscarAlunoComContexto(uidTecnico, idLimpo);
        if (!aluno || aluno.ativo === false) {
          try {
            await deleteDoc(doc(db, 'usuarios', uidTecnico));
            if (auth.currentUser) await deleteUser(auth.currentUser);
          } catch {
            // Ignora erro de limpeza
          }
          await signOut(auth);
          throw new Error('Matrícula não encontrada. Verifique o número da matrícula do estudante.');
        }

        // Valida se a senha digitada corresponde ao PRIMEIRO NOME do aluno (ou senhaAcesso)
        const primeiroNomeAluno = extrairPrimeiroNomeNormalizado(aluno.nomeCompleto || aluno.nome);
        const senhaAcessoNorm = aluno.senhaAcesso
          ? extrairPrimeiroNomeNormalizado(aluno.senhaAcesso)
          : '';

        const senhaValida =
          senhaDigitadaNorm === primeiroNomeAluno ||
          (Boolean(senhaAcessoNorm) && senhaDigitadaNorm === senhaAcessoNorm);

        if (!senhaValida) {
          try {
            await deleteDoc(doc(db, 'usuarios', uidTecnico));
            if (auth.currentUser) await deleteUser(auth.currentUser);
          } catch {
            // Ignora erro de limpeza
          }
          await signOut(auth);
          throw new Error(
            'Credenciais incorretas. A senha de acesso rápido deve ser o primeiro nome do estudante.'
          );
        }

        const filho = alunoParaFilhoVinculado(aluno);

        const sessaoTemporaria: UserSession = {
          uid: uidTecnico,
          role: 'responsavel',
          is_admin: false,
          isContaVinculada: false, // Acesso temporário (não criou conta de responsável ainda)
          nome: aluno.responsavelNome || 'Responsável',
          email: '',
          telefone: aluno.responsavelContato || '',
          matricula: aluno.matricula,
          turmaId: aluno.turmaId,
          turmaNome: aluno.turmaNome,
          alunoId: aluno.id,
          alunoNome: aluno.nomeCompleto || aluno.nome,
          filhos: [filho],
          matriculasVinculadas: [aluno.matricula],
        };

        // Atualiza contexto técnico em /usuarios/{uidTecnico} para que as rules do Firestore
        // permitam ler comunicados da turma e boletim desta matrícula durante a sessão aberta
        try {
          const userDocRef = doc(db, 'usuarios', uidTecnico);
          await setDoc(
            userDocRef,
            sanitizeFirestoreData({
              uid: uidTecnico,
              role: 'responsavel',
              is_admin: false,
              isContaVinculada: false,
              email: emailTecnico,
              matricula: aluno.matricula,
              turmaId: aluno.turmaId,
              turmaNome: aluno.turmaNome,
              alunoId: aluno.id,
              alunoNome: aluno.nomeCompleto || aluno.nome,
              matriculasVinculadas: [aluno.matricula],
              atualizadoEm: serverTimestamp(),
            }),
            { merge: true }
          );
        } catch (ctxErr) {
          console.warn('Aviso ao gravar contexto de sessão temporária:', ctxErr);
        }

        currentSession = sessaoTemporaria;
        return currentSession;
      } catch (err: any) {
        throw new Error(
          traduzirErroAuth(err, 'Não foi possível validar a matrícula e o nome do estudante.')
        );
      }
    }

    // Modo Mock Local para Matrícula + Primeiro Nome
    const alunoLocal = await alunosService.getAlunoByMatricula(idLimpo);
    if (alunoLocal) {
      const primeiroNomeLocal = extrairPrimeiroNomeNormalizado(alunoLocal.nomeCompleto || alunoLocal.nome);
      if (senhaDigitadaNorm !== primeiroNomeLocal) {
        throw new Error('Credenciais incorretas. Utilize o primeiro nome do estudante em maiúsculo.');
      }
      const filho = alunoParaFilhoVinculado(alunoLocal);
      currentSession = {
        uid: `temp-${alunoLocal.matricula}`,
        role: 'responsavel',
        is_admin: false,
        isContaVinculada: false,
        nome: alunoLocal.responsavelNome || 'Responsável',
        email: '',
        telefone: alunoLocal.responsavelContato || '',
        matricula: alunoLocal.matricula,
        turmaId: alunoLocal.turmaId,
        turmaNome: alunoLocal.turmaNome,
        alunoId: alunoLocal.id,
        alunoNome: alunoLocal.nomeCompleto,
        filhos: [filho],
        matriculasVinculadas: [alunoLocal.matricula],
      };
      return currentSession;
    }

    throw new Error('Matrícula não encontrada.');
  },

  /**
   * Cria a conta definitiva do Responsável a partir da aba Perfil (Nome, Telefone, E-mail e Senha),
   * mantendo o filho atual vinculado e habilitando persistência de login + múltiplos filhos.
   */
  async registrarContaResponsavel(
    payload: RegistrarResponsavelPayload,
    sessaoAtual: UserSession
  ): Promise<UserSession> {
    const nomeLimpo = payload.nome.trim();
    const telefoneLimpo = payload.telefone.trim();
    const emailLimpo = payload.email.trim().toLowerCase();
    const senhaLimpa = payload.senha.trim();

    if (!nomeLimpo) {
      throw new Error('Por favor, informe seu nome completo.');
    }
    if (!emailLimpo || !emailLimpo.includes('@')) {
      throw new Error('Por favor, informe um endereço de e-mail válido.');
    }
    if (emailLimpo.endsWith('@aluno.cepae.ufg.br') || emailLimpo.endsWith('@acesso.cepae.ufg.br')) {
      throw new Error('Utilize seu e-mail pessoal para criar sua conta de responsável.');
    }
    if (senhaLimpa.length < 6) {
      throw new Error('A senha deve ter pelo menos 6 caracteres.');
    }

    const filhosIniciais: FilhoVinculado[] =
      sessaoAtual.filhos && sessaoAtual.filhos.length > 0
        ? [...sessaoAtual.filhos]
        : sessaoAtual.alunoId && sessaoAtual.alunoNome
        ? [
            {
              id: sessaoAtual.alunoId,
              nome: sessaoAtual.alunoNome,
              matricula: sessaoAtual.matricula,
              turmaId: sessaoAtual.turmaId,
              turmaNome: sessaoAtual.turmaNome,
            },
          ]
        : [];

    if (isFirebaseConfigured()) {
      const uidTemporario = !sessaoAtual.isContaVinculada ? sessaoAtual.uid : null;

      try {
        let uidConta = '';
        let filhosExistentes: FilhoVinculado[] = [];

        try {
          const userCredential = await createUserWithEmailAndPassword(auth, emailLimpo, senhaLimpa);
          uidConta = userCredential.user.uid;
          // Força a atualização do token do usuário recém-criado para sincronizar imediatamente com o Firestore
          await userCredential.user.getIdToken(true);
        } catch (createErr: any) {
          if (createErr.code === 'auth/email-already-in-use') {
            // Se o responsável já tinha conta com esse e-mail e informou a senha correta,
            // autentica na conta existente e mescla o filho atual automaticamente!
            try {
              const existingCred = await signInWithEmailAndPassword(auth, emailLimpo, senhaLimpa);
              uidConta = existingCred.user.uid;
              await existingCred.user.getIdToken(true);
              const existingSnap = await getDoc(doc(db, 'usuarios', uidConta));
              if (existingSnap.exists()) {
                const existingData = existingSnap.data() as UsuarioFirestore;
                if (Array.isArray(existingData.filhos)) {
                  filhosExistentes = existingData.filhos;
                }
              }
            } catch (signErr: any) {
              if (
                signErr.code === 'auth/wrong-password' ||
                signErr.code === 'auth/invalid-credential'
              ) {
                throw new Error(
                  'Este e-mail já está cadastrado com outra senha. Faça login com seu e-mail ou informe a senha correta da sua conta existente.'
                );
              }
              throw new Error(
                'Este e-mail já está cadastrado. Caso já possua conta, faça login com seu e-mail e senha.'
              );
            }
          } else if (createErr.code === 'auth/invalid-email') {
            throw new Error('O endereço de e-mail informado é inválido.');
          } else if (createErr.code === 'auth/weak-password') {
            throw new Error('A senha escolhida é muito fraca. Utilize ao menos 6 caracteres.');
          } else {
            throw new Error(traduzirErroAuth(createErr, 'Não foi possível cadastrar seu e-mail e senha.'));
          }
        }

        // Mescla filhos existentes com o filho da sessão atual sem duplicar
        const mapaFilhos = new Map<string, FilhoVinculado>();
        for (const f of [...filhosExistentes, ...filhosIniciais]) {
          const chave = f.matricula || f.id;
          if (chave && !mapaFilhos.has(chave)) {
            mapaFilhos.set(chave, f);
          }
        }
        const filhosFinais = Array.from(mapaFilhos.values());
        const filhoAtivo = filhosIniciais[0] || filhosFinais[0];
        const matriculasVinculadas = Array.from(
          new Set(
            filhosFinais
              .map((f) => f.matricula)
              .filter((m): m is string => Boolean(m))
          )
        );

        const novaSessao: UserSession = {
          uid: uidConta,
          role: 'responsavel',
          is_admin: false,
          isContaVinculada: true,
          nome: nomeLimpo,
          email: emailLimpo,
          telefone: telefoneLimpo,
          alunoId: filhoAtivo?.id || sessaoAtual.alunoId,
          alunoNome: filhoAtivo?.nome || sessaoAtual.alunoNome,
          matricula: filhoAtivo?.matricula || sessaoAtual.matricula,
          turmaId: filhoAtivo?.turmaId || sessaoAtual.turmaId,
          turmaNome: filhoAtivo?.turmaNome || sessaoAtual.turmaNome,
          filhos: filhosFinais,
          matriculasVinculadas,
        };

        // Gravação segura no Firestore com tolerância à propagação assíncrona do token de autenticação
        let gravouComSucesso = false;
        let ultimoErroGravacao: any = null;

        for (let tentativa = 1; tentativa <= 3; tentativa++) {
          try {
            if (auth.currentUser) {
              await auth.currentUser.getIdToken(tentativa > 1);
            }
            await setDoc(
              doc(db, 'usuarios', uidConta),
              sanitizeFirestoreData({
                ...novaSessao,
                criadoEm: serverTimestamp(),
                atualizadoEm: serverTimestamp(),
              }),
              { merge: true }
            );
            gravouComSucesso = true;
            break;
          } catch (writeErr: any) {
            ultimoErroGravacao = writeErr;
            const strErro = String(writeErr?.message || writeErr?.code || '').toLowerCase();
            if (
              strErro.includes('permission') ||
              strErro.includes('insufficient') ||
              strErro.includes('unauthenticated') ||
              writeErr?.code === 'permission-denied'
            ) {
              // Aguarda curto intervalo para propagação do token no Firestore SDK e tenta novamente
              await new Promise((resolve) => setTimeout(resolve, 350 * tentativa));
              continue;
            }
            throw writeErr;
          }
        }

        if (!gravouComSucesso) {
          throw ultimoErroGravacao;
        }

        // Limpeza segura da sessão temporária anterior em /usuarios (apenas se uid for diferente)
        if (uidTemporario && uidTemporario !== uidConta) {
          try {
            await deleteDoc(doc(db, 'usuarios', uidTemporario));
          } catch (delErr) {
            console.warn('Aviso ao limpar documento temporário após criação de conta:', delErr);
          }
        }

        currentSession = novaSessao;
        return currentSession;
      } catch (err: any) {
        throw new Error(
          traduzirErroAuth(err, 'Não foi possível concluir a ativação da sua conta de responsável.')
        );
      }
    }

    // Modo Mock Local
    const novaSessaoLocal: UserSession = {
      ...sessaoAtual,
      uid: `resp-${emailLimpo}`,
      isContaVinculada: true,
      nome: nomeLimpo,
      email: emailLimpo,
      telefone: telefoneLimpo,
      filhos: filhosIniciais,
    };
    currentSession = novaSessaoLocal;
    return currentSession;
  },

  /**
   * Vincula um novo filho à conta do responsável validando Matrícula + PRIMEIRO NOME EM MAIÚSCULO
   */
  async vincularFilho(
    payload: VincularFilhoPayload,
    sessaoAtual: UserSession
  ): Promise<UserSession> {
    const matLimpa = payload.matricula.trim();
    const nomeLimpo = payload.primeiroNome.trim();

    if (!matLimpa || !nomeLimpo) {
      throw new Error('Informe a matrícula e o primeiro nome do estudante em maiúsculo.');
    }

    const aluno = await this.buscarAlunoComContexto(
      sessaoAtual.uid,
      matLimpa,
      sessaoAtual.matricula
    );

    if (!aluno || aluno.ativo === false) {
      throw new Error('Nenhum estudante ativo foi encontrado com esta matrícula.');
    }

    const primeiroNomeDigitado = extrairPrimeiroNomeNormalizado(nomeLimpo);
    const primeiroNomeAluno = extrairPrimeiroNomeNormalizado(aluno.nomeCompleto || aluno.nome);
    const senhaCustomizada = aluno.senhaAcesso
      ? extrairPrimeiroNomeNormalizado(aluno.senhaAcesso)
      : '';

    const nomeConfere =
      primeiroNomeDigitado === primeiroNomeAluno ||
      (Boolean(senhaCustomizada) && primeiroNomeDigitado === senhaCustomizada);

    if (!nomeConfere) {
      // Restaura a matrícula ativa no documento do usuário caso tenha sido alterada na busca
      if (isFirebaseConfigured() && sessaoAtual.matricula) {
        try {
          await setDoc(
            doc(db, 'usuarios', sessaoAtual.uid),
            { matricula: sessaoAtual.matricula },
            { merge: true }
          );
        } catch {
          // Ignora
        }
      }
      throw new Error(
        'O primeiro nome informado não confere com a matrícula digitada. Verifique os dados do estudante.'
      );
    }

    const filhosAtuais = Array.isArray(sessaoAtual.filhos) ? [...sessaoAtual.filhos] : [];
    const jaVinculado = filhosAtuais.some(
      (f) => f.id === aluno.id || (Boolean(f.matricula) && f.matricula === aluno.matricula)
    );

    if (jaVinculado) {
      throw new Error(`${aluno.nomeCompleto} já está vinculado(a) ao seu perfil.`);
    }

    const novoFilho = alunoParaFilhoVinculado(aluno);
    const filhosAtualizados = [...filhosAtuais, novoFilho];
    const matriculasVinculadas = Array.from(
      new Set(
        filhosAtualizados
          .map((f) => f.matricula)
          .filter((m): m is string => Boolean(m))
      )
    );

    // Mantém o filho ativo atual (ou seleciona o novo se não havia nenhum ativo)
    const sessaoAtualizada: UserSession = {
      ...sessaoAtual,
      alunoId: sessaoAtual.alunoId || novoFilho.id,
      alunoNome: sessaoAtual.alunoNome || novoFilho.nome,
      matricula: sessaoAtual.matricula || novoFilho.matricula,
      turmaId: sessaoAtual.turmaId || novoFilho.turmaId,
      turmaNome: sessaoAtual.turmaNome || novoFilho.turmaNome,
      filhos: filhosAtualizados,
      matriculasVinculadas,
    };

    if (isFirebaseConfigured()) {
      try {
        await setDoc(
          doc(db, 'usuarios', sessaoAtual.uid),
          sanitizeFirestoreData({
            ...sessaoAtualizada,
            atualizadoEm: serverTimestamp(),
          }),
          { merge: true }
        );
      } catch (err) {
        throw new Error(traduzirErroAuth(err, 'Não foi possível salvar o vínculo do novo estudante.'));
      }
    }

    currentSession = sessaoAtualizada;
    return currentSession;
  },

  /**
   * Alterna qual filho vinculado está ativo na visualização do aplicativo
   * (atualiza boletim, horários e comunicados da turma correspondente)
   */
  async selecionarFilhoAtivo(
    filhoIdOuMatricula: string,
    sessaoAtual: UserSession
  ): Promise<UserSession> {
    const filhos = Array.isArray(sessaoAtual.filhos) ? [...sessaoAtual.filhos] : [];
    const index = filhos.findIndex(
      (f) => f.id === filhoIdOuMatricula || f.matricula === filhoIdOuMatricula
    );

    if (index === -1) {
      throw new Error('Estudante não encontrado na sua lista de dependentes.');
    }

    let filhoSelecionado = { ...filhos[index] };

    // Se faltar turmaId ou matrícula em registros antigos, busca no cadastro de alunos
    if (!filhoSelecionado.turmaId || !filhoSelecionado.matricula) {
      const matBusca = filhoSelecionado.matricula || filhoSelecionado.id.replace(/^aluno-/, '');
      const al = await this.buscarAlunoComContexto(
        sessaoAtual.uid,
        matBusca,
        sessaoAtual.matricula
      );
      if (al) {
        filhoSelecionado = alunoParaFilhoVinculado(al);
        filhos[index] = filhoSelecionado;
      }
    }

    const sessaoAtualizada: UserSession = {
      ...sessaoAtual,
      alunoId: filhoSelecionado.id,
      alunoNome: filhoSelecionado.nome,
      matricula: filhoSelecionado.matricula,
      turmaId: filhoSelecionado.turmaId,
      turmaNome: filhoSelecionado.turmaNome,
      filhos,
    };

    if (isFirebaseConfigured()) {
      try {
        await setDoc(
          doc(db, 'usuarios', sessaoAtual.uid),
          sanitizeFirestoreData({
            alunoId: sessaoAtualizada.alunoId,
            alunoNome: sessaoAtualizada.alunoNome,
            matricula: sessaoAtualizada.matricula,
            turmaId: sessaoAtualizada.turmaId,
            turmaNome: sessaoAtualizada.turmaNome,
            filhos: sessaoAtualizada.filhos,
            atualizadoEm: serverTimestamp(),
          }),
          { merge: true }
        );
      } catch (err) {
        console.warn('Erro ao atualizar filho ativo no Firestore:', err);
      }
    }

    currentSession = sessaoAtualizada;
    return currentSession;
  },

  async loginResponsavel(payload: ResponsavelLoginPayload): Promise<UserSession> {
    return this.login({
      identificador: payload.matricula,
      senha: payload.senhaPrimeiroNome,
    });
  },

  async loginCoordenacao(payload: CoordenacaoLoginPayload): Promise<UserSession> {
    return this.login({
      identificador: payload.email,
      senha: payload.senha,
    });
  },

  async logout(): Promise<void> {
    if (isFirebaseConfigured()) {
      try {
        const currentUser = auth.currentUser;
        const isSessaoTemporaria =
          currentSession?.isContaVinculada === false ||
          Boolean(currentUser?.email?.toLowerCase().endsWith('@acesso.cepae.ufg.br'));

        if (currentUser && isSessaoTemporaria) {
          try {
            await deleteDoc(doc(db, 'usuarios', currentUser.uid));
          } catch {
            // Ignora falha ao excluir doc temporário
          }
          try {
            await deleteUser(currentUser);
          } catch {
            // Ignora falha ao excluir usuário temporário
          }
        }

        await signOut(auth);
      } catch (e) {
        console.warn('Erro ao deslogar no Firebase Auth:', e);
      }
    }
    currentSession = null;
  },

  async recuperarSenha(identificador: string): Promise<void> {
    const idLimpo = identificador.trim();
    if (!idLimpo) {
      throw new Error('Informe o seu e-mail cadastrado para recuperar a senha.');
    }

    if (!idLimpo.includes('@')) {
      throw new Error(
        'Se você ainda não criou uma conta com e-mail, sua senha de acesso é o PRIMEIRO NOME do aluno em letras maiúsculas. Caso já tenha criado conta, digite seu e-mail.'
      );
    }

    if (isFirebaseConfigured()) {
      try {
        await sendPasswordResetEmail(auth, idLimpo.toLowerCase());
        return;
      } catch (err: any) {
        throw new Error(
          traduzirErroAuth(err, 'Não foi possível enviar o e-mail de recuperação de senha.')
        );
      }
    }

    return Promise.resolve();
  },

  async atualizarPerfil(
    uid: string,
    dados: { nome?: string; email?: string; telefone?: string }
  ): Promise<void> {
    if (isFirebaseConfigured()) {
      try {
        const userDocRef = doc(db, 'usuarios', uid);
        await setDoc(
          userDocRef,
          sanitizeFirestoreData({
            ...dados,
            atualizadoEm: serverTimestamp(),
          }),
          { merge: true }
        );
      } catch (err: any) {
        throw new Error(traduzirErroAuth(err, 'Não foi possível atualizar seus dados de contato.'));
      }
    }
    if (currentSession && currentSession.uid === uid) {
      currentSession = {
        ...currentSession,
        ...dados,
      };
    }
  },

  async getCurrentSession(): Promise<UserSession | null> {
    return currentSession;
  },
};
