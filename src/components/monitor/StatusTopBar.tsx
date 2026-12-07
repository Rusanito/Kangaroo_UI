import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';
import type {
  DeviceStatus,
  TelemetryConnectionStatus,
  TelemetryMode,
} from '@/types/telemetry';

interface StatusTopBarProps {
  mode: TelemetryMode;
  connectionStatus: TelemetryConnectionStatus;
  deviceStatus?: DeviceStatus;
  deviceId?: string;
  sequenceNumber?: number;
  audioEnabled: boolean;
  onToggleMode: (nextMode: TelemetryMode) => void;
  onToggleAudio: () => void;
  onReconnect: () => void;
}

export const StatusTopBar = React.memo(function StatusTopBar({
  mode,
  connectionStatus,
  deviceStatus,
  deviceId,
  sequenceNumber,
  audioEnabled,
  onToggleMode,
  onToggleAudio,
  onReconnect,
}: StatusTopBarProps) {
  const { colors, mode: themeMode, toggleTheme } = useClinicalTheme();

  const isSim = mode === 'SIMULATION';
  const state = connectionStatus.state;

  const badgeColor =
    state === 'SIMULATING'
      ? colors.info
      : state === 'CONNECTED'
        ? colors.normal
        : state === 'CONNECTING' || state === 'RECONNECTING'
          ? colors.warning
          : colors.critical;

  const badgeBg =
    state === 'SIMULATING'
      ? colors.infoBg
      : state === 'CONNECTED'
        ? colors.normalBg
        : state === 'CONNECTING' || state === 'RECONNECTING'
          ? colors.warningBg
          : colors.criticalBg;

  const stateLabel =
    state === 'SIMULATING'
      ? 'DUMMY STREAM'
      : state === 'CONNECTED'
        ? 'SOFTAP LIVE'
        : state === 'CONNECTING'
          ? 'CONECTANDO...'
          : state === 'RECONNECTING'
            ? `REINTENTO #${connectionStatus.reconnectAttempt}`
            : 'DESCONECTADO';

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.bgCard, borderColor: colors.border },
      ]}>
      {/* Row 1: Title, Connection Badge & Quick Action Icons */}
      <View style={styles.topRow}>
        <View style={styles.brandBlock}>
          <View style={styles.titleRow}>
            <MaterialCommunityIcons name="heart-pulse" size={18} color={colors.ecg} />
            <Text style={[styles.brandTitle, { color: colors.textPrimary }]}>
              KANGAROO MONITOR
            </Text>
          </View>
        </View>

        <View style={styles.actionGroup}>
          <Pressable
            onPress={onToggleAudio}
            accessibilityLabel="Alternar audio de alertas"
            style={[
              styles.iconBtn,
              { backgroundColor: colors.bgCardElevated, borderColor: colors.border },
            ]}>
            <MaterialCommunityIcons
              name={audioEnabled ? 'volume-high' : 'volume-off'}
              size={17}
              color={audioEnabled ? colors.textPrimary : colors.textMuted}
            />
          </Pressable>

          <Pressable
            onPress={toggleTheme}
            accessibilityLabel="Cambiar tema claro u oscuro"
            style={[
              styles.iconBtn,
              { backgroundColor: colors.bgCardElevated, borderColor: colors.border },
            ]}>
            <MaterialCommunityIcons
              name={themeMode === 'dark' ? 'weather-sunny' : 'weather-night'}
              size={17}
              color={colors.textPrimary}
            />
          </Pressable>
        </View>
      </View>

      {/* Row 2: Mode Segmented Toggle + ESP Status */}
      <View style={styles.bottomRow}>
        <View
          style={[
            styles.modeSwitch,
            { backgroundColor: colors.bgCanvas, borderColor: colors.border },
          ]}>
          <Pressable
            onPress={() => onToggleMode('SIMULATION')}
            style={[
              styles.modeBtn,
              isSim && { backgroundColor: colors.info },
            ]}>
            <Text
              style={[
                styles.modeBtnText,
                { color: isSim ? colors.badgeTextOnAccent : colors.textSecondary },
              ]}>
              SIMULACIÓN
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onToggleMode('LIVE_WS')}
            style={[
              styles.modeBtn,
              !isSim && { backgroundColor: colors.normal },
            ]}>
            <Text
              style={[
                styles.modeBtnText,
                { color: !isSim ? colors.badgeTextOnAccent : colors.textSecondary },
              ]}>
              LIVE WS
            </Text>
          </Pressable>
        </View>

        <View style={styles.telemetryMeta}>
          <Pressable
            onPress={!isSim ? onReconnect : undefined}
            style={[
              styles.statusBadge,
              { backgroundColor: badgeBg, borderColor: badgeColor },
            ]}>
            <View style={[styles.pulseDot, { backgroundColor: badgeColor }]} />
            <Text style={[styles.statusBadgeText, { color: badgeColor }]} numberOfLines={1}>
              {stateLabel}
            </Text>
          </Pressable>
        </View>
      </View>

      {!isSim && connectionStatus.errorMessage ? (
        <View style={[styles.wsErrorRow, { backgroundColor: colors.warningBg }]}>
          <MaterialCommunityIcons name="wifi-alert" size={14} color={colors.warning} />
          <Text style={[styles.wsErrorText, { color: colors.warning }]} numberOfLines={2}>
            {connectionStatus.errorMessage} ({connectionStatus.endpoint})
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  brandBlock: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandTitle: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  deviceSub: {
    fontSize: 11,
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
  },
  actionGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  modeSwitch: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  modeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  modeBtnText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  telemetryMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  hwIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  hwText: {
    fontSize: 10,
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
    marginRight: 4,
  },
  wsErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  wsErrorText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
  },
});
