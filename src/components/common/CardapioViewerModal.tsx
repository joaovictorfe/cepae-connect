import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { cardapioService } from '../../services/cardapioService';
import { ArquivoDriveCardapio } from '../../types/documento';
import { Theme } from '../../constants/theme';
import { AppButton } from './AppButton';

export interface CardapioViewerModalProps {
  visible: boolean;
  onClose: () => void;
  /**
   * Caso a tela pai (ex: modal da coordenação) já tenha carregado os metadados/cache do cardápio,
   * pode passá-lo diretamente para abertura instantânea.
   */
  cardapioPreCarregado?: ArquivoDriveCardapio | null;
}

/**
 * Gera um HTML limpo que renderiza exclusivamente as páginas do PDF a partir do Base64 em cache,
 * sem nenhuma barra de ferramentas, botão de edição, exclusão ou redirecionamento externo.
 */
function gerarHtmlLeitorPdfLimpo(base64Pdf: string, fallbackPreviewUrl: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, minimum-scale=1.0, user-scalable=yes" />
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-touch-callout: none;
      -webkit-user-select: none;
      user-select: none;
    }
    html, body {
      width: 100%;
      min-height: 100%;
      background-color: #F1F5F9;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      overflow-x: auto;
    }
    #pages-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 12px 8px 32px 8px;
      gap: 12px;
      width: 100%;
    }
    canvas.pdf-page {
      width: 100%;
      max-width: 900px;
      height: auto;
      background-color: #FFFFFF;
      border-radius: 6px;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
      display: block;
    }
    #loading-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 48px 20px;
      color: #475569;
      font-size: 14px;
      text-align: center;
    }
    .spinner {
      width: 32px;
      height: 32px;
      border: 3px solid #CBD5E1;
      border-top-color: #1E3A8A;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      margin-bottom: 12px;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    iframe.fallback-frame {
      width: 100%;
      height: 100vh;
      border: none;
    }
  </style>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
</head>
<body>
  <div id="loading-box">
    <div class="spinner"></div>
    <span>Preparando visualização do cardápio...</span>
  </div>
  <div id="pages-container"></div>

  <script>
    (function() {
      var b64 = "${base64Pdf}";
      var fallbackUrl = "${fallbackPreviewUrl}";
      var loadingBox = document.getElementById('loading-box');
      var container = document.getElementById('pages-container');

      function usarFallbackIframe() {
        loadingBox.style.display = 'none';
        container.style.padding = '0';
        container.innerHTML = '<iframe class="fallback-frame" src="' + fallbackUrl + '" sandbox="allow-scripts allow-same-origin"></iframe>';
      }

      if (!window.pdfjsLib || !b64) {
        usarFallbackIframe();
        return;
      }

      try {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        var binaryString = window.atob(b64);
        var len = binaryString.length;
        var bytes = new Uint8Array(len);
        for (var i = 0; i < len; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }

        var loadingTask = window.pdfjsLib.getDocument({ data: bytes });
        loadingTask.promise.then(function(pdf) {
          loadingBox.style.display = 'none';
          var totalPages = pdf.numPages;
          var dpr = Math.min(window.devicePixelRatio || 2, 2.5);
          var clientWidth = Math.max(document.documentElement.clientWidth - 16, 320);

          var renderChain = Promise.resolve();
          for (var pageNum = 1; pageNum <= totalPages; pageNum++) {
            (function(num) {
              renderChain = renderChain.then(function() {
                return pdf.getPage(num).then(function(page) {
                  var unscaledViewport = page.getViewport({ scale: 1 });
                  var scale = (clientWidth / unscaledViewport.width) * dpr;
                  var viewport = page.getViewport({ scale: scale });

                  var canvas = document.createElement('canvas');
                  canvas.className = 'pdf-page';
                  var context = canvas.getContext('2d');
                  canvas.width = viewport.width;
                  canvas.height = viewport.height;

                  container.appendChild(canvas);
                  return page.render({
                    canvasContext: context,
                    viewport: viewport
                  }).promise;
                });
              });
            })(pageNum);
          }
        }).catch(function() {
          usarFallbackIframe();
        });
      } catch (e) {
        usarFallbackIframe();
      }
    })();
  </script>
</body>
</html>`;
}

/**
 * Script injetado caso o WebView carregue a URL `/preview` diretamente,
 * removendo botões de pop-out, barras de ação ou menus externos do Google Drive.
 */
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

export const CardapioViewerModal: React.FC<CardapioViewerModalProps> = ({
  visible,
  onClose,
  cardapioPreCarregado,
}) => {
  const [cardapio, setCardapio] = useState<ArquivoDriveCardapio | null>(null);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [webViewLoading, setWebViewLoading] = useState(true);

  const carregarCardapio = useCallback(async () => {
    if (cardapioPreCarregado) {
      setCardapio(cardapioPreCarregado);
      setErro(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErro(null);
    try {
      const resultado = await cardapioService.obterCardapioAtual();
      setCardapio(resultado);
    } catch (err: any) {
      setErro(
        err?.message ||
          'Não foi possível carregar o cardápio semanal no momento.'
      );
    } finally {
      setLoading(false);
    }
  }, [cardapioPreCarregado]);

  useEffect(() => {
    if (visible) {
      setWebViewLoading(true);
      carregarCardapio();
    } else {
      setCardapio(null);
      setErro(null);
    }
  }, [visible, carregarCardapio]);

  const htmlLeitor = useMemo(() => {
    if (!cardapio?.base64) return null;
    return gerarHtmlLeitorPdfLimpo(cardapio.base64, cardapio.previewUrl);
  }, [cardapio]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* Cabeçalho Limpo da Modal */}
        <View style={styles.header}>
          <View style={styles.headerTitleBox}>
            <View style={styles.headerIconBadge}>
              <Ionicons name="restaurant" size={18} color="#D97706" />
            </View>
            <View style={styles.headerTexts}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                Cardápio Semanal
              </Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {cardapio
                  ? `${cardapio.fileName} • Atualizado em ${cardapio.modifiedDateFormatted}`
                  : 'Alimentação Escolar CEPAE/UFG'}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Fechar visualização do cardápio semanal"
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={24} color={Theme.colors.textPrimary} />
          </Pressable>
        </View>

        {/* Corpo de Visualização Exclusiva do PDF */}
        <View style={styles.body}>
          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={Theme.colors.primary} />
              <Text style={styles.loadingTitle}>Carregando cardápio semanal...</Text>
              <Text style={styles.loadingSubtitle}>
                Preparando o documento para visualização rápida.
              </Text>
            </View>
          ) : erro ? (
            <View style={styles.centerBox}>
              <View style={styles.errorIconCircle}>
                <Ionicons name="alert-circle-outline" size={36} color={Theme.colors.urgent} />
              </View>
              <Text style={styles.errorTitle}>Cardápio Indisponível</Text>
              <Text style={styles.errorDescription}>{erro}</Text>
              <View style={styles.retryBtnWrapper}>
                <AppButton
                  title="Tentar Novamente"
                  onPress={carregarCardapio}
                />
              </View>
            </View>
          ) : cardapio ? (
            <View style={styles.viewerContainer}>
              {Platform.OS === 'web' ? (
                <iframe
                  src={cardapio.previewUrl}
                  title="Cardápio Semanal"
                  style={{ width: '100%', height: '100%', border: 'none' }}
                  sandbox="allow-scripts allow-same-origin"
                />
              ) : (
                <>
                  <WebView
                    originWhitelist={['*']}
                    source={
                      htmlLeitor
                        ? { html: htmlLeitor, baseUrl: 'https://drive.google.com' }
                        : { uri: cardapio.previewUrl }
                    }
                    injectedJavaScript={
                      htmlLeitor ? undefined : INJECTED_CLEAN_PREVIEW_JS
                    }
                    onLoadEnd={() => setWebViewLoading(false)}
                    javaScriptEnabled={true}
                    domStorageEnabled={true}
                    scalesPageToFit={true}
                    setBuiltInZoomControls={true}
                    setDisplayZoomControls={false}
                    showsVerticalScrollIndicator={true}
                    bounces={false}
                    onShouldStartLoadWithRequest={(request) => {
                      // Bloqueia qualquer tentativa de abrir links externos fora do visualizador
                      const url = request.url || '';
                      if (
                        url.startsWith('about:blank') ||
                        url.startsWith('data:') ||
                        url.includes('drive.google.com') ||
                        url.includes('docs.google.com') ||
                        url.includes('googleusercontent.com') ||
                        url.includes('cloudflare.com')
                      ) {
                        return true;
                      }
                      return false;
                    }}
                    style={styles.webview}
                  />
                  {/* Escudo protetor no canto superior direito caso use o /preview como fallback */}
                  {!htmlLeitor && <View style={styles.popoutBlocker} />}
                  {webViewLoading && (
                    <View style={styles.webviewLoaderOverlay}>
                      <ActivityIndicator size="large" color={Theme.colors.primary} />
                    </View>
                  )}
                </>
              )}
            </View>
          ) : null}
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
    backgroundColor: '#FEF3C7',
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
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Theme.spacing.xl,
  },
  loadingTitle: {
    fontSize: Theme.typography.sizes.md,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    marginTop: Theme.spacing.md,
    textAlign: 'center',
  },
  loadingSubtitle: {
    fontSize: Theme.typography.sizes.xs,
    color: Theme.colors.textSecondary,
    marginTop: 4,
    textAlign: 'center',
  },
  errorIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Theme.spacing.md,
  },
  errorTitle: {
    fontSize: Theme.typography.sizes.lg,
    fontWeight: Theme.typography.weights.bold,
    color: Theme.colors.textPrimary,
    marginBottom: 6,
    textAlign: 'center',
  },
  errorDescription: {
    fontSize: Theme.typography.sizes.sm,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Theme.spacing.lg,
  },
  retryBtnWrapper: {
    width: '100%',
    maxWidth: 240,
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
});
