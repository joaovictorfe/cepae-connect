import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { comunicadosService, ordenarComunicadosMaisRecentesPrimeiro } from '../../services/comunicadosService';
import { Comunicado, CategoriaComunicado } from '../../types/comunicado';
import { HeaderBar } from '../../components/common/HeaderBar';
import { ComunicadoCard } from '../../components/common/ComunicadoCard';
import { LoadingOverlay } from '../../components/common/LoadingOverlay';
import { EmptyState } from '../../components/common/EmptyState';
import { Theme } from '../../constants/theme';

type FilterCategory = 'Todos' | CategoriaComunicado;

export default function ComunicadosResponsavelScreen() {
  const user = useAuthStore((s) => s.user);
  const [comunicados, setComunicados] = useState<Comunicado[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FilterCategory>('Todos');

  const carregarComunicados = async () => {
    try {
      // RN02 & RN03: Responsável vê Geral e da sua turma específica
      const data = await comunicadosService.getComunicados(user?.turmaId);
      setComunicados(data);
    } catch (err) {
      console.error('Erro ao carregar comunicados:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    carregarComunicados();
  }, [user?.turmaId]);

  const onRefresh = () => {
    setRefreshing(true);
    carregarComunicados();
  };

  const comunicadosFiltrados = useMemo(() => {
    const filtrados = comunicados.filter((item) => {
      const matchTexto =
        item.titulo.toLowerCase().includes(busca.toLowerCase()) ||
        item.conteudo.toLowerCase().includes(busca.toLowerCase());

      const matchCategoria =
        filtro === 'Todos' || item.categoria === filtro;

      return matchTexto && matchCategoria;
    });
    return ordenarComunicadosMaisRecentesPrimeiro(filtrados);
  }, [comunicados, busca, filtro]);

  const categorias: FilterCategory[] = [
    'Todos',
    'Urgente',
    'Informativo',
    'Evento',
    'Aviso',
  ];

  return (
    <View style={styles.container}>
      <HeaderBar showLogo />

      {loading ? (
        <LoadingOverlay message="Carregando mural..." />
      ) : (
        <FlatList
          data={comunicadosFiltrados}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Theme.colors.primary]}
              tintColor={Theme.colors.primary}
            />
          }
          ListHeaderComponent={
            <View style={styles.scrollHeaderBox}>
              <Text style={styles.headerTitle}>Mural de Comunicados</Text>
              <Text style={styles.headerSubtitle}>
                Acompanhe as últimas informações e eventos.
              </Text>

              {/* Search Bar */}
              <View style={styles.searchBar}>
                <Ionicons
                  name="search-outline"
                  size={20}
                  color={Theme.colors.placeholder}
                  style={styles.searchIcon}
                />
                <TextInput
                  placeholder="Buscar avisos e comunicados..."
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

              {/* Filter Pills */}
              <View style={styles.filtersRow}>
                {categorias.map((cat) => {
                  const isSelected = filtro === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setFiltro(cat)}
                      accessibilityRole="button"
                      accessibilityLabel={`Filtrar por ${cat}`}
                      style={[
                        styles.filterPill,
                        isSelected && styles.filterPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          isSelected && styles.filterPillTextActive,
                        ]}
                      >
                        {cat}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.itemPadding}>
              <EmptyState
                title="Nenhum comunicado encontrado"
                description="Não foram encontrados avisos para os filtros selecionados."
                iconName="chatbubbles-outline"
              />
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.itemPadding}>
              <ComunicadoCard comunicado={item} isAdmin={false} />
            </View>
          )}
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
  scrollHeaderBox: {
    backgroundColor: Theme.colors.surface,
    paddingHorizontal: Theme.spacing.md,
    paddingTop: Theme.spacing.md,
    paddingBottom: Theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
    marginBottom: Theme.spacing.md,
  },
  headerTitle: {
    fontSize: Theme.typography.sizes.xxl,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    marginBottom: Theme.spacing.md,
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
  filtersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: Theme.spacing.sm,
    flexWrap: 'wrap',
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.pill,
    backgroundColor: Theme.colors.surfaceMuted,
  },
  filterPillActive: {
    backgroundColor: Theme.colors.primary,
  },
  filterPillText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textSecondary,
  },
  filterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: Theme.typography.weights.bold,
  },
  listContent: {
    paddingBottom: Theme.spacing.xxl,
  },
  itemPadding: {
    paddingHorizontal: Theme.spacing.md,
  },
});
