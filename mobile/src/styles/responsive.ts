/**
 * Shared breakpoints and edge padding for small phones → desktop.
 * Use with useWindowDimensions() for consistent gutters across admin + guest screens.
 */

/** Horizontal padding for page sections (reduces “boxed” feel on &lt; 400px). */
export function edgePaddingX(screenWidth: number): number {
  if (screenWidth < 360) return 8;
  if (screenWidth < 480) return 12;
  if (screenWidth < 768) return 16;
  return 16;
}

export function isCompactPhone(width: number): boolean {
  return width < 400;
}

export function isSmallTablet(width: number): boolean {
  return width >= 400 && width < 768;
}

/**
 * Width for guest `MobileNavDrawer` on web (native drawer uses a fixed ~280).
 * Keeps the panel usable on very narrow viewports without exceeding the screen.
 */
export function getDrawerWidth(screenWidth: number): number {
  const horizontalPad = 24;
  const preferred = 280;
  const max = 320;
  return Math.min(max, preferred, Math.max(240, screenWidth - horizontalPad));
}
