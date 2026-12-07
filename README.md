# Guía Técnica de Arquitectura, Conexiones, Uso y Desarrollo — Kangaroo Monitor

> **Aplicación:** Kangaroo Monitor (`kangaroo-monitor` v1.0.0)  
> **Stack:** React Native `0.88.1` · Expo SDK `58` · Expo Router · TypeScript `~6.0` · Expo SQLite (WAL) · 100% Offline-First

---

## 1. Visión General de la Arquitectura (5 Componentes)

El sistema está diseñado como un pipeline desacoplado de **5 componentes** que operan íntegramente en el dispositivo móvil (sin dependencia de internet ni servidores en la nube):

```text
┌───────────────────────────┐       Wi-Fi SoftAP (ws://192.168.4.1/ws)
│  ESP32 + Sensores         │ ──────────────────────────────────────────┐
│  • AD8232 (ECG)           │       o Modo SIMULATION (Dummy Stream)    │
│  • MLX90614 (Temperatura) │                                           ▼
│  • MAX30102 (SpO₂/Pulso)  │                            ┌──────────────────────────────┐
└───────────────────────────┘                            │ 1. TelemetryBroker           │
                                                         │    + EcgRingBuffer (60 Hz)   │
                                                         └──────────────┬───────────────┘
                                                                        │ TelemetryPacket (cada 1000 ms)
                   ┌────────────────────────────────────────────────────┼───────────────────┐
                   ▼                                                    ▼                   ▼
    ┌──────────────────────────────┐                     ┌──────────────────────────┐ ┌──────────────────────────┐
    │ 2. TelemetryStorageService   │                     │ 5. AlertEvaluator        │ │ 4. Frontend UI (60 FPS)  │
    │    Cola batch (size = 3)     │                     │    Umbrales + Cooldown   │ │    TelemetryContext      │
    └──────────────┬───────────────┘                     └──────────────┬───────────┘ │    useMedicalTelemetry   │
                   │                                                    │             └──────────────────────────┘
                   ▼                                                    ▼
    ┌──────────────────────────────┐                     ┌──────────────────────────┐
    │ 3. SQLite Local (WAL)        │◄────────────────────┤    AlertNotifier         │
    │    kangaroo_telemetry.db     │  insertAlertLogs()  │    Haptics + Audio WAV   │
    └──────────────────────────────┘                     └──────────────────────────┘
```

1. **Componente 1 — Broker de Telemetría (`src/services/broker/`)**: Recibe el flujo de datos de la ESP32 por WebSocket o del simulador interno, alimenta el `EcgRingBuffer` y distribuye paquetes `TelemetryPacket` normalizados.
2. **Componente 2 — Módulo de Almacenamiento (`src/services/storage/TelemetryStorageService.ts`)**: Encola los paquetes entrantes y los persiste por lotes (`BATCH_FLUSH_SIZE = 3`) en SQLite.
3. **Componente 3 — Base de Datos Local (`src/db/database.ts`)**: Base de datos `expo-sqlite` (`kangaroo_telemetry.db`) en modo WAL (`PRAGMA journal_mode = WAL`) con historial de telemetría y registro de alertas.
4. **Componente 4 — Frontend UI (`src/app/` y `src/components/`)**: Interfaz clínica de alto contraste (tema oscuro por defecto) con osciloscopio ECG a 60 FPS, Bouncing Bars en hilo UI (Reanimated), historial gráfico y ajustes.
5. **Componente 5 — Módulo de Alertas (`src/services/alerts/`)**: Evalúa cada paquete contra los umbrales clínicos configurados (`< 1 ms`), persiste alertas con deduplicación por cooldown (`8000 ms`) y dispara vibración (`expo-haptics`) + alarma sonora WAV sintetizada (`expo-audio`).

---

## 2. Endpoints, Conexiones y Protocolo de Comunicación

### 2.1 Conexión Principal (ESP32 SoftAP ↔ App Móvil)

Al operar en un entorno **100% offline**, la placa ESP32 actúa como Punto de Acceso Wi-Fi (**SoftAP**) y servidor WebSocket local. No existen endpoints HTTP REST externos.

| Parámetro | Valor por defecto / Comportamiento |
|---|---|
| **Protocolo** | WebSocket (`ws://`) sin TLS (red local aislada SoftAP) |
| **Endpoint por defecto** | `ws://192.168.4.1/ws` (configurable en Ajustes → `wsUrl`) |
| **Frecuencia esperada** | 1 trama JSON cada `1000 ms` (`1 Hz` de paquete, con lote de `60` muestras ECG a `60 Hz`) |
| **Watchdog de frescura** | `3500 ms` (`WATCHDOG_STALE_MS`). Si no llegan paquetes en > 3.5 s en estado `CONNECTED`, pasa a `RECONNECTING`. |
| **Backoff de reconexión** | Escalonado: `1s → 2s → 4s → 6s → 8s` (`RECONNECT_DELAYS_MS`) |
| **Modo alternativo** | `SIMULATION`: `SIMULATOR://KANGAROO-DUMMY-ESP32` (intercambiable en caliente desde la UI sin reiniciar) |

### 2.2 Contrato del Payload JSON (`TelemetryPacket`)

Definido en [`src/types/telemetry.ts`](src/types/telemetry.ts) y normalizado en [`src/services/broker/WebSocketTransport.ts`](src/services/broker/WebSocketTransport.ts):

```json
{
  "deviceId": "ESP32-KANGAROO-01",
  "sequenceNumber": 42,
  "timestamp": 1732840000000,
  "vitals": {
    "ecg": {
      "samplesMv": [0.012, 0.045, 0.15, -0.18, 1.28, -0.34, 0.02],
      "sampleRateHz": 60,
      "leadOff": false,
      "peakMv": 1.28
    },
    "temperatureC": 36.8,
    "ambientTempC": 24.2,
    "spo2": 98,
    "heartRateBpm": 138,
    "plethIntensity": 0.76,
    "perfusionIndex": 3.65,
    "fingerDetected": true
  },
  "deviceStatus": {
    "wifiRssi": -48,
    "batteryLevel": 92,
    "isOnline": true
  }
}
```

#### Tolerancia / Alias soportados por `normalizeEspPayload()`
Para desacoplar el frontend de cambios en el firmware de la ESP32, `WebSocketTransport` acepta tanto el formato canónico anidado como campos planos o abreviados:
- `sequenceNumber` o `seq`
- `vitals.ecg.samplesMv` o `ecgSamples` o `ecg` (arreglo numérico)
- `vitals.temperatureC` o `temperature` o `tempC`
- `vitals.ambientTempC` o `ambientTemp`
- `vitals.spo2` o `oxygenSaturation`
- `vitals.heartRateBpm` o `heartRate` o `bpm`
- `vitals.plethIntensity` o `pleth` (acepta rango `[0..1]` o `[0..100]`, normalizando automáticamente a `[0..1]`)
- `deviceStatus.wifiRssi` o `rssi`
- `deviceStatus.batteryLevel` o `battery`

---

## 3. Detalle del "Backend" Local (Servicios, Persistencia y Alertas)

Aunque la app no usa un servidor remoto, toda la lógica de negocio, ingesta, almacenamiento y alertas está modularizada bajo `src/services/` y `src/db/`:

### 3.1 Capa Broker (`src/services/broker/`)
- **`ITelemetryTransport.ts`**: Contrato común (`start()`, `stop()`, `onPacket()`, `onStatus()`, `getStatus()`) implementado por ambos transportes.
- **`TelemetryBroker.ts`**: Singleton que gestiona el intercambio en caliente entre `SimulationTransport` y `WebSocketTransport`, mantiene `ecgBuffer` (`EcgRingBuffer`) y expone `subscribePackets()` / `subscribeStatus()`.
- **`EcgRingBuffer.ts`**: Buffer circular para desacoplar la llegada de paquetes cada `1000 ms` del refresco de `requestAnimationFrame` a `60 FPS` en el osciloscopio.
- **`SimulationTransport.ts`**: Sintetiza una onda ECG PQRST realista (Derivación II) a `60 Hz`, converge suavemente los signos vitales hacia el escenario seleccionado (`NORMAL`, `TACHYCARDIA`, `BRADYCARDIA`, `HYPOXIA`, `FEVER`, `HYPOTHERMIA`, `LEAD_OFF`) y emite un `TelemetryPacket` cada `1000 ms`.
- **`WebSocketTransport.ts`**: Cliente WebSocket nativo con reconexión automática, watchdog de inactividad y normalización segura de tramas JSON.

### 3.2 Base de Datos SQLite Offline (`src/db/database.ts` y `src/services/storage/`)
Base de datos local **`kangaroo_telemetry.db`** configurada con `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = NORMAL` y `PRAGMA foreign_keys = ON`.

#### Tablas:
1. **`telemetry_records`** (índice `idx_telemetry_timestamp` sobre `timestamp DESC`):
   - Columnas: `id`, `device_id`, `sequence_number`, `timestamp`, `temperature_c`, `ambient_temp_c`, `spo2`, `heart_rate_bpm`, `pleth_intensity`, `perfusion_index`, `ecg_peak_mv`, `ecg_lead_off`, `finger_detected`, `wifi_rssi`, `battery_level`, `ecg_samples_json`.
2. **`alert_logs`** (registro histórico de alertas con `alert_uid TEXT NOT NULL UNIQUE`, índices `idx_alert_logs_timestamp` y `idx_alert_logs_severity`):
   - Columnas: `id`, `alert_uid`, `timestamp`, `device_id`, `sequence_number`, `parameter` (`ECG` | `TEMPERATURE` | `SPO2` | `HEART_RATE`), `severity` (`WARNING` | `CRITICAL`), `measured_value`, `threshold_rule`, `message`.

#### Servicios de almacenamiento y exportación:
- **`TelemetryStorageService.ts`**:
  - `enqueueTelemetry(packet)` y `flushPending()`: encola paquetes y realiza inserciones por lotes de 3 registros en transacción.
  - `insertAlertLogs(entries)`: inserta nuevas alertas (`INSERT OR IGNORE`).
  - `getRecentTelemetry(window, maxPoints)`: consulta última hora (`60`) o todo (`0`) con submuestreo uniforme para graficar sin saturar la UI.
  - `getSummaryStats(window)`, `getAlertLogs(options)`, `getStorageOverview()`, `pruneTelemetryHistory(keepLastRows)`.
- **`CsvExporter.ts`**:
  - `exportTelemetryCsv()` → genera `kangaroo_telemetria_YYYYMMDD_HHMMSS.csv` (hasta 5000 registros) con BOM UTF-8 en `Paths.cache` y abre la hoja nativa de compartir (`expo-sharing`).
  - `exportAlertsCsv()` → genera `kangaroo_alertas_audit_YYYYMMDD_HHMMSS.csv` (hasta 5000 alertas).

### 3.3 Preferencias (`src/services/settings/SettingsRepository.ts`)
Persiste la configuración del usuario en `@react-native-async-storage/async-storage` bajo la clave `@kangaroo_monitor/settings_v1`:
- `mode`: `'SIMULATION' | 'LIVE_WS'`
- `wsUrl`: string (default `'ws://192.168.4.1/ws'`)
- `themeMode`: `'dark' | 'light'`
- `clinicalProfile`: `'KANGAROO_NEONATAL' | 'CUSTOM'`
- `hapticsEnabled`, `audioEnabled`: booleans
- `thresholds`: límites `criticalLow`, `warningLow`, `warningHigh`, `criticalHigh` para temperatura, SpO₂ y frecuencia cardíaca.

### 3.4 Motor de Alertas (`src/services/alerts/`)
- **`AlertEvaluator.ts`**: Evalúa síncronamente cada paquete en memoria (`< 1 ms`) contra `VitalThresholds`:
  - `ECG`: `leadOff === true` → `CRITICAL`
  - `TEMPERATURE`: `criticalLow`, `criticalHigh` (`CRITICAL`), `warningLow`, `warningHigh` (`WARNING`)
  - `SPO2`: `!fingerDetected` (`WARNING`), `criticalLow` (`CRITICAL`), `warningLow` (`WARNING`)
  - `HEART_RATE`: `criticalLow`, `criticalHigh` (`CRITICAL`), `warningLow`, `warningHigh` (`WARNING`)
  - Aplica un **cooldown de persistencia de `8000 ms`** por combinación `parameter:severity` para evitar inundar SQLite con alertas repetidas segundo a segundo.
- **`AlertNotifier.ts`**:
  - Genera en memoria un archivo WAV clínico dual-tone (`880 Hz` / `1174.66 Hz`, `260 ms`) en `Paths.cache` (`kangaroo_clinical_alarm.wav`), evitando requerir assets externos.
  - Reproduce sonido con `expo-audio` (throttle `3200 ms` en `CRITICAL`) y vibración con `expo-haptics` (throttle `2800 ms` en `CRITICAL`, `6000 ms` en `WARNING`).

---

## 4. Detalle del Frontend (React Native + Expo Router)

### 4.1 Contextos y Hook Público
- **`src/contexts/TelemetryContext.tsx`** (`TelemetryProvider`): Orquesta el bootstrap (carga de ajustes, inicialización de SQLite, suscripción al broker, manejo de `AppState` para hacer `flushPending()` al pasar a segundo plano).
- **`src/contexts/ThemeContext.tsx`** (`ClinicalThemeProvider` / `useClinicalTheme`): Provee las paletas de alto contraste definidas en `src/constants/theme.ts` (`dark` por defecto y `light`).
- **`src/hooks/useMedicalTelemetry.ts`**: Hook principal consumido por las pantallas para acceder a telemetría viva, estado de conexión, alertas activas, métricas del pipeline y acciones (`setMode`, `setScenario`, `setWsUrl`, `applyClinicalProfile`, `updateThresholds`, etc.).

### 4.2 Pantallas (`src/app/`)
| Ruta | Archivo | Función |
|---|---|---|
| Layout / Tabs | [`src/app/_layout.tsx`](src/app/_layout.tsx) | Configura navegación por pestañas (`Monitor`, `Historial`, `Alertas`, `Ajustes`), mantiene pantalla despierta (`useKeepAwake`), controla `SplashScreen` y muestra badge de alertas activas. |
| Monitor en Vivo | [`src/app/index.tsx`](src/app/index.tsx) | Pantalla principal con `StatusTopBar`, `CriticalAlertBanner`, `EcgOscilloscopeCard` (AD8232), `Spo2Card` + `PulseCard` (MAX30102 con `BouncingBar`), `TemperatureCard` (MLX90614: valor actual + 2 anteriores), `SimulationScenarioBar` y `PipelineStatusBar`. |
| Historial | [`src/app/history.tsx`](src/app/history.tsx) | Consulta registros de SQLite (`1h` / `Todo`), calcula estadísticas (mín/prom/máx) y renderiza gráficas con `react-native-gifted-charts` + exportación CSV. |
| Alertas | [`src/app/alerts.tsx`](src/app/alerts.tsx) | Registro histórico de `alert_logs` con filtros por severidad y parámetro, listado `FlatList` y exportación CSV de auditoría. |
| Ajustes | [`src/app/settings.tsx`](src/app/settings.tsx) | Configuración de `wsUrl`, perfil clínico (`KANGAROO_NEONATAL` / `CUSTOM`), ajuste fino de umbrales, toggles de audio/háptica/tema oscuro y limpieza/poda de base de datos. |

### 4.3 Componentes Clave (`src/components/`)
- **`vitals/EcgOscilloscopeCard.tsx`**: Osciloscopio SVG con barra de borrado y grilla clínica a 60 FPS usando `requestAnimationFrame` y `Float32Array` aislado para no re-renderizar tarjetas vecinas.
- **`vitals/BouncingBar.tsx`**: Barra pletismográfica / de pulso animada en el hilo UI con `react-native-reanimated` (`useSharedValue`, `withSequence`, `withTiming`) sincronizada al BPM.
- **`vitals/TemperatureCard.tsx`**: Muestra estrictamente la lectura actual de temperatura y las 2 lecturas inmediatamente anteriores.
- **`monitor/StatusTopBar.tsx`**: Selector rápido `SIM` / `LIVE WS`, estado de conexión, RSSI Wi-Fi, batería y silencio rápido de audio.
- **`monitor/PipelineStatusBar.tsx`**: Métricas de diagnóstico en vivo (paquetes recibidos, persistidos, cola pendiente, latencia de evaluación y flush SQLite).

---

## 5. Guía Técnica de Uso

### 5.1 Ejecución en Expo Go (Desarrollo / Pruebas)
1. Asegúrate de que el PC y el celular estén en la **misma red Wi-Fi**.
2. En la raíz del proyecto, inicia el servidor Metro especificando la IP LAN del PC si hay múltiples adaptadores virtuales (WSL/VirtualBox):
   ```bash
   npx expo start --host lan
   # o especificando la IP exacta:
   npx expo start --host 192.168.20.29
   ```
3. Escanea el código QR con la app **Expo Go** en Android/iOS.
   - *Nota Windows*: Si Expo Go muestra `Failed to download remote update`, verifica que el Firewall de Windows permita tráfico TCP entrante en el puerto `8081` (y `19000-19006`).

### 5.2 Uso en Modo Simulación (`SIMULATION`)
- Por defecto la app inicia en modo `SIMULATION` con el perfil **Neonatal (Método Canguro)** (`Temp 36.5–37.5 °C`, `SpO₂ ≥ 92%`, `Pulso 115–165 BPM`).
- En la parte inferior del Monitor aparece la barra de escenarios (`Normal`, `Taquicardia`, `Bradicardia`, `Hipoxia`, `Fiebre`, `Hipotermia`, `Lead Off`) para probar alertas visuales, hápticas, sonoras y el registro en SQLite.

### 5.3 Conexión a la ESP32 Real (`LIVE_WS`)
1. Conecta el teléfono a la red Wi-Fi generada por el **SoftAP de la ESP32**.
2. Abre la app → en la barra superior de **Monitor**, cambia el interruptor de `SIM` a `LIVE WS` (o configúralo desde **Ajustes**).
3. Verifica que la URL WebSocket en **Ajustes** coincida con el servidor de la placa (por defecto `ws://192.168.4.1/ws`).
4. Si la ESP32 deja de enviar paquetes por más de `3.5 s`, la app entrará en `RECONNECTING` automáticamente hasta restablecer el enlace.

### 5.4 Exportación de Datos
- Desde **Historial** o **Alertas**, utiliza los botones de exportación CSV para generar el archivo local en caché y compartirlo por correo, Bluetooth, almacenamiento local o apps instaladas sin requerir internet.

---

## 6. Guía Técnica de Desarrollo

### 6.1 Requisitos y Comandos Principales
- **Node.js** y **npm** instalados.
- **Comandos** (usar siempre `npx expo install` para garantizar compatibilidad con Expo SDK 58):
  ```bash
  npm install
  npx expo install <nuevo-paquete>
  npx expo start              # start the dev server
  npx expo lint               # lint
  npx tsc --noEmit            # typecheck
  npx expo-doctor             # diagnose dependency and config issues
  npx expo install --fix      # fix incompatible package versions
  ```
- **Scripts disponibles (`package.json`)**:
  ```bash
  npm run start      # Inicia Expo CLI (expo start)
  npm run typecheck  # Verificación estricta de TypeScript (tsc --noEmit)
  npm run lint       # Linter de Expo / ESLint (expo lint)
  npx expo-doctor    # Diagnóstico de dependencias y configuración
  ```
- **Fresh Proyect**
  ```bash
  npm run reset-project
  ```

### 6.2 Convenciones y Reglas del Proyecto
- **Continuous Native Generation (CNG)**: No existen carpetas `ios/` ni `android/` editadas manualmente. Toda configuración nativa (plugins, orientación, esquema, tema) vive en `app.json`.
- **Compatibilidad con Expo Go**: No agregar librerías que requieran código nativo personalizado fuera del runtime de Expo Go, a menos que se migre a Development Builds (`eas build`).
- **Enrutamiento**: Toda pantalla vive en `src/app/`. Componentes, hooks, contextos y servicios viven fuera de `src/app/`.
- **Verificación antes de entregar cambios**: Ejecutar siempre `npm run typecheck` y `npm run lint`.

### 6.3 Cómo Extender el Sistema
- **Añadir un nuevo sensor**:
  1. Extender `TelemetryVitals` en [`src/types/telemetry.ts`](src/types/telemetry.ts).
  2. Mapear el campo en `normalizeEspPayload()` en [`src/services/broker/WebSocketTransport.ts`](src/services/broker/WebSocketTransport.ts) y generarlo en [`src/services/broker/SimulationTransport.ts`](src/services/broker/SimulationTransport.ts).
  3. Añadir columna en `telemetry_records` en [`src/db/database.ts`](src/db/database.ts) y actualizar `TelemetryStorageService.ts` + `CsvExporter.ts`.
  4. Crear su componente visual en `src/components/vitals/` y montarlo en `src/app/index.tsx`.
- **Añadir nuevas reglas de alerta**:
  1. Agregar el parámetro en `AlertParameter` (`src/types/alerts.ts`) y umbrales en `VitalThresholds` (`src/types/settings.ts`).
  2. Implementar la evaluación en `AlertEvaluator.evaluate()` (`src/services/alerts/AlertEvaluator.ts`).
