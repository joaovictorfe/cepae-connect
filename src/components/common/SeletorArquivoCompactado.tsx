/**
 * src/components/common/SeletorArquivoCompactado.tsx
 * Componente visual reutilizável para seleção e compactação on-device de arquivos (Imagens e PDFs).
 * Exibe feedback claro de progresso, miniatura da imagem/PDF e percentual de economia de armazenamento.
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
import {
  OpcoesCompressaoArquivo,
  ResultadoCompressaoArquivo,
  TipoMidiaCompactavel,
} from '../../types/arquivoCompactado';
import { Theme } from '../../constants/theme';

export interface SeletorArquivoCompactadoProps {
  /** Arquivo atualmente processado/compactado */
  arquivoCompactado: ResultadoCompressaoArquivo | null;
  /** Callback disparado após selecionar e compactar um arquivo (ou remover com null) */
  onArquivoSelecionado: (resultado: ResultadoCompressaoArquivo | null) => void;
  /** Callback opcional disparado em caso de erro de validação/tamanho */
  onErro?: (mensagemErro: string) => void;
  /** Tipos de mídia aceitos (padrão: ['imagem', 'pdf']) */
  tiposPermitidos?: TipoMidiaCompactavel[];
  /** Opções customizadas de compressão */
  opcoesCompressao?: OpcoesCompressaoArquivo;
  /** Rótulo superior do campo */
  label?: string;
}

export const SeletorArquivoCompactado: React.FC<SeletorArquivoCompactadoProps> = ({
  arquivoCompactado,
  onArquivoSelecionado,
  onErro,
  tiposPermitidos = ['imagem', 'pdf'],
  opcoesCompressao,
  label = 'Arquivo do Dispositivo (Imagem ou PDF)',
}) => {
  const [compactando, setCompactando] = useState(false);

  const aceitaImagem = tiposPermitidos.includes('imagem');
  const aceitaPdf = tiposPermitidos.includes('pdf');

  const subtituloFormatos =
    aceitaImagem && aceitaPdf
      ? 'Imagens (JPG, PNG, WEBP) ou PDF até 2.5 MB'
      : aceitaImagem
      ? 'Imagens (JPG, PNG, WEBP)'
      : 'Documentos PDF até 2.5 MB';

  const handleSelecionar = async () => {
    if (compactando) return;

    try {
      const permitidos = tiposPermitidos || ['imagem', 'pdf'];
      const mimeTypes: string[] = [];

      if (permitidos.includes('imagem')) {
        mimeTypes.push('image/*');
      }
      if (permitidos.includes('pdf')) {
        mimeTypes.push('application/pdf');
      }

      const res = await DocumentPicker.getDocumentAsync({
        type: mimeTypes.length > 0 ? mimeTypes : ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });

      if (res.canceled || !res.assets || res.assets.length === 0) {
        return;
      }

      // O estado de carregamento só é ativado após a seleção confirmada
      setCompactando(true);

      const asset = res.assets[0];
      const resultado = await compressaoArquivosService.compactarArquivoLocal(
        {
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType,
          size: asset.size,
        },
        opcoesCompressao
      );

      if (resultado) {
        onArquivoSelecionado(resultado);
      }
    } catch (err: any) {
      const msg =
        err?.message || 'Não foi possível processar o arquivo selecionado.';
      onErro?.(msg);
    } finally {
      setCompactando(false);
    }
  };

  return (
    <View style={styles.container}>
      {Boolean(label) && <Text style={styles.label}>{label}</Text>}

      {compactando ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={Theme.colors.primary} />
          <View style={styles.loadingTexts}>
            <Text style={styles.loadingTitle}>Processando arquivo...</Text>
            <Text style={styles.loadingSub}>
              Preparando o documento para envio
            </Text>
          </View>
        </View>
      ) : arquivoCompactado ? (
        <View style={styles.selectedCard}>
          {/* Miniatura ou Ícone à esquerda */}
          <View style={styles.previewBox}>
            {arquivoCompactado.tipoMidia === 'imagem' &&
            (arquivoCompactado.thumbnailDataUri || arquivoCompactado.dataUri) ? (
              <Image
                source={{
                  uri: arquivoCompactado.thumbnailDataUri || arquivoCompactado.dataUri,
                }}
                style={styles.previewImage}
                contentFit="cover"
              />
            ) : (
              <View style={styles.pdfBadgeBox}>
                <Ionicons name="document-text" size={24} color={Theme.colors.primary} />
                <Text style={styles.pdfBadgeText}>PDF</Text>
              </View>
            )}
          </View>

          {/* Metadados */}
          <View style={styles.infoBox}>
            <Text style={styles.fileName} numberOfLines={1}>
              {arquivoCompactado.nomeArquivo}
            </Text>

            <View style={styles.statsRow}>
              <View style={styles.sizeBadge}>
                <Text style={styles.sizeBadgeText}>
                  {arquivoCompactado.tamanhoFinalFormatado} • Pronto para envio
                </Text>
              </View>
            </View>
          </View>

          {/* Ações: Trocar ou Remover */}
          <View style={styles.actionsBox}>
            <Pressable
              onPress={handleSelecionar}
              accessibilityRole="button"
              accessibilityLabel="Trocar arquivo selecionado"
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              style={styles.swapBtn}
            >
              <Ionicons name="sync-outline" size={16} color={Theme.colors.primary} />
            </Pressable>

            <Pressable
              onPress={() => onArquivoSelecionado(null)}
              accessibilityRole="button"
              accessibilityLabel="Remover arquivo selecionado"
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              style={styles.removeBtn}
            >
              <Ionicons name="trash-outline" size={16} color={Theme.colors.urgent} />
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable
          onPress={handleSelecionar}
          accessibilityRole="button"
          accessibilityLabel="Selecionar imagem ou arquivo PDF do dispositivo"
          style={({ pressed }) => [
            styles.pickerButton,
            pressed && styles.pickerButtonPressed,
          ]}
        >
          <View style={styles.iconCircle}>
            <Ionicons name="cloud-upload-outline" size={24} color={Theme.colors.primary} />
          </View>
          <View style={styles.pickerTexts}>
            <Text style={styles.pickerTitle}>
              Toque para selecionar Imagem ou PDF
            </Text>
            <Text style={styles.pickerSubtitle}>{subtituloFormatos}</Text>
          </View>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: Theme.spacing.lg,
  },
  label: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textPrimary,
    marginBottom: 8,
  },
  pickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surface,
    borderWidth: 1.5,
    borderColor: Theme.colors.border,
    borderStyle: 'dashed',
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    gap: 12,
    minHeight: 74,
  },
  pickerButtonPressed: {
    opacity: 0.85,
    backgroundColor: Theme.colors.surfaceMuted,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Theme.colors.informativeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerTexts: {
    flex: 1,
  },
  pickerTitle: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
  },
  pickerSubtitle: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    lineHeight: 15,
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.informativeBg,
    borderRadius: Theme.borderRadius.lg,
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
  selectedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: Theme.borderRadius.lg,
    padding: 10,
    borderWidth: 1,
    borderColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  previewBox: {
    width: 52,
    height: 56,
    borderRadius: Theme.borderRadius.md,
    backgroundColor: Theme.colors.surfaceMuted,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  pdfBadgeBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  pdfBadgeText: {
    fontSize: 9,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.primary,
  },
  infoBox: {
    flex: 1,
    marginRight: 8,
  },
  fileName: {
    fontSize: Theme.typography.sizes.sm,
    fontWeight: Theme.typography.weights.semiBold,
    color: Theme.colors.textPrimary,
    marginBottom: 4,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  sizeBadge: {
    backgroundColor: Theme.colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.borderRadius.pill,
  },
  sizeBadgeText: {
    fontSize: 11,
    fontWeight: Theme.typography.weights.medium,
    color: Theme.colors.textSecondary,
  },
  actionsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  swapBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Theme.colors.informativeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
