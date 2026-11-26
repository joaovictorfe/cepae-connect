# CEPAE Connect 📱🎓

Aplicativo móvel multiplataforma (Android e iOS) desenvolvido como **Trabalho de Conclusão de Curso (TCC)** para modernizar a gestão escolar e centralizar a comunicação institucional entre a **Coordenação do CEPAE/UFG** (*Centro de Ensino e Pesquisa Aplicada à Educação da Universidade Federal de Goiás*) e os **responsáveis pelos alunos**.

---

## 📌 Sobre o Projeto e Motivação

Historicamente, a comunicação entre escola e família enfrenta desafios como dispersão de avisos em múltiplos canais informais, dificuldade para localizar documentos institucionais (horários, calendários, cardápios e boletins) e sobrecarga operacional da secretaria/coordenação no atendimento de dúvidas recorrentes ou no gerenciamento manual de cadastros.

O **CEPAE Connect** foi projetado com foco em duas frentes complementares:
1. **Baixo esforço operacional para a Coordenação:** ferramentas de publicação segmentada e importação ágil de turmas, alunos, grades horárias e calendários letivos, sem exigir que a equipe cadastre manualmente contas individuais para cada responsável.
2. **Simplicidade e acessibilidade para os Responsáveis:** interface limpa, alto contraste, áreas de toque acessíveis e visualização integrada de informações e documentos diretamente no aplicativo, atendendo usuários com diferentes níveis de letramento digital.

---

## 👥 Perfis de Acesso e Funcionalidades

### 1. Coordenação (Perfil Administrativo)
Acesso restrito mediante credenciais institucionais, com permissões completas de gerenciamento:
- **Comunicados Segmentados:** criação, edição e exclusão de avisos com escopo **Geral** (toda a escola) ou por **Turma**, categorização de prioridade/urgência e suporte a imagens/anexos otimizados.
- **Gestão de Turmas e Alunos:** cadastro manual ou importação estruturada de turmas e discentes, respeitando integridade referencial (bloqueio de exclusão de turmas com alunos vinculados).
- **Grades Horárias e Boletins:** gerenciamento dos horários de aula por turma (incluindo importação a partir de PDF) e disponibilização individualizada de boletins por matrícula.
- **Calendário Escolar e Cardápio Semanal:** gestão de eventos letivos, feriados e reuniões (com suporte a extração automatizada via PDF) e atualização do cardápio do refeitório.
- **Documentos e Contatos:** publicação de documentos institucionais e manutenção da lista de contatos administrativos e de responsáveis cadastrados.

### 2. Responsáveis (Pais / Mães / Tutores)
Acesso exclusivo de leitura, restrito aos dados da turma e do(s) dependente(s) vinculado(s):
- **Primeiro Acesso Descomplicado:** entrada imediata informando apenas o **número de matrícula** do aluno e o **primeiro nome em letras maiúsculas**, eliminando filas ou cadastros prévios na secretaria.
- **Conta Definitiva e Múltiplos Filhos:** possibilidade de registrar nome, telefone, e-mail e senha própria na aba **Perfil** para manter a sessão conectada, recuperar senha por e-mail e **vincular dois ou mais filhos** em uma única conta, alternando a visualização com um toque.
- **Mural de Comunicados e Destaques:** feed atualizado com avisos gerais da escola e comunicados específicos da turma do aluno ativo.
- **Acesso Rápido Centralizado:** consulta direta a **Comunicados**, **Minha Turma** (grade horária diária e boletim), **Cardápio Semanal**, **Calendário Escolar**, **Documentos**, **Fale com a Escola** e portal oficial do CEPAE/UFG.

---

## 🔒 Segurança e Regras de Negócio

- **Privacidade por Dependente:** não existem rotas ou listagens públicas; cada responsável acessa unicamente os dados e boletins vinculados aos alunos associados à sua sessão/conta.
- **Segmentação Garantida no Backend:** regras de segurança no Cloud Firestore (`firestore.rules`) restringem leituras conforme autenticação e perfil, além de bloquear qualquer operação de escrita fora do perfil da Coordenação.
- **Otimização de Armazenamento:** compressão e redimensionamento automático de imagens e validação de arquivos antes do envio.

---

## 🛠️ Tecnologias Utilizadas

- **Mobile Framework:** [React Native](https://reactnative.dev/) (`0.86`) + [Expo SDK 57](https://expo.dev/)
- **Linguagem:** [TypeScript](https://www.typescriptlang.org/) (tipagem estrita)
- **Navegação:** [Expo Router](https://docs.expo.dev/router/introduction/) (roteamento baseado em arquivos separado por contextos de acesso)
- **Gerenciamento de Estado e Sessão:** [Zustand](https://zustand-demo.pmnd.rs/) + `@react-native-async-storage/async-storage`
- **Backend as a Service (BaaS):** [Firebase](https://firebase.google.com/) (Firebase Authentication & Cloud Firestore)
- **Ecossistema Expo:** `expo-document-picker`, `expo-file-system`, `expo-image`, `expo-image-manipulator`, `expo-web-browser`, `expo-clipboard`, entre outros.

---

## 📂 Arquitetura do Projeto

O código-fonte adota separação clara entre interface visual, estado global e camada de serviços (sem chamadas diretas ao Firebase dentro de componentes):

```text
cepae-connect/
├── assets/
│   └── images/              # Ícones do app (iOS/Android Adaptive), splash e favicon
├── src/
│   ├── app/                 # Rotas do Expo Router
│   │   ├── (auth)/          # Fluxo de login e recuperação de senha
│   │   ├── (coord)/         # Telas administrativas da Coordenação
│   │   └── (responsavel)/   # Telas de consulta e perfil dos Responsáveis
│   ├── components/          # Componentes visuais reutilizáveis e modais
│   ├── config/              # Inicialização e configuração do cliente Firebase
│   ├── constants/           # Design tokens (cores, tipografia, espaçamentos)
│   ├── hooks/               # Hooks customizados da aplicação
│   ├── services/            # Regras de acesso ao Firestore/Auth e parsers de PDF/JSON
│   ├── store/               # Estado global de autenticação e seleção de dependente
│   └── types/               # Contratos e interfaces TypeScript das entidades
├── firestore.rules          # Regras de segurança do Cloud Firestore
└── app.json                 # Configurações nativas e de build do Expo
```

---

## 🚀 Como Executar Localmente

### Pré-requisitos
- [Node.js](https://nodejs.org/) (versão 20 LTS ou superior)
- Gerenciador de pacotes `npm`
- Aplicativo **Expo Go** instalado no dispositivo físico ou emulador **Android Studio** / simulador **Xcode (iOS)**
- Projeto configurado no **Firebase** (Authentication com provedor *E-mail/Senha* ativado e banco *Cloud Firestore*)

### Passo a passo

1. **Clone o repositório e instale as dependências:**
   ```bash
   git clone <url-do-repositorio>
   cd cepae-connect
   npm install
   ```

2. **Configure as variáveis de ambiente:**
   Crie um arquivo `.env` na raiz do projeto com base no modelo `.env.example` e preencha as credenciais do seu projeto Firebase:
   ```bash
   cp .env.example .env
   ```
   Variáveis esperadas no `.env`:
   ```env
   EXPO_PUBLIC_FIREBASE_API_KEY=...
   EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=...
   EXPO_PUBLIC_FIREBASE_PROJECT_ID=...
   EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=...
   EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
   EXPO_PUBLIC_FIREBASE_APP_ID=...
   ```

3. **Inicie o servidor de desenvolvimento do Expo:**
   ```bash
   npx expo start
   ```

4. **Abra o aplicativo:**
   - Pressione `a` para abrir no emulador Android;
   - Pressione `i` para abrir no simulador iOS;
   - Ou escaneie o QR Code exibido no terminal com o aplicativo **Expo Go**.

### Scripts Disponíveis

| Comando | Descrição |
| :--- | :--- |
| `npm start` | Inicia o servidor de desenvolvimento do Expo |
| `npm run android` | Compila e executa o build nativo no Android |
| `npm run ios` | Compila e executa o build nativo no iOS |
| `npm run web` | Inicia a versão web via Expo |
| `npm run lint` | Executa a verificação estática de código (`expo lint`) |

---

## 🎓 Contexto Institucional

Projeto acadêmico desenvolvido como **Trabalho de Conclusão de Curso (TCC)** na **Universidade Federal de Goiás (UFG)**, voltado às demandas reais de gestão e comunicação escolar do **CEPAE/UFG** (*Centro de Ensino e Pesquisa Aplicada à Educação*).
