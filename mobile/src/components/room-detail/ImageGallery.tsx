/**
 * Image gallery: main image (60%) + vertical thumbnail strip (right), 500px main, lightbox, counter, arrows, video button.
 */
import React, { useState, useCallback } from "react";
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
} from "react-native";
import { useTranslation } from "react-i18next";
import { MaterialCommunityIcons } from "@expo/vector-icons";

const MAIN_HEIGHT_MOBILE = 280;
const MAIN_HEIGHT_DESKTOP = 500;
const THUMB_HEIGHT = 110;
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

  const images =
    propImages?.length > 0
      ? propImages
      : ["https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800"];
  const [index, setIndex] = useState(0);
  const [lightboxVisible, setLightboxVisible] = useState(false);

  const isDesktop = width >= 768;
  const mainHeight = isDesktop ? MAIN_HEIGHT_DESKTOP : MAIN_HEIGHT_MOBILE;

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
          style={[styles.mainWrap, isDesktop && styles.mainWrapDesktop, { height: mainHeight }]}
        >
          <Image
            source={{ uri: images[index] }}
            style={[styles.mainImage, { height: mainHeight }]}
            resizeMode="cover"
          />
          <View style={[styles.counter, isRTL && styles.counterRTL]}>
            <Text style={styles.counterText}>
              {t("rooms.image_counter", { current: index + 1, total: images.length })}
            </Text>
          </View>
          {images.length > 1 && (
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

        {isDesktop && images.length > 1 && (
          <ScrollView
            style={styles.thumbStrip}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.thumbStripContent}
          >
            {images.map((uri, i) => (
              <Pressable
                key={i}
                onPress={() => setIndex(i)}
                style={[styles.thumbVertical, i === index && styles.thumbActive]}
              >
                <Image source={{ uri }} style={styles.thumbImg} resizeMode="cover" />
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>

      {!isDesktop && images.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.thumbList, isRTL && styles.thumbListRTL]}
          style={isRTL ? { writingDirection: "rtl" } : undefined}
        >
          {images.map((uri, i) => (
            <Pressable
              key={i}
              onPress={() => setIndex(i)}
              style={[styles.thumb, i === index && styles.thumbActive]}
            >
              <Image source={{ uri }} style={styles.thumbImg} resizeMode="cover" />
            </Pressable>
          ))}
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
    ...(Platform.OS === "web"
      ? { boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)" }
      : { elevation: 8, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12 }),
  },
  mainWrapDesktop: {
    flex: 0.6,
    maxWidth: "60%",
  },
  mainImage: { width: "100%", height: "100%" },
  counter: {
    position: "absolute",
    top: 12,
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
  thumbStrip: { flex: 0.4, marginLeft: 12, maxWidth: 200 },
  thumbStripContent: { gap: THUMB_GAP, paddingVertical: 4 },
  thumbVertical: {
    width: "100%",
    height: THUMB_HEIGHT,
    borderRadius: 8,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "transparent",
  },
  thumbList: { paddingHorizontal: 16, gap: THUMB_GAP, paddingTop: 8 },
  thumbListRTL: { flexDirection: "row-reverse" },
  thumb: {
    width: 80,
    height: 80,
    borderRadius: 8,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "transparent",
  },
  thumbActive: { borderColor: "#1e40af" },
  thumbImg: { width: "100%", height: "100%" },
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
