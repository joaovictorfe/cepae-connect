/**
 * Escalas de espaçamento e tamanhos táteis mínimos de acessibilidade
 */
export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  /** Área mínima de toque recomendada (WCAG / Apple / Material Design) */
  minTouchTarget: 48,
  borderRadius: {
    sm: 6,
    md: 10,
    lg: 16,
    full: 9999,
  },
} as const;

export type SpacingTokens = typeof Spacing;
