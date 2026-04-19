/**
 * Admin Rooms Management — grid cards, debounced search, checkbox filters, premium modals.
 */
import React, { useState, useEffect, useMemo, useCallback } from "react";

import {
  View,
  Text,
  FlatList,
  Pressable,
  RefreshControl,
  I18nManager,
  ActivityIndicator,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  useWindowDimensions,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { SearchBar, Button, ConfirmDialog, Input, RoomImageUpload, MessageDialog } from "@/components/ui";
import { FadeInViewDelayed } from "@/components/ui/Animated";
import { colors, spacing, radius, typography, shadows } from "@/components/ui/theme";
import {
  AdminPremiumFormModal,
  PremiumModalFieldShell,
  PremiumModalActions,
} from "@/components/admin/AdminPremiumFormModal";
import {
  getAdminRooms,
  getAdminRoomById,
  createAdminRoom,
  updateAdminRoom,
  deleteAdminRoom,
  getAdminRoomTypes,
  getAmenities,
  type CreateRoomPayload,
} from "@/services/admin.service";
import { adminStyles } from "@/styles/adminStyles";
import { formatCurrency } from "@/utils/currency";

const STATUS_OPTIONS = ["available", "booked", "maintenance"] as const;
type StatusSlug = (typeof STATUS_OPTIONS)[number];

const BED_TYPES = ["King", "Queen", "Twin", "Single", "Double", "Sofa bed", "Bunk", "Other"];
const BED_SIZES = ["3 ft (Single)", "4.5 ft (Double)", "5 ft (Queen)", "6 ft (King)", "Custom"];

const SEARCH_DEBOUNCE_MS = 180;
const PAGE_SIZE = 24;

/** Stable empty refs — avoid `?? []` / default `= []` in hooks which creates a new array every render and breaks useEffect deps. */
const EMPTY_ROOMS: never[] = [];
const EMPTY_ROOM_TYPES: never[] = [];
const EMPTY_AMENITIES: never[] = [];

/** Avoid dumping Django HTML trace pages into the modal; surface JSON or short messages. */
function formatRoomSaveError(err: unknown): Record<string, string[]> | string {
  const ax = err as {
    response?: { data?: { message?: string; data?: unknown }; status?: number; statusText?: string };
  };
  const d = ax?.response?.data as { message?: string; data?: unknown } | string | undefined;
  const raw =
    (typeof d === "object" && d !== null && typeof d.message === "string" ? d.message : "") ||
    (typeof d === "string" ? d : "") ||
    ax?.response?.statusText ||
    "";
  const s = raw.trim();
  if (s.startsWith("<!") || s.includes("<!DOCTYPE")) {
    return "Server error while saving the room. Check that the API is running and try again.";
  }
  if (s.length > 1200) {
    if (/duplicate key|rooms_pkey|IntegrityError/i.test(s)) {
      return "Database id sequence is out of sync. Run backend migrations (rooms 0004) or contact support.";
    }
    return `${s.slice(0, 280)}…`;
  }
  if (d && typeof d === "object" && d !== null && "data" in d && d.data != null) {
    const inner = (d as { data: unknown }).data;
    if (typeof inner === "object" && inner !== null && !Array.isArray(inner)) {
      return inner as Record<string, string[]>;
    }
  }
  if (s) return s;
  return "Request failed. Check the server response or try again.";
}

function firstQueryParam(p: string | string[] | undefined): string | undefined {
  if (p == null) return undefined;
  return Array.isArray(p) ? p[0] : p;
}

function roomTypeLabel(rt: { type?: string; name?: string }): string {
  return rt.type ?? rt.name ?? "";
}

function sqftToM2(sqft: string): number {
  const n = parseFloat(sqft);
  if (!Number.isFinite(n) || n <= 0) return 25;
  return Math.round(n * 0.09290304 * 10) / 10;
}

function m2ToSqft(m2: number | string | null | undefined): string {
  if (m2 == null || m2 === "") return "";
  const n = typeof m2 === "string" ? parseFloat(m2) : Number(m2);
  if (!Number.isFinite(n)) return "";
  return String(Math.round(n / 0.09290304));
}

function statusSlugLabel(t: (k: string, o?: Record<string, unknown>) => string, slug: StatusSlug): string {
  if (slug === "maintenance") return t("admin.status_maintenance");
  return t(`rooms.${slug}`, { defaultValue: slug });
}

function FieldLabelWithInfo({ label, tip }: { label: string; tip: string }) {
  const [tipOpen, setTipOpen] = useState(false);
  return (
    <View style={styles.labelWithInfoRow}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Pressable onPress={() => setTipOpen(true)} hitSlop={8} style={styles.infoIconBtn}>
        <MaterialCommunityIcons name="information-outline" size={18} color={colors.gray500} />
      </Pressable>
      <MessageDialog visible={tipOpen} title={label} message={tip} variant="info" onDismiss={() => setTipOpen(false)} />
    </View>
  );
}

function FilterCheckbox({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      onPress={onToggle}
      style={({ pressed }) => [
        styles.filterCheck,
        checked && styles.filterCheckOn,
        pressed && styles.filterCheckPressed,
      ]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
    >
      <MaterialCommunityIcons
        name={checked ? "checkbox-marked" : "checkbox-blank-outline"}
        size={20}
        color={checked ? colors.primary : colors.gray500}
      />
      <Text style={[styles.filterCheckLabel, checked && styles.filterCheckLabelOn]}>{label}</Text>
    </Pressable>
  );
}

export default function AdminRoomsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ prefill_room?: string; open_add?: string }>();
  const queryClient = useQueryClient();
  const { width: windowWidth } = useWindowDimensions();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const h = setTimeout(() => setDebouncedSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(h);
  }, [searchInput]);

  const [statusToggles, setStatusToggles] = useState<Record<StatusSlug, boolean>>({
    available: true,
    booked: true,
    maintenance: true,
  });

  const [roomTypeChecks, setRoomTypeChecks] = useState<Record<number, boolean>>({});
  const [floorChecks, setFloorChecks] = useState<Record<number, boolean>>({});

  const [roomModal, setRoomModal] = useState<"add" | "view" | "edit" | null>(null);
  const [viewingRoomId, setViewingRoomId] = useState<string | null>(null);
  const [deleteRoomId, setDeleteRoomId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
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
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);

  const { data: roomTypesRaw, isLoading: roomTypesLoading } = useQuery({
    queryKey: ["admin-room-types"],
    queryFn: getAdminRoomTypes,
  });

  const { data: amenitiesRaw, isLoading: amenitiesLoading } = useQuery({
    queryKey: ["admin-amenities-catalog"],
    queryFn: getAmenities,
  });

  const roomTypes = useMemo(
    () => (Array.isArray(roomTypesRaw) ? roomTypesRaw : EMPTY_ROOM_TYPES),
    [roomTypesRaw]
  );
  const amenitiesCatalog = useMemo(
    () => (Array.isArray(amenitiesRaw) ? amenitiesRaw : EMPTY_AMENITIES),
    [amenitiesRaw]
  );

  const scrollPad = spacing[4];
  const layoutWidth = Platform.OS === "web" ? Math.min(windowWidth, 1680) : windowWidth;
  const numColumns =
    layoutWidth >= 1400 ? 4 : layoutWidth >= 1000 ? 3 : layoutWidth >= 560 ? 2 : 1;
  const gridGap = 12;
  const cardWidth = Math.max(
    136,
    Math.floor(
      (layoutWidth - scrollPad * 2 - gridGap * Math.max(0, numColumns - 1)) / numColumns
    )
  );

  const apiStatusParam = useMemo(() => {
    const on = STATUS_OPTIONS.filter((s) => statusToggles[s]);
    return on.length === 1 ? on[0] : undefined;
  }, [statusToggles]);

  const apiRoomTypeParam = useMemo(() => {
    if (!roomTypes.length) return undefined;
    const selected = roomTypes.filter((rt) => roomTypeChecks[rt.id] !== false).map((rt) => rt.id);
    const allOn = roomTypes.every((rt) => roomTypeChecks[rt.id] !== false);
    if (allOn || selected.length === 0) return undefined;
    return selected.length === 1 ? selected[0] : undefined;
  }, [roomTypes, roomTypeChecks]);

  useEffect(() => {
    if (!roomTypes.length) return;
    setRoomTypeChecks((prev) => {
      let changed = false;
      const n = { ...prev };
      for (const rt of roomTypes) {
        if (n[rt.id] === undefined) {
          n[rt.id] = true;
          changed = true;
        }
      }
      return changed ? n : prev;
    });
  }, [roomTypes]);

  useEffect(() => {
    if (roomTypes.length > 0 && !roomTypes.some((rt: { id: number }) => String(rt.id) === roomTypeId)) {
      setRoomTypeId(String(roomTypes[0].id));
    }
  }, [roomTypes, roomTypeId]);

  const [roomsPage, setRoomsPage] = useState(1);
  useEffect(() => {
    setRoomsPage(1);
  }, [debouncedSearch, apiStatusParam, apiRoomTypeParam]);

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["admin", "rooms", debouncedSearch, apiStatusParam, apiRoomTypeParam, roomsPage],
    queryFn: () =>
      getAdminRooms({
        page: roomsPage,
        page_size: PAGE_SIZE,
        search: debouncedSearch || undefined,
        status: apiStatusParam,
        room_type: apiRoomTypeParam != null ? String(apiRoomTypeParam) : undefined,
      }),
  });

  const rooms = useMemo(() => {
    const r = data?.results;
    return Array.isArray(r) ? r : EMPTY_ROOMS;
  }, [data?.results]);

  const uniqueFloors = useMemo(() => {
    const s = new Set<number>();
    rooms.forEach((r: { floor_number?: number }) => {
      if (r.floor_number != null) s.add(Number(r.floor_number));
    });
    return Array.from(s).sort((a, b) => a - b);
  }, [rooms]);

  useEffect(() => {
    setFloorChecks((prev) => {
      let changed = false;
      const n = { ...prev };
      uniqueFloors.forEach((f) => {
        if (n[f] === undefined) {
          n[f] = true;
          changed = true;
        }
      });
      return changed ? n : prev;
    });
  }, [uniqueFloors]);

  const { data: roomDetail } = useQuery({
    queryKey: ["admin", "room", viewingRoomId],
    queryFn: () => getAdminRoomById(viewingRoomId!),
    enabled: !!viewingRoomId && roomModal !== null,
  });

  const fillFormFromItem = useCallback(
    (item: any) => {
      const imgArr = Array.isArray(item.images)
        ? item.images.map((im: any) => (typeof im === "string" ? im : im?.image_url)).filter(Boolean)
        : [];
      const amenFromApi = Array.isArray(item.amenities) ? item.amenities.map((a: any) => a.id ?? a).filter(Boolean) : [];
      const staffTitle =
        typeof item.room_name === "string" && item.room_name.trim() ? item.room_name.trim() : "";
      return {
        room_number: item.room_number ?? "",
        floor_number: String(item.floor_number ?? ""),
        price_per_night: String(item.price_per_night ?? ""),
        description: staffTitle || (item.description ?? ""),
        status: item.status ?? "available",
        bed_type: item.bed_type ?? "",
        room_size_sqft: m2ToSqft(item.area_m2) || (item.room_size_sqft != null ? String(item.room_size_sqft) : ""),
        bed_size: item.bed_size ?? "",
        max_occupancy:
          item.capacity != null
            ? String(item.capacity)
            : item.max_occupancy != null
              ? String(item.max_occupancy)
              : "",
        number_of_beds: item.max_beds != null ? String(item.max_beds) : item.number_of_beds != null ? String(item.number_of_beds) : "1",
        number_of_washrooms:
          item.bathrooms != null ? String(item.bathrooms) : item.number_of_washrooms != null ? String(item.number_of_washrooms) : "1",
        imageUrls: imgArr,
        amenity_ids: amenFromApi,
      };
    },
    []
  );

  useEffect(() => {
    if (roomDetail && (roomModal === "view" || roomModal === "edit") && viewingRoomId) {
      setRoomForm(fillFormFromItem(roomDetail));
      const rtId =
        typeof roomDetail.room_type === "object" ? roomDetail.room_type?.id ?? roomDetail.room_type?.uuid : roomDetail.room_type;
      setRoomTypeId(rtId != null ? String(rtId) : roomTypes[0] != null ? String(roomTypes[0].id) : "");
    }
  }, [roomDetail, roomModal, viewingRoomId, roomTypes, fillFormFromItem]);

  const emptyForm = useCallback(
    () => ({
      room_number: "",
      floor_number: "",
      price_per_night: "",
      description: "",
      status: "available" as string,
      bed_type: "",
      room_size_sqft: "",
      bed_size: "",
      max_occupancy: "2",
      number_of_beds: "1",
      number_of_washrooms: "1",
      imageUrls: [] as string[],
      amenity_ids: [] as number[],
    }),
    []
  );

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
        ...emptyForm(),
        room_number: pr,
      });
      if (roomTypes[0]) setRoomTypeId(String(roomTypes[0].id));
      setRoomModal("add");
      setSearchInput(pr);
      router.setParams({ prefill_room: "", open_add: "" });
      return;
    }
    setSearchInput(pr);
    router.setParams({ prefill_room: "" });
  }, [params.prefill_room, params.open_add, roomTypesLoading, roomTypes, router, emptyForm]);

  const createRoomMutation = useMutation({
    mutationFn: createAdminRoom,
    onSuccess: () => {
      setSaveError(null);
      setRoomModal(null);
      setRoomForm(emptyForm());
      queryClient.invalidateQueries({ queryKey: ["admin", "rooms"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "room"] });
      queryClient.invalidateQueries({ queryKey: ["admin-door-locks"] });
      queryClient.invalidateQueries({ queryKey: ["admin-door-locks-stats"] });
      queryClient.invalidateQueries({ queryKey: ["admin-cardlock-sync-events"] });
    },
    onError: (err: unknown) => {
      setSaveError(formatRoomSaveError(err));
    },
  });
  const updateRoomMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CreateRoomPayload | Partial<CreateRoomPayload> }) =>
      updateAdminRoom(id, payload),
    onSuccess: () => {
      setSaveError(null);
      setRoomModal(null);
      setViewingRoomId(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "rooms"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "room"] });
      queryClient.invalidateQueries({ queryKey: ["admin-door-locks"] });
      queryClient.invalidateQueries({ queryKey: ["admin-door-locks-stats"] });
    },
    onError: (err: unknown) => {
      setSaveError(formatRoomSaveError(err));
    },
  });
  const deleteRoomMutation = useMutation({
    mutationFn: deleteAdminRoom,
    onSuccess: () => {
      setDeleteError(null);
      setDeleteRoomId(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "rooms"] });
    },
    onError: (err: unknown) => {
      const fe = formatRoomSaveError(err);
      setDeleteError(typeof fe === "string" ? fe : "Could not delete this room.");
    },
  });

  const buildRoomPayload = useCallback((): CreateRoomPayload => {
    const floor = parseInt(roomForm.floor_number, 10);
    const cap = parseInt(roomForm.max_occupancy, 10);
    const maxBeds = parseInt(roomForm.number_of_beds, 10);
    const baths = parseInt(roomForm.number_of_washrooms, 10);
    const validRoomTypeId = roomTypes.some((rt: { id: number }) => String(rt.id) === roomTypeId)
      ? parseInt(roomTypeId, 10)
      : undefined;

    return {
      room_number: roomForm.room_number.trim(),
      room_name: roomForm.description.trim() || undefined,
      floor_number: Number.isFinite(floor) ? floor : 1,
      capacity: Number.isFinite(cap) && cap > 0 ? cap : 2,
      max_beds: Number.isFinite(maxBeds) && maxBeds > 0 ? maxBeds : 1,
      bathrooms: Number.isFinite(baths) && baths > 0 ? baths : 1,
      area_m2: sqftToM2(roomForm.room_size_sqft || "300"),
      price_per_night: roomForm.price_per_night || "0",
      room_type_id: validRoomTypeId,
      status: roomForm.status,
      is_available: roomForm.status === "available",
      images: roomForm.imageUrls.length ? roomForm.imageUrls : [],
      amenity_ids: roomForm.amenity_ids,
    };
  }, [roomForm, roomTypeId, roomTypes]);

  const saveRoom = useCallback(() => {
    if (roomModal === "add") {
      createRoomMutation.mutate(buildRoomPayload());
    } else if (roomModal === "edit" && viewingRoomId) {
      updateRoomMutation.mutate({ id: viewingRoomId, payload: buildRoomPayload() });
    }
  }, [roomModal, viewingRoomId, buildRoomPayload, createRoomMutation, updateRoomMutation]);

  const openViewRoom = (item: any) => {
    setViewingRoomId(String(item.id));
    setRoomForm(fillFormFromItem(item));
    const rtId = typeof item.room_type === "object" ? item.room_type?.id ?? item.room_type?.uuid : item.room_type;
    setRoomTypeId(rtId != null ? String(rtId) : "");
    setSaveError(null);
    setRoomModal("view");
  };
  const openEditRoom = (item: any) => {
    setViewingRoomId(String(item.id));
    setRoomForm(fillFormFromItem(item));
    const rtId = typeof item.room_type === "object" ? item.room_type?.id ?? item.room_type?.uuid : item.room_type;
    setRoomTypeId(rtId != null ? String(rtId) : "");
    setSaveError(null);
    setRoomModal("edit");
  };
  const openAddRoom = () => {
    setSaveError(null);
    setViewingRoomId(null);
    setRoomForm(emptyForm());
    setRoomTypeId(roomTypes[0] ? String(roomTypes[0].id) : "");
    setRoomModal("add");
  };

  const closeModal = () => {
    setRoomModal(null);
    setViewingRoomId(null);
    setSaveError(null);
  };

  const displayRooms = useMemo(() => {
    let list = rooms as any[];

    const stOn = STATUS_OPTIONS.filter((s) => statusToggles[s]);
    if (stOn.length > 0 && stOn.length < STATUS_OPTIONS.length && !apiStatusParam) {
      list = list.filter((r) => stOn.includes(r.status));
    }
    if (stOn.length === 0) list = [];

    if (roomTypes.length) {
      const typesOn = roomTypes.filter((rt) => roomTypeChecks[rt.id] !== false).map((rt) => rt.id);
      if (typesOn.length > 0 && typesOn.length < roomTypes.length && apiRoomTypeParam == null) {
        list = list.filter((r) => {
          const id = typeof r.room_type === "object" ? r.room_type?.id : r.room_type;
          return id != null && typesOn.includes(Number(id));
        });
      }
      if (typesOn.length === 0) list = [];
    }

    if (uniqueFloors.length) {
      const flOn = uniqueFloors.filter((f) => floorChecks[f] !== false);
      if (flOn.length > 0 && flOn.length < uniqueFloors.length) {
        list = list.filter((r) => r.floor_number != null && flOn.includes(Number(r.floor_number)));
      }
      if (flOn.length === 0) list = [];
    }

    return list;
  }, [rooms, statusToggles, apiStatusParam, roomTypes, roomTypeChecks, apiRoomTypeParam, uniqueFloors, floorChecks]);

  const toggleStatus = (s: StatusSlug) =>
    setStatusToggles((prev) => ({ ...prev, [s]: !prev[s] }));
  const toggleRoomType = (id: number) =>
    setRoomTypeChecks((prev) => {
      const on = prev[id] !== false;
      return { ...prev, [id]: !on };
    });
  const toggleFloor = (f: number) =>
    setFloorChecks((prev) => {
      const on = prev[f] !== false;
      return { ...prev, [f]: !on };
    });

  const toggleAmenityId = useCallback((id: number) => {
    setRoomForm((f) => {
      const next = new Set(f.amenity_ids);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...f, amenity_ids: Array.from(next).sort((a, b) => a - b) };
    });
  }, []);

  const resetFilters = () => {
    setStatusToggles({ available: true, booked: true, maintenance: true });
    setRoomTypeChecks((prev) => {
      const n: Record<number, boolean> = {};
      Object.keys(prev).forEach((k) => {
        n[Number(k)] = true;
      });
      roomTypes.forEach((rt) => {
        n[rt.id] = true;
      });
      return n;
    });
    setFloorChecks((prev) => {
      const n: Record<number, boolean> = {};
      Object.keys(prev).forEach((k) => {
        n[Number(k)] = true;
      });
      return n;
    });
  };

  const modalTitle =
    roomModal === "add"
      ? t("admin.add_room")
      : roomModal === "view"
        ? t("common.view")
        : t("common.edit");

  const modalSubtitle =
    roomModal === "add"
      ? t("admin.rooms_modal_subtitle_add")
      : roomModal === "view"
        ? t("admin.rooms_modal_subtitle_view")
        : t("admin.rooms_modal_subtitle_edit");

  const formReadOnly = roomModal === "view";

  const renderFormFields = () => (
    <>
      <View style={styles.formGrid}>
        <View style={styles.formGridItem}>
          <PremiumModalFieldShell>
            <FieldLabelWithInfo label={t("rooms.room_number")} tip={t("admin.rooms_tip_number")} />
            <Input
              label=""
              value={roomForm.room_number}
              onChangeText={(v) => setRoomForm((f) => ({ ...f, room_number: v }))}
              editable={!formReadOnly}
              placeholder="e.g. 101"
            />
          </PremiumModalFieldShell>
        </View>
        <View style={styles.formGridItem}>
          <PremiumModalFieldShell>
            <FieldLabelWithInfo label={t("rooms.floor")} tip={t("admin.rooms_tip_floor")} />
            <Input
              label=""
              value={roomForm.floor_number}
              onChangeText={(v) => setRoomForm((f) => ({ ...f, floor_number: v }))}
              editable={!formReadOnly}
              keyboardType="numeric"
              placeholder="e.g. 1"
            />
          </PremiumModalFieldShell>
        </View>
      </View>

      <PremiumModalFieldShell>
        <FieldLabelWithInfo
          label={t("rooms.filters.room_type", { defaultValue: "Room type" })}
          tip={t("admin.rooms_tip_type", { defaultValue: "Used for pricing tiers and public browse categories." })}
        />
        {roomTypesLoading ? (
          <Text style={styles.helperText}>{t("common.loading")}</Text>
        ) : roomTypes.length === 0 ? (
          <Text style={styles.helperText}>
            {t("admin.rooms_no_types")}
          </Text>
        ) : (
          <View style={[styles.typeVisualRow, { flexDirection: rowDir }]}>
            {roomTypes.map((rt: any) => {
              const active = roomTypeId === String(rt.id);
              const label = roomTypeLabel(rt);
              return (
                <Pressable
                  key={rt.id}
                  onPress={() => !formReadOnly && setRoomTypeId(String(rt.id))}
                  style={({ pressed }) => [
                    styles.typeCard,
                    active && styles.typeCardActive,
                    pressed && !formReadOnly && styles.typeCardPressed,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="bed-king-outline"
                    size={22}
                    color={active ? colors.white : colors.primary}
                  />
                  <Text style={[styles.typeCardText, active && styles.typeCardTextActive]} numberOfLines={2}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </PremiumModalFieldShell>

      <View style={styles.formGrid}>
        <View style={styles.formGridItem}>
          <PremiumModalFieldShell>
            <FieldLabelWithInfo label={t("rooms.price_per_night")} tip={t("admin.rooms_tip_price")} />
            <Input
              label=""
              value={roomForm.price_per_night}
              onChangeText={(v) => setRoomForm((f) => ({ ...f, price_per_night: v }))}
              editable={!formReadOnly}
              keyboardType="decimal-pad"
              placeholder="e.g. 199"
            />
          </PremiumModalFieldShell>
        </View>
        <View style={styles.formGridItem}>
          <PremiumModalFieldShell>
            <FieldLabelWithInfo label={t("admin.room_size_sqft")} tip={t("admin.rooms_tip_size")} />
            <Input
              label=""
              value={roomForm.room_size_sqft}
              onChangeText={(v) => setRoomForm((f) => ({ ...f, room_size_sqft: v }))}
              editable={!formReadOnly}
              keyboardType="numeric"
              placeholder="e.g. 300"
            />
          </PremiumModalFieldShell>
        </View>
      </View>

      <PremiumModalFieldShell>
        <FieldLabelWithInfo label={t("admin.bed_type")} tip={t("admin.rooms_tip_bed_type")} />
        <View style={[styles.chipRow, { flexDirection: rowDir }]}>
          {BED_TYPES.map((bt) => (
            <Pressable
              key={bt}
              onPress={() => !formReadOnly && setRoomForm((f) => ({ ...f, bed_type: bt }))}
              style={[styles.modernChip, roomForm.bed_type === bt && styles.modernChipActive]}
            >
              <Text style={[styles.modernChipText, roomForm.bed_type === bt && styles.modernChipTextActive]}>{bt}</Text>
            </Pressable>
          ))}
        </View>
        {!formReadOnly && (roomForm.bed_type === "Other" || (roomForm.bed_type && !BED_TYPES.includes(roomForm.bed_type as any))) && (
          <View style={styles.customInput}>
            <Input
              label={t("admin.custom_bed_type")}
              value={roomForm.bed_type === "Other" ? "" : roomForm.bed_type}
              onChangeText={(v) => setRoomForm((f) => ({ ...f, bed_type: v }))}
              placeholder="e.g. Murphy"
            />
          </View>
        )}
      </PremiumModalFieldShell>

      <PremiumModalFieldShell>
        <FieldLabelWithInfo label={t("admin.bed_size")} tip={t("admin.rooms_tip_bed_size")} />
        <View style={[styles.chipRow, { flexDirection: rowDir }]}>
          {BED_SIZES.filter((bs) => bs !== "Custom").map((bs) => (
            <Pressable
              key={bs}
              onPress={() => !formReadOnly && setRoomForm((f) => ({ ...f, bed_size: bs }))}
              style={[styles.modernChip, roomForm.bed_size === bs && styles.modernChipActive]}
            >
              <Text style={[styles.modernChipText, roomForm.bed_size === bs && styles.modernChipTextActive]}>{bs}</Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => !formReadOnly && setRoomForm((f) => ({ ...f, bed_size: "" }))}
            style={[
              styles.modernChip,
              (roomForm.bed_size === "" || !BED_SIZES.filter((b) => b !== "Custom").includes(roomForm.bed_size)) && styles.modernChipActive,
            ]}
          >
            <Text
              style={[
                styles.modernChipText,
                (roomForm.bed_size === "" || !BED_SIZES.filter((b) => b !== "Custom").includes(roomForm.bed_size)) && styles.modernChipTextActive,
              ]}
            >
              {t("admin.bed_size_custom")}
            </Text>
          </Pressable>
        </View>
        {!formReadOnly &&
          (roomForm.bed_size === "" || !BED_SIZES.filter((b) => b !== "Custom").includes(roomForm.bed_size)) && (
            <View style={styles.customInput}>
              <Input
                label={t("admin.custom_bed_size")}
                value={roomForm.bed_size}
                onChangeText={(v) => setRoomForm((f) => ({ ...f, bed_size: v }))}
                placeholder="e.g. 6 ft"
              />
            </View>
          )}
      </PremiumModalFieldShell>

      <View style={styles.formGrid}>
        <View style={styles.formGridItem}>
          <PremiumModalFieldShell>
            <FieldLabelWithInfo
              label={t("admin.number_of_beds")}
              tip={t("admin.rooms_tip_beds")}
            />
            <Input
              label=""
              value={roomForm.number_of_beds}
              onChangeText={(v) => setRoomForm((f) => ({ ...f, number_of_beds: v }))}
              editable={!formReadOnly}
              keyboardType="numeric"
            />
          </PremiumModalFieldShell>
        </View>
        <View style={styles.formGridItem}>
          <PremiumModalFieldShell>
            <FieldLabelWithInfo
              label={t("admin.number_of_washrooms")}
              tip={t("admin.rooms_tip_bath")}
            />
            <Input
              label=""
              value={roomForm.number_of_washrooms}
              onChangeText={(v) => setRoomForm((f) => ({ ...f, number_of_washrooms: v }))}
              editable={!formReadOnly}
              keyboardType="numeric"
            />
          </PremiumModalFieldShell>
        </View>
      </View>

      <PremiumModalFieldShell>
        <FieldLabelWithInfo
          label={t("admin.max_occupancy")}
          tip={t("admin.rooms_tip_occ")}
        />
        <Input
          label=""
          value={roomForm.max_occupancy}
          onChangeText={(v) => setRoomForm((f) => ({ ...f, max_occupancy: v }))}
          editable={!formReadOnly}
          keyboardType="numeric"
          placeholder="e.g. 2"
        />
      </PremiumModalFieldShell>

      <PremiumModalFieldShell>
        <FieldLabelWithInfo
          label={t("common.description")}
          tip={t("admin.rooms_tip_desc")}
        />
        <Input
          label=""
          value={roomForm.description}
          onChangeText={(v) => setRoomForm((f) => ({ ...f, description: v }))}
          editable={!formReadOnly}
          placeholder={t("admin.rooms_desc_placeholder")}
        />
      </PremiumModalFieldShell>

      <RoomImageUpload
        value={roomForm.imageUrls}
        onChange={(urls) => setRoomForm((f) => ({ ...f, imageUrls: urls }))}
        disabled={formReadOnly}
        showUrlFallback
      />

      <PremiumModalFieldShell>
        <FieldLabelWithInfo
          label={t("rooms.amenities")}
          tip={t("admin.rooms_tip_amenities_db")}
        />
        {amenitiesLoading ? (
          <Text style={styles.helperText}>{t("common.loading")}</Text>
        ) : formReadOnly ? (
          roomDetail?.amenities?.length ? (
            <View style={[styles.chipRow, { flexDirection: rowDir }]}>
              {(roomDetail?.amenities as any[])?.map((a: any) => (
                <View key={a.id ?? a.name} style={styles.amenityPill}>
                  <MaterialCommunityIcons name="check-decagram" size={16} color={colors.primary} />
                  <Text style={styles.amenityPillText}>{a.name ?? a}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.helperText}>
              {t("admin.rooms_amenities_empty")}
            </Text>
          )
        ) : amenitiesCatalog.length === 0 ? (
          <Text style={styles.helperText}>
            {t("admin.rooms_amenities_no_catalog")}
          </Text>
        ) : (
          <ScrollView style={styles.amenityPickerScroll} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            <View style={[styles.chipRow, { flexDirection: rowDir }]}>
              {amenitiesCatalog.map((a) => {
                const on = roomForm.amenity_ids.includes(a.id);
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => toggleAmenityId(a.id)}
                    style={[styles.modernChip, on && styles.modernChipActive]}
                  >
                    <Text style={[styles.modernChipText, on && styles.modernChipTextActive]} numberOfLines={2}>
                      {a.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        )}
      </PremiumModalFieldShell>

      {!formReadOnly && (
        <PremiumModalFieldShell>
          <FieldLabelWithInfo
            label={t("admin.room_status")}
            tip={t("admin.rooms_tip_status")}
          />
          <View style={[styles.statusChips, { flexDirection: rowDir }]}>
            {STATUS_OPTIONS.map((st) => (
              <Pressable
                key={st}
                onPress={() => setRoomForm((f) => ({ ...f, status: st }))}
                style={[styles.statusChipLux, roomForm.status === st && styles.statusChipLuxActive]}
              >
                <Text style={[styles.statusChipLuxText, roomForm.status === st && styles.statusChipLuxTextActive]}>
                  {statusSlugLabel(t, st)}
                </Text>
              </Pressable>
            ))}
          </View>
        </PremiumModalFieldShell>
      )}

      {saveError && (
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>{t("common.error")}</Text>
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
    </>
  );

  const renderRoomCard = ({ item, index }: { item: any; index: number }) => {
    const statusStyle =
      item.status === "available" ? styles.badgeGreen : item.status === "maintenance" ? styles.badgeAmber : styles.badgeGray;
    const thumb = item.images?.[0];
    const imgUrl = typeof thumb === "string" ? thumb : thumb?.image_url;
    const badgeRight = isRTL ? { left: 10 } : { right: 10 };
    const rtLabel =
      typeof item.room_type === "object" && item.room_type
        ? roomTypeLabel(item.room_type as any)
        : item.room_type_name ?? "";
    const amenPreview = Array.isArray(item.amenities) ? item.amenities.slice(0, 4) : [];

    return (
      <FadeInViewDelayed delayMs={Math.min(index * 35, 180)} style={{ width: cardWidth }}>
        <View style={[styles.roomCard, { width: cardWidth }]}>
          <View style={styles.cardImageWrap}>
            {imgUrl ? (
              <Image source={{ uri: imgUrl }} style={styles.cardImage} resizeMode="cover" />
            ) : (
              <View style={styles.cardImagePlaceholder}>
                <MaterialCommunityIcons name="image-filter-hdr" size={40} color={colors.gray400} />
              </View>
            )}
            <View style={[styles.cardStatusBadge, statusStyle, badgeRight]}>
              <Text style={styles.cardStatusText}>
                {statusSlugLabel(t, item.status as StatusSlug)}
              </Text>
            </View>
          </View>
          <Pressable onPress={() => openViewRoom(item)} style={styles.cardBody}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {t("ui.room")} {item.room_number}
            </Text>
            {rtLabel ? (
              <Text style={styles.cardSubtitle} numberOfLines={1}>
                {rtLabel}
              </Text>
            ) : null}
            <View style={[styles.cardMetaRow, { flexDirection: rowDir }]}>
              <MaterialCommunityIcons name="stairs" size={16} color={colors.gray500} />
              <Text style={styles.cardMeta}>
                {t("rooms.floor")} {item.floor_number ?? "—"}
              </Text>
            </View>
            <Text style={styles.cardPrice}>{formatCurrency(item.price_per_night)}</Text>
            {amenPreview.length > 0 ? (
              <View style={[styles.amenityIcons, { flexDirection: rowDir }]}>
                {amenPreview.map((a: any) => (
                  <View key={a.id ?? a.name} style={styles.amenityDot}>
                    <Text style={styles.amenityDotText} numberOfLines={1}>
                      {a.name}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </Pressable>
          <View style={[styles.cardActions, { flexDirection: rowDir }]}>
            <Pressable onPress={() => openViewRoom(item)} style={styles.cardFab} accessibilityLabel={t("common.view")}>
              <MaterialCommunityIcons name="eye" size={20} color={colors.white} />
            </Pressable>
            <Pressable onPress={() => openEditRoom(item)} style={styles.cardFabSecondary} accessibilityLabel={t("common.edit")}>
              <MaterialCommunityIcons name="pencil" size={20} color={colors.primary} />
            </Pressable>
            <Pressable onPress={() => setDeleteRoomId(String(item.id))} style={styles.cardFabDanger} accessibilityLabel={t("common.delete")}>
              <MaterialCommunityIcons name="delete" size={20} color={colors.error} />
            </Pressable>
          </View>
        </View>
      </FadeInViewDelayed>
    );
  };

  return (
    <View style={adminStyles.screen}>
      <View style={styles.heroBand}>
        <View style={[styles.heroToolbar, { flexDirection: rowDir }]}>
        <View style={styles.heroTitleBlock}>
          <Text style={styles.heroEyebrow}>{t("admin.rooms")}</Text>
          <Text style={styles.heroTitle}>{t("admin.rooms_hero_title")}</Text>
        </View>
        <Pressable
          onPress={openAddRoom}
          style={({ pressed }) => [styles.addRoomCta, pressed && styles.addRoomCtaPressed]}
        >
          <MaterialCommunityIcons name="plus" size={20} color={colors.white} />
          <Text style={styles.addRoomCtaText}>{t("admin.add_room")}</Text>
        </Pressable>
        </View>
      </View>

      <View
        style={[
          styles.toolbarStrip,
          {
            flexDirection: windowWidth >= 768 ? rowDir : "column",
            alignItems: windowWidth >= 768 ? "stretch" : "stretch",
          },
        ]}
      >
        <View style={[styles.toolbarSearchSlot, windowWidth >= 768 && styles.toolbarSearchSlotWide]}>
          <SearchBar
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder={t("common.search")}
          />
        </View>

        <View style={[styles.toolbarFiltersWrap, windowWidth >= 768 && styles.toolbarFiltersWrapWide]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filtersScroll}
        style={styles.filtersScrollOuter}
      >
        <View style={styles.filterSection}>
          <Text style={styles.filterHeading}>{t("admin.room_status")}</Text>
          <View style={[styles.filterRow, { flexDirection: rowDir }]}>
            {STATUS_OPTIONS.map((s) => (
              <FilterCheckbox
                key={s}
                label={statusSlugLabel(t, s)}
                checked={statusToggles[s]}
                onToggle={() => toggleStatus(s)}
              />
            ))}
          </View>
        </View>
        {roomTypes.length > 0 ? (
          <View style={styles.filterSection}>
            <Text style={styles.filterHeading}>{t("rooms.filters.room_type")}</Text>
            <View style={[styles.filterRow, { flexDirection: rowDir }]}>
              {roomTypes.map((rt: any) => (
                <FilterCheckbox
                  key={rt.id}
                  label={roomTypeLabel(rt)}
                  checked={roomTypeChecks[rt.id] !== false}
                  onToggle={() => toggleRoomType(rt.id)}
                />
              ))}
            </View>
          </View>
        ) : null}
        {uniqueFloors.length > 0 ? (
          <View style={styles.filterSection}>
            <Text style={styles.filterHeading}>{t("admin.floor")}</Text>
            <View style={[styles.filterRow, { flexDirection: rowDir }]}>
              {uniqueFloors.map((f) => (
                <FilterCheckbox
                  key={f}
                  label={String(f)}
                  checked={floorChecks[f] !== false}
                  onToggle={() => toggleFloor(f)}
                />
              ))}
            </View>
          </View>
        ) : null}
        <Pressable onPress={resetFilters} style={styles.resetFiltersBtn}>
          <MaterialCommunityIcons name="backup-restore" size={18} color={colors.primary} />
          <Text style={styles.resetFiltersText}>{t("rooms.filters.clear_all")}</Text>
        </Pressable>
      </ScrollView>
        </View>
      </View>

      {data?.count != null && (
        <Text style={styles.totalLine}>
          {t("admin.total_count")}: {data.count}
          {displayRooms.length !== rooms.length ? (
            <Text style={styles.totalMuted}>
              {" "}
              ·{" "}
              {t("admin.rooms_showing_filtered", { count: displayRooms.length })}
            </Text>
          ) : null}
        </Text>
      )}

      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <>
          <FlatList
            key={`grid-${numColumns}`}
            data={displayRooms}
            numColumns={numColumns}
            keyExtractor={(item) => String(item.id)}
            columnWrapperStyle={numColumns > 1 ? { gap: gridGap, marginBottom: gridGap } : undefined}
            contentContainerStyle={[adminStyles.scrollContent, styles.gridContent]}
            refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} colors={[colors.primary]} />}
            ListEmptyComponent={
              <View style={adminStyles.emptyState}>
                <MaterialCommunityIcons name="bed-empty" size={48} color={colors.gray400} />
                <Text style={adminStyles.emptyStateText}>{t("rooms.no_rooms")}</Text>
              </View>
            }
            renderItem={renderRoomCard}
          />
          {data && (data.next || data.previous) && (
            <View style={[styles.paginationRow, { flexDirection: rowDir }]}>
              <Button
                title={t("common.previous")}
                variant="outline"
                size="sm"
                onPress={() => setRoomsPage((p) => Math.max(1, p - 1))}
                disabled={!data.previous}
              />
              <Text style={adminStyles.statLabel}>
                {roomsPage} / {Math.max(1, Math.ceil((data.count ?? 0) / PAGE_SIZE))}
              </Text>
              <Button
                title={t("common.next")}
                variant="outline"
                size="sm"
                onPress={() => setRoomsPage((p) => p + 1)}
                disabled={!data.next}
              />
            </View>
          )}
        </>
      )}

      <ConfirmDialog
        visible={!!deleteRoomId}
        title={t("common.delete")}
        message={t("admin.rooms_delete_confirm")}
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => deleteRoomId && deleteRoomMutation.mutate(deleteRoomId)}
        onCancel={() => {
          setDeleteRoomId(null);
          setDeleteError(null);
        }}
        variant="danger"
      />

      <MessageDialog
        visible={!!deleteError}
        title={t("common.error")}
        message={deleteError ?? ""}
        variant="error"
        onDismiss={() => setDeleteError(null)}
      />

      <AdminPremiumFormModal
        visible={roomModal !== null}
        onClose={closeModal}
        accent="catalog"
        icon="door-sliding"
        title={modalTitle}
        subtitle={modalSubtitle}
        contentMaxWidth={Math.min(720, Math.max(320, windowWidth - 32))}
        animationType="fade"
        footer={
          <PremiumModalActions
            cancelLabel={roomModal === "view" ? t("common.close") : t("common.cancel")}
            onCancel={closeModal}
            confirmLabel={t("common.save")}
            onConfirm={saveRoom}
            confirmLoading={createRoomMutation.isPending || updateRoomMutation.isPending}
            hideConfirm={roomModal === "view"}
          />
        }
      >
        {renderFormFields()}
      </AdminPremiumFormModal>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  heroBand: {
    padding: spacing[4],
    borderRadius: radius.xl,
    backgroundColor: "#faf5ff",
    borderWidth: 1,
    borderColor: "rgba(91, 33, 182, 0.1)",
    marginBottom: spacing[2],
    ...shadows.sm,
  },
  heroToolbar: {
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing[4],
    gap: spacing[3],
    flexWrap: "wrap",
  },
  heroTitleBlock: { flex: 1, minWidth: 200 },
  heroEyebrow: { ...typography.xs, fontWeight: "700", color: colors.primary, letterSpacing: 1.2, textTransform: "uppercase" },
  heroTitle: { ...typography.xl, fontWeight: "800", color: colors.gray900, marginTop: 4 },
  addRoomCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    borderWidth: 1,
    borderColor: colors.primaryDark,
    ...shadows.md,
  },
  addRoomCtaPressed: { opacity: 0.9 },
  addRoomCtaText: { ...typography.sm, fontWeight: "800", color: colors.white },
  toolbarStrip: {
    marginBottom: spacing[3],
    gap: spacing[3],
    flexWrap: "wrap",
  },
  toolbarSearchSlot: {
    width: "100%" as const,
  },
  toolbarSearchSlotWide: {
    flexGrow: 0,
    flexShrink: 0,
    width: undefined,
    flex: 1,
    minWidth: 220,
    maxWidth: 420,
  },
  toolbarFiltersWrap: {
    width: "100%" as const,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.gray100,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[2],
    maxHeight: 172,
    ...shadows.sm,
  },
  toolbarFiltersWrapWide: {
    flex: 1.25,
    minWidth: 280,
    maxWidth: undefined,
    width: undefined,
  },
  filtersScrollOuter: { maxHeight: 140, marginBottom: 0 },
  filtersScroll: { gap: spacing[4], paddingVertical: spacing[2], paddingRight: spacing[4] },
  filterSection: { marginRight: spacing[4] },
  filterHeading: { ...typography.xs, fontWeight: "700", color: colors.gray600, marginBottom: 6 },
  filterRow: { flexWrap: "wrap", gap: 8 },
  filterCheck: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.gray200,
    backgroundColor: colors.white,
  },
  filterCheckOn: { borderColor: colors.primary, backgroundColor: "#eff6ff" },
  filterCheckPressed: { opacity: 0.85 },
  filterCheckLabel: { ...typography.sm, color: colors.gray700, fontWeight: "600" },
  filterCheckLabelOn: { color: colors.primaryDark },
  resetFiltersBtn: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "center", paddingVertical: 8 },
  resetFiltersText: { ...typography.sm, fontWeight: "700", color: colors.primary },
  totalLine: { ...typography.sm, color: colors.gray700, marginBottom: 10, fontWeight: "600" },
  totalMuted: { color: colors.gray500, fontWeight: "500" },
  gridContent: { paddingBottom: spacing[6] },
  roomCard: {
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.gray100,
    borderTopWidth: 4,
    borderTopColor: colors.primary,
    overflow: "hidden",
    ...shadows.md,
  },
  cardImageWrap: { position: "relative", height: 132, backgroundColor: colors.gray100 },
  cardImage: { width: "100%", height: "100%" },
  cardImagePlaceholder: { flex: 1, alignItems: "center", justifyContent: "center" },
  cardStatusBadge: {
    position: "absolute",
    top: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  cardStatusText: { fontSize: 11, fontWeight: "800", color: colors.gray900, textTransform: "capitalize" },
  cardBody: { padding: spacing[3] },
  cardTitle: { ...typography.base, fontWeight: "800", color: colors.gray900 },
  cardSubtitle: { ...typography.sm, color: colors.gray700, marginTop: 2, fontWeight: "700" },
  cardMetaRow: { alignItems: "center", gap: 6, marginTop: 8 },
  cardMeta: { ...typography.xs, color: colors.gray800, fontWeight: "700" },
  cardPrice: { ...typography.base, fontWeight: "800", color: colors.primary, marginTop: 8 },
  amenityIcons: { flexWrap: "wrap", gap: 6, marginTop: 8 },
  amenityDot: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.gray100,
    maxWidth: "48%",
  },
  amenityDotText: { fontSize: 10, fontWeight: "600", color: colors.gray700 },
  cardActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    paddingHorizontal: spacing[3],
    paddingBottom: spacing[3],
  },
  cardFab: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    ...shadows.sm,
  },
  cardFabSecondary: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "rgba(30, 64, 175, 0.2)",
  },
  cardFabDanger: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "rgba(220, 38, 38, 0.25)",
  },
  badgeGreen: { backgroundColor: "#bbf7d0" },
  badgeAmber: { backgroundColor: "#fde68a" },
  badgeGray: { backgroundColor: colors.gray200 },
  paginationRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 12 },
  labelWithInfoRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  fieldLabel: { ...typography.sm, fontWeight: "700", color: colors.gray800 },
  infoIconBtn: { padding: 4 },
  formGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing[3] },
  formGridItem: { flex: 1, minWidth: 240 },
  typeVisualRow: { flexWrap: "wrap", gap: 10 },
  typeCard: {
    minWidth: 100,
    maxWidth: 140,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.gray200,
    backgroundColor: colors.white,
    alignItems: "center",
    gap: 6,
  },
  typeCardActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  typeCardPressed: { opacity: 0.9 },
  typeCardText: { ...typography.xs, fontWeight: "700", color: colors.gray800, textAlign: "center" },
  typeCardTextActive: { color: colors.white },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  modernChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: colors.gray100,
    borderWidth: 1,
    borderColor: "transparent",
  },
  modernChipActive: { backgroundColor: colors.primary, borderColor: colors.primaryDark },
  modernChipText: { fontSize: 12, fontWeight: "700", color: colors.gray700 },
  modernChipTextActive: { color: colors.white },
  helperText: { fontSize: 12, color: colors.gray600, marginTop: 4 },
  customInput: { marginTop: 8 },
  statusChips: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  statusChipLux: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: colors.gray100,
    borderWidth: 1,
    borderColor: colors.gray200,
  },
  statusChipLuxActive: { backgroundColor: colors.primary, borderColor: colors.primaryDark },
  statusChipLuxText: { fontSize: 12, fontWeight: "800", color: colors.gray700, textTransform: "capitalize" },
  statusChipLuxTextActive: { color: colors.white },
  errorBox: { backgroundColor: "#fef2f2", padding: 12, borderRadius: radius.lg, marginBottom: 12 },
  errorTitle: { fontSize: 14, fontWeight: "700", color: "#b91c1c", marginBottom: 4 },
  errorText: { fontSize: 12, color: "#b91c1c", marginTop: 2 },
  amenityPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.gray100,
  },
  amenityPillText: { fontSize: 12, fontWeight: "600", color: colors.gray800 },
  amenityPickerScroll: { maxHeight: 200 },
});
