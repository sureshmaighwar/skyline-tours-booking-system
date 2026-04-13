/**
 * Admin Rooms Management: list, filters, Add Room, View/Edit/Delete.
 */
import React, { useState, useEffect } from "react";

import {
  View,
  Text,
  FlatList,
  Pressable,
  RefreshControl,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { SearchBar, Button, ConfirmDialog, Input, RoomImageUpload, MessageDialog } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors } from "@/components/ui/theme";
import {
  getAdminRooms,
  getAdminRoomById,
  createAdminRoom,
  updateAdminRoom,
  deleteAdminRoom,
  getAdminRoomTypes,
  getAmenities,
} from "@/services/admin.service";
import { adminStyles } from "@/styles/adminStyles";
import { formatCurrency } from "@/utils/currency";

const STATUS_OPTIONS = ["available", "booked", "maintenance"] as const;
const BED_TYPES = ["King", "Queen", "Twin", "Single", "Double", "Sofa bed", "Bunk", "Other"];
const BED_SIZES = ["3 ft (Single)", "4.5 ft (Double)", "5 ft (Queen)", "6 ft (King)", "Custom"];

function firstQueryParam(p: string | string[] | undefined): string | undefined {
  if (p == null) return undefined;
  return Array.isArray(p) ? p[0] : p;
}

function FieldLabelWithInfo({ label, tip }: { label: string; tip: string }) {
  const [tipOpen, setTipOpen] = useState(false);
  return (
    <View style={styles.labelWithInfoRow}>
      <Text style={adminStyles.statLabel}>{label}</Text>
      <Pressable
        onPress={() => setTipOpen(true)}
        hitSlop={8}
        style={styles.infoIconBtn}
      >
        <MaterialCommunityIcons name="information-outline" size={18} color={colors.gray500} />
      </Pressable>
      <MessageDialog
        visible={tipOpen}
        title={label}
        message={tip}
        variant="info"
        onDismiss={() => setTipOpen(false)}
      />
    </View>
  );
}

export default function AdminRoomsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ prefill_room?: string; open_add?: string }>();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [roomModal, setRoomModal] = useState<"add" | "view" | "edit" | null>(null);
  const [viewingRoomId, setViewingRoomId] = useState<string | null>(null);
  const [deleteRoomId, setDeleteRoomId] = useState<string | null>(null);
  const [roomForm, setRoomForm] = useState({
    room_number: "",
    floor_number: "",
    price_per_night: "",
    description: "",
    status: "available" as string,
    bed_type: "",
    room_size_sqft: "",
    bed_size: "",
    max_occupancy: "",
    number_of_beds: "",
    number_of_washrooms: "",
    imageUrls: [] as string[],
    amenity_ids: [] as number[],
  });
  const [roomTypeId, setRoomTypeId] = useState("");
  const [saveError, setSaveError] = useState<Record<string, string[]> | string | null>(null);
  const isRTL = I18nManager.isRTL;
  const rowDir = isRTL ? "row-reverse" as const : "row";

  const { data: roomTypes = [], isLoading: roomTypesLoading } = useQuery({ queryKey: ["admin-room-types"], queryFn: getAdminRoomTypes });
  const { data: amenitiesList = [] } = useQuery({ queryKey: ["amenities"], queryFn: getAmenities });

  // Default room type to first when list loads and current selection is invalid
  useEffect(() => {
    if (roomTypes.length > 0 && !roomTypes.some((rt: { id: number }) => String(rt.id) === roomTypeId)) {
      setRoomTypeId(String(roomTypes[0].id));
    }
  }, [roomTypes]);

  const [roomsPage, setRoomsPage] = useState(1);
  const pageSize = 20;
  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["admin", "rooms", search, statusFilter, roomsPage],
    queryFn: () => getAdminRooms({ page: roomsPage, page_size: pageSize, search: search || undefined, status: statusFilter }),
  });

  const { data: roomDetail } = useQuery({
    queryKey: ["admin", "room", viewingRoomId],
    queryFn: () => getAdminRoomById(viewingRoomId!),
    enabled: !!viewingRoomId && roomModal !== null,
  });

  useEffect(() => {
    if (roomDetail && (roomModal === "view" || roomModal === "edit") && viewingRoomId) {
      setRoomForm(fillFormFromItem(roomDetail));
      const rtId = typeof roomDetail.room_type === "object" ? roomDetail.room_type?.id ?? roomDetail.room_type?.uuid : roomDetail.room_type;
      setRoomTypeId(rtId != null ? String(rtId) : (roomTypes[0] != null ? String(roomTypes[0].id) : ""));
    }
  }, [roomDetail, roomModal, viewingRoomId, roomTypes]);

  const emptyForm = () => ({
    room_number: "",
    floor_number: "",
    price_per_night: "",
    description: "",
    status: "available" as string,
    bed_type: "",
    room_size_sqft: "",
    bed_size: "",
    max_occupancy: "",
    number_of_beds: "",
    number_of_washrooms: "",
    imageUrls: [] as string[],
    amenity_ids: [] as number[],
  });

  /** Door Locks → Rooms: ?prefill_room=1-108 or ?open_add=1&prefill_room=1-108 */
  useEffect(() => {
    const pr = firstQueryParam(params.prefill_room);
    const oa = firstQueryParam(params.open_add);
    const openAdd = oa === "1" || oa === "true";
    if (!pr) return;
    if (openAdd) {
      if (roomTypesLoading) return;
      setSaveError(null);
      setViewingRoomId(null);
      setRoomForm({
        room_number: pr,
        floor_number: "",
        price_per_night: "",
        description: "",
        status: "available",
        bed_type: "",
        room_size_sqft: "",
        bed_size: "",
        max_occupancy: "",
        number_of_beds: "",
        number_of_washrooms: "",
        imageUrls: [],
        amenity_ids: [],
      });
      if (roomTypes[0]) setRoomTypeId(String(roomTypes[0].id));
      setRoomModal("add");
      setSearch(pr);
      router.setParams({ prefill_room: undefined, open_add: undefined });
      return;
    }
    setSearch(pr);
    router.setParams({ prefill_room: undefined });
  }, [params.prefill_room, params.open_add, roomTypesLoading, roomTypes, router]);

  const createRoomMutation = useMutation({
    mutationFn: createAdminRoom,
    onSuccess: () => {
      setSaveError(null);
      setRoomModal(null);
      setRoomForm(emptyForm());
      queryClient.invalidateQueries({ queryKey: ["admin", "rooms"] });
      queryClient.invalidateQueries({ queryKey: ["admin-door-locks"] });
      queryClient.invalidateQueries({ queryKey: ["admin-door-locks-stats"] });
      queryClient.invalidateQueries({ queryKey: ["admin-cardlock-sync-events"] });
    },
    onError: (err: any) => {
      const d = err?.response?.data;
      setSaveError(d?.data ?? d?.message ?? (typeof d === "string" ? d : "Failed to create room. Check the errors below."));
    },
  });
  const updateRoomMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => updateAdminRoom(id, payload),
    onSuccess: () => {
      setSaveError(null);
      setRoomModal(null);
      setViewingRoomId(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "rooms"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "room"] });
      queryClient.invalidateQueries({ queryKey: ["admin-door-locks"] });
      queryClient.invalidateQueries({ queryKey: ["admin-door-locks-stats"] });
    },
    onError: (err: any) => {
      const d = err?.response?.data;
      setSaveError(d?.data ?? d?.message ?? (typeof d === "string" ? d : "Failed to update room. Check the errors below."));
    },
  });
  const deleteRoomMutation = useMutation({
    mutationFn: deleteAdminRoom,
    onSuccess: () => {
      setDeleteRoomId(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "rooms"] });
    },
  });

  const rooms = data?.results ?? [];
  const fillFormFromItem = (item: any) => ({
    room_number: item.room_number ?? "",
    floor_number: String(item.floor_number ?? ""),
    price_per_night: String(item.price_per_night ?? ""),
    description: item.description ?? "",
    status: item.status ?? "available",
    bed_type: item.bed_type ?? "",
    room_size_sqft: item.room_size_sqft != null ? String(item.room_size_sqft) : "",
    bed_size: item.bed_size ?? "",
    max_occupancy: item.max_occupancy != null ? String(item.max_occupancy) : "",
    number_of_beds: item.number_of_beds != null ? String(item.number_of_beds) : "1",
    number_of_washrooms: item.number_of_washrooms != null ? String(item.number_of_washrooms) : "1",
    imageUrls: Array.isArray(item.images) ? [...item.images] : [],
    amenity_ids: Array.isArray(item.amenities) ? item.amenities.map((a: any) => a.id ?? a).filter(Boolean) : [],
  });

  const openViewRoom = (item: any) => {
    setViewingRoomId(item.uuid ?? item.id);
    setRoomForm(fillFormFromItem(item));
    const rtId = typeof item.room_type === "object" ? item.room_type?.id ?? item.room_type?.uuid : item.room_type;
    setRoomTypeId(rtId != null ? String(rtId) : "");
    setRoomModal("view");
  };
  const openEditRoom = (item: any) => {
    setViewingRoomId(item.uuid ?? item.id);
    setRoomForm(fillFormFromItem(item));
    const rtId = typeof item.room_type === "object" ? item.room_type?.id ?? item.room_type?.uuid : item.room_type;
    setRoomTypeId(rtId != null ? String(rtId) : "");
    setRoomModal("edit");
  };
  const openAddRoom = () => {
    setSaveError(null);
    setViewingRoomId(null);
    setRoomForm(emptyForm());
    setRoomTypeId("");
    setRoomModal("add");
  };

  const toggleAmenity = (id: number) => {
    setRoomForm((f) => ({
      ...f,
      amenity_ids: f.amenity_ids.includes(id) ? f.amenity_ids.filter((x) => x !== id) : [...f.amenity_ids, id],
    }));
  };

  const buildRoomPayload = () => {
    const validRoomTypeId = roomTypes.some((rt: { id: number }) => String(rt.id) === roomTypeId)
      ? parseInt(roomTypeId, 10)
      : undefined;
    return {
    room_number: roomForm.room_number,
    room_type_id: validRoomTypeId,
    floor_number: roomForm.floor_number ? parseInt(roomForm.floor_number, 10) : undefined,
    price_per_night: roomForm.price_per_night || "0",
    description: roomForm.description || undefined,
    status: roomForm.status,
    bed_type: roomForm.bed_type || undefined,
    room_size_sqft: roomForm.room_size_sqft ? parseInt(roomForm.room_size_sqft, 10) : undefined,
    bed_size: roomForm.bed_size || undefined,
    max_occupancy: roomForm.max_occupancy ? parseInt(roomForm.max_occupancy, 10) : undefined,
    number_of_beds: roomForm.number_of_beds ? parseInt(roomForm.number_of_beds, 10) : 1,
    number_of_washrooms: roomForm.number_of_washrooms ? parseInt(roomForm.number_of_washrooms, 10) : 1,
    images: roomForm.imageUrls.length ? roomForm.imageUrls : undefined,
    amenities: roomForm.amenity_ids.length ? roomForm.amenity_ids : undefined,
  };
  };

  const saveRoom = () => {
    if (roomModal === "add") {
      createRoomMutation.mutate(buildRoomPayload());
    } else if (roomModal === "edit" && viewingRoomId) {
      updateRoomMutation.mutate({ id: viewingRoomId, payload: buildRoomPayload() });
    }
  };

  return (
    <View style={adminStyles.screen}>
      <View style={[styles.headerRow, { flexDirection: rowDir }]}>
        <View style={[adminStyles.searchBarWrap, { flex: 1 }]}>
          <SearchBar value={search} onChangeText={setSearch} placeholder={t("common.search")} />
        </View>
        <Button title={t("admin.add_room") ?? "Add room"} onPress={openAddRoom} size="sm" style={styles.addBtn} />
      </View>
      <View style={[adminStyles.filterRow, { flexDirection: rowDir }]}>
        <Pressable
          onPress={() => setStatusFilter(undefined)}
          style={[adminStyles.filterChip, !statusFilter ? adminStyles.filterChipActive : adminStyles.filterChipInactive]}
        >
          <Text style={[adminStyles.filterChipText, !statusFilter ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive]}>All</Text>
        </Pressable>
        {STATUS_OPTIONS.map((s) => {
          const active = statusFilter === s;
          return (
            <Pressable
              key={s}
              onPress={() => setStatusFilter(s)}
              style={[adminStyles.filterChip, active ? adminStyles.filterChipActive : adminStyles.filterChipInactive]}
            >
              <Text style={[adminStyles.filterChipText, active ? adminStyles.filterChipTextActive : adminStyles.filterChipTextInactive]}>{s}</Text>
            </Pressable>
          );
        })}
      </View>
      {data?.count != null && (
        <Text style={[adminStyles.statLabel, { marginBottom: 8 }]}>{t("admin.total_count", { defaultValue: "Total" })}: {data.count}</Text>
      )}
      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <>
          <FlatList
            data={rooms}
            keyExtractor={(item) => String(item.uuid ?? item.id)}
            contentContainerStyle={adminStyles.scrollContent}
            refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} colors={[colors.primary]} />}
            ListEmptyComponent={
              <View style={adminStyles.emptyState}>
                <Text style={adminStyles.emptyStateText}>{t("rooms.no_rooms")}</Text>
              </View>
            }
            renderItem={({ item, index }: { item: any; index: number }) => {
            const statusStyle = item.status === "available" ? styles.badgeGreen : item.status === "maintenance" ? styles.badgeAmber : styles.badgeGray;
            return (
              <FadeInViewDelayed key={item.uuid ?? item.id} delayMs={Math.min(index * 40, 200)}>
                <View style={[adminStyles.card, { flexDirection: rowDir }]}>
                  <Pressable style={{ flex: 1 }} onPress={() => openViewRoom(item)}>
                    <Text style={[adminStyles.filterChipText, { color: colors.gray900 }]}>{t("ui.room")} {item.room_number}</Text>
                    <Text style={adminStyles.statLabel}>
                      {typeof item.room_type === "object" ? item.room_type?.name : item.room_type} · {t("rooms.floor")} {item.floor_number ?? "—"}
                    </Text>
                    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8, gap: 8 }}>
                      <Text style={[adminStyles.filterChipText, { color: colors.primary }]}>{formatCurrency(item.price_per_night)}</Text>
                      <View style={[styles.badge, statusStyle]}>
                        <Text style={styles.badgeText}>{item.status}</Text>
                      </View>
                    </View>
                  </Pressable>
                  <View style={[styles.iconRow, { flexDirection: rowDir }]}>
                    <Pressable onPress={() => openViewRoom(item)} style={styles.iconBtn} accessibilityLabel={t("common.view")}>
                      <MaterialCommunityIcons name="eye-outline" size={22} color={colors.primary} />
                    </Pressable>
                    <Pressable onPress={() => openEditRoom(item)} style={styles.iconBtn} accessibilityLabel={t("common.edit")}>
                      <MaterialCommunityIcons name="pencil-outline" size={22} color={colors.primary} />
                    </Pressable>
                    <Pressable onPress={() => setDeleteRoomId(item.uuid ?? item.id)} style={styles.iconBtn} accessibilityLabel={t("common.delete")}>
                      <MaterialCommunityIcons name="delete-outline" size={22} color={colors.error} />
                    </Pressable>
                  </View>
                </View>
              </FadeInViewDelayed>
            );
          }}
          />
          {data && (data.next || data.previous) && (
            <View style={[styles.paginationRow, { flexDirection: rowDir }]}>
              <Button title={t("common.previous", { defaultValue: "Previous" })} variant="outline" size="sm" onPress={() => setRoomsPage((p) => Math.max(1, p - 1))} disabled={!data.previous} />
              <Text style={adminStyles.statLabel}>{roomsPage} / {Math.max(1, Math.ceil((data.count ?? 0) / pageSize))}</Text>
              <Button title={t("common.next", { defaultValue: "Next" })} variant="outline" size="sm" onPress={() => setRoomsPage((p) => p + 1)} disabled={!data.next} />
            </View>
          )}
        </>
      )}

      <ConfirmDialog
        visible={!!deleteRoomId}
        title={t("common.delete")}
        message="Delete this room? This cannot be undone."
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => deleteRoomId && deleteRoomMutation.mutate(deleteRoomId)}
        onCancel={() => setDeleteRoomId(null)}
        variant="danger"
      />

      <Modal visible={roomModal !== null} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalContent}>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={adminStyles.sectionTitle}>
                {roomModal === "add" ? (t("admin.add_room") ?? "Add Room") : roomModal === "view" ? (t("common.view") ?? "View") : (t("common.edit") ?? "Edit")}
              </Text>
              <View style={styles.formRow}>
                <FieldLabelWithInfo label={t("rooms.room_number") ?? "Room number"} tip="Unique identifier for this room, e.g. 101, 202 or A1. Must be unique across the property." />
                <Input
                  label=""
                  value={roomForm.room_number}
                  onChangeText={(v) => setRoomForm((f) => ({ ...f, room_number: v }))}
                  editable={roomModal !== "view"}
                  placeholder="e.g. 101"
                />
              </View>
              <View style={styles.formRow}>
                <FieldLabelWithInfo label="Room type" tip="Select the category of the room (e.g. Standard, Deluxe). If the list is empty, add room types in Django admin first or save without a type." />
                {roomTypesLoading ? (
                  <Text style={styles.helperText}>Loading room types…</Text>
                ) : roomTypes.length === 0 ? (
                  <Text style={styles.helperText}>No room types. Add types in Django admin (Rooms → Room types) or save without a type.</Text>
                ) : (
                  <View style={[styles.chipRow, { flexDirection: rowDir }]}>
                    {roomTypes.map((rt: any) => (
                      <Pressable
                        key={rt.id}
                        onPress={() => roomModal !== "view" && setRoomTypeId(String(rt.id))}
                        style={[styles.typeChip, roomTypeId === String(rt.id) && styles.statusChipActive]}
                      >
                        <Text style={[styles.statusChipText, roomTypeId === String(rt.id) && styles.statusChipTextActive]}>{rt.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
              <View style={styles.formRow}>
                <FieldLabelWithInfo label={t("rooms.floor") ?? "Floor"} tip="Floor number where the room is located, e.g. 1, 2. Numeric only." />
                <Input label="" value={roomForm.floor_number} onChangeText={(v) => setRoomForm((f) => ({ ...f, floor_number: v }))} editable={roomModal !== "view"} keyboardType="numeric" placeholder="e.g. 1" />
              </View>
              <View style={styles.formRow}>
                <FieldLabelWithInfo label={t("rooms.price_per_night") ?? "Price per night"} tip="Price per night in your currency. Enter a number, e.g. 99 or 149.99." />
                <Input label="" value={roomForm.price_per_night} onChangeText={(v) => setRoomForm((f) => ({ ...f, price_per_night: v }))} editable={roomModal !== "view"} keyboardType="decimal-pad" placeholder="e.g. 199" />
              </View>
              <View style={styles.formRow}>
                <FieldLabelWithInfo label="Room size (sq ft)" tip="Room area in square feet. Enter a number, e.g. 250 or 400." />
                <Input label="" value={roomForm.room_size_sqft} onChangeText={(v) => setRoomForm((f) => ({ ...f, room_size_sqft: v }))} editable={roomModal !== "view"} keyboardType="numeric" placeholder="e.g. 300" />
              </View>
              <View style={styles.formRow}>
                <FieldLabelWithInfo label="Bed type" tip="Select the kind of bed(s), e.g. King, Queen, Twin. Choose Other for custom types." />
                <View style={[styles.chipRow, { flexDirection: rowDir }]}>
                  {BED_TYPES.map((bt) => (
                    <Pressable
                      key={bt}
                      onPress={() => roomModal !== "view" && setRoomForm((f) => ({ ...f, bed_type: bt }))}
                      style={[styles.typeChip, roomForm.bed_type === bt && styles.statusChipActive]}
                    >
                      <Text style={[styles.statusChipText, roomForm.bed_type === bt && styles.statusChipTextActive]}>{bt}</Text>
                    </Pressable>
                  ))}
                </View>
                {roomModal !== "view" && (roomForm.bed_type === "Other" || !BED_TYPES.includes(roomForm.bed_type)) && (
                  <View style={styles.customInput}>
                    <Input
                      label="Custom bed type"
                      value={roomForm.bed_type === "Other" ? "" : roomForm.bed_type}
                      onChangeText={(v) => setRoomForm((f) => ({ ...f, bed_type: v }))}
                      placeholder="e.g. King, Queen"
                    />
                  </View>
                )}
              </View>
              <View style={styles.formRow}>
                <FieldLabelWithInfo label="Bed size" tip="Physical size of the bed, e.g. 3 ft (Single), 6 ft (King). Use Custom for non-standard sizes." />
                <View style={[styles.chipRow, { flexDirection: rowDir }]}>
                  {BED_SIZES.filter((bs) => bs !== "Custom").map((bs) => (
                    <Pressable
                      key={bs}
                      onPress={() => roomModal !== "view" && setRoomForm((f) => ({ ...f, bed_size: bs }))}
                      style={[styles.typeChip, roomForm.bed_size === bs && styles.statusChipActive]}
                    >
                      <Text style={[styles.statusChipText, roomForm.bed_size === bs && styles.statusChipTextActive]}>{bs}</Text>
                    </Pressable>
                  ))}
                  <Pressable
                    onPress={() => roomModal !== "view" && setRoomForm((f) => ({ ...f, bed_size: "" }))}
                    style={[styles.typeChip, (roomForm.bed_size === "" || !BED_SIZES.filter((b) => b !== "Custom").includes(roomForm.bed_size)) && styles.statusChipActive]}
                  >
                    <Text style={[styles.statusChipText, (roomForm.bed_size === "" || !BED_SIZES.filter((b) => b !== "Custom").includes(roomForm.bed_size)) && styles.statusChipTextActive]}>Custom</Text>
                  </Pressable>
                </View>
                {roomModal !== "view" && (roomForm.bed_size === "" || !BED_SIZES.filter((b) => b !== "Custom").includes(roomForm.bed_size)) && (
                  <View style={styles.customInput}>
                    <Input
                      label="Custom bed size"
                      value={roomForm.bed_size}
                      onChangeText={(v) => setRoomForm((f) => ({ ...f, bed_size: v }))}
                      placeholder="e.g. 6 ft"
                    />
                  </View>
                )}
              </View>
              <View style={styles.formRow}>
                <FieldLabelWithInfo label="Number of beds" tip="How many beds are in the room. Enter a number, e.g. 1 or 2." />
                <Input label="" value={roomForm.number_of_beds} onChangeText={(v) => setRoomForm((f) => ({ ...f, number_of_beds: v }))} editable={roomModal !== "view"} keyboardType="numeric" placeholder="e.g. 1" />
              </View>
              <View style={styles.formRow}>
                <FieldLabelWithInfo label="Number of washrooms" tip="How many washrooms/bathrooms in the room. Enter a number, e.g. 1 or 2." />
                <Input label="" value={roomForm.number_of_washrooms} onChangeText={(v) => setRoomForm((f) => ({ ...f, number_of_washrooms: v }))} editable={roomModal !== "view"} keyboardType="numeric" placeholder="e.g. 1" />
              </View>
              <View style={styles.formRow}>
                <FieldLabelWithInfo label="Max occupancy (guests)" tip="Maximum number of guests allowed in the room. Enter a number, e.g. 2 or 4." />
                <Input label="" value={roomForm.max_occupancy} onChangeText={(v) => setRoomForm((f) => ({ ...f, max_occupancy: v }))} editable={roomModal !== "view"} keyboardType="numeric" placeholder="e.g. 2" />
              </View>
              <View style={styles.formRow}>
                <FieldLabelWithInfo label={t("common.description") ?? "Description"} tip="Short description of the room, amenities, and view. Shown to guests when browsing." />
                <Input label="" value={roomForm.description} onChangeText={(v) => setRoomForm((f) => ({ ...f, description: v }))} editable={roomModal !== "view"} placeholder="Optional" />
              </View>
              <RoomImageUpload
                value={roomForm.imageUrls}
                onChange={(urls) => setRoomForm((f) => ({ ...f, imageUrls: urls }))}
                disabled={roomModal === "view"}
                showUrlFallback
              />
              <View style={styles.formRow}>
                <FieldLabelWithInfo label="Amenities" tip="Select amenities available in this room (e.g. WiFi, TV, AC). Multiple selection allowed." />
                <View style={[styles.chipRow, { flexDirection: rowDir }]}>
                  {amenitiesList.map((a: any) => (
                    <Pressable
                      key={a.id}
                      onPress={() => roomModal !== "view" && toggleAmenity(a.id)}
                      style={[styles.typeChip, roomForm.amenity_ids.includes(a.id) && styles.statusChipActive]}
                    >
                      <Text style={[styles.statusChipText, roomForm.amenity_ids.includes(a.id) && styles.statusChipTextActive]}>{a.name}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              {roomModal !== "view" && (
                <View style={styles.formRow}>
                  <FieldLabelWithInfo label="Status" tip="Available: bookable. Booked: currently reserved. Maintenance: not available for reservation." />
                  <View style={[styles.statusChips, { flexDirection: rowDir }]}>
                    {STATUS_OPTIONS.map((st) => (
                      <Pressable
                        key={st}
                        onPress={() => setRoomForm((f) => ({ ...f, status: st }))}
                        style={[styles.statusChip, roomForm.status === st && styles.statusChipActive]}
                      >
                        <Text style={[styles.statusChipText, roomForm.status === st && styles.statusChipTextActive]}>{st}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
              {saveError && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorTitle}>Validation error</Text>
                  {typeof saveError === "string" ? (
                    <Text style={styles.errorText}>{saveError}</Text>
                  ) : typeof saveError === "object" && saveError !== null ? (
                    <View>
                      {Object.entries(saveError).map(([field, messages]) => (
                        <Text key={field} style={styles.errorText}>
                          {field}: {Array.isArray(messages) ? messages.join(", ") : String(messages)}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
              )}
              <View style={[styles.modalActions, { flexDirection: rowDir }]}>
                <Button title={t("common.cancel")} variant="outline" onPress={() => { setRoomModal(null); setViewingRoomId(null); setSaveError(null); }} />
                {roomModal !== "view" && <Button title={t("common.save")} onPress={saveRoom} isLoading={createRoomMutation.isPending || updateRoomMutation.isPending} />}
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  addBtn: { minWidth: 110 },
  paginationRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 12 },
  iconRow: { alignItems: "center", gap: 8, flexWrap: "wrap" },
  iconBtn: { padding: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  badgeGreen: { backgroundColor: "#dcfce7" },
  badgeAmber: { backgroundColor: "#fef3c7" },
  badgeGray: { backgroundColor: colors.gray200 },
  badgeText: { fontSize: 12, fontWeight: "600", color: colors.gray800 },
  statusChips: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  statusChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: colors.gray200 },
  statusChipActive: { backgroundColor: colors.primary },
  statusChipText: { fontSize: 12, fontWeight: "600", color: colors.gray700 },
  statusChipTextActive: { color: colors.white },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 24 },
  modalContent: { backgroundColor: "#fff", borderRadius: 16, padding: 24, maxHeight: "90%" },
  modalActions: { marginTop: 16, gap: 12 },
  formRow: { marginBottom: 16 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  helperText: { fontSize: 12, color: colors.gray600, marginTop: 4 },
  labelWithInfoRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  infoIconBtn: { padding: 4 },
  errorBox: { backgroundColor: "#fef2f2", padding: 12, borderRadius: 8, marginBottom: 12 },
  errorTitle: { fontSize: 14, fontWeight: "600", color: "#b91c1c", marginBottom: 4 },
  errorText: { fontSize: 12, color: "#b91c1c", marginTop: 2 },
  typeChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: colors.gray200 },
  customInput: { marginTop: 8 },
});
