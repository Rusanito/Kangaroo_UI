import React, { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { Fonts, Spacing } from '@/constants/theme';
import { useClinicalTheme } from '@/contexts/ThemeContext';
import type { EcgRingBuffer } from '@/services/broker/EcgRingBuffer';

interface EcgOscilloscopeCardProps {
  ecgBuffer: EcgRingBuffer;
  leadOff: boolean;
  peakMv: number;
  isOnline: boolean;
}

const TRACE_HEIGHT = 152;
const BUFFER_CAPACITY = 90;
const ERASE_GAP_POINTS = 4;

const EcgGridBackground = React.memo(function EcgGridBackground({
  width,
  height,
  minorColor,
  majorColor,
}: {
  width: number;
  height: number;
  minorColor: string;
  majorColor: string;
}) {
  if (width <= 0) return null;

  const minorStep = 10;
  const majorEvery = 5;
  const verticalLines: React.ReactElement[] = [];
  const horizontalLines: React.ReactElement[] = [];

  const cols = Math.floor(width / minorStep);
  for (let i = 0; i <= cols; i++) {
    const x = i * minorStep;
    const isMajor = i % majorEvery === 0;
    verticalLines.push(
      <Line
        key={`v-${i}`}
        x1={x}
        y1={0}
        x2={x}
        y2={height}
        stroke={isMajor ? majorColor : minorColor}
        strokeWidth={isMajor ? 1 : 0.6}
      />
    );
  }

  const rows = Math.floor(height / minorStep);
  for (let j = 0; j <= rows; j++) {
    const y = j * minorStep;
    const isMajor = j % majorEvery === 0;
    horizontalLines.push(
      <Line
        key={`h-${j}`}
        x1={0}
        y1={y}
        x2={width}
        y2={y}
        stroke={isMajor ? majorColor : minorColor}
        strokeWidth={isMajor ? 1 : 0.6}
      />
    );
  }

  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      {verticalLines}
      {horizontalLines}
    </Svg>
  );
});

/**
 * Isolated 60 FPS oscilloscope canvas. Uses mutable typed buffer + requestAnimationFrame
 * so only the two SVG paths re-render at 60 FPS without disturbing surrounding cards.
 */
const EcgSweepCanvas = React.memo(function EcgSweepCanvas({
  width,
  height,
  ecgBuffer,
  strokeColor,
  glowColor,
  isOnline,
}: {
  width: number;
  height: number;
  ecgBuffer: EcgRingBuffer;
  strokeColor: string;
  glowColor: string;
  isOnline: boolean;
}) {
  const samplesRef = useRef<Float32Array>(new Float32Array(BUFFER_CAPACITY));
  const cursorRef = useRef(0);
  const lastFrameTimeRef = useRef(0);

  const [paths, setPaths] = useState<{
    trailingD: string;
    leadingD: string;
    headX: number;
    headY: number;
  }>({
    trailingD: '',
    leadingD: '',
    headX: 0,
    headY: height * 0.62,
  });

  useEffect(() => {
    if (width <= 0) return;

    let rafId = 0;
    const baselineY = height * 0.64;
    const mvScale = height * 0.44; // 1.0 mV deflection scale

    const mapY = (mv: number) => {
      const clamped = Math.max(-0.75, Math.min(1.55, mv));
      return Math.max(6, Math.min(height - 6, baselineY - clamped * mvScale));
    };

    const tick = (now: number) => {
      if (lastFrameTimeRef.current === 0) {
        lastFrameTimeRef.current = now;
      }
      const elapsed = now - lastFrameTimeRef.current;
      lastFrameTimeRef.current = now;

      if (isOnline) {
        const incoming = ecgBuffer.consumeForFrame(elapsed);
        if (incoming.length > 0) {
          const buf = samplesRef.current;
          for (let i = 0; i < incoming.length; i++) {
            buf[cursorRef.current] = incoming[i];
            cursorRef.current = (cursorRef.current + 1) % BUFFER_CAPACITY;
          }
        }
      }

      const buf = samplesRef.current;
      const headIdx = (cursorRef.current - 1 + BUFFER_CAPACITY) % BUFFER_CAPACITY;
      const gapStart = cursorRef.current;
      const dx = width / (BUFFER_CAPACITY - 1);

      // Segment 1: 0 .. headIdx (newest sweep behind erase bar)
      let leadingD = '';
      for (let i = 0; i <= headIdx; i++) {
        const x = (i * dx).toFixed(1);
        const y = mapY(buf[i]).toFixed(1);
        leadingD += i === 0 ? `M${x},${y}` : ` L${x},${y}`;
      }

      // Segment 2: gapStart + ERASE_GAP_POINTS .. BUFFER_CAPACITY - 1 (older sweep ahead of erase bar)
      let trailingD = '';
      const trailStart = gapStart + ERASE_GAP_POINTS;
      if (trailStart < BUFFER_CAPACITY) {
        for (let i = trailStart; i < BUFFER_CAPACITY; i++) {
          const x = (i * dx).toFixed(1);
          const y = mapY(buf[i]).toFixed(1);
          trailingD += i === trailStart ? `M${x},${y}` : ` L${x},${y}`;
        }
      }

      setPaths({
        leadingD,
        trailingD,
        headX: headIdx * dx,
        headY: mapY(buf[headIdx]),
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [ecgBuffer, height, isOnline, width]);

  if (width <= 0) return null;

  return (
    <Svg width={width} height={height}>
      {paths.trailingD ? (
        <Path
          d={paths.trailingD}
          fill="none"
          stroke={strokeColor}
          strokeOpacity={0.48}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {paths.leadingD ? (
        <>
          <Path
            d={paths.leadingD}
            fill="none"
            stroke={glowColor}
            strokeWidth={5.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d={paths.leadingD}
            fill="none"
            stroke={strokeColor}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : null}
      <Circle cx={paths.headX} cy={paths.headY} r={4} fill={strokeColor} />
    </Svg>
  );
});

export function EcgOscilloscopeCard({
  ecgBuffer,
  leadOff,
  peakMv,
  isOnline,
}: EcgOscilloscopeCardProps) {
  const { colors } = useClinicalTheme();
  const [canvasWidth, setCanvasWidth] = useState(0);

  const handleLayout = (e: LayoutChangeEvent) => {
    const nextW = Math.floor(e.nativeEvent.layout.width);
    if (nextW > 0 && nextW !== canvasWidth) {
      setCanvasWidth(nextW);
    }
  };

  const traceColor = leadOff ? colors.critical : colors.ecg;
  const glowColor = leadOff ? colors.criticalBg : colors.ecgGlow;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.bgCard,
          borderColor: leadOff ? colors.critical : colors.border,
          borderWidth: leadOff ? 1.5 : 1,
        },
      ]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={[styles.dot, { backgroundColor: traceColor }]} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>ECG · DERIVACIÓN II</Text>
        </View>

        <View style={styles.metaRow}>
          <Text style={[styles.metaMono, { color: colors.textSecondary }]}>
            {peakMv.toFixed(2)} mV
          </Text>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: leadOff ? colors.criticalBg : colors.normalBg,
                borderColor: leadOff ? colors.critical : colors.normal,
              },
            ]}>
            <Text
              style={[
                styles.statusText,
                { color: leadOff ? colors.critical : colors.normal },
              ]}>
              {leadOff ? 'LEAD OFF' : 'CONTACTO OK'}
            </Text>
          </View>
        </View>
      </View>

      <View
        onLayout={handleLayout}
        style={[
          styles.oscilloscopeBox,
          {
            backgroundColor: colors.bgOscilloscope,
            borderColor: colors.border,
          },
        ]}>
        <EcgGridBackground
          width={canvasWidth}
          height={TRACE_HEIGHT}
          minorColor={colors.gridMinor}
          majorColor={colors.gridMajor}
        />
        <EcgSweepCanvas
          width={canvasWidth}
          height={TRACE_HEIGHT}
          ecgBuffer={ecgBuffer}
          strokeColor={traceColor}
          glowColor={glowColor}
          isOnline={isOnline}
        />

        {leadOff && (
          <View style={[styles.leadOffOverlay, { backgroundColor: colors.criticalBg }]}>
            <Text style={[styles.leadOffTitle, { color: colors.critical }]}>
              ELECTRODO DESCONECTADO (LO+ / LO-)
            </Text>
            <Text style={[styles.leadOffSubtitle, { color: colors.textPrimary }]}>
              Verifique adherencia de derivaciones AD8232
            </Text>
          </View>
        )}

        <View style={styles.scaleBadges}>
          <Text style={[styles.scaleText, { color: colors.textMuted }]}>50 mm/s</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  sensorTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  sensorTagText: {
    fontSize: 10,
    fontFamily: Fonts?.mono,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaMono: {
    fontSize: 11,
    fontFamily: Fonts?.mono,
    fontVariant: ['tabular-nums'],
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  oscilloscopeBox: {
    height: TRACE_HEIGHT,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  leadOffOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    gap: 4,
  },
  leadOffTitle: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  leadOffSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  scaleBadges: {
    position: 'absolute',
    bottom: 6,
    right: 8,
    flexDirection: 'row',
    gap: 10,
  },
  scaleText: {
    fontSize: 10,
    fontFamily: Fonts?.mono,
    fontWeight: '600',
  },
});
