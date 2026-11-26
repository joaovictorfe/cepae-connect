import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { documentosService } from '../../services/documentosService';
import { GrupoSecaoDocumentos, ItemDocumentoVisualizacao } from '../../types/documento';
import { HeaderBar } from '../../components/common/HeaderBar';
import { LoadingOverlay } from '../../components/common/LoadingOverlay';
import { EmptyState } from '../../components/common/EmptyState';
import { DocumentoCardHorizontal } from '../../components/common/DocumentoCardHorizontal';
import { DocumentoViewerModal } from '../../components/common/DocumentoViewerModal';
import { Theme } from '../../constants/theme';

export default function DocumentosResponsavelScreen() {
  const router = useRouter();
  const [grupos, setGrupos] = useState<GrupoSecaoDocumentos[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busca, setBusca] = useState('');
  const [secoesMinimizadas, setSecoesMinimizadas] = useState<Set<string>>(new Set());
  const [documentoAtivo, setDocumentoAtivo] = useState<ItemDocumentoVisualizacao | null>(null);

  const carregarDocumentos = async () => {
    try {
      const data = await documentosService.obterDocumentosAgrupados();
      setGrupos(data);
    } catch (err) {
      console.error('Erro ao buscar documentos institucionais:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    carregarDocumentos();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    carregarDocumentos();
  };

  const toggleMinimizarSecao = (secaoId: string) => {
    setSecoesMinimizadas((prev) => {
      const novo = new Set(prev);
      if (novo.has(secaoId)) {
        novo.delete(secaoId);
      } else {
        novo.add(secaoId);
      }
      return novo;
    });
  };

  const gruposFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return grupos;

    return grupos
      .map((grupo) => {
        const itensFiltrados = grupo.itens.filter(
          (item) =>
            item.titulo.toLowerCase().includes(termo) ||
            grupo.tituloSecao.toLowerCase().includes(termo)
        );
        return {
          ...grupo,
          itens: itensFiltrados,
        };
      })
      .filter((grupo) => grupo.itens.length > 0);
  }, [grupos, busca]);

  return (
    <View style={styles.container}>
      <HeaderBar
        title="Documentos Oficiais"
        onBack={() => router.back()}
      />

      {loading ? (
        <LoadingOverlay message="Carregando documentos institucionais..." />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Theme.colors.primary]}
              tintColor={Theme.colors.primary}
            />
          }
        >
          {/* Header e Instruções dentro do Scroll */}
          <View style={styles.scrollHeaderBox}>
            <Text style={styles.headerTitle}>Repositório Institucional</Text>
            <Text style={styles.headerSubtitle}>
              Consulte regimentos, manuais e circulares oficiais disponibilizados pelo CEPAE.
            </Text>

            {/* Barra de Pesquisa */}
            <View style={styles.searchBar}>
              <Ionicons
                name="search-outline"
                size={20}
                color={Theme.colors.placeholder}
                style={styles.searchIcon}
              />
              <TextInput
                placeholder="Buscar por documentos ou seções..."
                placeholderTextColor={Theme.colors.placeholder}
                value={busca}
                onChangeText={setBusca}
                style={styles.searchInput}
              />
              {Boolean(busca) && (
                <Pressable onPress={() => setBusca('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Ionicons name="close-circle" size={18} color={Theme.colors.placeholder} />
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.listContainer}>
            {gruposFiltrados.length === 0 ? (
              <EmptyState
                title="Nenhum documento disponível"
                description="Quando a coordenação disponibilizar documentos e pastas oficiais, eles aparecerão aqui organizados por seções."
                iconName="folder-open-outline"
              />
            ) : (
              gruposFiltrados.map((grupo) => {
                const isSecaoPasta = grupo.tipoOrigem === 'pasta_drive';
                const isMinimizada = secoesMinimizadas.has(grupo.secaoId);

                return (
                  <View key={grupo.secaoId} style={styles.sectionContainerBox}>
                    {/* Cabeçalho da Seção com Botão de Minimizar */}
                    <View style={styles.sectionHeaderRow}>
                      <View style={styles.sectionTitleBox}>
                        <Ionicons
                          name={isSecaoPasta ? 'folder-open' : 'documents'}
                          size={20}
                          color={Theme.colors.primary}
                        />
                        <Text style={styles.sectionTitleText} numberOfLines={1}>
                          {grupo.tituloSecao}
                        </Text>
                        <View style={styles.countBadge}>
                          <Text style={styles.countBadgeText}>
                            {grupo.itens.length} {grupo.itens.length === 1 ? 'arquivo' : 'arquivos'}
                          </Text>
                        </View>
                      </View>

                      <Pressable
                        onPress={() => toggleMinimizarSecao(grupo.secaoId)}
                        accessibilityRole="button"
                        accessibilityLabel={
                          isMinimizada
                            ? `Expandir seção ${grupo.tituloSecao}`
                            : `Minimizar seção ${grupo.tituloSecao}`
                        }
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        style={styles.minimizeBtn}
                      >
                        <Ionicons
                          name={isMinimizada ? 'chevron-down' : 'chevron-up'}
                          size={20}
                          color={Theme.colors.textSecondary}
                        />
                      </Pressable>
                    </View>

                    {/* Cards Horizontais da Seção (quando expandida) */}
                    {!isMinimizada && (
                      <View style={styles.cardsWrapper}>
                        {grupo.itens.map((item) => (
                          <DocumentoCardHorizontal
                            key={item.id}
                            item={item}
                            onPress={() => setDocumentoAtivo(item)}
                            showCoordActions={false}
                          />
                        ))}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>
      )}

      {/* Visualizador Integrado Limpo em Tela Cheia */}
      <DocumentoViewerModal
        visible={Boolean(documentoAtivo)}
        titulo={documentoAtivo?.titulo || 'Documento Oficial'}
        previewUrl={documentoAtivo?.previewUrl || ''}
        categoria={documentoAtivo?.categoria}
        documento={documentoAtivo}
        onClose={() => setDocumentoAtivo(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  scrollHeaderBox: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: Theme.spacing.md,
    paddingTop: Theme.spacing.md,
    paddingBottom: Theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
    width: '100%',
  },
  listContainer: {
    paddingHorizontal: Theme.spacing.md,
    paddingTop: Theme.spacing.md,
  },
  headerTitle: {
    fontSize: Theme.typography.sizes.xl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    marginBottom: Theme.spacing.sm,
    lineHeight: 19,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.borderRadius.md,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 4,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textPrimary,
  },
  sectionContainerBox: {
    backgroundColor: '#EDF2F7',
    borderRadius: Theme.borderRadius.lg,
    padding: 12,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  sectionTitleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
    marginRight: 8,
  },
  sectionTitleText: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    flexShrink: 1,
  },
  countBadge: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Theme.borderRadius.pill,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  countBadgeText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.typography.weights.medium,
  },
  minimizeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
  },
  cardsWrapper: {
    marginTop: 8,
  },
});
