import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { HeaderBar } from '../../components/common/HeaderBar';
import { AppInput } from '../../components/common/AppInput';
import { AppButton } from '../../components/common/AppButton';
import { Theme } from '../../constants/theme';
import { FilhoVinculado } from '../../types/auth';
import { traduzirErroAuth } from '../../services/authService';

export default function PerfilResponsavelScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const atualizarPerfil = useAuthStore((s) => s.atualizarPerfil);
  const registrarContaResponsavel = useAuthStore((s) => s.registrarContaResponsavel);
  const vincularFilho = useAuthStore((s) => s.vincularFilho);
  const selecionarFilhoAtivo = useAuthStore((s) => s.selecionarFilhoAtivo);

  const [notificacoesAtivas, setNotificacoesAtivas] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  // Estado do formulário de criação de conta (quando isContaVinculada === false)
  const [cadNome, setCadNome] = useState(
    user?.nome && user.nome !== 'Responsável' ? user.nome : ''
  );
  const [cadTelefone, setCadTelefone] = useState(user?.telefone || '');
  const [cadEmail, setCadEmail] = useState('');
  const [cadSenha, setCadSenha] = useState('');
  const [criandoConta, setCriandoConta] = useState(false);
  const [erroCadastro, setErroCadastro] = useState<string | null>(null);

  // Estado de edição de dados de contato (quando isContaVinculada === true)
  const [editandoDados, setEditandoDados] = useState(false);
  const [novoNome, setNovoNome] = useState('');
  const [novoEmail, setNovoEmail] = useState('');
  const [novoTelefone, setNovoTelefone] = useState('');
  const [salvandoDados, setSalvandoDados] = useState(false);

  // Estado para vincular novo filho (quando isContaVinculada === true)
  const [adicionandoFilho, setAdicionandoFilho] = useState(false);
  const [novaMatriculaFilho, setNovaMatriculaFilho] = useState('');
  const [novoPrimeiroNomeFilho, setNovoPrimeiroNomeFilho] = useState('');
  const [vinculandoFilho, setVinculandoFilho] = useState(false);
  const [erroVinculo, setErroVinculo] = useState<string | null>(null);

  // Estado de troca de filho ativo
  const [trocandoFilhoId, setTrocandoFilhoId] = useState<string | null>(null);

  const isContaVinculada = Boolean(user?.isContaVinculada);
  const nome = isContaVinculada ? user?.nome || 'Responsável' : 'Visitante (Sem Conta)';
  const emailValido =
    user?.email &&
    !user.email.endsWith('@aluno.cepae.ufg.br') &&
    !user.email.endsWith('@acesso.cepae.ufg.br')
      ? user.email
      : '';
  const emailExibicao = emailValido || 'Não informado';
  const telefoneExibicao = user?.telefone || 'Não informado';
  const filhos = user?.filhos || [];

  const handleCriarConta = async () => {
    setErroCadastro(null);

    if (!cadNome.trim()) {
      setErroCadastro('Informe seu nome completo.');
      return;
    }
    if (!cadEmail.trim() || !cadEmail.includes('@')) {
      setErroCadastro('Informe um e-mail pessoal válido.');
      return;
    }
    if (cadSenha.trim().length < 6) {
      setErroCadastro('A senha deve possuir no mínimo 6 caracteres.');
      return;
    }

    setCriandoConta(true);
    try {
      await registrarContaResponsavel({
        nome: cadNome,
        telefone: cadTelefone,
        email: cadEmail,
        senha: cadSenha,
      });
      setCadSenha('');
      Alert.alert(
        'Conta Criada com Sucesso!',
        'Sua conta de responsável foi ativada. Agora você permanece conectado ao fechar o app, pode recuperar sua senha por e-mail e adicionar outros filhos.'
      );
    } catch (err: any) {
      setErroCadastro(traduzirErroAuth(err, 'Não foi possível criar sua conta de responsável.'));
    } finally {
      setCriandoConta(false);
    }
  };

  const abrirEdicao = () => {
    setNovoNome(user?.nome || '');
    setNovoEmail(emailValido);
    setNovoTelefone(user?.telefone || '');
    setEditandoDados(true);
  };

  const handleSalvarDados = async () => {
    setSalvandoDados(true);
    try {
      await atualizarPerfil({
        nome: novoNome.trim() || user?.nome || 'Responsável',
        email: novoEmail.trim() || emailValido,
        telefone: novoTelefone.trim(),
      });
      setEditandoDados(false);
      Alert.alert('Sucesso', 'Seus dados de contato foram atualizados com sucesso.');
    } catch (err: any) {
      Alert.alert('Erro', traduzirErroAuth(err, 'Falha ao atualizar dados.'));
    } finally {
      setSalvandoDados(false);
    }
  };

  const handleAdicionarFilho = async () => {
    setErroVinculo(null);
    if (!novaMatriculaFilho.trim() || !novoPrimeiroNomeFilho.trim()) {
      setErroVinculo('Preencha a matrícula e o primeiro nome do estudante.');
      return;
    }

    setVinculandoFilho(true);
    try {
      await vincularFilho({
        matricula: novaMatriculaFilho,
        primeiroNome: novoPrimeiroNomeFilho,
      });
      setNovaMatriculaFilho('');
      setNovoPrimeiroNomeFilho('');
      setAdicionandoFilho(false);
      Alert.alert(
        'Estudante Vinculado!',
        'O novo dependente foi adicionado ao seu perfil. Toque sobre o cartão dele quando quiser alternar a visualização do aplicativo.'
      );
    } catch (err: any) {
      setErroVinculo(traduzirErroAuth(err, 'Não foi possível vincular o estudante.'));
    } finally {
      setVinculandoFilho(false);
    }
  };

  const handleSelecionarFilho = async (filho: FilhoVinculado) => {
    const chave = filho.id || filho.matricula || '';
    if (!chave) return;

    const jaAtivo =
      (Boolean(user?.alunoId) && filho.id === user?.alunoId) ||
      (Boolean(user?.matricula) && filho.matricula === user?.matricula);

    if (jaAtivo) return;

    setTrocandoFilhoId(chave);
    try {
      await selecionarFilhoAtivo(chave);
    } catch (err: any) {
      Alert.alert('Erro', err?.message || 'Não foi possível alternar o estudante.');
    } finally {
      setTrocandoFilhoId(null);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Sair da Conta',
      'Tem certeza de que deseja desconectar do CEPAE Connect?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sair',
          style: 'destructive',
          onPress: async () => {
            setLoggingOut(true);
            try {
              await logout();
              router.replace('/(auth)/login');
            } catch (err) {
              console.error('Erro ao sair:', err);
            } finally {
              setLoggingOut(false);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <HeaderBar showLogo />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Profile Header */}
        <View style={styles.profileHeader}>
          <View style={styles.avatarContainer}>
            <View style={styles.avatarCircle}>
              <Ionicons
                name={isContaVinculada ? 'person' : 'person-add-outline'}
                size={44}
                color={isContaVinculada ? Theme.colors.primary : Theme.colors.textMuted}
              />
            </View>
          </View>

          <Text style={styles.userName}>{nome}</Text>
          {isContaVinculada ? (
            <View style={styles.verifiedBadge}>
              <Ionicons name="shield-checkmark" size={14} color="#15803D" />
              <Text style={styles.verifiedBadgeText}>Conta de Responsável Ativa</Text>
            </View>
          ) : (
            <View style={styles.tempBadge}>
              <Ionicons name="time-outline" size={14} color="#B45309" />
              <Text style={styles.tempBadgeText}>
                Acesso Temporário por Matrícula (Não mantém logado)
              </Text>
            </View>
          )}
        </View>

        {/* MODO 1: AINDA NÃO CRIOU CONTA DE RESPONSÁVEL */}
        {!isContaVinculada ? (
          <View style={styles.registerCard}>
            <View style={styles.registerHeaderRow}>
              <View style={styles.registerIconCircle}>
                <Ionicons name="key-outline" size={22} color={Theme.colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.registerTitle}>Crie sua Conta de Responsável</Text>
                <Text style={styles.registerSubtitle}>
                  Cadastre seu e-mail e senha para se manter conectado, recuperar senha e adicionar mais de um filho(a).
                </Text>
              </View>
            </View>

            {Boolean(erroCadastro) && (
              <View style={styles.errorBox} accessibilityRole="alert">
                <Ionicons name="alert-circle" size={18} color={Theme.colors.urgent} />
                <Text style={styles.errorBoxText}>{erroCadastro}</Text>
              </View>
            )}

            <View style={styles.formGap}>
              <AppInput
                label="Seu Nome Completo"
                placeholder="Ex: Paulo da Silva"
                value={cadNome}
                onChangeText={(t) => {
                  setCadNome(t);
                  if (erroCadastro) setErroCadastro(null);
                }}
                autoCapitalize="words"
                leftIcon={
                  <Ionicons name="person-outline" size={18} color={Theme.colors.placeholder} />
                }
              />

              <AppInput
                label="Telefone / WhatsApp"
                placeholder="Ex: (62) 99999-9999"
                value={cadTelefone}
                onChangeText={(t) => {
                  setCadTelefone(t);
                  if (erroCadastro) setErroCadastro(null);
                }}
                keyboardType="phone-pad"
                leftIcon={
                  <Ionicons name="call-outline" size={18} color={Theme.colors.placeholder} />
                }
              />

              <AppInput
                label="Seu E-mail Pessoal"
                placeholder="Ex: seuemail@exemplo.com"
                value={cadEmail}
                onChangeText={(t) => {
                  setCadEmail(t);
                  if (erroCadastro) setErroCadastro(null);
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                leftIcon={
                  <Ionicons name="mail-outline" size={18} color={Theme.colors.placeholder} />
                }
                helperText="Usado para entrar no app e para recuperar sua senha quando precisar."
              />

              <AppInput
                label="Crie uma Senha de Acesso"
                placeholder="Mínimo de 6 caracteres"
                value={cadSenha}
                onChangeText={(t) => {
                  setCadSenha(t);
                  if (erroCadastro) setErroCadastro(null);
                }}
                secureTextEntry
                autoCapitalize="none"
                leftIcon={
                  <Ionicons name="lock-closed-outline" size={18} color={Theme.colors.placeholder} />
                }
              />

              <AppButton
                title="Criar Conta e Manter Conectado"
                onPress={handleCriarConta}
                loading={criandoConta}
                leftIcon={<Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />}
              />
            </View>
          </View>
        ) : (
          /* MODO 2: CONTA DE RESPONSÁVEL JÁ VINCULADA */
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.cardHeaderTitle}>Dados de Contato</Text>
              {!editandoDados ? (
                <Pressable
                  onPress={abrirEdicao}
                  accessibilityRole="button"
                  accessibilityLabel="Editar dados de contato"
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={styles.editBtn}
                >
                  <Ionicons name="create-outline" size={16} color={Theme.colors.primary} />
                  <Text style={styles.editBtnText}>Editar</Text>
                </Pressable>
              ) : null}
            </View>

            {editandoDados ? (
              <View style={styles.editForm}>
                <AppInput
                  label="Seu Nome"
                  placeholder="Ex: Paulo da Silva"
                  value={novoNome}
                  onChangeText={setNovoNome}
                  autoCapitalize="words"
                  leftIcon={
                    <Ionicons name="person-outline" size={18} color={Theme.colors.placeholder} />
                  }
                />

                <AppInput
                  label="E-mail de Contato"
                  placeholder="Ex: seuemail@exemplo.com"
                  value={novoEmail}
                  onChangeText={setNovoEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  leftIcon={
                    <Ionicons name="mail-outline" size={18} color={Theme.colors.placeholder} />
                  }
                />

                <AppInput
                  label="Telefone / WhatsApp"
                  placeholder="Ex: (62) 99999-9999"
                  value={novoTelefone}
                  onChangeText={setNovoTelefone}
                  keyboardType="phone-pad"
                  leftIcon={
                    <Ionicons name="call-outline" size={18} color={Theme.colors.placeholder} />
                  }
                />

                <View style={styles.editActionsRow}>
                  <AppButton
                    title="Cancelar"
                    variant="outline"
                    onPress={() => setEditandoDados(false)}
                    style={styles.cancelBtn}
                  />
                  <AppButton
                    title="Salvar"
                    onPress={handleSalvarDados}
                    loading={salvandoDados}
                    style={styles.saveBtn}
                  />
                </View>
              </View>
            ) : (
              <>
                <View style={styles.infoRow}>
                  <Ionicons name="mail-outline" size={20} color={Theme.colors.textSecondary} />
                  <View style={styles.infoTexts}>
                    <Text style={styles.infoLabel}>E-mail de Login e Recuperação</Text>
                    <Text style={styles.infoValue}>{emailExibicao}</Text>
                  </View>
                </View>

                <View style={styles.divider} />

                <View style={styles.infoRow}>
                  <Ionicons name="call-outline" size={20} color={Theme.colors.textSecondary} />
                  <View style={styles.infoTexts}>
                    <Text style={styles.infoLabel}>Telefone / WhatsApp</Text>
                    <Text style={styles.infoValue}>{telefoneExibicao}</Text>
                  </View>
                </View>
              </>
            )}
          </View>
        )}

        {/* Children (Meus Filhos) Section */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Meus Filhos</Text>

            {isContaVinculada && !adicionandoFilho && (
              <Pressable
                onPress={() => {
                  setErroVinculo(null);
                  setAdicionandoFilho(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Adicionar outro filho à sua conta"
                style={styles.addChildBtn}
              >
                <Ionicons name="add-circle-outline" size={18} color={Theme.colors.primary} />
                <Text style={styles.addChildBtnText}>Adicionar Filho(a)</Text>
              </Pressable>
            )}
          </View>

          {filhos.length > 1 && (
            <Text style={styles.sectionHint}>
              Toque em um filho(a) para alternar os dados exibidos no app
            </Text>
          )}

          {/* Formulário inline para vincular outro filho */}
          {isContaVinculada && adicionandoFilho && (
            <View style={styles.addChildFormCard}>
              <Text style={styles.addChildFormTitle}>Vincular Outro Filho(a)</Text>
              <Text style={styles.addChildFormSubtitle}>
                Informe a matrícula e o primeiro nome em maiúsculo do estudante para adicioná-lo à sua conta.
              </Text>

              {Boolean(erroVinculo) && (
                <View style={styles.errorBox} accessibilityRole="alert">
                  <Ionicons name="alert-circle" size={18} color={Theme.colors.urgent} />
                  <Text style={styles.errorBoxText}>{erroVinculo}</Text>
                </View>
              )}

              <AppInput
                label="Matrícula do Estudante"
                placeholder="Ex: 2.022.300.120"
                value={novaMatriculaFilho}
                onChangeText={(t) => {
                  setNovaMatriculaFilho(t);
                  if (erroVinculo) setErroVinculo(null);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                leftIcon={
                  <Ionicons name="card-outline" size={18} color={Theme.colors.placeholder} />
                }
              />

              <AppInput
                label="Primeiro Nome (em maiúsculo)"
                placeholder="Ex: BIA"
                value={novoPrimeiroNomeFilho}
                onChangeText={(t) => {
                  setNovoPrimeiroNomeFilho(t.toUpperCase());
                  if (erroVinculo) setErroVinculo(null);
                }}
                autoCapitalize="characters"
                autoCorrect={false}
                leftIcon={
                  <Ionicons name="school-outline" size={18} color={Theme.colors.placeholder} />
                }
                helperText="Em nomes compostos, informe apenas o primeiro nome."
              />

              <View style={styles.editActionsRow}>
                <AppButton
                  title="Cancelar"
                  variant="outline"
                  onPress={() => {
                    setAdicionandoFilho(false);
                    setErroVinculo(null);
                  }}
                  style={styles.cancelBtn}
                />
                <AppButton
                  title="Vincular"
                  onPress={handleAdicionarFilho}
                  loading={vinculandoFilho}
                  style={styles.saveBtn}
                />
              </View>
            </View>
          )}

          <View style={styles.childrenList}>
            {filhos.length > 0 ? (
              filhos.map((f) => {
                const isAtivo =
                  (Boolean(user?.alunoId) && f.id === user?.alunoId) ||
                  (Boolean(user?.matricula) && f.matricula === user?.matricula);
                const chave = f.id || f.matricula || f.nome;
                const isSwitching = trocandoFilhoId === chave;

                return (
                  <Pressable
                    key={chave}
                    onPress={() => handleSelecionarFilho(f)}
                    disabled={filhos.length <= 1 || Boolean(trocandoFilhoId)}
                    accessibilityRole={filhos.length > 1 ? 'button' : 'text'}
                    accessibilityState={{ selected: isAtivo }}
                    accessibilityLabel={
                      isAtivo
                        ? `${f.nome}, turma ${f.turmaNome}. Visualizando atualmente.`
                        : `Alternar para ${f.nome}, turma ${f.turmaNome}`
                    }
                    style={({ pressed }) => [
                      styles.childCard,
                      isAtivo && styles.childCardActive,
                      !isAtivo && filhos.length > 1 && styles.childCardOutlined,
                      pressed && filhos.length > 1 && styles.pressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.childIconBox,
                        isAtivo && styles.childIconBoxActive,
                        !isAtivo && filhos.length > 1 && styles.childIconBoxOutlined,
                      ]}
                    >
                      <Ionicons
                        name={isAtivo ? 'school' : 'school-outline'}
                        size={22}
                        color={isAtivo ? '#FFFFFF' : Theme.colors.primary}
                      />
                    </View>

                    <View style={styles.childInfo}>
                      <Text style={styles.childName}>{f.nome}</Text>
                      <View style={styles.childMetaRow}>
                        <View style={styles.childBadge}>
                          <Text style={styles.childBadgeText}>
                            {f.turmaNome || 'CEPAE'}
                          </Text>
                        </View>
                        {Boolean(f.matricula) && (
                          <Text style={styles.childMatriculaText}>
                            Mat.: {f.matricula}
                          </Text>
                        )}
                      </View>
                    </View>

                    {isSwitching ? (
                      <ActivityIndicator size="small" color={Theme.colors.primary} />
                    ) : isAtivo ? (
                      <View style={styles.activeChildPill}>
                        <Ionicons
                          name="checkmark-circle"
                          size={16}
                          color={Theme.colors.primary}
                        />
                        <Text style={styles.activeChildPillText}>Visualizando</Text>
                      </View>
                    ) : filhos.length > 1 ? (
                      <View style={styles.switchChildPill}>
                        <Text style={styles.switchChildPillText}>Selecionar</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })
            ) : (
              <View style={styles.emptyChildContainer}>
                <Ionicons name="school-outline" size={24} color={Theme.colors.placeholder} />
                <Text style={styles.emptyChildText}>
                  Nenhum dependente vinculado a este perfil.
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Settings Card */}
        <View style={styles.card}>
          <Text style={styles.cardHeaderTitle}>Configurações</Text>

          <View style={styles.settingRow}>
            <View style={styles.settingTextGroup}>
              <Text style={styles.settingTitle}>Notificações de Comunicados</Text>
              <Text style={styles.settingSubtitle}>
                Receber alertas push quando novos comunicados forem publicados.
              </Text>
            </View>
            <Switch
              value={notificacoesAtivas}
              onValueChange={setNotificacoesAtivas}
              trackColor={{ false: Theme.colors.border, true: Theme.colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Logout Action */}
        <View style={styles.logoutWrapper}>
          <AppButton
            title={isContaVinculada ? 'Sair da Conta' : 'Encerrar Acesso Temporário'}
            variant="danger"
            onPress={handleLogout}
            loading={loggingOut}
            leftIcon={<Ionicons name="log-out-outline" size={20} color="#FFFFFF" />}
            accessibilityLabel="Encerrar sessão"
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  scrollContent: {
    padding: Theme.spacing.md,
    paddingBottom: Theme.spacing.xxl,
  },
  profileHeader: {
    alignItems: 'center',
    marginVertical: Theme.spacing.md,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: Theme.spacing.sm,
  },
  avatarCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: Theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: Theme.colors.surface,
    ...Theme.shadows.card,
  },
  userName: {
    fontSize: Theme.typography.sizes.xl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    textAlign: 'center',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Theme.borderRadius.pill,
    marginTop: 6,
  },
  verifiedBadgeText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: '#15803D',
  },
  tempBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Theme.borderRadius.pill,
    marginTop: 6,
  },
  tempBadgeText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: '#B45309',
  },
  registerCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
    borderWidth: 1.5,
    borderColor: Theme.colors.primary,
    ...Theme.shadows.card,
  },
  registerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: Theme.spacing.md,
  },
  registerIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Theme.colors.eventBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  registerTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  registerSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  formGap: {
    gap: 6,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.colors.urgentBg,
    padding: Theme.spacing.sm,
    borderRadius: Theme.borderRadius.md,
    marginBottom: Theme.spacing.sm,
  },
  errorBoxText: {
    flex: 1,
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.urgent,
  },
  card: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
  },
  cardHeaderTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Theme.borderRadius.sm,
    backgroundColor: Theme.colors.surfaceMuted,
  },
  editBtnText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.primary,
  },
  editForm: {
    gap: 8,
  },
  editActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  cancelBtn: {
    flex: 1,
  },
  saveBtn: {
    flex: 1,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    gap: 12,
  },
  infoTexts: {
    flex: 1,
  },
  infoLabel: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textMuted,
  },
  infoValue: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textPrimary,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Theme.colors.borderLight,
    marginVertical: Theme.spacing.xs,
  },
  sectionContainer: {
    marginBottom: Theme.spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    gap: 8,
  },
  sectionTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    flexShrink: 1,
  },
  sectionHint: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginBottom: Theme.spacing.sm,
  },
  addChildBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 4,
    backgroundColor: Theme.colors.eventBg,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.pill,
  },
  addChildBtnText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  addChildFormCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.sm,
    borderWidth: 1,
    borderColor: Theme.colors.primary,
    ...Theme.shadows.card,
  },
  addChildFormTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  addChildFormSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    marginBottom: Theme.spacing.sm,
    lineHeight: 16,
  },
  childrenList: {
    gap: 8,
  },
  childCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  childCardActive: {
    borderWidth: 1.5,
    borderColor: Theme.colors.primary,
    backgroundColor: Theme.colors.eventBg,
  },
  childCardOutlined: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: Theme.colors.primary,
    shadowOpacity: 0,
    elevation: 0,
  },
  childIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Theme.spacing.md,
  },
  childIconBoxActive: {
    backgroundColor: Theme.colors.primary,
  },
  childIconBoxOutlined: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: Theme.colors.primary,
  },
  childInfo: {
    flex: 1,
    marginRight: 8,
  },
  childName: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  childMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  childBadge: {
    backgroundColor: Theme.colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Theme.borderRadius.sm,
  },
  childBadgeText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.primary,
  },
  childMatriculaText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
  },
  activeChildPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Theme.borderRadius.pill,
  },
  activeChildPillText: {
    fontSize: 11,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  switchChildPill: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: Theme.colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Theme.borderRadius.pill,
  },
  switchChildPillText: {
    fontSize: 11,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  pressed: {
    opacity: 0.85,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  settingTextGroup: {
    flex: 1,
    paddingRight: Theme.spacing.md,
  },
  settingTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textPrimary,
  },
  settingSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  logoutWrapper: {
    marginTop: Theme.spacing.md,
  },
  emptyChildContainer: {
    backgroundColor: Theme.colors.surface,
    padding: Theme.spacing.lg,
    borderRadius: Theme.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  emptyChildText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textMuted,
    textAlign: 'center',
  },
});
