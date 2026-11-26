import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Comunicado } from '../../types/comunicado';
import { formatarDataComunicado } from '../../services/comunicadosService';
import { Theme } from '../../constants/theme';

export interface ComunicadoCardProps {
  comunicado: Comunicado;
  isAdmin?: boolean;
  onPress?: () => void;
  onEdit?: (comunicado: Comunicado) => void;
  onDelete?: (id: string) => void;
}

export const ComunicadoCard: React.FC<ComunicadoCardProps> = ({
  comunicado,
  isAdmin = false,
  onPress,
  onEdit,
  onDelete,
}) => {
  const isUrgent =
    comunicado.categoria === 'Urgente' || comunicado.importante;

  const getCategoryStyle = () => {
    switch (comunicado.categoria) {
      case 'Urgente':
        return {
          bg: Theme.colors.urgentBg,
          text: Theme.colors.urgent,
          label: 'Urgente',
        };
      case 'Informativo':
        return {
          bg: Theme.colors.informativeBg,
          text: Theme.colors.informative,
          label: 'Informativo',
        };
      case 'Evento':
        return {
          bg: Theme.colors.eventBg,
          text: Theme.colors.event,
          label: 'Evento',
        };
      case 'Aviso':
      default:
        return {
          bg: '#E7E8EF',
          text: Theme.colors.textSecondary,
          label: comunicado.categoria || 'Aviso',
        };
    }
  };

  const cat = getCategoryStyle();
  const getScopeLabel = () => {
    if (comunicado.escopo !== 'Turma') {
      return 'Todas as Turmas';
    }
    if (comunicado.turmasNomes && comunicado.turmasNomes.length > 0) {
      if (comunicado.turmasNomes.length === 1) {
        return comunicado.turmasNomes[0];
      }
      if (comunicado.turmasNomes.length <= 2) {
        return comunicado.turmasNomes.join(', ');
      }
      return `${comunicado.turmasNomes.length} Turmas`;
    }
    return comunicado.turmaNome || 'Turmas Específicas';
  };
  const scopeLabel = getScopeLabel();

  const CardWrapper = onPress ? Pressable : View;

  return (
    <CardWrapper
      style={[styles.card, isUrgent && styles.cardUrgent]}
      onPress={onPress}
    >
      {/* Top badges & date */}
      <View style={styles.topRow}>
        <View style={styles.badgesRow}>
          <View style={[styles.badge, { backgroundColor: cat.bg }]}>
            <Text style={[styles.badgeText, { color: cat.text }]}>
              {cat.label}
            </Text>
          </View>
          <View style={[styles.badge, styles.scopeBadge]}>
            <Text style={styles.scopeBadgeText}>{scopeLabel}</Text>
          </View>
        </View>

        {isAdmin ? (
          <View style={styles.topActionsRow}>
            <Pressable
              onPress={() => onEdit?.(comunicado)}
              accessibilityRole="button"
              accessibilityLabel="Editar comunicado"
              style={styles.iconActionBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="create-outline" size={16} color={Theme.colors.primary} />
            </Pressable>

            <Pressable
              onPress={() => onDelete?.(comunicado.id)}
              accessibilityRole="button"
              accessibilityLabel="Excluir comunicado"
              style={[styles.iconActionBtn, styles.deleteIconBtn]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="trash-outline" size={16} color={Theme.colors.danger} />
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Imagem do Comunicado (abaixo das tags de categoria e escopo) */}
      {Boolean(comunicado.imagemUrl) && (
        <View style={styles.imageContainer}>
          <Image
            source={{ uri: comunicado.imagemUrl! }}
            style={styles.cardImage}
            contentFit="cover"
            transition={200}
            accessibilityLabel={`Imagem ilustrativa do comunicado: ${comunicado.titulo}`}
          />
        </View>
      )}

      {/* Title */}
      <Text style={styles.title}>{comunicado.titulo}</Text>

      {/* Content - Exibe todo o conteúdo sem corte nem limite vertical */}
      <Text style={styles.body}>
        {comunicado.conteudo}
      </Text>

      {/* Attachment indicator if present */}
      {Boolean(comunicado.anexoNome || comunicado.anexoUrl) && (
        <View style={styles.attachmentRow}>
          <Ionicons name="document-attach-outline" size={16} color={Theme.colors.primary} />
          <Text style={styles.attachmentText}>
            {comunicado.anexoNome || 'Documento anexado (PDF)'}
          </Text>
        </View>
      )}

      {/* Card Footer: data programática à direita ("Hoje", "Ontem" ou "dd/mm/aaaa") */}
      <View style={styles.cardFooter}>
        <View style={styles.footerDateBox}>
          <Ionicons
            name="calendar-outline"
            size={13}
            color={Theme.colors.placeholder}
            style={styles.footerDateIcon}
          />
          <Text style={styles.dateText}>{formatarDataComunicado(comunicado)}</Text>
        </View>
      </View>
    </CardWrapper>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  cardUrgent: {
    borderLeftWidth: 4,
    borderLeftColor: Theme.colors.urgent,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.borderRadius.sm,
  },
  badgeText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
  },
  scopeBadge: {
    backgroundColor: Theme.colors.neutralBadgeBg,
  },
  scopeBadgeText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textSecondary,
  },
  dateText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.placeholder,
    fontWeight: Theme.typography.weights.medium,
  },
  imageContainer: {
    width: '100%',
    height: 190,
    borderRadius: Theme.borderRadius.md,
    overflow: 'hidden',
    marginTop: 4,
    marginBottom: 6,
    backgroundColor: Theme.colors.surfaceMuted,
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    marginTop: 2,
    marginBottom: 4,
    lineHeight: 22,
  },
  body: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    lineHeight: 20,
  },
  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    paddingHorizontal: Theme.spacing.sm,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.sm,
    marginTop: Theme.spacing.sm,
  },
  attachmentText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.primary,
    marginLeft: 6,
    fontWeight: Theme.typography.weights.medium,
  },
  topActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Theme.colors.informativeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteIconBtn: {
    backgroundColor: '#FEE2E2',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: Theme.spacing.sm,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderLight,
  },
  footerDateBox: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerDateIcon: {
    marginRight: 4,
  },
});
