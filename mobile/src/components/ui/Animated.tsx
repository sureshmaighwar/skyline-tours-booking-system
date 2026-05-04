/**
 * Reusable animated wrappers using react-native-reanimated.
 * Respects reduced-motion preference. Use for enter/scroll and hover/press effects.
 */

import React from "react";

import { ViewStyle, StyleProp, ViewProps, Pressable, Platform } from "react-native";

import Animated, {
  useReducedMotion,
  useAnimatedStyle,
  withTiming,
  useSharedValue,
  FadeIn,
  FadeInUp,
} from "react-native-reanimated";

import {
  fadeIn,
  fadeOut,
  slideUp,
  slideDown,
  slideLeft,
  slideRight,
  scaleIn,
  scaleOut,
  ANIMATION_DURATION,
  STAGGER_DELAY,
} from "@/utils/animations";

const DURATION_MS = 350;
const IS_WEB = Platform.OS === "web";

type AnimatedViewProps = ViewProps & {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** When true, entering/exiting are not applied (respects reduced motion). */
  reduceMotion?: boolean;
};

export function FadeInView({ children, style, reduceMotion: reduceProp, ...rest }: AnimatedViewProps) {
  const reduced = useReducedMotion();
  const skip = reduced || reduceProp || IS_WEB;
  return (
    <Animated.View
      entering={skip ? undefined : fadeIn}
      exiting={skip ? undefined : fadeOut}
      style={style}
      {...rest}
    >
      {children}
    </Animated.View>
  );
}

export function SlideUpView({ children, style, reduceMotion: reduceProp, ...rest }: AnimatedViewProps) {
  const reduced = useReducedMotion();
  const skip = reduced || reduceProp || IS_WEB;
  return (
    <Animated.View
      entering={skip ? undefined : slideUp}
      exiting={skip ? undefined : fadeOut}
      style={style}
      {...rest}
    >
      {children}
    </Animated.View>
  );
}

export function SlideDownView({ children, style, reduceMotion: reduceProp, ...rest }: AnimatedViewProps) {
  const reduced = useReducedMotion();
  const skip = reduced || reduceProp || IS_WEB;
  return (
    <Animated.View
      entering={skip ? undefined : slideDown}
      exiting={skip ? undefined : fadeOut}
      style={style}
      {...rest}
    >
      {children}
    </Animated.View>
  );
}

export function SlideLeftView({ children, style, reduceMotion: reduceProp, ...rest }: AnimatedViewProps) {
  const reduced = useReducedMotion();
  const skip = reduced || reduceProp || IS_WEB;
  return (
    <Animated.View
      entering={skip ? undefined : slideLeft}
      exiting={skip ? undefined : fadeOut}
      style={style}
      {...rest}
    >
      {children}
    </Animated.View>
  );
}

export function SlideRightView({ children, style, reduceMotion: reduceProp, ...rest }: AnimatedViewProps) {
  const reduced = useReducedMotion();
  const skip = reduced || reduceProp || IS_WEB;
  return (
    <Animated.View
      entering={skip ? undefined : slideRight}
      exiting={skip ? undefined : fadeOut}
      style={style}
      {...rest}
    >
      {children}
    </Animated.View>
  );
}

export function ScaleInView({ children, style, reduceMotion: reduceProp, ...rest }: AnimatedViewProps) {
  const reduced = useReducedMotion();
  const skip = reduced || reduceProp || IS_WEB;
  return (
    <Animated.View
      entering={skip ? undefined : scaleIn}
      exiting={skip ? undefined : scaleOut}
      style={style}
      {...rest}
    >
      {children}
    </Animated.View>
  );
}

/** Slide up with optional delay (e.g. for stagger). */
export function SlideUpViewDelayed({
  delayMs = 0,
  children,
  style,
  ...rest
}: AnimatedViewProps & { delayMs?: number }) {
  const reduced = useReducedMotion();
  const entering = reduced || IS_WEB ? undefined : FadeInUp.delay(delayMs).duration(DURATION_MS);
  return (
    <Animated.View entering={entering} style={style} {...rest}>
      {children}
    </Animated.View>
  );
}

/** Fade in with optional delay. */
export function FadeInViewDelayed({
  delayMs = 0,
  children,
  style,
  ...rest
}: AnimatedViewProps & { delayMs?: number }) {
  const reduced = useReducedMotion();
  const entering = reduced || IS_WEB ? undefined : FadeIn.delay(delayMs).duration(DURATION_MS);
  return (
    <Animated.View entering={entering} style={style} {...rest}>
      {children}
    </Animated.View>
  );
}

/** Button with scale on press (1 -> 0.98). */
export function AnimatedButton({
  children,
  style,
  onPress,
  ...rest
}: ViewProps & { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const scale = useSharedValue(1);
  const reduced = useReducedMotion();
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduced ? 1 : scale.value }],
  }));
  return (
    <Pressable
      onPressIn={() => {
        if (!reduced) scale.value = withTiming(0.95, { duration: 80 });
      }}
      onPressOut={() => {
        if (!reduced) scale.value = withTiming(1, { duration: 150 });
      }}
      onPress={onPress}
      style={style}
      {...rest}
    >
      <Animated.View
        style={[
          {
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            alignSelf: "stretch",
            width: "100%",
          },
          animatedStyle,
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

/** Card with lift on press (translateY -4). */
export function AnimatedCard({
  children,
  style,
  onPress,
  ...rest
}: ViewProps & { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const translateY = useSharedValue(0);
  const reduced = useReducedMotion();
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: reduced ? 0 : translateY.value }],
  }));
  return (
    <Pressable
      onPressIn={() => {
        if (!reduced) translateY.value = withTiming(-4, { duration: 100 });
      }}
      onPressOut={() => {
        if (!reduced) translateY.value = withTiming(0, { duration: 200 });
      }}
      onPress={onPress}
      style={style}
      {...rest}
    >
      <Animated.View style={animatedStyle}>{children}</Animated.View>
    </Pressable>
  );
}

export {
  ANIMATION_DURATION,
  STAGGER_DELAY,
  staggerDelay,
} from "@/utils/animations";
