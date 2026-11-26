/**
 * src/components/common/SeletorImagemComunicado.tsx
 * Componente visual para seleção e compactação on-device de imagem ilustrativa
 * para publicação de comunicados escolares (Coordenação CEPAE).
 */

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { compressaoArquivosService } from '../../services/compressaoArquivosService';
import { Theme } from '../../constants/theme';

export interface MetaImagemComunicado {
  nome: string;
  tamanhoFormatado: string;
  economia: number;
}

export interface SeletorImagemComunicadoProps {
  imagemUrl?: string | null;
  metaImagem?: MetaImagemComunicado | null;
  onImagemSelecionada: (
    dataUri: string | null,
    meta?: MetaImagemComunicado | null
  ) => void;
  onErro?: (mensagemErro: string) => void;
  disabled?: boolean;
}

export const SeletorImagemComunicado: React.FC<SeletorImagemComunicadoProps> = ({
  imagemUrl,
  metaImagem,
  onImagemSelecionada,
  onErro,
  disabled = false,
}) => {
  const [compactando, setCompactando] = useState(false);

  const handleSelecionar = async () => {
    if (disabled || compactando) return;

    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['image/*'],
        copyToCacheDirectory: true,
      });

      if (res.canceled || !res.assets || res.assets.length === 0) {
        return;
      }

      setCompactando(true);
      const asset = res.assets[0];

      // Compactação adaptativa on-device (limita a largura em 1024px e otimiza JPEG)
      const resultado = await compressaoArquivosService.compactarArquivoLocal(
        {
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType,
          size: asset.size,
        },
        {
          maxWidth: 1024,
          qualidadeInicial: 0.65,
          qualidadeSecundaria: 0.45,
          tamanhoAlvoImagemBytes: 250 * 1024,
        }
      );

      if (resultado && resultado.dataUri) {
        onImagemSelecionada(resultado.dataUri, {
          nome: resultado.nomeArquivo,
          tamanhoFormatado: resultado.tamanhoFinalFormatado,
          economia: resultado.economiaPercentual,
        });
      }
    } catch (err: any) {
      console.error('Erro ao selecionar/compactar imagem do comunicado:', err);
      const msg =
        err?.message || 'Não foi possível processar e compactar a imagem selecionada.';
      onErro?.(msg);
    } finally {
      setCompactando(false);
    }
  };

  const handleRemover = () => {
    if (disabled || compactando) return;
    onImagemSelecionada(null, null);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Imagem Ilustrativa (Opcional):</Text>

      {compactando ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={Theme.colors.primary} />
          <View style={styles.loadingTexts}>
            <Text style={styles.loadingTitle}>Carregando imagem...</Text>
            <Text style={styles.loadingSub}>
              Preparando visualização da imagem
            </Text>
          </View>
        </View>
      ) : imagemUrl ? (
        <View style={styles.previewCard}>
          <View style={styles.imageWrapper}>
            <Image
              source={{ uri: imagemUrl }}
              style={styles.previewImage}
              contentFit="cover"
              transition={200}
              accessibilityLabel="Pré-visualização da imagem do comunicado"
            />
          </View>

          <View style={styles.footerRow}>
            <View style={styles.actionsBox}>
              <Pressable
                onPress={handleSelecionar}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel="Trocar imagem selecionada"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.actionBtn}
              >
                <Ionicons name="sync-outline" size={15} color={Theme.colors.primary} />
                <Text style={styles.actionBtnText}>Trocar</Text>
              </Pressable>

              <Pressable
                onPress={handleRemover}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel="Remover imagem do comunicado"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={[styles.actionBtn, styles.removeBtn]}
              >
                <Ionicons name="trash-outline" size={15} color={Theme.colors.urgent} />
                <Text style={[styles.actionBtnText, styles.removeBtnText]}>Remover</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : (
        <Pressable
          onPress={handleSelecionar}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Selecionar foto ou imagem da galeria"
          style={({ pressed }) => [
            styles.uploadButton,
            pressed && styles.uploadButtonPressed,
            disabled && styles.disabled,
          ]}
        >
          <View style={styles.iconCircle}>
            <Ionicons name="image-outline" size={22} color={Theme.colors.primary} />
          </View>
          <View style={styles.uploadTexts}>
            <Text style={styles.uploadTitle}>Adicionar foto ou imagem</Text>
            <Text style={styles.uploadSubtitle}>
              JPG, PNG ou WEBP
            </Text>
          </View>
          <View style={styles.pickBadge}>
            <Ionicons name="add" size={16} color={Theme.colors.primary} />
            <Text style={styles.pickBadgeText}>Escolher</Text>
          </View>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: Theme.spacing.md,
  },
  label: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    marginBottom: Theme.spacing.xs,
  },
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    borderWidth: 1.5,
    borderColor: Theme.colors.borderLight,
    borderStyle: 'dashed',
    borderRadius: Theme.borderRadius.md,
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: Theme.spacing.md,
    gap: 12,
    minHeight: 64,
  },
  uploadButtonPressed: {
    opacity: 0.85,
    backgroundColor: '#EEF2F6',
  },
  disabled: {
    opacity: 0.5,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Theme.colors.informativeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadTexts: {
    flex: 1,
  },
  uploadTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
  },
  uploadSubtitle: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    lineHeight: 15,
  },
  pickBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.pill,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    gap: 4,
  },
  pickBadgeText: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.primary,
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.informativeBg,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    gap: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  loadingTexts: {
    flex: 1,
  },
  loadingTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  loadingSub: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  previewCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    overflow: 'hidden',
    ...Theme.shadows.card,
  },
  imageWrapper: {
    width: '100%',
    height: 160,
    backgroundColor: Theme.colors.surfaceMuted,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: Theme.spacing.sm,
    paddingVertical: 8,
    backgroundColor: Theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderLight,
  },
  actionsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Theme.borderRadius.sm,
    backgroundColor: Theme.colors.surfaceMuted,
    gap: 4,
  },
  actionBtnText: {
    fontSize: 11,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.primary,
  },
  removeBtn: {
    backgroundColor: '#FEE2E2',
  },
  removeBtnText: {
    color: Theme.colors.urgent,
  },
});
