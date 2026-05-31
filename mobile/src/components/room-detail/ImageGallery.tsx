/**
 * Image gallery: main image (60%) + vertical thumbnail strip (right), 500px main, lightbox, counter, arrows, video button.
 */
import React, { useState, useCallback, useRef, useEffect, useMemo } from "react";

import {
  View,
  Text,
  Image,
  ScrollView,
  Pressable,
  useWindowDimensions,
  Modal,
  I18nManager,
  StyleSheet,
  Platform,
  Animated,
  ActivityIndicator,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { colors, glass, radius } from "@/components/ui/theme";
import { resolveRoomImageUrls } from "@/utils/mediaUrl";

const MAIN_HEIGHT_MOBILE = 280;
const MAIN_HEIGHT_DESKTOP_MIN = 420;
const THUMB_GAP = 8;

export interface ImageGalleryProps {
  images: string[];
  roomNumber?: string;
  /** Optional video tour URL - shows play button when set */
  videoTourUrl?: string;
}

export function ImageGallery({ images: propImages, roomNumber, videoTourUrl }: ImageGalleryProps) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isRTL = I18nManager.isRTL;

  const images = useMemo(() => {
    const resolved = resolveRoomImageUrls(propImages);
    return resolved.length > 0
      ? resolved
      : ["https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800"];
  }, [propImages.join("|\u0001|")]);
  const [index, setIndex] = useState(0);
  const [lightboxVisible, setLightboxVisible] = useState(false);
  const [showArrows, setShowArrows] = useState(false);
  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const loadWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Avoid loading spinner flash when the same URI reloads (web cache, parent re-renders). */
  const loadedUriRef = useRef<string | null>(null);

  const currentUri = images[index] ?? "";
  const mainImageSource = useMemo(() => ({ uri: currentUri }), [currentUri]);

  useEffect(() => {
    setImageError(false);
    fadeAnim.setValue(0);
    if (loadedUriRef.current !== currentUri) {
      setImageLoading(true);
    }
    if (loadWatchdogRef.current) clearTimeout(loadWatchdogRef.current);
    loadWatchdogRef.current = setTimeout(() => {
      setImageLoading((prev) => {
        if (prev) {
          setImageError(true);
          return false;
        }
        return prev;
      });
    }, 12000);
    return () => {
      if (loadWatchdogRef.current) clearTimeout(loadWatchdogRef.current);
    };
  }, [currentUri, fadeAnim]);

  const isDesktop = width >= 1024;
  const mainHeight = isDesktop
    ? Math.max(MAIN_HEIGHT_DESKTOP_MIN, Math.min(520, Math.round(width * 0.38)))
    : MAIN_HEIGHT_MOBILE;
  const isSingleImage = images.length === 1;

  const go = useCallback(
    (delta: number) => {
      setIndex((i) => Math.max(0, Math.min(images.length - 1, i + delta)));
    },
    [images.length]
  );

  return (
    <View style={[styles.wrap, isDesktop && styles.wrapDesktop]}>
      <View style={[styles.galleryRow, isDesktop && { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Pressable
          onPress={() => setLightboxVisible(true)}
          onHoverIn={() => setShowArrows(true)}
          onHoverOut={() => setShowArrows(false)}
          style={[
            styles.mainWrap,
            isDesktop && styles.mainWrapDesktop,
            isDesktop && isSingleImage && styles.mainWrapDesktopSingle,
            { height: mainHeight },
          ]}
        >
          <Image
            key={currentUri}
            source={mainImageSource}
            style={[
              styles.mainImage,
              { height: mainHeight },
              isSingleImage && styles.mainImageSingleZoom,
            ]}
            resizeMode={isSingleImage ? "contain" : "cover"}
            accessibilityLabel={`Room ${roomNumber ?? ""} image ${index + 1}`}
            onLoadStart={() => {
              if (loadedUriRef.current !== currentUri) {
                setImageLoading(true);
              }
              setImageError(false);
              fadeAnim.setValue(0);
            }}
            onError={() => {
              setImageLoading(false);
              setImageError(true);
              if (loadedUriRef.current === currentUri) loadedUriRef.current = null;
            }}
            onLoadEnd={() => {
              loadedUriRef.current = currentUri;
              setImageLoading(false);
              Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 250,
                useNativeDriver: true,
              }).start();
            }}
          />
          {imageLoading && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          )}
          {imageError && (
            <View style={styles.errorOverlay}>
              <MaterialCommunityIcons name="image-off-outline" size={40} color="#9ca3af" />
              <Text style={styles.errorText}>Image unavailable</Text>
            </View>
          )}
          <Animated.View pointerEvents="none" style={[styles.fadeMask, { opacity: fadeAnim }]} />
          <View style={[styles.counter, isRTL && styles.counterRTL]}>
            <Text style={styles.counterText}>
              {t("rooms.image_counter", { current: index + 1, total: images.length })}
            </Text>
          </View>
          {images.length > 1 && (showArrows || !isDesktop) && (
            <>
              <Pressable
                onPress={(e) => { e?.stopPropagation?.(); go(-1); }}
                style={[styles.arrow, styles.arrowLeft, isRTL && styles.arrowRight]}
                accessibilityLabel={t("common.back")}
              >
                <MaterialCommunityIcons name="chevron-left" size={28} color="#fff" />
              </Pressable>
              <Pressable
                onPress={(e) => { e?.stopPropagation?.(); go(1); }}
                style={[styles.arrow, styles.arrowRight, isRTL && styles.arrowLeft]}
                accessibilityLabel={t("common.next")}
              >
                <MaterialCommunityIcons name="chevron-right" size={28} color="#fff" />
              </Pressable>
            </>
          )}
          {videoTourUrl && (
            <Pressable style={[styles.videoBtn, isRTL && styles.videoBtnRTL]}>
              <MaterialCommunityIcons name="play-circle" size={48} color="#fff" />
              <Text style={styles.videoBtnText}>Video tour</Text>
            </Pressable>
          )}
        </Pressable>

      </View>

      {images.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.thumbList, isRTL && styles.thumbListRTL]}
          style={isRTL ? { writingDirection: "rtl" } : undefined}
        >
          {images.slice(0, 6).map((uri, i) => (
            <Pressable
              key={i}
              onPress={() => setIndex(i)}
              style={[styles.thumb, i === index && styles.thumbActive]}
            >
              <Image source={{ uri }} style={styles.thumbImg} resizeMode="cover" />
            </Pressable>
          ))}
          {images.length > 6 && (
            <View style={styles.moreThumb}>
              <Text style={styles.moreThumbText}>+{images.length - 6}</Text>
            </View>
          )}
        </ScrollView>
      )}

      <Modal
        visible={lightboxVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxVisible(false)}
      >
        <Pressable style={styles.lightboxBackdrop} onPress={() => setLightboxVisible(false)}>
          <Pressable onPress={(e) => e.stopPropagation()} style={styles.lightboxContent}>
            <View style={[styles.lightboxHeader, isRTL && styles.lightboxHeaderRTL]}>
              <Text style={styles.lightboxCounter}>
                {t("rooms.image_counter", { current: index + 1, total: images.length })}
              </Text>
              <Pressable onPress={() => setLightboxVisible(false)} hitSlop={12}>
                <MaterialCommunityIcons name="close" size={28} color="#fff" />
              </Pressable>
            </View>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => {
                const i = Math.round(e.nativeEvent.contentOffset.x / width);
                setIndex(isRTL ? images.length - 1 - i : i);
              }}
              style={isRTL ? { writingDirection: "rtl" } : undefined}
            >
              {images.map((uri, i) => (
                <Image
                  key={i}
                  source={{ uri }}
                  style={[styles.lightboxImage, { width }]}
                  resizeMode="contain"
                />
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 16 },
  wrapDesktop: { paddingHorizontal: 24 },
  galleryRow: { marginBottom: 0 },
  mainWrap: {
    flex: 1,
    position: "relative",
    minWidth: 0,
    borderRadius: 16,
    overflow: "hidden",
    aspectRatio: 16 / 9,
    backgroundColor: "#e5e7eb",
    ...(Platform.OS === "web"
      ? { boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)" }
      : { elevation: 8, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12 }),
  },
  mainWrapDesktop: {
    flex: 0.6,
    maxWidth: "60%",
  },
  mainWrapDesktopSingle: {
    flex: 1,
    maxWidth: "100%",
  },
  mainImage: { width: "100%", height: "100%" },
  // Single uploaded image often has large white margins; this zoom reduces that dead space.
  mainImageSingleZoom: {
    transform: [{ scale: 1.28 }],
  },
  glassToolbar: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 8,
    borderRadius: radius.lg,
    backgroundColor: glass.background,
    borderWidth: 1,
    borderColor: glass.border,
    ...(Platform.OS === "web" ? { backdropFilter: "blur(12px)" as object } : {}),
  },
  glassToolbarRTL: { flexDirection: "row-reverse" },
  toolBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  viewAllBtn: {
    marginLeft: "auto",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    minHeight: 44,
    justifyContent: "center",
  },
  viewAllText: { color: colors.white, fontSize: 13, fontWeight: "700" },
  counter: {
    position: "absolute",
    bottom: 12,
    right: 12,
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  counterRTL: { right: undefined, left: 12 },
  counterText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  arrow: {
    position: "absolute",
    top: "50%",
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  arrowLeft: { left: 12 },
  arrowRight: { right: 12 },
  videoBtn: {
    position: "absolute",
    bottom: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  videoBtnRTL: { right: undefined, left: 16 },
  videoBtnText: { color: "#fff", fontSize: 13, marginLeft: 6 },
  thumbList: { paddingHorizontal: 16, gap: THUMB_GAP, paddingTop: 8 },
  thumbListRTL: { flexDirection: "row-reverse" },
  thumb: {
    width: 96,
    height: 64,
    borderRadius: 8,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "transparent",
  },
  thumbActive: { borderColor: colors.primary },
  moreThumb: {
    width: 96,
    height: 64,
    borderRadius: 8,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
  },
  moreThumbText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  thumbImg: { width: "100%", height: "100%" },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f3f4f6",
  },
  errorOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f3f4f6",
    gap: 8,
  },
  errorText: { color: "#6b7280", fontSize: 13, fontWeight: "600" },
  fadeMask: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.95)",
    justifyContent: "center",
  },
  lightboxContent: { flex: 1 },
  lightboxHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  lightboxHeaderRTL: { flexDirection: "row-reverse" },
  lightboxCounter: { color: "#fff", fontSize: 16, fontWeight: "600" },
  lightboxImage: { height: 400 },
});
