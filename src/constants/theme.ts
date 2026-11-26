/**
 * Design Tokens extraídos diretamente dos protótipos Figma do CEPAE Connect
 * Baseados na Page 1, Cores e Componentes (node-id: 0:1, 45:2237, 44:2209)
 */

export const Theme = {
  colors: {
    // Primárias e Destaques
    primary: '#004380', // Azul CEPAE / UFG
    primaryDark: '#003366',
    primaryLight: '#005AA9',
    primaryTint: '#B9D3FF', // Destaque suave / Seleção ativa

    // Fundo e Superfícies
    background: '#F5F7FA', // Cor de fundo padrão de tela
    surface: '#FFFFFF', // Cor de cartões e modais
    surfaceAlt: '#F9F9FF', // Superfície secundária
    surfaceMuted: '#F2F3FA', // Fundo de inputs e badges

    // Tipografia / Textos
    textPrimary: '#191C21', // Títulos e textos com destaque
    textSecondary: '#424751', // Subtítulos e parágrafos normais
    textMuted: '#56656E', // Legendas e notas secundárias
    placeholder: '#9CA3AF', // Placeholders com opacidade suave para não parecer preenchido
    disabledText: '#757575',

    // Bordas e Divisores
    border: '#E1E2E9',
    borderLight: '#ECEDF5',
    divider: '#E7E8EF',

    // Feedbacks e Categorias de Comunicados
    urgent: '#93000A',
    urgentBg: '#FFDAD6',
    danger: '#BA1A1A',
    dangerBg: '#FFDAD6',

    informative: '#005AA9',
    informativeBg: '#DCE8FD',

    event: '#56656E',
    eventBg: '#D3E2ED',

    neutralBadge: '#424751',
    neutralBadgeBg: '#ECEDF5',

    success: '#15803D',
    successBg: '#DCFCE7',
  },

  typography: {
    sizes: {
      xxs: 10,
      xs: 12,
      sm: 14,
      md: 16,
      lg: 18,
      xl: 20,
      xxl: 24,
    },
    weights: {
      regular: '400' as const,
      medium: '500' as const,
      semiBold: '600' as const,
      bold: '700' as const,
    },
  },

  spacing: {
    xxs: 4,
    xs: 8,
    sm: 12,
    md: 16,
    lg: 20,
    xl: 24,
    xxl: 32,
    minTouchTarget: 48, // Diretriz de acessibilidade (Persona Sônia)
  },

  borderRadius: {
    sm: 6,
    md: 10,
    tabItem: 12, // Padrão visual de abas ativas do Figma (node-id: 75:66)
    lg: 14,
    xl: 18,
    pill: 25,
    full: 9999,
  },

  shadows: {
    card: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 6,
      elevation: 2,
    },
    floating: {
      shadowColor: '#004380',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 5,
    },
    button: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 2,
      elevation: 2,
    },
  },
} as const;

export type AppTheme = typeof Theme;
