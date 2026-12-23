/**
 * INNOWIT ONE DESIGN SYSTEM — Design Tokens
 * 
 * Enterprise-grade design tokens for consistent UI across all modules.
 * 60% Alpine Frost, 30% Slate Blue, 10% Blood Orange (Brand)
 */

// ============================================================================
// COLOR PALETTE
// ============================================================================

export const colors = {
  // 60% Main Color: Alpine Frost
  alpineFrost: {
    50: '#F8FAFC',
    100: '#F0F4F8',
    200: '#E8EEF5',
    300: '#D8E2EC',
    400: '#C4D2E0',
    500: '#94A3B8',
    600: '#64748B',
    700: '#475569',
    800: '#334155',
    900: '#1E293B',
  },

  // 30% Secondary Color: Slate Blue
  slateBlue: {
    50: '#F1F3F6',
    100: '#E2E8F0',
    200: '#CBD5E1',
    300: '#94A3B8',
    400: '#64748B',
    500: '#475569',
    600: '#334155',
    700: '#1E293B',
    800: '#141B29',
    900: '#0F172A',
    950: '#0B1120',
    surface: '#1B2436',
    surfaceElevated: '#243048',
    surfaceHover: '#2E3E5C',
    border: '#2D3A52',
    borderStrong: '#3D4A6A',
  },

  // 10% Loud Accent: Blood Orange (Brand)
  bloodOrange: {
    50: '#FEF2F1',
    100: '#FDE8E6',
    200: '#FBD0CC',
    300: '#F6A492',
    400: '#EF7358',
    500: '#E03616',  // Primary brand color
    600: '#C72E14',
    700: '#A52512',
    800: '#882011',
    900: '#701C11',
    bg: 'rgba(224, 54, 22, 0.08)',
    border: 'rgba(224, 54, 22, 0.28)',
    hover: '#C72E14',
    active: '#A52512',
  },

  // Semantic Colors
  semantic: {
    success: {
      50: '#ECFDF5',
      100: '#D1FAE5',
      500: '#10B981',
      600: '#059669',
      700: '#047857',
      bg: 'rgba(16, 185, 129, 0.1)',
      border: 'rgba(16, 185, 129, 0.3)',
      text: '#047857',
    },
    warning: {
      50: '#FFFAEB',
      100: '#FEF3C7',
      500: '#F59E0B',
      600: '#D97706',
      700: '#B45309',
      bg: 'rgba(245, 158, 11, 0.1)',
      border: 'rgba(245, 158, 11, 0.3)',
      text: '#B45309',
    },
    danger: {
      50: '#FEF2F2',
      100: '#FEE2E2',
      500: '#EF4444',
      600: '#DC2626',
      700: '#B91C1C',
      bg: 'rgba(239, 68, 68, 0.1)',
      border: 'rgba(239, 68, 68, 0.3)',
      text: '#B91C1C',
    },
    info: {
      50: '#EFF6FF',
      100: '#DBEAFE',
      500: '#3B82F6',
      600: '#2563EB',
      700: '#1D4ED8',
      bg: 'rgba(59, 130, 246, 0.1)',
      border: 'rgba(59, 130, 246, 0.3)',
      text: '#1D4ED8',
    },
  },

  // Neutral/Grayscale
  neutral: {
    0: '#FFFFFF',
    50: '#FAFAFA',
    100: '#F5F5F5',
    200: '#E5E5E5',
    300: '#D4D4D4',
    400: '#A3A3A3',
    500: '#737373',
    600: '#525252',
    700: '#404040',
    800: '#262626',
    900: '#171717',
  },

  // Text Colors
  text: {
    primary: '#0F172A',
    secondary: '#334155',
    tertiary: '#64748B',
    muted: '#94A3B8',
    inverse: '#F8FAFC',
    link: '#E03616',
    linkHover: '#C72E14',
  },

  // Background Colors
  background: {
    canvas: '#F0F4F8',
    surface: '#FFFFFF',
    surfaceSubtle: '#E8EEF5',
    surfaceElevated: '#FFFFFF',
    overlay: 'rgba(15, 23, 42, 0.5)',
    modalBackdrop: 'rgba(15, 23, 42, 0.7)',
  },

  // Border Colors
  border: {
    light: '#D8E2EC',
    medium: '#C4D2E0',
    dark: '#94A3B8',
    focus: '#E03616',
    error: '#EF4444',
    success: '#10B981',
  },
} as const;

// ============================================================================
// SPACING SCALE (4px base unit)
// ============================================================================

export const spacing = {
  0: '0',
  1: '0.25rem',  // 4px
  2: '0.5rem',   // 8px
  3: '0.75rem',  // 12px
  4: '1rem',     // 16px
  5: '1.25rem',  // 20px
  6: '1.5rem',   // 24px
  8: '2rem',     // 32px
  10: '2.5rem',  // 40px
  12: '3rem',    // 48px
  16: '4rem',    // 64px
  20: '5rem',    // 80px
  24: '6rem',    // 96px,
} as const;

// ============================================================================
// TYPOGRAPHY
// ============================================================================

export const typography = {
  fontFamily: {
    sans: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    mono: "'JetBrains Mono', 'Geist Mono', monospace",
    display: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  },

  fontSize: {
    xs: ['0.75rem', { lineHeight: '1rem', letterSpacing: '0.02em' }],      // 12px
    sm: ['0.8125rem', { lineHeight: '1.25rem', letterSpacing: '0.01em' }], // 13px
    base: ['0.875rem', { lineHeight: '1.375rem', letterSpacing: '0' }],     // 14px
    lg: ['1rem', { lineHeight: '1.5rem', letterSpacing: '-0.01em' }],       // 16px
    xl: ['1.125rem', { lineHeight: '1.625rem', letterSpacing: '-0.01em' }], // 18px
    '2xl': ['1.25rem', { lineHeight: '1.75rem', letterSpacing: '-0.02em' }], // 20px
    '3xl': ['1.5rem', { lineHeight: '2rem', letterSpacing: '-0.02em' }],    // 24px
    '4xl': ['1.875rem', { lineHeight: '2.25rem', letterSpacing: '-0.03em' }], // 30px
    '5xl': ['2.25rem', { lineHeight: '2.5rem', letterSpacing: '-0.03em' }], // 36px
  },

  fontWeight: {
    normal: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },

  lineHeight: {
    tight: '1.25',
    normal: '1.5',
    relaxed: '1.75',
  },

  letterSpacing: {
    tighter: '-0.03em',
    tight: '-0.02em',
    normal: '0',
    wide: '0.01em',
    wider: '0.02em',
    widest: '0.1em',
  },
} as const;

// ============================================================================
// BORDER RADIUS
// ============================================================================

export const borderRadius = {
  none: '0',
  xs: '0.125rem',   // 2px
  sm: '0.25rem',    // 4px
  md: '0.375rem',   // 6px
  lg: '0.5rem',     // 8px
  xl: '0.75rem',    // 12px
  '2xl': '1rem',    // 16px
  '3xl': '1.5rem',  // 24px
  full: '9999px',
} as const;

// ============================================================================
// SHADOWS
// ============================================================================

export const shadows = {
  xs: '0 1px 2px 0 rgb(15 23 42 / 0.05)',
  sm: '0 1px 3px 0 rgb(15 23 42 / 0.1), 0 1px 2px -1px rgb(15 23 42 / 0.1)',
  md: '0 4px 6px -1px rgb(15 23 42 / 0.1), 0 2px 4px -2px rgb(15 23 42 / 0.1)',
  lg: '0 10px 15px -3px rgb(15 23 42 / 0.1), 0 4px 6px -4px rgb(15 23 42 / 0.1)',
  xl: '0 20px 25px -5px rgb(15 23 42 / 0.1), 0 8px 10px -6px rgb(15 23 42 / 0.1)',
  '2xl': '0 25px 50px -12px rgb(15 23 42 / 0.25)',
  inner: 'inset 0 2px 4px 0 rgb(15 23 42 / 0.05)',
  focus: '0 0 0 2px rgb(224 54 22 / 0.3)',
  focusInset: 'inset 0 0 0 2px rgb(224 54 22 / 0.3)',
} as const;

// ============================================================================
// TRANSITIONS
// ============================================================================

export const transitions = {
  fast: '100ms ease',
  normal: '150ms ease',
  slow: '200ms ease',
  slower: '300ms ease',
} as const;

// ============================================================================
// Z-INDEX
// ============================================================================

export const zIndex = {
  hide: -1,
  base: 0,
  dropdown: 100,
  sticky: 200,
  fixed: 300,
  modalBackdrop: 400,
  modal: 500,
  popover: 600,
  tooltip: 700,
  toast: 800,
} as const;

// ============================================================================
// BREAKPOINTS
// ============================================================================

export const breakpoints = {
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
  '2xl': '1536px',
} as const;

// ============================================================================
// COMPONENT-SPECIFIC TOKENS
// ============================================================================

export const componentTokens = {
  button: {
    height: {
      sm: '2rem',     // 32px
      md: '2.25rem',  // 36px
      lg: '2.75rem',  // 44px
      icon: '2.25rem', // 36px
    },
    padding: {
      sm: '0.75rem',  // 12px
      md: '1rem',     // 16px
      lg: '1.5rem',   // 24px
    },
    fontSize: {
      sm: '0.75rem',   // 12px
      md: '0.8125rem', // 13px
      lg: '0.875rem',  // 14px
    },
    borderRadius: '0.375rem', // 6px
  },

  input: {
    height: {
      sm: '2rem',     // 32px
      md: '2.25rem',  // 36px
      lg: '2.75rem',  // 44px
    },
    padding: {
      sm: '0.5rem 0.75rem',
      md: '0.625rem 1rem',
      lg: '0.75rem 1.25rem',
    },
    fontSize: {
      sm: '0.8125rem',
      md: '0.875rem',
      lg: '1rem',
    },
    borderRadius: '0.375rem', // 6px
  },

  card: {
    padding: {
      sm: '1rem',
      md: '1.5rem',
      lg: '2rem',
    },
    borderRadius: '0.75rem', // 12px
    borderWidth: '1px',
  },

  modal: {
    maxWidth: {
      sm: '24rem',    // 384px
      md: '28rem',    // 448px
      lg: '32rem',    // 512px
      xl: '42rem',    // 672px
      '2xl': '56rem', // 896px
      full: '95vw',
    },
    borderRadius: '0.75rem', // 12px
  },

  table: {
    cellPadding: {
      sm: '0.5rem 0.75rem',
      md: '0.75rem 1rem',
      lg: '1rem 1.25rem',
    },
    headerHeight: '2.5rem', // 40px
    rowHeight: '3rem',      // 48px
    headerBg: '#F8FAFC',
    rowHoverBg: '#F0F4F8',
    borderColor: '#E8EEF5',
  },

  badge: {
    height: '1.25rem', // 20px
    padding: '0 0.5rem',
    fontSize: '0.6875rem', // 11px
    borderRadius: '9999px',
  },

  sidebar: {
    width: {
      expanded: '16rem',   // 256px
      collapsed: '4rem',   // 64px
    },
    headerHeight: '3.5rem', // 56px
  },

  topBar: {
    height: '3.5rem', // 56px
  },
} as const;

// ============================================================================
// FOCUS RING
// ============================================================================

export const focusRing = {
  width: '2px',
  offset: '2px',
  color: '#E03616',
  colorHover: '#C72E14',
} as const;

// ============================================================================
// REDUCED MOTION
// ============================================================================

export const reducedMotion = {
  // Use these values when prefers-reduced-motion is set
  transitions: {
    fast: '0ms',
    normal: '0ms',
    slow: '0ms',
    slower: '0ms',
  },
} as const;

// ============================================================================
// EXPORT ALL TOKENS
// ============================================================================

export const designTokens = {
  colors,
  spacing,
  typography,
  borderRadius,
  shadows,
  transitions,
  zIndex,
  breakpoints,
  componentTokens,
  focusRing,
  reducedMotion,
} as const;

export type DesignTokens = typeof designTokens;
export type Colors = typeof colors;
export type Spacing = typeof spacing;
export type Typography = typeof typography;
export type BorderRadius = typeof borderRadius;
export type Shadows = typeof shadows;
export type Transitions = typeof transitions;
export type ZIndex = typeof zIndex;
export type Breakpoints = typeof breakpoints;
export type ComponentTokens = typeof componentTokens;
export type FocusRing = typeof focusRing;
export type ReducedMotion = typeof reducedMotion;