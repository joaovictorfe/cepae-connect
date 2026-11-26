# AGENTS.md — Diretrizes do Projeto CEPAE Connect

Este repositório contém o código-fonte do **CEPAE Connect**, aplicativo móvel multiplataforma desenvolvido como Trabalho de Conclusão de Curso (TCC) para modernizar a gestão escolar e centralizar a comunicação institucional entre a **Coordenação do CEPAE/UFG** (*Centro de Ensino e Pesquisa Aplicada à Educação da Universidade Federal de Goiás*) e os **responsáveis pelos alunos**.

Qualquer agente de IA ou desenvolvedor atuando neste repositório deve seguir rigorosamente a arquitetura, as regras de negócio, o modelo de segurança e os padrões de UI/UX descritos neste documento.

---

## 1. Stack Tecnológica e Regras de Ecossistema

- **Framework Mobile:** React Native (`0.86`) com **Expo SDK 57** e **TypeScript estrito**.
- **Roteamento:** **Expo Router** (navegação baseada em arquivos em `src/app/`, dividida nos grupos `(auth)`, `(coord)` e `(responsavel)`).
- **Estado Global e Sessão:** **Zustand** (`src/store/useAuthStore.ts`) persistido localmente via `@react-native-async-storage/async-storage`.
- **Backend as a Service (BaaS):** **Firebase v12** (Firebase Authentication + Cloud Firestore).
  - *Nota arquitetural:* O projeto opera de forma *serverless* compatível com o plano gratuito do Firebase (sem Cloud Storage pago nem Cloud Functions). Imagens e documentos institucionais passam por compressão local (`compressaoArquivosService.ts`) e fragmentação em *chunks* Base64 (`documentos/{id}/chunks`), enquanto o Cardápio Semanal utiliza leitura de pasta pública do Google Drive com cache local temporário (`cardapioService.ts`).

### Regra de Ouro para Dependências
Antes de sugerir ou instalar qualquer biblioteca, respeite estritamente esta ordem de prioridade:
1. **Expo First-Party SDKs:** priorize pacotes oficiais do ecossistema Expo (`expo-document-picker`, `expo-file-system`, `expo-image`, `expo-image-manipulator`, `expo-router`, `expo-web-browser`, `expo-clipboard`).
2. **Third-Party Recomendadas pelo Expo:** pacotes validados pela documentação oficial (`@react-native-async-storage/async-storage`, `react-native-safe-area-context`, `react-native-webview`, `react-native-reanimated`).
3. **Bibliotecas Puramente JS/TS:** permitidas apenas quando não houver equivalente no ecossistema Expo e não exigirem *linking* nativo incompatível.
4. **Comando de Instalação:** utilize **sempre** `npx expo install <pacote>` (nunca `npm install <pacote>` ou `yarn add <pacote>` diretamente) para garantir compatibilidade exata com o Expo SDK 57.

---

## 2. Perfis de Acesso e Modelo de Autenticação

### 1. Coordenação (`role: 'coordenacao'`, `is_admin: true`)
- **Fonte única de verdade (`is_admin`):** uma conta só pertence à Coordenação se o documento `/usuarios/{uid}` no Cloud Firestore possuir **`is_admin === true`**.
- **Provisionamento exclusivo via Console:** contas de coordenação são cadastradas manualmente no **Firebase Console** (Authentication + documento `/usuarios/{uid}` com `is_admin: true`).
  - **Proibido** inferir permissão administrativa por domínio ou substring de e-mail (`@ufg.br`, `@cepae.ufg.br`, `coord`, `admin`).
  - **Proibido** gravar ou alterar `is_admin: true` via código cliente (bloqueado por `firestore.rules`).
- **Permissões:** CRUD completo de Comunicados, Turmas, Alunos, Boletins, Grade Horária, Calendário Escolar, Cardápio Semanal, Documentos Institucionais e Contatos, além de importação em lote via JSON/PDF.

### 2. Responsável (`role: 'responsavel'`, `is_admin: false`)
Qualquer conta criada pelo aplicativo recebe obrigatoriamente `role: 'responsavel'` e `is_admin: false`, com permissão exclusiva de leitura restrita aos seus dependentes. Possui dois estágios de acesso:
1. **Acesso Rápido / Sessão Temporária (RN06):**
   - Login sem cadastro prévio informando **Matrícula do aluno** + **Primeiro nome do aluno em letras maiúsculas** (normalizado sem acentos; em nomes compostos utiliza-se apenas o primeiro nome).
   - Cria sessão temporária (`isContaVinculada: false`) que **não persiste** ao reiniciar o app e limpa o registro técnico temporário ao deslogar ou ativar conta definitiva.
2. **Conta Vinculada / Definitiva (Múltiplos Filhos):**
   - Na aba **Perfil**, o responsável pode registrar Nome, Telefone, E-mail pessoal e Senha (`registrarContaResponsavel`), convertendo o acesso para `isContaVinculada: true`.
   - Permite manter a sessão conectada, recuperar senha por e-mail (`sendPasswordResetEmail`) e **vincular múltiplos filhos** (`filhos[]` e `matriculasVinculadas[]`), alternando o aluno ativo globalmente (`SeletorFilhoBadge` / `SeletorFilhoModal`).

---

## 3. Regras de Negócio Invioláveis (RN)

- **RN01 & RN05 (Privacidade e Escopo por Dependente):** não existem rotas nem coleções públicas. Cada responsável acessa apenas dados, comunicados da turma e boletins vinculados à matrícula do(s) seu(s) dependente(s).
- **RN02 & RN03 (Segmentação de Comunicados):**
  - Escopo `Geral`: visível para todos os responsáveis autenticados.
  - Escopo `Turma`: visível exclusivamente para a Coordenação e para responsáveis cujo filho ativo pertença à `turmaId` (ou `turmasIds`) correspondente.
- **RN04 (Restrição de Escrita):** somente usuários com `is_admin === true` podem criar, editar ou excluir registros institucionais (única exceção controlada: atualização em *background* dos metadados do arquivo mais recente em `documentos/cardapio-semanal`, sem alterar `pastaDriveId` ou `pastaDriveUrl`).
- **RN06 (Credencial Inicial do Responsável):** `identificador = matricula` e `senha = PRIMEIRO_NOME_UPPERCASE`.
- **RN10 (Integridade Referencial de Turmas):** é proibido excluir turmas que possuam alunos ativos vinculados.
- **RN11 (Unicidade de Matrícula):** a matrícula é chave única para identificação do estudante, validação de vínculo e associação de boletins.
- **RN12 (Vínculo de Horário Escolar):** toda grade em `horariosEscolares` depende obrigatoriamente de uma `Turma` válida (`turmaId`).

---

## 4. Arquitetura de Pastas

```text
src/
├── app/
│   ├── _layout.tsx            # Stack raiz e provedores globais
│   ├── index.tsx              # Redirecionamento inicial (onboarding, login, coord ou responsavel)
│   ├── (auth)/                # Fluxos públicos: onboarding, login e recuperação de senha
│   ├── (coord)/               # Abas e subtelas exclusivas da Coordenação (is_admin === true)
│   └── (responsavel)/         # Abas e subtelas de leitura e perfil dos Responsáveis
├── components/
│   ├── common/                # Design System: AppButton, AppInput, AppTabBar, HeaderBar, Modais
│   ├── alunos/                # Modais de detalhes e cadastro de estudantes
│   ├── calendario/            # Componente visual de calendário mensal
│   └── turmas/                # Modais de grade horária e progresso de importação
├── config/
│   └── firebase.ts            # Inicialização única do Firebase Auth/Firestore + sanitizeFirestoreData
├── constants/
│   └── theme.ts               # Design tokens oficiais (cores, tipografia, espaçamentos, bordas, sombras)
├── hooks/                     # Hooks de domínio (useAuth, useAlunos, useTurmas, useComunicados)
├── services/                  # Camada isolada de acesso ao Firebase, cache e parsers locais
│   ├── authService.ts         # Login unificado, sessão temporária, conta vinculada e múltiplos filhos
│   ├── alunosService.ts       # Consulta pontual por matrícula e CRUD de alunos
│   ├── turmasService.ts       # Gestão de turmas e validação RN10
│   ├── comunicadosService.ts  # Consultas segmentadas (Geral + Turma) e formatação de datas
│   ├── boletinsService.ts     # Consulta e publicação de boletins por matrícula
│   ├── horariosService.ts     # Grades horárias por turma
│   ├── calendarioService.ts   # Eventos letivos e feriados
│   ├── cardapioService.ts     # Integração Google Drive + cache local de até 7 dias no dispositivo
│   ├── documentosService.ts   # Documentos institucionais com suporte a chunks Base64
│   ├── contatosService.ts     # Contatos administrativos da escola
│   ├── compressaoArquivosService.ts # Redimensionamento/compressão de imagens e validação de anexos
│   ├── importacao*Service.ts  # Orquestração de importação em lote (Turmas/Alunos, Horários, Calendário)
│   └── pdf*Parser.ts / studentJsonParser.ts # Extração vetorial local de PDFs e JSON
├── store/
│   └── useAuthStore.ts        # Store Zustand com persistência seletiva (partialize)
└── types/                     # Interfaces TypeScript estritas das entidades do domínio
```

---

## 5. Padrões de Código e Integração com Firestore

1. **Isolamento da Camada de Serviços:** é terminantemente proibido importar métodos de `firebase/firestore` ou `firebase/auth` diretamente dentro de telas (`src/app/`) ou componentes visuais (`src/components/`). Toda comunicação externa deve residir em `src/services/` ou hooks dedicados.
2. **Consultas Compatíveis com `firestore.rules`:**
   - O Cloud Firestore rejeita qualquer `getDocs` cuja query seja mais ampla que a regra de segurança.
   - Para **Comunicados** no perfil Responsável: consulte sempre filtrando explicitamente `where('escopo', '==', 'Geral')` e `where('turmaId', '==', turmaId)` (nunca faça `getDocs(collection(db, 'comunicados'))` sem filtro).
   - Para **Alunos** no perfil Responsável: utilize busca pontual por ID (`doc(db, 'alunos', ...)` / `getDoc`) ou query estritamente limitada (`where('matricula', '==', variante), limit(1)`). Nunca liste a coleção `alunos` inteira fora do perfil Coordenação.
3. **Sanitização de Dados (`undefined`):** antes de chamar `setDoc` ou `updateDoc` com objetos compostos, utilize `sanitizeFirestoreData()` (`src/config/firebase.ts`) para remover propriedades `undefined` e evitar erros nativos do SDK do Firestore.
4. **Tipagem Estrita e Mensagens em Português:** mantenha zero erros em `npx tsc --noEmit`. Erros técnicos do Firebase devem sempre passar por tradutores amigáveis (como `traduzirErroAuth`) antes de serem exibidos ao usuário.
5. **Datas de Comunicados:** datas exibidas em cards de comunicados devem ser calculadas programaticamente via `formatarDataComunicado` (`"Hoje"`, `"Ontem"` ou `"dd/mm/aaaa"` com base em `criadoEm`/`atualizadoEm`), sem atributos textuais fixos.

---

## 6. Diretrizes de UI/UX e Acessibilidade

- **Design Tokens (`Theme`):** utilize sempre `src/constants/theme.ts` (`Theme.colors`, `Theme.spacing`, `Theme.typography`, `Theme.borderRadius`, `Theme.shadows`) em vez de cores ou medidas mágicas espalhadas.
- **Acessibilidade (Persona Sônia):**
  - Respeite área mínima de toque (`Theme.spacing.minTouchTarget = 48`), alto contraste e rótulos claros (`accessibilityRole`, `accessibilityLabel`).
  - Evite *placeholders* longos em campos de texto (`AppInput`) que quebrem linha no Android; coloque instruções extensas em `helperText`.
- **Safe Area Obrigatória:** todas as telas (incluindo telas secundárias como recuperação de senha, grade horária e boletim) devem respeitar `SafeAreaView` / `useSafeAreaInsets` ou utilizar `HeaderBar` para nunca obstruir botões de voltar no iOS/Android.
- **Visualização Integrada:** PDFs, imagens de comunicados, documentos institucionais e o cardápio semanal devem abrir nos visualizadores internos (`DocumentoViewerModal`, `CardapioViewerModal`), evitando redirecionar o responsável para pastas externas confusas.
- **Padronização de Ícones e Navegação:**
  - Utilize sempre o ícone `create-outline` (`Ionicons`) para ações de edição em todo o app.
  - Em subtelas derivadas de Turma (`horario` e `boletim`), mantenha a aba `turma` destacada na `AppTabBar`.
  - Na `AppTabBar`, mantenha `collapsable={false}`, `backgroundColor: 'transparent'` e `overflow: 'hidden'` nos itens para preservar o `borderRadius` no Android (*View Flattening*).
  - Quando o responsável tiver dois ou mais filhos vinculados, exiba os cards de filhos não selecionados no estilo *outlined* para evidenciar que são clicáveis.

---

## 7. Segurança e Higiene de Versionamento (Git)

- **Arquivos Sensíveis Ignorados:** nunca versione `.env`, `.env.*` (exceto `.env.example`), `google-services.json`, `GoogleService-Info.plist`, chaves privadas (`*.pem`, `*.key`, `*.jks`, `*.p12`) ou credenciais de *Service Account* (`*firebase-adminsdk*.json`).
- **Sem Segredos Hardcoded:** toda configuração de ambiente deve vir de variáveis `EXPO_PUBLIC_*` declaradas em `.env` e documentadas com valores fictícios em `.env.example`. Nunca salve tokens pessoais (`ghp_...`) na URL de remotes do Git.
- **Checklist antes de finalizar alterações:**
  1. Executar `npx tsc --noEmit` e garantir saída limpa (código `0`).
  2. Verificar se eventuais mudanças de leitura/escrita no Firestore continuam aderentes ao `firestore.rules`.
  3. Usar sempre caminhos clicáveis em respostas técnicas e revisões.
