import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SCENARIO_OPTIONS } from '@/constants/clinicalProfiles';
import { Spacing } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';
import type { SimulationScenario } from '@/types/telemetry';

interface SimulationScenarioBarProps {
  activeScenario: SimulationScenario;
  onSelectScenario: (scenario: SimulationScenario) => void;
}

export const SimulationScenarioBar = React.memo(function SimulationScenarioBar({
  activeScenario,
  onSelectScenario,
}: SimulationScenarioBarProps) {
  const { colors } = useClinicalTheme();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.bgCard, borderColor: colors.border },
      ]}>
      <View style={styles.header}>
        <View style={styles.labelRow}>
          <MaterialCommunityIcons name="flask-outline" size={14} color={colors.info} />
          <Text style={[styles.title, { color: colors.textSecondary }]}>
            INYECTOR DE ESCENARIOS (MODO SIMULACIÓN)
          </Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pillRow}>
        {SCENARIO_OPTIONS.map((opt) => {
          const selected = opt.id === activeScenario;
          const activeColor = opt.isCritical ? colors.critical : colors.normal;
          const activeBg = opt.isCritical ? colors.criticalBg : colors.normalBg;

          return (
            <Pressable
              key={opt.id}
              onPress={() => onSelectScenario(opt.id)}
              style={[
                styles.pill,
                {
                  backgroundColor: selected ? activeBg : colors.bgCardElevated,
                  borderColor: selected ? activeColor : colors.border,
                },
              ]}>
              <Text
                style={[
                  styles.pillText,
                  { color: selected ? activeColor : colors.textSecondary },
                ]}>
                {opt.shortLabel}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  title: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  hint: {
    fontSize: 10,
    fontWeight: '600',
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  pill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
