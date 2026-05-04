import React, { useCallback } from "react";

import { View, ScrollView, RefreshControl, Platform, StyleSheet } from "react-native";

import { useQuery } from "@tanstack/react-query";

import {
  HeroSection,
  FeaturedRoomsSection,
  AmenitiesSection,
  WhyChooseSection,
  TestimonialsSection,
  CTASection,
} from "@/components/home";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { getFeaturedRooms } from "@/services/rooms.service";

export default function ExploreScreen() {
  const { data: rooms = [], isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ["rooms", "featured"],
    queryFn: getFeaturedRooms,
    staleTime: 5 * 60 * 1000,
  });

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  return (
    <View style={[styles.page, Platform.OS === "web" && styles.pageWeb]} className="flex-1">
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
          fetchError={isError ? error : undefined}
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
    backgroundColor: "#f8fafc",
  },
  pageWeb: {
    backgroundColor: "#f8fafc",
    overflow: "hidden",
  },
  scrollWeb: { flex: 1, maxWidth: "100%" },
  scrollContent: {
    flexGrow: 1,
    maxWidth: "100%",
  },
});
