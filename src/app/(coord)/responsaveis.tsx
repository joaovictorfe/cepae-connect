import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { HeaderBar } from '../../components/common/HeaderBar';
import { EmptyState } from '../../components/common/EmptyState';
import { Theme } from '../../constants/theme';
import { alunosService, ResponsavelDiretorio } from '../../services/alunosService';

export default function ContatosResponsaveisScreen() {
  const router = useRouter();

  const [responsaveis, setResponsaveis] = useState<ResponsavelDiretorio[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busca, setBusca] = useState('');

  // Feedback de cópia para área de transferência
  const [copiadoKey, setCopiadoKey] = useState<string | null>(null);
  const [mensagemFeedback, setMensagemFeedback] = useState<string | null>(null);

  const carregarResponsaveis = async () => {
    try {
      // Retorna apenas os responsáveis que já entraram na plataforma
      const dados = await alunosService.getResponsaveisQueAcessaram();
      setResponsaveis(dados);
    } catch (err) {
      console.error('Erro ao carregar contatos dos responsáveis:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    carregarResponsaveis();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    carregarResponsaveis();
  };

  // 2.1 - Search no topo que busca e filtra todas as informações contidas nos cards
  const responsaveisFiltrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return responsaveis;

    const qDigits = q.replace(/\D/g, '');

    return responsaveis.filter((r) => {
      // 1. Nome do responsável
      const matchNome = r.nome.toLowerCase().includes(q);

      // 2. Filhos do responsável (nome do dependente ou turma)
      const matchFilhos = r.filhos.some(
        (f) =>
          f.nome.toLowerCase().includes(q) ||
          f.turma.toLowerCase().includes(q)
      );

      // 3. Telefone (formatação textual ou dígitos puros)
      const telDigits = r.telefone.replace(/\D/g, '');
      const matchTelefone =
        r.telefone.toLowerCase().includes(q) ||
        (Boolean(qDigits) && telDigits.includes(qDigits));

      // 4. E-mail
      const matchEmail = r.email.toLowerCase().includes(q);

      return matchNome || matchFilhos || matchTelefone || matchEmail;
    });
  }, [responsaveis, busca]);

  // 2.2 - Copiar informação para área de transferência ao tocar no ícone de cópia
  const handleCopiar = async (
    valor: string,
    chave: string,
    tipo: 'Telefone' | 'E-mail'
  ) => {
    if (!valor) return;

    try {
      await Clipboard.setStringAsync(valor);
      setCopiadoKey(chave);
      setMensagemFeedback(`${tipo} copiado para a área de transferência!`);

      setTimeout(() => {
        setCopiadoKey(null);
        setMensagemFeedback(null);
      }, 2500);
    } catch (err) {
      console.warn('Erro ao copiar para clipboard:', err);
    }
  };

  const handleLigar = (tel: string) => {
    const digitos = tel.replace(/\D/g, '');
    if (digitos) {
      Linking.openURL(`tel:${digitos}`);
    }
  };

  const handleEnviarEmail = (mail: string) => {
    if (mail) {
      Linking.openURL(`mailto:${mail}`);
    }
  };

  return (
    <View style={styles.container}>
      <HeaderBar
        title="Contatos de Responsáveis"
        subtitle="Famílias ativas na plataforma"
        onBack={() => router.back()}
      />

      {/* 2.1 - Search no topo que busca e filtra todas as informações dos cards */}
      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Ionicons
            name="search-outline"
            size={20}
            color={Theme.colors.placeholder}
            style={styles.searchIcon}
          />
          <TextInput
            placeholder="Buscar por responsável, filho, turma, telefone ou e-mail..."
            placeholderTextColor={Theme.colors.placeholder}
            value={busca}
            onChangeText={setBusca}
            style={styles.searchInput}
          />
          {Boolean(busca) && (
            <Pressable
              onPress={() => setBusca('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Limpar busca"
            >
              <Ionicons name="close-circle" size={18} color={Theme.colors.placeholder} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Barra de Contagem e Feedback Visual */}
      <View style={styles.summaryBar}>
        <Text style={styles.summaryText}>
          {responsaveisFiltrados.length}{' '}
          {responsaveisFiltrados.length === 1
            ? 'responsável com acesso ativo'
            : 'responsáveis com acesso ativo'}
        </Text>
      </View>

      {/* Toast / Banner flutuante de feedback quando um dado for copiado */}
      {Boolean(mensagemFeedback) && (
        <View style={styles.feedbackToast} accessibilityRole="alert">
          <Ionicons name="checkmark-circle" size={18} color="#15803D" />
          <Text style={styles.feedbackToastText}>{mensagemFeedback}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Theme.colors.primary} />
          <Text style={styles.loadingText}>
            Localizando responsáveis que já acessaram a plataforma...
          </Text>
        </View>
      ) : (
        <FlatList
          data={responsaveisFiltrados}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Theme.colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState
              title={busca ? 'Nenhum responsável encontrado' : 'Nenhum login registrado ainda'}
              description={
                busca
                  ? 'Nenhum responsável corresponde aos critérios da busca. Tente buscar por outro nome, telefone ou turma.'
                  : 'Os responsáveis que realizarem login com a matrícula do dependente serão listados automaticamente aqui.'
              }
              iconName="people-outline"
            />
          }
          renderItem={({ item }) => {
            const telCopiado = copiadoKey === `tel-${item.id}`;
            const emailCopiado = copiadoKey === `email-${item.id}`;

            return (
              <View style={styles.guardianCard}>
                {/* Cabeçalho do Card: Avatar, Nome do Responsável e Badge de Acesso */}
                <View style={styles.cardHeader}>
                  <View style={styles.avatarCircle}>
                    <Text style={styles.avatarText}>{item.iniciais}</Text>
                  </View>

                  <View style={styles.headerInfo}>
                    <View style={styles.nameRow}>
                      <Text style={styles.guardianName} numberOfLines={1}>
                        {item.nome}
                      </Text>
                    </View>

                    <View style={styles.statusRow}>
                      <View style={styles.activeBadge}>
                        <Ionicons name="shield-checkmark" size={12} color="#15803D" />
                        <Text style={styles.activeBadgeText}>Acesso Realizado</Text>
                      </View>
                      {Boolean(item.ultimoAcesso) && (
                        <Text style={styles.lastAccessText}>
                          Último acesso: {item.ultimoAcesso}
                        </Text>
                      )}
                    </View>
                  </View>
                </View>

                {/* Filhos daquele Responsável */}
                <View style={styles.childrenSection}>
                  <Text style={styles.childrenLabel}>Filhos / Dependentes:</Text>
                  <View style={styles.childrenChips}>
                    {item.filhos && item.filhos.length > 0 ? (
                      item.filhos.map((f, i) => (
                        <View key={`${item.id}-filho-${i}`} style={styles.childChip}>
                          <Ionicons
                            name="school-outline"
                            size={12}
                            color={Theme.colors.primary}
                          />
                          <Text style={styles.childChipText}>
                            {f.nome}{' '}
                            <Text style={styles.childChipTurma}>({f.turma})</Text>
                          </Text>
                        </View>
                      ))
                    ) : (
                      <Text style={styles.noChildrenText}>
                        Nenhum dependente vinculado diretamente
                      </Text>
                    )}
                  </View>
                </View>

                {/* 2.2 - Telefone com Ícone de Cópia à Direita */}
                <View style={styles.contactItemRow}>
                  <Pressable
                    onPress={() => item.telefone ? handleLigar(item.telefone) : undefined}
                    disabled={!item.telefone}
                    style={styles.contactInfoPressable}
                    accessibilityRole="button"
                    accessibilityLabel={item.telefone ? `Ligar para telefone ${item.telefone}` : 'Telefone não informado'}
                  >
                    <View style={styles.contactIconBox}>
                      <Ionicons
                        name="call-outline"
                        size={16}
                        color={Theme.colors.primary}
                      />
                    </View>
                    <View style={styles.contactTexts}>
                      <Text style={styles.contactLabel}>Telefone:</Text>
                      <Text style={[styles.contactValue, !item.telefone && { color: Theme.colors.placeholder }]}>
                        {item.telefone || 'Não informado'}
                      </Text>
                    </View>
                  </Pressable>

                  {Boolean(item.telefone) && (
                    <Pressable
                      onPress={() =>
                        handleCopiar(item.telefone, `tel-${item.id}`, 'Telefone')
                      }
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Copiar telefone de ${item.nome}`}
                      style={[
                        styles.copyButton,
                        telCopiado && styles.copyButtonSuccess,
                      ]}
                    >
                      <Ionicons
                        name={telCopiado ? 'checkmark-circle' : 'copy-outline'}
                        size={18}
                        color={telCopiado ? '#15803D' : Theme.colors.primary}
                      />
                    </Pressable>
                  )}
                </View>

                {/* 2.2 - E-mail com Ícone de Cópia à Direita */}
                <View style={styles.contactItemRow}>
                  <Pressable
                    onPress={() => item.email ? handleEnviarEmail(item.email) : undefined}
                    disabled={!item.email}
                    style={styles.contactInfoPressable}
                    accessibilityRole="button"
                    accessibilityLabel={item.email ? `Enviar e-mail para ${item.email}` : 'E-mail não informado'}
                  >
                    <View style={styles.contactIconBox}>
                      <Ionicons
                        name="mail-outline"
                        size={16}
                        color={Theme.colors.primary}
                      />
                    </View>
                    <View style={styles.contactTexts}>
                      <Text style={styles.contactLabel}>E-mail:</Text>
                      <Text style={[styles.contactValue, !item.email && { color: Theme.colors.placeholder }]} numberOfLines={1}>
                        {item.email || 'Não informado'}
                      </Text>
                    </View>
                  </Pressable>

                  {Boolean(item.email) && (
                    <Pressable
                      onPress={() =>
                        handleCopiar(item.email, `email-${item.id}`, 'E-mail')
                      }
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Copiar e-mail de ${item.nome}`}
                      style={[
                        styles.copyButton,
                        emailCopiado && styles.copyButtonSuccess,
                      ]}
                    >
                      <Ionicons
                        name={emailCopiado ? 'checkmark-circle' : 'copy-outline'}
                        size={18}
                        color={emailCopiado ? '#15803D' : Theme.colors.primary}
                      />
                    </Pressable>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  searchSection: {
    backgroundColor: Theme.colors.surface,
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: Theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.borderRadius.md,
    paddingHorizontal: Theme.spacing.md,
    minHeight: 44,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  searchIcon: {
    marginRight: Theme.spacing.xs,
  },
  searchInput: {
    flex: 1,
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textPrimary,
    paddingVertical: 6,
  },
  summaryBar: {
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: Theme.spacing.xs,
    backgroundColor: Theme.colors.surfaceMuted,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
  },
  summaryText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.typography.weights.medium,
  },
  feedbackToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    marginHorizontal: Theme.spacing.md,
    marginTop: Theme.spacing.sm,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Theme.borderRadius.md,
    ...Theme.shadows.card,
  },
  feedbackToastText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: '#15803D',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Theme.spacing.xl,
    gap: 12,
  },
  loadingText: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
  },
  listContent: {
    padding: Theme.spacing.md,
    paddingBottom: Theme.spacing.xxl,
  },
  guardianCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Theme.spacing.sm,
    paddingBottom: Theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Theme.colors.eventBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Theme.spacing.sm,
  },
  avatarText: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  headerInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  guardianName: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Theme.borderRadius.pill,
  },
  activeBadgeText: {
    fontSize: 10,
    fontWeight: Theme.typography.weights.bold,
    color: '#15803D',
  },
  lastAccessText: {
    fontSize: Theme.typography.sizes.xxs,
    color: Theme.colors.textSecondary,
  },
  childrenSection: {
    marginVertical: Theme.spacing.xs,
  },
  childrenLabel: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textSecondary,
    marginBottom: 4,
  },
  childrenChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  childChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Theme.colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Theme.borderRadius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  childChipText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textPrimary,
  },
  childChipTurma: {
    color: Theme.colors.primary,
    fontWeight: Theme.typography.weights.semiBold,
  },
  noChildrenText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.placeholder,
    fontStyle: 'italic',
  },
  contactItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.borderRadius.md,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  contactInfoPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: 8,
  },
  contactIconBox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Theme.colors.informativeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactTexts: {
    flex: 1,
  },
  contactLabel: {
    fontSize: 10,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textSecondary,
    textTransform: 'uppercase',
  },
  contactValue: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textPrimary,
    marginTop: 1,
  },
  copyButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  copyButtonSuccess: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
});
