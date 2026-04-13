/**
 * Room image upload: drag & drop or file picker (web), supports JPEG, PNG, GIF, WebP, SVG.
 * Shows thumbnails and allows remove. Optional paste URL fallback.
 */
import React, { useState, useCallback } from "react";

import {
  View,
  Text,
  Pressable,
  Image,
  StyleSheet,
  Platform,
  ActivityIndicator,
  TextInput,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { uploadRoomImages, IMAGE_ACCEPT } from "@/services/admin.service";

import { colors } from "./theme";

export interface RoomImageUploadProps {
  value: string[];
  onChange: (urls: string[]) => void;
  disabled?: boolean;
  maxFiles?: number;
  /** Show optional "Paste URL" field */
  showUrlFallback?: boolean;
}

export function RoomImageUpload({
  value,
  onChange,
  disabled = false,
  maxFiles = 20,
  showUrlFallback = true,
}: RoomImageUploadProps) {
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pasteUrl, setPasteUrl] = useState("");

  const canAdd = value.length < maxFiles;

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (!files?.length || !canAdd || disabled) return;
      setError(null);
      const list = Array.from(files).filter((f) => f.type.startsWith("image/") || /\.(svg|webp)$/i.test(f.name));
      if (list.length === 0) {
        setError("Please select image files (JPEG, PNG, GIF, WebP, SVG).");
        return;
      }
      if (value.length + list.length > maxFiles) {
        setError(`Maximum ${maxFiles} images. You have ${value.length}.`);
        return;
      }
      setUploading(true);
      try {
        const urls = await uploadRoomImages(list);
        onChange([...value, ...urls]);
      } catch (e: any) {
        setError(e?.response?.data?.message || e?.message || "Upload failed.");
      } finally {
        setUploading(false);
      }
    },
    [canAdd, disabled, maxFiles, value, onChange]
  );

  const removeAt = (index: number) => {
    if (disabled) return;
    const next = value.filter((_, i) => i !== index);
    onChange(next);
  };

  const addUrl = () => {
    const url = pasteUrl.trim();
    if (!url || disabled) return;
    if (!/^https?:\/\//i.test(url)) {
      setError("Enter a valid URL starting with http:// or https://");
      return;
    }
    onChange([...value, url]);
    setPasteUrl("");
    setError(null);
  };

  const triggerInput = useCallback(() => {
    if (disabled || !canAdd || uploading) return;
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      input.accept = IMAGE_ACCEPT;
      input.onchange = (e) => {
        const target = e.target as HTMLInputElement;
        handleFiles(target.files);
        target.value = "";
      };
      input.click();
    }
  }, [disabled, canAdd, uploading, handleFiles]);

  const isWeb = Platform.OS === "web";
  const DragView: any = View;
  const webDragProps: any = isWeb
    ? {
        onDragOver: (e: any) => {
          e.preventDefault();
          setDrag(true);
        },
        onDragLeave: () => setDrag(false),
        onDrop: (e: any) => {
          if (e?.dataTransfer?.files) {
            e.preventDefault();
            setDrag(false);
            handleFiles(e.dataTransfer.files);
          }
        },
      }
    : {};

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Room pictures</Text>
      {isWeb && canAdd && !disabled && (
        <DragView {...webDragProps}>
          <Pressable
            onPress={triggerInput}
            style={[
              styles.dropZone,
              drag && styles.dropZoneDrag,
              uploading && styles.dropZoneDisabled,
            ]}
          >
            {uploading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <>
                <MaterialCommunityIcons name="cloud-upload-outline" size={32} color={colors.primary} />
                <Text style={styles.dropText}>Drag & drop images here or click to browse</Text>
                <Text style={styles.dropHint}>JPEG, PNG, GIF, WebP, SVG — max 5MB each</Text>
              </>
            )}
          </Pressable>
        </DragView>
      )}
      {!isWeb && canAdd && !disabled && (
        <Pressable onPress={triggerInput} style={styles.dropZone}>
          <Text style={styles.dropText}>Use the URL field below to add image links</Text>
        </Pressable>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {value.length > 0 && (
        <View style={styles.thumbs}>
          {value.map((url, index) => (
            <View key={`${url}-${index}`} style={styles.thumbWrap}>
              <Image source={{ uri: url }} style={styles.thumb} resizeMode="cover" />
              {!disabled && (
                <Pressable onPress={() => removeAt(index)} style={styles.removeBtn} accessibilityLabel="Remove image">
                  <MaterialCommunityIcons name="close-circle" size={24} color={colors.error} />
                </Pressable>
              )}
            </View>
          ))}
        </View>
      )}
      {showUrlFallback && (
        <View style={styles.urlRow}>
          <TextInput
            style={styles.urlInput}
            value={pasteUrl}
            onChangeText={setPasteUrl}
            placeholder="Or paste image URL"
            placeholderTextColor="#94a3b8"
            editable={!disabled && canAdd}
          />
          {!disabled && canAdd && (
            <Pressable onPress={addUrl} style={styles.addUrlBtn}>
              <Text style={styles.addUrlText}>Add URL</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 16 },
  label: { fontSize: 14, fontWeight: "600", color: "#374151", marginBottom: 8 },
  dropZone: {
    borderWidth: 2,
    borderColor: "#cbd5e1",
    borderRadius: 12,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 120,
    backgroundColor: "#f8fafc",
    ...(Platform.OS === "web" && { borderStyle: "dashed" as any }),
  },
  dropZoneDrag: { borderColor: colors.primary, backgroundColor: "#eff6ff" },
  dropZoneDisabled: { opacity: 0.7 },
  dropText: { fontSize: 14, color: "#475569", marginTop: 8 },
  dropHint: { fontSize: 12, color: "#94a3b8", marginTop: 4 },
  error: { fontSize: 12, color: colors.error, marginTop: 6 },
  thumbs: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  thumbWrap: { position: "relative" },
  thumb: { width: 72, height: 72, borderRadius: 8, backgroundColor: "#e2e8f0" },
  removeBtn: { position: "absolute", top: -6, right: -6, zIndex: 1 },
  urlRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
  urlInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#111827",
  },
  addUrlBtn: { paddingVertical: 10, paddingHorizontal: 14, backgroundColor: colors.primary, borderRadius: 8 },
  addUrlText: { fontSize: 14, fontWeight: "600", color: "#fff" },
});
