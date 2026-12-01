import { Platform, TextStyle, ViewStyle } from 'react-native';

/**
 * DESIGN SYSTEM — AC-RMS Mobile "Atelier d'Asie"
 * Đồng bộ 100% token với Restaurant_Asia_Web/src/styles/index.css:
 * - Đúng 2 họ chữ: Source Serif 4 (Display) + Be Vietnam Pro (Body/Operate UI)
 * - Đúng 1 thang cỡ chữ: 12 / 14 / 16 / 20 / 24 / 32 / 48
 * - Đúng 3 trọng lượng: 400 / 500 / 700
 * - Mọi component bắt buộc tham chiếu token ở đây, không dùng raw hex / fontSize rời rạc.
 */

export const fonts = {
  displayRegular: 'SourceSerif4_400Regular',
  displayBold: 'SourceSerif4_700Bold',
  bodyRegular: 'BeVietnamPro_400Regular',
  bodyMedium: 'BeVietnamPro_500Medium',
  bodyBold: 'BeVietnamPro_700Bold',
} as const;

export const colors = {
  white: '#ffffff',
  black: '#000000',

  // Bề mặt (Warm rice paper)
  canvas: '#f7f5f0',
  paper: '#ffffff',
  paperWarm: '#faf8f4',
  sunken: '#f1eee7',
  kdsBoard: '#eae3d6',
  line: '#e8e3d9',
  lineStrong: '#d6cfc1',

  // Mực chữ (WCAG AA >= 4.5:1)
  ink: '#1e1b19',
  inkSoft: '#4a433d',
  inkMuted: '#70665d',
  inkFaint: '#a59c91',

  // Thanh điều hướng trầm (Deep charcoal chrome)
  chrome: '#25211f',
  chromeRaised: '#2f2a27',
  chromeLine: '#3b3430',
  chromeInk: '#ece6dd',
  chromeMuted: '#a0968b',

  // Thương hiệu Á Châu (Chu sa & Vàng đồng)
  primary: '#a82f2b',
  primaryHover: '#8e2623',
  primarySoft: '#f9e9e6',
  gold: '#b3863a',
  goldBright: '#cfa457',
  goldSoft: '#f6eedc',
  goldInk: '#7a5818',

  // FR-02 — 4 Màu trạng thái bàn
  stEmpty: '#2c8a5a',
  stEmptySoft: '#e6f3ec',
  stEmptyInk: '#1d6b42',

  stBooked: '#c08419',
  stBookedSoft: '#fbf1d9',
  stBookedInk: '#8a5a08',

  stServing: '#b83b2f',
  stServingSoft: '#fbe7e3',
  stServingInk: '#9a2c22',

  stBilling: '#cf6320',
  stBillingSoft: '#fcebdc',
  stBillingInk: '#a74a12',

  // Ngữ nghĩa bổ sung
  info: '#3f6a8a',
  infoSoft: '#e6eef4',
  infoInk: '#2f5673',

  // Cổng Khách hàng Mobile QR
  cream: '#fbf8f1',
  creamLine: '#ece5d6',

  // Lớp phủ modal
  backdrop: 'rgba(30, 27, 25, 0.56)',
} as const;

export const typeScale = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  hero: 48,
} as const;

export const spacing = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

export const radius = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  xxl: 24,
  pill: 999,
} as const;

export const touchTarget = {
  minHeight: 48,
  compactHeight: 44,
} as const;

export const typography: Record<string, TextStyle> = {
  hero: {
    fontFamily: fonts.displayBold,
    fontSize: typeScale.xxl,
    lineHeight: 38,
    color: colors.ink,
  },
  h1: {
    fontFamily: fonts.displayBold,
    fontSize: typeScale.xl,
    lineHeight: 30,
    color: colors.ink,
  },
  h2: {
    fontFamily: fonts.displayRegular,
    fontSize: typeScale.lg,
    lineHeight: 26,
    color: colors.ink,
  },
  h3: {
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.base,
    lineHeight: 22,
    color: colors.ink,
  },
  body: {
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.base,
    lineHeight: 24,
    color: colors.inkSoft,
  },
  bodyMedium: {
    fontFamily: fonts.bodyMedium,
    fontSize: typeScale.base,
    lineHeight: 22,
    color: colors.ink,
  },
  small: {
    fontFamily: fonts.bodyRegular,
    fontSize: typeScale.sm,
    lineHeight: 20,
    color: colors.inkSoft,
  },
  smallMedium: {
    fontFamily: fonts.bodyMedium,
    fontSize: typeScale.sm,
    lineHeight: 20,
    color: colors.ink,
  },
  smallBold: {
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.sm,
    lineHeight: 20,
    color: colors.ink,
  },
  caption: {
    fontFamily: fonts.bodyMedium,
    fontSize: typeScale.xs,
    lineHeight: 16,
    color: colors.inkMuted,
  },
  captionBold: {
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.xs,
    lineHeight: 16,
    color: colors.inkSoft,
  },
  metric: {
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.lg,
    lineHeight: 26,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  tabular: {
    fontFamily: fonts.bodyBold,
    fontSize: typeScale.sm,
    lineHeight: 20,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
};

export const shadows: Record<'card' | 'lift', ViewStyle> = {
  card: Platform.select<ViewStyle>({
    ios: {
      shadowColor: colors.ink,
      shadowOpacity: 0.05,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 1 },
    },
    android: {
      elevation: 1,
    },
    default: {},
  }) ?? {},
  lift: Platform.select<ViewStyle>({
    ios: {
      shadowColor: colors.ink,
      shadowOpacity: 0.14,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
    },
    android: {
      elevation: 4,
    },
    default: {},
  }) ?? {},
};
