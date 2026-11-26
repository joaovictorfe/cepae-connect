import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import { Theme } from '../../constants/theme';

interface TabIconConfig {
  outline: keyof typeof Ionicons.glyphMap;
  filled: keyof typeof Ionicons.glyphMap;
}

const TAB_ICONS: Record<string, TabIconConfig> = {
  index: {
    outline: 'home-outline',
    filled: 'home',
  },
  comunicados: {
    outline: 'chatbubbles-outline',
    filled: 'chatbubbles',
  },
  turma: {
    outline: 'people-outline',
    filled: 'people',
  },
  perfil: {
    outline: 'person-outline',
    filled: 'person',
  },
};

export function AppTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  // Se a tela atual definir display: 'none' em tabBarStyle, oculta a barra
  const currentRoute = state.routes[state.index];
  const currentOptions = currentRoute ? descriptors[currentRoute.key]?.options : undefined;
  const currentTabBarStyle = StyleSheet.flatten(currentOptions?.tabBarStyle as any);
  if (currentTabBarStyle?.display === 'none') {
    return null;
  }

  // Filtra rotas que não devem aparecer na TabBar (href === null ou display: 'none')
  const visibleRoutes = state.routes.filter((route) => {
    const descriptor = descriptors[route.key];
    if (!descriptor) return false;
    const options = descriptor.options;
    if ((options as { href?: string | null }).href === null) return false;
    const itemStyle = StyleSheet.flatten(options.tabBarItemStyle as any);
    if (itemStyle?.display === 'none') return false;
    return true;
  });

  return (
    <View
      style={[
        styles.container,
        {
          paddingBottom: Math.max(insets.bottom, 6),
          height: 60 + Math.max(insets.bottom, 6),
        },
      ]}
    >
      <View style={styles.bar}>
        {visibleRoutes.map((route) => {
          const descriptor = descriptors[route.key];
          const options = descriptor?.options ?? {};

          const isDirectFocus = state.routes[state.index]?.key === route.key;
          const isSubscreenOfTurma =
            route.name === 'turma' &&
            (currentRoute?.name === 'horario' || currentRoute?.name === 'boletim');
          const isFocused = isDirectFocus || isSubscreenOfTurma;

          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : typeof options.title === 'string'
              ? options.title
              : route.name;

          const iconConfig = TAB_ICONS[route.name] ?? {
            outline: 'ellipse-outline',
            filled: 'ellipse',
          };

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isDirectFocus && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };

          const onLongPress = () => {
            navigation.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: isFocused }}
              accessibilityLabel={label}
              onPress={onPress}
              onLongPress={onLongPress}
              style={styles.tabButton}
            >
              <View
                collapsable={false}
                style={[styles.tabItem, isFocused && styles.tabItemFocused]}
              >
                <Ionicons
                  name={isFocused ? iconConfig.filled : iconConfig.outline}
                  size={20}
                  color={
                    isFocused
                      ? Theme.colors.primaryTint
                      : Theme.colors.textSecondary
                  }
                />
                <Text
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  maxFontSizeMultiplier={1.2}
                  style={[
                    styles.tabLabel,
                    isFocused ? styles.tabLabelFocused : styles.tabLabelUnfocused,
                  ]}
                >
                  {label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: Theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderLight,
    ...Theme.shadows.card,
  },
  bar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Theme.spacing.xs,
  },
  tabButton: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  tabItem: {
    width: '100%',
    maxWidth: 104,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    paddingHorizontal: 4,
    borderRadius: Theme.borderRadius.tabItem,
    backgroundColor: 'transparent',
    overflow: 'hidden',
    gap: Theme.spacing.xxs,
  },
  tabItemFocused: {
    backgroundColor: Theme.colors.primary,
    borderRadius: Theme.borderRadius.tabItem,
  },
  tabLabel: {
    fontSize: Theme.typography.sizes.xs,
    fontWeight: Theme.typography.weights.semiBold,
    lineHeight: 16,
    textAlign: 'center',
  },
  tabLabelFocused: {
    color: Theme.colors.primaryTint,
  },
  tabLabelUnfocused: {
    color: Theme.colors.textSecondary,
  },
});
