/// <reference types="nativewind/types" />

/**
 * NativeWind v2: Babel plugin compiles className to StyleSheet on all platforms.
 * This reference ensures TypeScript recognizes className on React Native components.
 */
declare module "*.css" {
  const content: { [className: string]: string };
  export default content;
}
