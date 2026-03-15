/**
 * Animation config and variants using react-native-reanimated (Framer-Motion-style API for RN/Expo).
 * Use with Animated.View entering/exiting or with @/components/ui Animated wrappers.
 * Respects reduced-motion preference via useReducedMotion() in components.
 */

import {
  FadeIn,
  FadeOut,
  FadeInUp,
  FadeOutDown,
  FadeInDown,
  FadeOutUp,
  FadeInLeft,
  FadeOutRight,
  FadeInRight,
  FadeOutLeft,
  ZoomIn,
  ZoomOut,
} from "react-native-reanimated";

/** Default duration for most animations (ms). Shorter on mobile if needed. */
export const ANIMATION_DURATION = 400;

/** Shorter duration for reduced motion or snappier feedback. */
export const ANIMATION_DURATION_SHORT = 250;

/** Stagger delay between children (ms). */
export const STAGGER_DELAY = 80;

/**
 * Pre-configured entering/exiting animation builders.
 * Builders are created once (outside components) for performance.
 */
export const fadeIn = FadeIn.duration(ANIMATION_DURATION);
export const fadeOut = FadeOut.duration(ANIMATION_DURATION_SHORT);
export const slideUp = FadeInUp.duration(ANIMATION_DURATION); // opacity + y from 25 to 0
export const slideDown = FadeInDown.duration(ANIMATION_DURATION); // opacity + y from -25 to 0
export const slideLeft = FadeInLeft.duration(ANIMATION_DURATION);
export const slideRight = FadeInRight.duration(ANIMATION_DURATION);
export const scaleIn = ZoomIn.duration(ANIMATION_DURATION);
export const scaleOut = ZoomOut.duration(ANIMATION_DURATION_SHORT);

/** Exits for page transitions */
export const slideOutLeft = FadeOutLeft.duration(ANIMATION_DURATION_SHORT);
export const slideOutRight = FadeOutRight.duration(ANIMATION_DURATION_SHORT);
export const slideOutUp = FadeOutUp.duration(ANIMATION_DURATION_SHORT);
export const slideOutDown = FadeOutDown.duration(ANIMATION_DURATION_SHORT);

/**
 * Staggered children: use index to compute delay. Returns delay in ms.
 * Use with FadeInUp.delay(staggerDelay(i)).duration(ANIMATION_DURATION).
 */
export function staggerDelay(index: number, baseDelay = STAGGER_DELAY): number {
  return index * baseDelay;
}
