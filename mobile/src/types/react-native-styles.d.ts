/**
 * RN's TS defs omit `writingDirection` on ViewStyle in some versions; the runtime supports it.
 */
import "react-native";

declare module "react-native" {
  interface ViewStyle {
    writingDirection?: "auto" | "ltr" | "rtl";
  }
  interface TextStyle {
    writingDirection?: "auto" | "ltr" | "rtl";
  }
  interface PressableStateCallbackType {
    hovered?: boolean;
    focused?: boolean;
  }
}
