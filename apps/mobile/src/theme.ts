export const theme = {
  primary: "#003087",
  onPrimary: "#ffffff",
  primaryContainer: "#d7e9ff",
  onPrimaryContainer: "#001c64",
  secondary: "#0070e0",
  onSecondary: "#ffffff",
  secondaryContainer: "#cce7ff",
  onSecondaryContainer: "#003f8f",
  tertiary: "#9a6400",
  tertiaryContainer: "#ffd87a",
  onTertiaryContainer: "#4d3100",
  surface: "#f5f8fc",
  surfaceContainerLowest: "#ffffff",
  surfaceContainerLow: "#f0f5fb",
  surfaceContainer: "#e7f0fa",
  surfaceContainerHigh: "#dce8f5",
  onSurface: "#0b1f33",
  onSurfaceVariant: "#526578",
  outline: "#6f7f90",
  outlineVariant: "#c8d6e5",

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
  brandOrange: "#d97757",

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
  catUtilitiesFg: "#a15100"
} as const;

export const nativePage = {
  backgroundColor: theme.surface,
  contentPadding: 20,
  bottomNavPadding: 96,
  statusBarStyle: "dark" as const
};

export const nativeShadow = {
  card: {
    shadowColor: theme.onPrimaryContainer,
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 1
  }
} as const;
