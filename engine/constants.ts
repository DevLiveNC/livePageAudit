export const SCHEMA_VERSION = "1.0.0";
export const ENGINE_VERSION = "1.0.0";

export const VIEWPORTS = {
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, name: "iPhone 12" },
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, name: "Desktop 1280" },
} as const;

export const DEFAULT_TIMEOUTS = {
  navigation: 15_000,
  lighthouse: 45_000,
  axe: 15_000,
  overflow: 5_000,
  links: 10_000,
} as const;

export const MAX_LINKS_TO_CHECK = 15;
