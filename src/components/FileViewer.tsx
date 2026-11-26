import React from 'react';
import {
  Modal as RNModal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Colors } from '../constants/colors';
import { Spacing } from '../constants/spacing';
import { Typography } from '../constants/typography';
import { Button } from './Button';

export interface FileViewerProps {
  visible: boolean;
  onClose: () => void;
  fileName: string;
  fileUrl?: string;
  fileType?: string;
}

export const FileViewer: React.FC<FileViewerProps> = ({
  visible,
  onClose,
  fileName,
  fileUrl,
  fileType = 'Documento PDF',
}) => {
  return (
    <RNModal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerInfo}>
            <Text style={styles.title} numberOfLines={1}>
              {fileName}
            </Text>
            <Text style={styles.subtitle}>{fileType}</Text>
          </View>
          <Pressable
            onPress={onClose}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Fechar visualizador de documento"
            style={styles.closeButton}
          >
            <Text style={styles.closeText}>Fechar</Text>
          </Pressable>
        </View>

        <View style={styles.body}>
          {/* Casca funcional transparente do visualizador de arquivo */}
          <View style={styles.previewBox}>
            <Text style={styles.iconDoc}>📄</Text>
            <Text style={styles.previewTitle}>{fileName}</Text>
            <Text style={styles.previewDescription}>
              Visualizador integrado institucional CEPAE.
            </Text>
            {Boolean(fileUrl) && (
              <Text style={styles.urlText} numberOfLines={1}>
                {fileUrl}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.footer}>
          <Button
            title="Concluído"
            onPress={onClose}
            accessibilityLabel="Concluir visualização"
          />
        </View>
      </View>
    </RNModal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.neutral.background,
  },
  header: {
    minHeight: 56,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.neutral.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral.divider,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerInfo: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  title: {
    fontSize: Typography.sizes.md,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
  },
  subtitle: {
    fontSize: Typography.sizes.xs,
    color: Colors.neutral.textMuted,
  },
  closeButton: {
    minWidth: Spacing.minTouchTarget,
    minHeight: Spacing.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: Typography.sizes.sm,
    fontWeight: Typography.weights.bold,
    color: Colors.primary.main,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  previewBox: {
    width: '100%',
    padding: Spacing.xl,
    backgroundColor: Colors.neutral.surface,
    borderRadius: Spacing.borderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.neutral.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconDoc: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  previewTitle: {
    fontSize: Typography.sizes.lg,
    fontWeight: Typography.weights.bold,
    color: Colors.neutral.textPrimary,
    textAlign: 'center',
    marginBottom: Spacing.xs,
  },
  previewDescription: {
    fontSize: Typography.sizes.sm,
    color: Colors.neutral.textSecondary,
    textAlign: 'center',
  },
  urlText: {
    fontSize: Typography.sizes.xs,
    color: Colors.neutral.textMuted,
    marginTop: Spacing.sm,
  },
  footer: {
    padding: Spacing.md,
    backgroundColor: Colors.neutral.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.neutral.divider,
  },
});
