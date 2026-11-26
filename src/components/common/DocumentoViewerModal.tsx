import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { compressaoArquivosService } from '../../services/compressaoArquivosService';
import { ItemDocumentoVisualizacao } from '../../types/documento';
import { Theme } from '../../constants/theme';

export interface DocumentoViewerModalProps {
  visible: boolean;
  onClose: () => void;
  titulo: string;
  previewUrl: string;
  categoria?: string;
  /** Objeto opcional completo para carregamento sob demanda de arquivos locais compactados */
  documento?: ItemDocumentoVisualizacao | null;
}

const INJECTED_CLEAN_PREVIEW_JS = `
  (function() {
    var style = document.createElement('style');
    style.innerHTML = \`
      .ndfHFb-c4YZDc-Wrber,
      .ndfHFb-c4YZDc-to915-LgbsSe,
      .ndfHFb-c4YZDc-LgbsSe,
      [data-tooltip="Abrir em uma nova janela"],
      [aria-label="Pop-out"],
      [aria-label="Abrir em uma nova janela"] {
        display: none !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
    \`;
    document.head.appendChild(style);
  })();
  true;
`;

/**
 * Gera um visualizador HTML autônomo baseado em PDF.js para renderizar PDFs em Base64
 * de maneira transparente dentro da WebView tanto no Android quanto no iOS.
 */
function gerarHtmlVisualizadorPdfBase64(dataUriOuBase64: string): string {
  const base64Limpo = dataUriOuBase64.includes(',')
    ? dataUriOuBase64.split(',')[1]
    : dataUriOuBase64;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=4.0, user-scalable=yes" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: #F1F5F9;
      font-family: -apple-system, BlinkMacSystemFont, sans-serif;
      padding: 12px 8px 32px;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .page-canvas {
      width: 100%;
      max-width: 820px;
      background: #FFFFFF;
      border-radius: 6px;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.1);
      margin-bottom: 12px;
    }
    #status {
      color: #475569;
      font-size: 14px;
      margin-top: 32px;
      text-align: center;
    }
  </style>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
</head>
<body>
  <div id="status">Renderizando páginas do documento...</div>
  <div id="pages" style="width: 100%; display: flex; flex-direction: column; align-items: center;"></div>
  <script>
    (function() {
      try {
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        var raw = atob("${base64Limpo}");
        var uint8Array = new Uint8Array(raw.length);
        for (var i = 0; i < raw.length; i++) {
          uint8Array[i] = raw.charCodeAt(i);
        }
        pdfjsLib.getDocument({ data: uint8Array }).promise.then(function(pdf) {
          var statusEl = document.getElementById('status');
          if (statusEl) statusEl.style.display = 'none';
          var container = document.getElementById('pages');
          var renderPage = function(pageNum) {
            pdf.getPage(pageNum).then(function(page) {
              var scale = 1.8;
              var viewport = page.getViewport({ scale: scale });
              var canvas = document.createElement('canvas');
              canvas.className = 'page-canvas';
              var context = canvas.getContext('2d');
              canvas.height = viewport.height;
              canvas.width = viewport.width;
              container.appendChild(canvas);
              page.render({ canvasContext: context, viewport: viewport }).promise.then(function() {
                if (pageNum < pdf.numPages) {
                  renderPage(pageNum + 1);
                }
              });
            });
          };
          if (pdf.numPages > 0) {
            renderPage(1);
          }
        }).catch(function(err) {
          document.getElementById('status').innerText = 'Não foi possível renderizar o PDF: ' + (err && err.message ? err.message : '');
        });
      } catch (e) {
        document.getElementById('status').innerText = 'Erro ao decodificar documento local.';
      }
    })();
  </script>
</body>
</html>`;
}

export const DocumentoViewerModal: React.FC<DocumentoViewerModalProps> = ({
  visible,
  onClose,
  titulo,
  previewUrl,
  categoria = 'Documento Institucional',
  documento,
}) => {
  const [webViewLoading, setWebViewLoading] = useState(true);
  const [carregandoChunks, setCarregandoChunks] = useState(false);
  const [erroCarregamento, setErroCarregamento] = useState<string | null>(null);
  const [uriResolvida, setUriResolvida] = useState<string>('');

  const isLocal =
    documento?.tipoOrigem === 'upload_local' ||
    previewUrl.startsWith('data:') ||
    previewUrl.startsWith('local-firestore://');

  const isImagem =
    documento?.tipoMidia === 'imagem' ||
    documento?.mimeType?.startsWith('image/') ||
    uriResolvida.startsWith('data:image/') ||
    previewUrl.startsWith('data:image/');

  useEffect(() => {
    let ativo = true;

    const resolverConteudo = async () => {
      if (!visible) {
        setUriResolvida('');
        setErroCarregamento(null);
        return;
      }

      setWebViewLoading(true);
      setErroCarregamento(null);

      // Se já é um data: URI completo ou link externo http(s)
      if (
        previewUrl.startsWith('data:') ||
        previewUrl.startsWith('http://') ||
        previewUrl.startsWith('https://')
      ) {
        setUriResolvida(previewUrl);
        return;
      }

      // Caso seja um documento local salvo em chunks no Firestore (`local-firestore://{id}`)
      const docId =
        documento?.id || previewUrl.replace('local-firestore://', '').trim();

      if (!docId) {
        setErroCarregamento('Identificador do documento não encontrado.');
        return;
      }

      setCarregandoChunks(true);
      try {
        const dataUri = await compressaoArquivosService.carregarConteudoDoFirestore({
          docId,
          colecao: 'documentos',
          mimeType: documento?.mimeType || (documento?.tipoMidia === 'pdf' ? 'application/pdf' : 'image/jpeg'),
          quantidadeChunks: documento?.quantidadeChunks || 1,
        });
        if (ativo) {
          setUriResolvida(dataUri);
        }
      } catch (err: any) {
        if (ativo) {
          setErroCarregamento(
            err?.message || 'Não foi possível carregar o arquivo armazenado.'
          );
        }
      } finally {
        if (ativo) {
          setCarregandoChunks(false);
        }
      }
    };

    resolverConteudo();

    return () => {
      ativo = false;
    };
  }, [visible, previewUrl, documento]);

  const isDataPdf =
    !isImagem &&
    (uriResolvida.startsWith('data:application/pdf') ||
      documento?.tipoMidia === 'pdf' ||
      documento?.mimeType === 'application/pdf');

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* Cabeçalho */}
        <View style={styles.header}>
          <View style={styles.headerTitleBox}>
            <View style={styles.headerIconBadge}>
              <Ionicons
                name={isImagem ? 'image-outline' : 'document-text'}
                size={18}
                color={Theme.colors.primary}
              />
            </View>
            <View style={styles.headerTexts}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {titulo}
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {categoria} • Visualizador Institucional CEPAE
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Fechar visualização do documento"
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={24} color={Theme.colors.textPrimary} />
          </Pressable>
        </View>

        {/* Corpo do Visualizador */}
        <View style={styles.body}>
          {carregandoChunks ? (
            <View style={styles.centeredFeedback}>
              <ActivityIndicator size="large" color={Theme.colors.primary} />
              <Text style={styles.feedbackText}>
                Carregando documento otimizado...
              </Text>
            </View>
          ) : erroCarregamento ? (
            <View style={styles.centeredFeedback}>
              <Ionicons name="alert-circle-outline" size={40} color={Theme.colors.urgent} />
              <Text style={styles.errorText}>{erroCarregamento}</Text>
            </View>
          ) : !uriResolvida ? (
            <View style={styles.centeredFeedback}>
              <ActivityIndicator size="large" color={Theme.colors.primary} />
            </View>
          ) : isImagem ? (
            /* Visualizador Nativo de Imagem com Zoom Suave */
            <ScrollView
              contentContainerStyle={styles.imageScrollContent}
              maximumZoomScale={4}
              minimumZoomScale={1}
              showsVerticalScrollIndicator={false}
              showsHorizontalScrollIndicator={false}
              centerContent={true}
            >
              <Image
                source={{ uri: uriResolvida }}
                style={styles.fullImage}
                contentFit="contain"
                transition={200}
              />
            </ScrollView>
          ) : Platform.OS === 'web' ? (
            <iframe
              src={uriResolvida}
              title={titulo}
              style={{ width: '100%', height: '100%', border: 'none' }}
              sandbox="allow-scripts allow-same-origin"
            />
          ) : (
            <View style={styles.viewerContainer}>
              <WebView
                originWhitelist={['*']}
                source={
                  isDataPdf && uriResolvida.startsWith('data:')
                    ? { html: gerarHtmlVisualizadorPdfBase64(uriResolvida) }
                    : { uri: uriResolvida }
                }
                injectedJavaScript={isLocal ? undefined : INJECTED_CLEAN_PREVIEW_JS}
                onLoadEnd={() => setWebViewLoading(false)}
                javaScriptEnabled={true}
                domStorageEnabled={true}
                scalesPageToFit={true}
                setBuiltInZoomControls={true}
                setDisplayZoomControls={false}
                showsVerticalScrollIndicator={true}
                bounces={false}
                onShouldStartLoadWithRequest={(request) => {
                  const url = request.url || '';
                  if (
                    url.startsWith('about:blank') ||
                    url.startsWith('data:') ||
                    url.includes('cdnjs.cloudflare.com') ||
                    url.includes('drive.google.com') ||
                    url.includes('docs.google.com') ||
                    url.includes('googleusercontent.com')
                  ) {
                    return true;
                  }
                  return false;
                }}
                style={styles.webview}
              />

              {/* Escudo no canto superior direito para ocultar botão pop-out do Drive */}
              {!isLocal && <View style={styles.popoutBlocker} />}

              {webViewLoading && (
                <View style={styles.webviewLoaderOverlay}>
                  <ActivityIndicator size="large" color={Theme.colors.primary} />
                </View>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: Theme.spacing.md,
    backgroundColor: Theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderLight,
  },
  headerTitleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: Theme.spacing.sm,
    gap: 10,
  },
  headerIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Theme.colors.informativeBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTexts: {
    flex: 1,
  },
  headerTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: Theme.colors.surfaceMuted,
  },
  body: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  viewerContainer: {
    flex: 1,
    position: 'relative',
  },
  webview: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  popoutBlocker: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 64,
    height: 64,
    zIndex: 20,
  },
  webviewLoaderOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(241, 245, 249, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centeredFeedback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Theme.spacing.lg,
    gap: 12,
  },
  feedbackText: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
  },
  errorText: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.urgent,
    textAlign: 'center',
    lineHeight: 20,
  },
  imageScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  fullImage: {
    width: '100%',
    height: '100%',
    minHeight: 420,
  },
});
