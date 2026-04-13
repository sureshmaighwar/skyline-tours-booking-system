/**
 * Terms and Conditions placeholder. Link target from register page.
 */
import React from "react";

import { View, Text, ScrollView } from "react-native";

import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { Header } from "@/components/layout/Header";

export default function TermsScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  return (
    <View className="flex-1 bg-gray-50">
      <Header showBack title={t("auth.terms_link")} />
      <ScrollView className="flex-1 px-6 py-6">
        <Text className="text-gray-700 text-base leading-6">
          {t("auth.terms_agree")}
        </Text>
        <Text className="text-gray-500 text-sm mt-4">
          {t("auth.terms_content_placeholder")}
        </Text>
      </ScrollView>
    </View>
  );
}
