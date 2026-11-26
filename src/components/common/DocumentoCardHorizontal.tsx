import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { ItemDocumentoVisualizacao } from '../../types/documento';
import { Theme } from '../../constants/theme';

export interface DocumentoCardHorizontalProps {
  item: ItemDocumentoVisualizacao;
  onPress: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  showCoordActions?: boolean;
}

export const DocumentoCardHorizontal: React.FC<DocumentoCardHorizontalProps> = ({
  item,
  onPress,
  onEdit,
  onDelete,
  showCoordActions = false,
}) => {
  const [imageError, setImageError] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Abrir documento ${item.titulo}`}
      style={({ pressed }) => [
        styles.cardContainer,
        pressed && styles.pressed,
      ]}
    >
      {/* Thumbnail à esquerda */}
      <View style={styles.thumbnailBox}>
        {item.thumbnailUrl && !imageError ? (
          <Image
            source={{ uri: item.thumbnailUrl }}
            style={styles.thumbnailImage}
            contentFit="cover"
            transition={200}
            onError={() => setImageError(true)}
          />
        ) : (
          <View style={styles.thumbnailFallback}>
            <Ionicons
              name={item.tipoMidia === 'imagem' ? 'image-outline' : 'document-text'}
              size={24}
              color={Theme.colors.primary}
            />
            <Text style={styles.thumbnailPdfText}>
              {item.tipoMidia === 'imagem' ? 'IMG' : 'PDF'}
            </Text>
          </View>
        )}
      </View>

      {/* Textos informativos centrais */}
      <View style={styles.infoContent}>
        <Text style={styles.titleText} numberOfLines={2}>
          {item.titulo}
        </Text>
        <View style={styles.metaRow}>
          <Ionicons
            name="time-outline"
            size={12}
            color={Theme.colors.placeholder}
            style={styles.timeIcon}
          />
          <Text style={styles.dateText}>
            {item.dataModificacao ? `Atualizado em ${item.dataModificacao}` : 'Documento Oficial'}
          </Text>
          {Boolean(item.tamanhoFormatado) && (
            <Text style={styles.sizeText}>• {item.tamanhoFormatado}</Text>
          )}
        </View>
      </View>

      {/* Ações à direita: Edição e Exclusão para Coordenação, ou Olho para Responsável */}
      <View style={styles.actionColumn}>
        {showCoordActions ? (
          <View style={styles.coordActionsRow}>
            {Boolean(onEdit) && (
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  onEdit?.();
                }}
                accessibilityRole="button"
                accessibilityLabel={`Editar nome do documento ${item.titulo}`}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                style={styles.editBtn}
              >
                <Ionicons name="create-outline" size={16} color={Theme.colors.primary} />
              </Pressable>
            )}
            {Boolean(onDelete) && (
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  onDelete?.();
                }}
                accessibilityRole="button"
                accessibilityLabel={`Excluir documento ${item.titulo}`}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                style={styles.deleteBtn}
              >
                <Ionicons name="trash-outline" size={16} color={Theme.colors.urgent} />
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.viewIconCircle}>
            <Ionicons
              name="eye-outline"
              size={18}
              color={Theme.colors.primary}
            />
          </View>
        )}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: Theme.borderRadius.lg,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    minHeight: 76,
    ...Theme.shadows.card,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  thumbnailBox: {
    width: 52,
    height: 56,
    borderRadius: Theme.borderRadius.md,
    backgroundColor: Theme.colors.surfaceMuted,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  thumbnailImage: {
    width: '100%',
    height: '100%',
  },
  thumbnailFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  thumbnailPdfText: {
    fontSize: 9,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  infoContent: {
    flex: 1,
    justifyContent: 'center',
    marginRight: 6,
  },
  titleText: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    lineHeight: 19,
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  timeIcon: {
    marginRight: 4,
  },
  dateText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
  },
  sizeText: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.placeholder,
    marginLeft: 4,
  },
  actionColumn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  coordActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Theme.colors.informativeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Theme.colors.informativeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
