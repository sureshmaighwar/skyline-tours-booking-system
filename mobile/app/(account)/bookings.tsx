/**
 * My Bookings: tabs (All, Upcoming, Completed, Cancelled), search, booking cards,
 * View details, Cancel, Download invoice, Write review. Empty states. RTL, i18n.
 */
import React, { useState } from "react";
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  Pressable,
  I18nManager,
  ActivityIndicator,
} from "react-native";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { BookingCard, Button, SearchBar } from "@/components/ui";
import { getBookings } from "@/services/bookings.service";
import type { Booking } from "@/shared";
import { colors } from "@/components/ui/theme";

type TabKey = "all" | "upcoming" | "completed" | "cancelled";
const TABS: { key: TabKey; labelKey: string }[] = [
  { key: "all", labelKey: "bookings.all" },
  { key: "upcoming", labelKey: "bookings.upcoming" },
  { key: "completed", labelKey: "bookings.completed" },
  { key: "cancelled", labelKey: "bookings.cancelled" },
];

function statusToTab(status: string): TabKey {
  const s = (status || "").toLowerCase();
  if (s === "cancelled") return "cancelled";
  if (s === "completed" || s === "checked_out") return "completed";
  return "upcoming";
}

export default function BookingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [search, setSearch] = useState("");

  const {
    data,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ["bookings", activeTab, search],
    queryFn: () =>
      getBookings({
        booking_status: activeTab,
        search: search.trim() || undefined,
        page_size: 50,
      }),
  });

  const results = data?.results ?? [];
  const filtered =
    activeTab === "all"
      ? results
      : results.filter((b) => statusToTab(b.booking_status) === activeTab);

  const isRTL = I18nManager.isRTL;
  const rowClass = isRTL ? "flex-row-reverse" : "flex-row";

  return (
    <View className="flex-1 bg-gray-50">
      <View className={`px-4 pt-2 pb-2 ${rowClass} flex-wrap gap-2`}>
        {TABS.map(({ key, labelKey }) => (
          <Pressable
            key={key}
            onPress={() => setActiveTab(key)}
            className={`px-4 py-2 rounded-lg ${activeTab === key ? "bg-primary" : "bg-gray-200"}`}
          >
            <Text
              className={`text-sm font-medium ${activeTab === key ? "text-white" : "text-gray-700"}`}
            >
              {t(labelKey)}
            </Text>
          </Pressable>
        ))}
      </View>
      <View className="px-4 pb-2">
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder={t("common.search")}
        />
      </View>

      {isLoading ? (
        <View className="flex-1 justify-center items-center">
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={
            filtered.length === 0
              ? { flex: 1 }
              : { padding: 16, paddingBottom: 32 }
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefetching && !isLoading}
              onRefresh={() => refetch()}
              colors={[colors.primary]}
            />
          }
          ListEmptyComponent={
            <View className="flex-1 justify-center items-center py-12 px-6">
              <MaterialCommunityIcons
                name="calendar-blank-outline"
                size={56}
                color={colors.gray400}
                style={{ marginBottom: 16 }}
              />
              <Text className="text-lg font-semibold text-gray-800 mb-2 text-center">
                {t("bookings.no_bookings")}
              </Text>
              <Text className="text-gray-500 text-center mb-6">
                {t("bookings.no_bookings_subtitle")}
              </Text>
              <Button
                title={t("rooms.view_details")}
                variant="outline"
                onPress={() => router.push("/(tabs)/rooms")}
              />
            </View>
          }
          renderItem={({ item }: { item: Booking }) => (
            <BookingCard
              booking={item}
              onView={() => router.push(`/(account)/booking/${item.id}`)}
              onCancel={
                statusToTab(item.booking_status) === "upcoming"
                  ? () => router.push(`/(account)/booking/${item.id}?cancel=1`)
                  : undefined
              }
            />
          )}
        />
      )}
    </View>
  );
}
