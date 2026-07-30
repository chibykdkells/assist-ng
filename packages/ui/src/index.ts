export const assistTheme = {
  primary: "#003087",
  onPrimary: "#ffffff",
  primaryContainer: "#d7e9ff",
  onPrimaryContainer: "#001c64",
  secondary: "#0070e0",
  onSecondary: "#ffffff",
  secondaryContainer: "#cce7ff",
  onSecondaryContainer: "#003f8f",
  tertiary: "#9a6400",
  onTertiary: "#ffffff",
  tertiaryContainer: "#ffd87a",
  onTertiaryContainer: "#4d3100",
  error: "#ba1a1a",
  onError: "#ffffff",
  errorContainer: "#ffdad6",
  onErrorContainer: "#93000a",
  brandOrange: "#d97757",
  success: "#1f8a3f",
  onSuccess: "#ffffff",
  successContainer: "#d4f3dd",
  onSuccessContainer: "#0a4a1f",
  warning: "#d08a10",
  onWarning: "#ffffff",
  warningContainer: "#ffeab3",
  onWarningContainer: "#4a3300",
  info: "#4c3fce",
  onInfo: "#ffffff",
  infoContainer: "#e0dcff",
  onInfoContainer: "#201580",
  danger: "#c8322c",
  dangerContainer: "#ffe1de",
  onDangerContainer: "#7a1210",
  neutral: "#6b7684",
  neutralContainer: "#e5e9ee",
  onNeutralContainer: "#2b323a",
  surface: "#f5f8fc",
  surfaceDim: "#d8e1eb",
  surfaceContainerLowest: "#ffffff",
  surfaceContainerLow: "#f0f5fb",
  surfaceContainer: "#e7f0fa",
  surfaceContainerHigh: "#dce8f5",
  onSurface: "#0b1f33",
  onSurfaceVariant: "#526578",
  outline: "#6f7f90",
  outlineVariant: "#c8d6e5",
  focusRing: "rgba(0, 112, 224, 0.22)",
  trustTier0: "#747871",
  trustTier1: "#0070e0",
  trustTier2: "#001c64",
  trustTier3: "#9a6400",
  catTransportBg: "#ffe1de",
  catTransportFg: "#c8322c",
  catSoftwareBg: "#d7e9ff",
  catSoftwareFg: "#003087",
  catFoodBg: "#ffeab3",
  catFoodFg: "#7a4b00",
  catOfficeBg: "#e0dcff",
  catOfficeFg: "#4c3fce",
  catHealthBg: "#d4f3dd",
  catHealthFg: "#1f8a3f",
  catUtilitiesBg: "#ffd4b3",
  catUtilitiesFg: "#a15100",
  catNeutralBg: "#e5e9ee",
  catNeutralFg: "#2b323a"
} as const;

export const theme = assistTheme;

export const assistRadii = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999
} as const;

export const assistSpacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  "2xl": 24,
  "3xl": 32
} as const;

export const assistTypography = {
  fontFamily:
    '"Public Sans", Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  letterSpacing: 0
} as const;

export const nativePage = {
  backgroundColor: assistTheme.surface,
  contentPadding: assistSpacing.xl,
  bottomNavPadding: 96,
  statusBarStyle: "dark" as const
};

export const nativeShadow = {
  card: {
    shadowColor: assistTheme.trustTier2,
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 1
  }
} as const;

const cssVariableNames: Record<keyof typeof assistTheme, string> = {
  primary: "primary",
  onPrimary: "on-primary",
  primaryContainer: "primary-container",
  onPrimaryContainer: "on-primary-container",
  secondary: "secondary",
  onSecondary: "on-secondary",
  secondaryContainer: "secondary-container",
  onSecondaryContainer: "on-secondary-container",
  tertiary: "tertiary",
  onTertiary: "on-tertiary",
  tertiaryContainer: "tertiary-container",
  onTertiaryContainer: "on-tertiary-container",
  error: "error",
  onError: "on-error",
  errorContainer: "error-container",
  onErrorContainer: "on-error-container",
  brandOrange: "brand-orange",
  success: "success",
  onSuccess: "on-success",
  successContainer: "success-container",
  onSuccessContainer: "on-success-container",
  warning: "warning",
  onWarning: "on-warning",
  warningContainer: "warning-container",
  onWarningContainer: "on-warning-container",
  info: "info",
  onInfo: "on-info",
  infoContainer: "info-container",
  onInfoContainer: "on-info-container",
  danger: "danger",
  dangerContainer: "danger-container",
  onDangerContainer: "on-danger-container",
  neutral: "neutral",
  neutralContainer: "neutral-container",
  onNeutralContainer: "on-neutral-container",
  surface: "surface",
  surfaceDim: "surface-dim",
  surfaceContainerLowest: "surface-container-lowest",
  surfaceContainerLow: "surface-container-low",
  surfaceContainer: "surface-container",
  surfaceContainerHigh: "surface-container-high",
  onSurface: "on-surface",
  onSurfaceVariant: "on-surface-variant",
  outline: "outline",
  outlineVariant: "outline-variant",
  focusRing: "focus-ring",
  trustTier0: "trust-tier-0",
  trustTier1: "trust-tier-1",
  trustTier2: "trust-tier-2",
  trustTier3: "trust-tier-3",
  catTransportBg: "cat-transport-bg",
  catTransportFg: "cat-transport-fg",
  catSoftwareBg: "cat-software-bg",
  catSoftwareFg: "cat-software-fg",
  catFoodBg: "cat-food-bg",
  catFoodFg: "cat-food-fg",
  catOfficeBg: "cat-office-bg",
  catOfficeFg: "cat-office-fg",
  catHealthBg: "cat-health-bg",
  catHealthFg: "cat-health-fg",
  catUtilitiesBg: "cat-utilities-bg",
  catUtilitiesFg: "cat-utilities-fg",
  catNeutralBg: "cat-neutral-bg",
  catNeutralFg: "cat-neutral-fg"
};

export const assistCssVariables = `:root {
  ${Object.entries(assistTheme)
    .map(([key, value]) => `--${cssVariableNames[key as keyof typeof assistTheme]}: ${value};`)
    .join("\n  ")}
  --color-primary: var(--primary);
  --color-success: var(--trust-tier-1);
  --color-attention: var(--tertiary-container);
  --color-alert: var(--error);
  --color-muted: var(--on-surface-variant);
  --color-disabled-bg: var(--surface-container-high);
}`;

export const tokens = {
  color: {
    background: assistTheme.surface,
    surface: assistTheme.surfaceContainerLowest,
    text: assistTheme.onSurface,
    muted: assistTheme.onSurfaceVariant,
    primary: assistTheme.primary,
    border: assistTheme.outlineVariant
  },
  radius: {
    sm: assistRadii.xs,
    md: assistRadii.sm
  }
} as const;
