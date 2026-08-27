/**
 * Skyline Tours UI component library.
 * Export all UI components and theme.
 */

export { theme, colors, spacing, typography, radius, shadows, animation, danger } from "./theme";
export type { Theme } from "./theme";

export { Button, cn } from "./Button";
export type { ButtonProps, ButtonVariant, ButtonSize } from "./Button";

export { Input } from "./Input";
export type { InputProps } from "./Input";

export { Card } from "./Card";
export type { CardProps } from "./Card";

export { Badge } from "./Badge";
export type { BadgeProps, BadgeVariant, BadgeSize } from "./Badge";

export { Avatar } from "./Avatar";
export type { AvatarProps, AvatarSize } from "./Avatar";

export { LoadingSpinner } from "./LoadingSpinner";
export type { LoadingSpinnerProps } from "./LoadingSpinner";

export { Toast } from "./Toast";
export type { ToastProps, ToastVariant, ToastPosition } from "./Toast";

export { Modal } from "./Modal";
export type { ModalProps } from "./Modal";

export { ConfirmDialog } from "./ConfirmDialog";
export type { ConfirmDialogProps } from "./ConfirmDialog";

export { MessageDialog } from "./MessageDialog";
export type { MessageDialogProps, MessageDialogVariant } from "./MessageDialog";

export { DatePicker } from "./DatePicker";
export type { DatePickerProps } from "./DatePicker";
export { DatePickerModal } from "./DatePickerModal";
export type { DatePickerModalProps } from "./DatePickerModal";
export { DateRangePicker } from "./DateRangePicker";
export type { DateRangePickerProps } from "./DateRangePicker";

export { SearchBar } from "./SearchBar";
export type { SearchBarProps } from "./SearchBar";

export { RoomCard } from "./RoomCard";
export type { RoomCardProps } from "./RoomCard";

export { RoomImageUpload } from "./RoomImageUpload";
export type { RoomImageUploadProps } from "./RoomImageUpload";

export { ReservationCard } from "./ReservationCard";
export type { ReservationCardProps } from "./ReservationCard";

export { Header } from "./Header";
export type { HeaderProps } from "./Header";

export { BottomNav } from "./BottomNav";
export type { BottomNavProps, TabItem } from "./BottomNav";

export { LanguageSwitcher } from "./LanguageSwitcher";

export { SettingsSelect } from "./SettingsSelect";
export type { SettingsSelectOption } from "./SettingsSelect";

export { PhoneInput } from "./PhoneInput";
export type { PhoneInputProps } from "./PhoneInput";

export {
  FadeInView,
  SlideUpView,
  SlideDownView,
  SlideLeftView,
  SlideRightView,
  ScaleInView,
  SlideUpViewDelayed,
  FadeInViewDelayed,
  AnimatedButton,
  AnimatedCard,
  ANIMATION_DURATION,
  STAGGER_DELAY,
  staggerDelay,
} from "./Animated";
