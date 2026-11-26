import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';

export async function runDatabaseSeed(): Promise<{ success: boolean; message: string }> {
  if (!isFirebaseConfigured()) {
    return {
      success: false,
      message: 'Firebase não está configurado. Preencha as variáveis em .env antes de executar o seed.',
    };
  }

  try {
    console.log('[Seed] Iniciando população de dados no Firestore...');

    // 1. Turmas
    const turmas = [
      {
        id: 'turma-6b',
        nome: '6º Ano B',
        anoLetivo: 2026,
        nivel: 'Fundamental',
        turno: 'Matutino',
        sala: 'Sala 14 - Bloco C',
        quantidadeAlunos: 32,
        ativo: true,
        horarioPdf: 'horario_6anoB_2026.pdf',
        horarioData: 'Atualizado em 10 Fev 2026',
        notasPdf: 'notas_6anoB_1bimestre.pdf',
        notasData: 'Atualizado em 15 Mai 2026',
      },
      {
        id: 'turma-1a',
        nome: '1º Ano A',
        anoLetivo: 2026,
        nivel: 'Fundamental',
        turno: 'Matutino',
        sala: 'Sala 03 - Bloco A',
        quantidadeAlunos: 25,
        ativo: true,
        horarioPdf: 'horario_1anoA_2026.pdf',
        horarioData: 'Atualizado em 05 Fev 2026',
        notasPdf: 'notas_1anoA_1bimestre.pdf',
        notasData: 'Atualizado em 10 Mai 2026',
      },
      {
        id: 'turma-3emc',
        nome: '3º Ano Médio C',
        anoLetivo: 2026,
        nivel: 'Médio',
        turno: 'Vespertino',
        sala: 'Sala 22 - Bloco D',
        quantidadeAlunos: 40,
        ativo: true,
        horarioPdf: 'horario_3anoC_2026.pdf',
        horarioData: 'Atualizado em 08 Fev 2026',
        notasPdf: 'notas_3anoC_1bimestre.pdf',
        notasData: 'Atualizado em 20 Mai 2026',
      },
    ];

    for (const t of turmas) {
      await setDoc(doc(db, 'turmas', t.id), {
        ...t,
        atualizadoEm: serverTimestamp(),
      });
    }
    console.log('[Seed] Turmas criadas.');

    // 2. Alunos (RN11)
    const alunos = [
      {
        id: 'aluno-2026001',
        matricula: '2026001',
        nomeCompleto: 'LUCAS SILVA PEREIRA',
        turmaId: 'turma-6b',
        turmaNome: '6º Ano B',
        responsavelNome: 'Sônia Maria Pereira',
        responsavelContato: '(62) 99888-7766',
        ativo: true,
      },
      {
        id: 'aluno-2026002',
        matricula: '2026002',
        nomeCompleto: 'BEATRIZ SOUZA SANTOS',
        turmaId: 'turma-6b',
        turmaNome: '6º Ano B',
        responsavelNome: 'Carlos Eduardo Santos',
        responsavelContato: '(62) 99777-6655',
        ativo: true,
      },
      {
        id: 'aluno-2026003',
        matricula: '2026003',
        nomeCompleto: 'PEDRO COSTA',
        turmaId: 'turma-6b',
        turmaNome: '6º Ano B',
        responsavelNome: 'Mariana Costa',
        responsavelContato: '(62) 99999-0001',
        ativo: true,
      },
      {
        id: 'aluno-2026004',
        matricula: '2026004',
        nomeCompleto: 'ANA COSTA',
        turmaId: 'turma-1a',
        turmaNome: '1º Ano A',
        responsavelNome: 'Mariana Costa',
        responsavelContato: '(62) 99999-0001',
        ativo: true,
      },
    ];

    for (const a of alunos) {
      await setDoc(doc(db, 'alunos', a.id), {
        ...a,
        criadoEm: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
      });
    }
    console.log('[Seed] Alunos criados.');

    // 3. Comunicados (RN02 & RN03)
    const comunicados = [
      {
        id: 'com-1',
        titulo: 'Suspensão de aulas - Manutenção emergencial',
        conteudo:
          'Informamos que devido a um reparo na rede hidráulica do campus Samambaia, as atividades letivas presenciais de hoje estão suspensas no período matutino e vespertino.',
        data: 'Hoje, 08:30',
        prioridade: 'Urgente',
        escopo: 'Geral',
        autorNome: 'Coordenação Geral CEPAE',
        lido: false,
      },
      {
        id: 'com-2',
        titulo: 'Entrega do Trabalho de Ciências',
        conteudo:
          'Lembramos aos responsáveis e alunos do 6º Ano B que a entrega da maquete sobre ecossistemas do Cerrado é impreterivelmente na próxima sexta-feira.',
        data: 'Ontem, 14:15',
        prioridade: 'Importante',
        escopo: 'Turma',
        turmaId: 'turma-6b',
        turmaNome: '6º Ano B',
        autorNome: 'Profª. Amanda (Ciências)',
        lido: true,
      },
      {
        id: 'com-3',
        titulo: 'Reunião de Pais e Mestres do 2º Bimestre',
        conteudo:
          'Convidamos todos os pais e responsáveis para a nossa reunião bimestral para acompanhamento pedagógico no anfiteatro do CEPAE.',
        data: '10 Out 2026',
        prioridade: 'Informativo',
        escopo: 'Geral',
        autorNome: 'Direção Pedagógica',
        lido: false,
      },
      {
        id: 'com-4',
        titulo: 'Projeto de Leitura e Alfabetização',
        conteudo:
          'Estimados familiares do 1º Ano A, iniciamos hoje o projeto "Sacola Viajante de Livros". Confiram o calendário na agenda dos alunos.',
        data: '08 Out 2026',
        prioridade: 'Informativo',
        escopo: 'Turma',
        turmaId: 'turma-1a',
        turmaNome: '1º Ano A',
        autorNome: 'Profª. Mariana Duarte',
        lido: false,
      },
    ];

    for (const c of comunicados) {
      await setDoc(doc(db, 'comunicados', c.id), {
        ...c,
        criadoEm: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
      });
    }
    console.log('[Seed] Comunicados criados.');

    // 4. Boletins (RN01, RN05)
    const boletins = [
      {
        id: 'bol-2026001-1',
        alunoId: 'aluno-2026001',
        matricula: '2026001',
        alunoNome: 'LUCAS SILVA PEREIRA',
        anoLetivo: 2026,
        periodo: '1º Bimestre',
        disciplinas: [
          { disciplina: 'Língua Portuguesa', notas: [8.5, 9.0], media: 8.75, faltas: 2, situacao: 'Aprovado' },
          { disciplina: 'Matemática', notas: [7.0, 8.0], media: 7.5, faltas: 0, situacao: 'Aprovado' },
          { disciplina: 'Ciências', notas: [9.0, 9.5], media: 9.25, faltas: 1, situacao: 'Aprovado' },
          { disciplina: 'História', notas: [8.0, 8.5], media: 8.25, faltas: 0, situacao: 'Aprovado' },
          { disciplina: 'Geografia', notas: [7.5, 8.0], media: 7.75, faltas: 1, situacao: 'Aprovado' },
        ],
        atualizadoEm: '2026-04-15',
      },
      {
        id: 'bol-2026001-2',
        alunoId: 'aluno-2026001',
        matricula: '2026001',
        alunoNome: 'LUCAS SILVA PEREIRA',
        anoLetivo: 2026,
        periodo: '2º Bimestre',
        disciplinas: [
          { disciplina: 'Língua Portuguesa', notas: [9.0, 8.5], media: 8.75, faltas: 1, situacao: 'Aprovado' },
          { disciplina: 'Matemática', notas: [8.5, 9.0], media: 8.75, faltas: 0, situacao: 'Aprovado' },
          { disciplina: 'Ciências', notas: [9.5, 9.5], media: 9.5, faltas: 0, situacao: 'Aprovado' },
          { disciplina: 'História', notas: [8.5, 8.0], media: 8.25, faltas: 1, situacao: 'Aprovado' },
          { disciplina: 'Geografia', notas: [8.0, 8.5], media: 8.25, faltas: 0, situacao: 'Aprovado' },
        ],
        atualizadoEm: '2026-06-30',
      },
    ];

    for (const b of boletins) {
      await setDoc(doc(db, 'boletins', b.id), {
        ...b,
        criadoEm: serverTimestamp(),
      });
    }
    console.log('[Seed] Boletins criados.');

    // 5. Horários Escolares (RN12)
    const horarios = [
      {
        id: 'horario-turma-6b',
        turmaId: 'turma-6b',
        turmaNome: '6º Ano B',
        anoLetivo: 2026,
        grade: [
          {
            diaSemana: 'Segunda-feira',
            aulas: [
              { horarioInicio: '07:30', horarioFim: '08:20', disciplina: 'Matemática', professor: 'Prof. Roberto' },
              { horarioInicio: '08:20', horarioFim: '09:10', disciplina: 'Ciências', professor: 'Profª. Amanda' },
              { horarioInicio: '09:10', horarioFim: '10:00', disciplina: 'História', professor: 'Prof. Marcos' },
              { horarioInicio: '10:00', horarioFim: '10:20', disciplina: 'Intervalo', professor: '' },
              { horarioInicio: '10:20', horarioFim: '11:10', disciplina: 'Português', professor: 'Profª. Silvia' },
            ],
          },
          {
            diaSemana: 'Terça-feira',
            aulas: [
              { horarioInicio: '07:30', horarioFim: '08:20', disciplina: 'Ciências', professor: 'Profª. Amanda' },
              { horarioInicio: '08:20', horarioFim: '09:10', disciplina: 'Geografia', professor: 'Prof. Daniel' },
              { horarioInicio: '09:10', horarioFim: '10:00', disciplina: 'Educação Física', professor: 'Prof. Bruno' },
              { horarioInicio: '10:00', horarioFim: '10:20', disciplina: 'Intervalo', professor: '' },
              { horarioInicio: '10:20', horarioFim: '11:10', disciplina: 'Matemática', professor: 'Prof. Roberto' },
            ],
          },
          {
            diaSemana: 'Quarta-feira',
            aulas: [
              { horarioInicio: '07:30', horarioFim: '08:20', disciplina: 'Língua Inglesa', professor: 'Profª. Denise' },
              { horarioInicio: '08:20', horarioFim: '09:10', disciplina: 'Artes', professor: 'Profª. Luciana' },
              { horarioInicio: '09:10', horarioFim: '10:00', disciplina: 'Matemática', professor: 'Prof. Roberto' },
              { horarioInicio: '10:00', horarioFim: '10:20', disciplina: 'Intervalo', professor: '' },
              { horarioInicio: '10:20', horarioFim: '11:10', disciplina: 'Português', professor: 'Profª. Silvia' },
            ],
          },
          {
            diaSemana: 'Quinta-feira',
            aulas: [
              { horarioInicio: '07:30', horarioFim: '08:20', disciplina: 'História', professor: 'Prof. Marcos' },
              { horarioInicio: '08:20', horarioFim: '09:10', disciplina: 'Geografia', professor: 'Prof. Daniel' },
              { horarioInicio: '09:10', horarioFim: '10:00', disciplina: 'Português', professor: 'Profª. Silvia' },
              { horarioInicio: '10:00', horarioFim: '10:20', disciplina: 'Intervalo', professor: '' },
              { horarioInicio: '10:20', horarioFim: '11:10', disciplina: 'Ciências', professor: 'Profª. Amanda' },
            ],
          },
          {
            diaSemana: 'Sexta-feira',
            aulas: [
              { horarioInicio: '07:30', horarioFim: '08:20', disciplina: 'Redação', professor: 'Profª. Silvia' },
              { horarioInicio: '08:20', horarioFim: '09:10', disciplina: 'Ensino Religioso', professor: 'Profª. Carla' },
              { horarioInicio: '09:10', horarioFim: '10:00', disciplina: 'Educação Física', professor: 'Prof. Bruno' },
              { horarioInicio: '10:00', horarioFim: '10:20', disciplina: 'Intervalo', professor: '' },
              { horarioInicio: '10:20', horarioFim: '11:10', disciplina: 'Música', professor: 'Prof. Felipe' },
            ],
          },
        ],
        atualizadoEm: '2026-02-15',
      },
    ];

    for (const h of horarios) {
      await setDoc(doc(db, 'horariosEscolares', h.id), {
        ...h,
        criadoEm: serverTimestamp(),
      });
    }
    console.log('[Seed] Horários escolares criados.');

    // 6. Calendário Escolar
    const eventos = [
      {
        id: 'evt-1',
        titulo: 'Início do 2º Bimestre',
        data: '2026-04-14',
        horario: '07:00',
        tipo: 'academico',
        descricao: 'Início oficial das atividades letivas do segundo bimestre.',
      },
      {
        id: 'evt-2',
        titulo: 'Feriado de Tiradentes',
        data: '2026-04-21',
        tipo: 'feriado',
        descricao: 'Sem atividades pedagógicas ou administrativas no CEPAE.',
      },
      {
        id: 'evt-3',
        titulo: 'Feira Cultural e Científica',
        data: '2026-05-09',
        horario: '08:00 - 12:30',
        tipo: 'evento',
        descricao: 'Apresentação dos projetos integradores dos alunos do Ensino Fundamental e Médio.',
      },
      {
        id: 'evt-4',
        titulo: 'Reunião de Pais e Mestres',
        data: '2026-05-16',
        horario: '08:00',
        tipo: 'reuniao',
        descricao: 'Entrega de notas e alinhamento com os docentes titulares.',
      },
    ];

    for (const e of eventos) {
      await setDoc(doc(db, 'eventosCalendario', e.id), {
        ...e,
        criadoEm: serverTimestamp(),
      });
    }
    console.log('[Seed] Eventos do calendário criados.');

    // 7. Contatos Institucionais
    const contatos = [
      {
        id: 'cont-1',
        setor: 'Secretaria Geral',
        responsavel: 'Ana Paula Rocha',
        telefone: '(62) 3521-1200',
        email: 'secretaria.cepae@ufg.br',
        horarioAtendimento: '07:30 às 17:00 (Segunda a Sexta)',
        descricao: 'Matrículas, declarações, transferências e certidões.',
      },
      {
        id: 'cont-2',
        setor: 'Coordenação Pedagógica - Fundamental II',
        responsavel: 'Prof. Carlos Eduardo',
        telefone: '(62) 3521-1205',
        email: 'pedagogico.fund2@cepae.ufg.br',
        horarioAtendimento: '08:00 às 12:00 e 13:30 às 17:30',
        descricao: 'Acompanhamento do rendimento escolar, horários e reuniões.',
      },
      {
        id: 'cont-3',
        setor: 'Biblioteca Escolar',
        responsavel: 'Luciana Martins',
        telefone: '(62) 3521-1210',
        email: 'biblioteca.cepae@ufg.br',
        horarioAtendimento: '07:00 às 18:00',
        descricao: 'Empréstimo de livros paradidáticos e material de pesquisa.',
      },
    ];

    for (const c of contatos) {
      await setDoc(doc(db, 'contatos', c.id), {
        ...c,
        criadoEm: serverTimestamp(),
      });
    }
    console.log('[Seed] Contatos criados.');

    // 8. Documentos Institucionais
    const documentos = [
      {
        id: 'doc-1',
        titulo: 'Regimento Escolar CEPAE 2026',
        descricao: 'Normas de convivência, diretrizes disciplinares e sistema de avaliação.',
        tamanho: '2.4 MB',
        tipo: 'PDF',
        url: 'https://cepae.ufg.br/documentos/regimento-2026.pdf',
        categoria: 'Institucional',
        dataUpload: '10/02/2026',
      },
      {
        id: 'doc-2',
        titulo: 'Calendário Letivo Oficial 2026',
        descricao: 'Datas de recessos escolares, bimestres e conselhos de classe.',
        tamanho: '1.1 MB',
        tipo: 'PDF',
        url: 'https://cepae.ufg.br/documentos/calendario-2026.pdf',
        categoria: 'Acadêmico',
        dataUpload: '15/01/2026',
      },
      {
        id: 'doc-3',
        titulo: 'Manual da Família e do Aluno',
        descricao: 'Orientações práticas para o ano letivo, uniformes e canais de contato.',
        tamanho: '3.8 MB',
        tipo: 'PDF',
        url: 'https://cepae.ufg.br/documentos/manual-familia-2026.pdf',
        categoria: 'Orientações',
        dataUpload: '20/01/2026',
      },
    ];

    for (const d of documentos) {
      await setDoc(doc(db, 'documentos', d.id), {
        ...d,
        criadoEm: serverTimestamp(),
      });
    }
    console.log('[Seed] Documentos criados.');

    // 9. Perfis de Exemplo em /usuarios (RN06)
    const usuariosExemplo = [
      {
        uid: 'user-coord-demo',
        email: 'coord@cepae.ufg.br',
        nome: 'Coordenação Pedagógica',
        role: 'coordenacao',
        is_admin: true,
        telefone: '(62) 3521-1205',
      },
      {
        uid: 'user-resp-2026001',
        email: '2026001@aluno.cepae.ufg.br',
        nome: 'Sônia Maria Pereira',
        role: 'responsavel',
        is_admin: false,
        matricula: '2026001',
        alunoNome: 'LUCAS SILVA PEREIRA',
        turmaId: 'turma-6b',
        turmaNome: '6º Ano B',
        telefone: '(62) 99888-7766',
      },
    ];

    for (const u of usuariosExemplo) {
      await setDoc(doc(db, 'usuarios', u.uid), {
        ...u,
        criadoEm: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
      });
    }
    console.log('[Seed] Perfis de exemplo criados em /usuarios.');

    return {
      success: true,
      message: 'Base de dados inicializada com sucesso no Cloud Firestore!',
    };
  } catch (error: unknown) {
    console.error('[Seed] Erro ao popular base de dados:', error);
    const msg = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      message: `Falha ao executar seed: ${msg}`,
    };
  }
}
