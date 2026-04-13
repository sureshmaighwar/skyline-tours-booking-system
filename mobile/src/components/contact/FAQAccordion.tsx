/**
 * FAQ accordion with optional search. RTL, ARIA, keyboard-friendly.
 */
import React, { useMemo, useState } from "react";

import {
  View,
  Text,
  Pressable,
  I18nManager,
  LayoutAnimation,
  Platform,
  UIManager,
  StyleSheet,
} from "react-native";

import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { Input } from "@/components/ui";
import type { FaqItem } from "@/services/contact.service";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface FAQAccordionProps {
  items: FaqItem[];
  searchPlaceholder?: string;
  onStillNeedHelp?: () => void;
}

export function FAQAccordion({
  items,
  searchPlaceholder,
  onStillNeedHelp,
}: FAQAccordionProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | number | null>(null);
  const isRTL = I18nManager.isRTL;
  const rowStyle = isRTL ? { flexDirection: "row-reverse" as const } : undefined;

  const filtered = useMemo(() => {
    if (!search.trim()) return items;
    const q = search.trim().toLowerCase();
    return items.filter(
      (item) =>
        item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q)
    );
  }, [items, search]);

  const toggle = (id: string | number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenId((prev) => (prev === id ? null : id));
  };

  const placeholder = searchPlaceholder ?? t("faq.search");

  return (
    <View>
      <Input
        label={t("faq.title")}
        value={search}
        onChangeText={setSearch}
        placeholder={placeholder}
        leftIcon={<MaterialCommunityIcons name="magnify" size={20} color="#6b7280" />}
        accessibilityLabel={placeholder}
      />
      <View className="mt-2">
        {filtered.length === 0 ? (
          <Text className="text-gray-500 py-4 text-center" style={rowStyle}>
            {t("common.search")} — no matches.
          </Text>
        ) : (
          filtered.map((item) => {
            const isOpen = openId === item.id;
            return (
              <View
                key={String(item.id)}
                className="border border-gray-200 rounded-xl mb-2 overflow-hidden bg-white"
              >
                <Pressable
                  onPress={() => toggle(item.id)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={({ pressed }) => [styles.faqRow, rowStyle, pressed && styles.faqRowPressed]}
                  accessibilityRole="button"
                  accessibilityLabel={item.question}
                  accessibilityState={{ expanded: isOpen }}
                >
                  <Text
                    className="flex-1 font-medium text-gray-900 pr-2"
                    style={{ textAlign: isRTL ? "right" : "left" }}
                    numberOfLines={2}
                  >
                    {item.question}
                  </Text>
                  <MaterialCommunityIcons
                    name={isOpen ? "chevron-up" : "chevron-down"}
                    size={24}
                    color="#1e40af"
                  />
                </Pressable>
                {isOpen ? (
                  <View className="px-4 pb-4 pt-0 border-t border-gray-100">
                    <Text
                      className="text-gray-600 text-sm"
                      style={{ textAlign: isRTL ? "right" : "left" }}
                    >
                      {item.answer}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </View>
      {onStillNeedHelp ? (
        <Pressable
          onPress={onStillNeedHelp}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={({ pressed }) => [styles.stillNeedHelp, pressed && styles.stillNeedHelpPressed]}
          accessibilityRole="button"
          accessibilityLabel={t("faq.still_need_help")}
        >
          <Text className="text-primary font-medium">{t("faq.still_need_help")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  faqRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    minHeight: 44,
  },
  faqRowPressed: {
    opacity: 0.8,
  },
  stillNeedHelp: {
    marginTop: 16,
    paddingVertical: 14,
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: "rgba(30, 64, 175, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  stillNeedHelpPressed: {
    opacity: 0.8,
  },
});
