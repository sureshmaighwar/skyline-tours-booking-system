import React, { useEffect, useState } from "react";
import {
  View,
  Platform,
  StyleSheet,
  Text,
  ActivityIndicator,
} from "react-native";

const CLOUDBEDS_SCRIPT =
  "https://static1.cloudbeds.com/booking-engine/latest/static/js/immersive-experience/cb-immersive-experience.js";

const PROPERTY_CODE = "W4oos4";

export default function ExploreScreen() {
  const { data: rooms = [], isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ["rooms", "featured"],
    queryFn: getFeaturedRooms,
    staleTime: 5 * 60 * 1000,
  });

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  return (
    <View style={[styles.page, Platform.OS === "web" && styles.pageWeb]} className="flex-1 bg-gray-50">
      <Header />
      <ScrollView
        style={Platform.OS === "web" ? styles.scrollWeb : undefined}
        contentContainerStyle={styles.scrollContent}
        className="flex-1"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching && !isLoading}
            onRefresh={onRefresh}
            tintColor="#1e40af"
          />
        }
      >
        <HeroSection />
        <FeaturedRoomsSection
          rooms={rooms}
          isLoading={isLoading}
          onRetry={isError ? () => refetch() : undefined}
        />
        <AmenitiesSection />
        <WhyChooseSection />
        <TestimonialsSection />
        <CTASection />
        <Footer />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    width: "100%",
    maxWidth: "100%",
  },
  pageWeb: {
    backgroundColor: "#f9fafb",
    overflow: "hidden",
  },
  center: {
    flex: 1,
    minHeight: "100vh",
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
  },
  errorText: {
    fontSize: 16,
    color: "#b91c1c",
  },
});