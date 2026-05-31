/**
 * RN web/CSS props and small TS gaps used across the Expo web bundle.
 */
import "react-native";

declare module "react-native" {
  interface ViewStyle {
    writingDirection?: "auto" | "ltr" | "rtl";
    position?: "absolute" | "relative" | "static" | "sticky" | "fixed";
    backgroundImage?: string;
    boxShadow?: string;
    backdropFilter?: string;
    cursor?: string;
  }
  interface TextStyle {
    writingDirection?: "auto" | "ltr" | "rtl";
  }
  interface PressableStateCallbackType {
    hovered?: boolean;
    focused?: boolean;
  }
}
