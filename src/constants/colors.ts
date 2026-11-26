/**
 * Cores institucionais do CEPAE / UFG e tokens de acessibilidade
 * Alinhadas com os protótipos de alta fidelidade do Figma
 */
export const Colors = {
  primary: {
    main: '#004380', // Azul CEPAE / UFG Figma
    light: '#005AA9',
    dark: '#003366',
    contrastText: '#FFFFFF',
    tint: '#B9D3FF',
  },
  secondary: {
    main: '#005AA9',
    light: '#B9D3FF',
    dark: '#003366',
    contrastText: '#FFFFFF',
  },
  neutral: {
    white: '#FFFFFF',
    background: '#F5F7FA',
    surface: '#FFFFFF',
    surfaceAlt: '#F9F9FF',
    border: '#E1E2E9',
    divider: '#ECEDF5',
    textPrimary: '#191C21',
    textSecondary: '#424751',
    textMuted: '#56656E',
    placeholder: '#9CA3AF',
    disabled: '#757575',
    disabledBackground: '#E1E2E9',
  },
  feedback: {
    success: '#15803D',
    successBackground: '#DCFCE7',
    successText: '#14532D',
    warning: '#B45309',
    warningBackground: '#FEF3C7',
    warningText: '#78350F',
    error: '#BA1A1A',
    errorBackground: '#FFDAD6',
    errorText: '#93000A',
    info: '#005AA9',
    infoBackground: '#DCE8FD',
    infoText: '#003366',
  },
  badges: {
    geral: '#005AA9',
    turma: '#56656E',
  },
} as const;

export type ColorTokens = typeof Colors;
