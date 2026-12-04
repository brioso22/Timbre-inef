#include <Arduino.h>
#include <WiFi.h>
#include <Wire.h>
#include <Preferences.h>
#include <BluetoothSerial.h>
#include <esp_gap_bt_api.h>
#include <esp_spp_api.h>
#include <esp_sntp.h>
#include <time.h>
#include <sys/time.h>

// ============================================================================
// CONFIGURACIÓN DE HARDWARE Y TIEMPO
// ============================================================================
static const int RELAY_PIN = 23;      // Bobina del relé del timbre: ÚNICA salida que hace sonar el timbre
static const int LED_PIN = 2;          // LED verde: SOLO emparejamiento BT (parpadeo rápido 60 s; apagado en reposo)
static const int PAIR_BUTTON_PIN = 4;  // Pulsador entre GPIO 4 y GND (INPUT_PULLUP). No mantener al encender.
static const int I2C_SDA_PIN = 21;
static const int I2C_SCL_PIN = 22;
static const bool RELAY_ACTIVE_HIGH = true; // false si tu módulo activa con LOW

// RTC I2C: módulo TinyRTC (DS1307 en 0x68). Con un DS3231 poner RTC_HAS_OSF = true.
static const uint8_t RTC_I2C_ADDR = 0x68;
static const bool RTC_HAS_OSF = false; // DS1307: el registro 0x0F es RAM, no un bit de estado

// El Salvador (UTC-6 sin horario de verano)
static const char* TZ_INFO = "CST6";
static const char* NTP_SERVER_1 = "pool.ntp.org";
static const char* NTP_SERVER_2 = "time.nist.gov";

static const unsigned long NTP_SYNC_INTERVAL_MS = 6UL * 60UL * 60UL * 1000UL;
static const unsigned long NTP_TIMEOUT_MS = 15000UL;
static const unsigned long WIFI_RECONNECT_INTERVAL_MS = 20000UL;
static const unsigned long RTC_CHECK_INTERVAL_MS = 60UL * 60UL * 1000UL;
static const unsigned long MANUAL_ON_MAX_MS = 5UL * 60UL * 1000UL; // "ON" se apaga solo a los 5 min (protege la bobina)
static const time_t MAX_TIME_AGE_SEC = 86400;
static const time_t MIN_VALID_EPOCH = 1735689600; // 2025-01-01 UTC
static const int MAX_ALARMS = 16;
static const char* DEFAULT_ADMIN_PIN = "2026";
static const char* BT_DEVICE_NAME = "Timbre-Escolar-BT";
static const char* BT_PAIR_PIN = "2026";

// Tiempos del pulsador y ventana BT
static const unsigned long PAIR_HOLD_MS = 3000UL;       // 3 s para abrir ventana de emparejamiento
static const unsigned long PAIR_CANCEL_HOLD_MS = 500UL; // 0.5 s para cancelar si ya está abierta
static const unsigned long PAIR_WINDOW_MS = 60000UL;     // 60 s de ventana abierta
static const unsigned long LED_FAST_BLINK_MS = 120UL;
static const unsigned long BUTTON_DEBOUNCE_MS = 35UL;
static const unsigned long BT_GUARD_INTERVAL_MS = 2000UL;
static const int MAX_TRUSTED = 8;
static const int MAX_BONDS_READ = 16;

// ============================================================================
// ESTRUCTURAS Y ESTADO GLOBAL
// ============================================================================
struct AlarmRule {
  bool enabled;
  uint8_t hour;
  uint8_t minute;
  uint16_t pulseSec;
  uint8_t daysMask;
  char specificDate[11];
  long lastTriggeredKey;
};

enum TimeSource { SRC_NINGUNO, SRC_NTP, SRC_TELEFONO, SRC_RTC };
enum RtcState { RTC_NO_DETECTADO, RTC_SIN_HORA, RTC_OK };

Preferences prefs;
BluetoothSerial SerialBT;
String btBuffer = "";
String serialBuffer = "";

AlarmRule alarms[MAX_ALARMS];
String adminPin = DEFAULT_ADMIN_PIN;

String wifiSsid = "";
String wifiPass = "";
unsigned long lastWifiAttemptMs = 0;
bool wifiConnectRequested = false;

bool timeReliable = false;
TimeSource timeSource = SRC_NINGUNO;
time_t lastGoodSyncEpoch = 0;
unsigned long lastNtpAttemptMs = 0;
bool ntpInProgress = false;
volatile bool ntpSyncedFlag = false;
String lastTimeStatusMsg = "SIN_SINCRONIZAR";

RtcState rtcState = RTC_NO_DETECTADO;
time_t rtcLastReadUtc = 0;
unsigned long lastRtcCheckMs = 0;

bool relayOn = false;
bool relayManual = false;
bool relayPulseActive = false;
unsigned long relayPulseEndMs = 0;
String lastEventMessage = "SISTEMA_LISTO";

// Estado Bluetooth
volatile bool pairingOpen = false;
unsigned long pairingEndMs = 0;
uint8_t trusted[MAX_TRUSTED][ESP_BD_ADDR_LEN];
int trustedCount = 0;
volatile bool trustMigrationPending = false;
volatile bool pendingRejectValid = false;
uint8_t pendingReject[ESP_BD_ADDR_LEN];
volatile bool pendingTrustValid = false;
uint8_t pendingTrust[ESP_BD_ADDR_LEN];
volatile bool pendingCloseWindow = false;
volatile bool clientConnected = false;
uint8_t currentClient[ESP_BD_ADDR_LEN];
unsigned long lastBtGuardMs = 0;
portMUX_TYPE trustMux = portMUX_INITIALIZER_UNLOCKED;

// Pulsador GPIO 4
bool btnArmed = false;
int btnLastRaw = HIGH;
int btnStable = HIGH;
unsigned long btnChangeMs = 0;
unsigned long btnPressStartMs = 0;
bool btnFired = false;

// ============================================================================
// UTILIDADES DE CADENA Y HARDWARE
// ============================================================================
String urlDecodeSimple(const String& in) {
  String out = "";
  out.reserve(in.length());
  for (size_t i = 0; i < in.length(); i++) {
    char c = in.charAt(i);
    if (c == '%' && i + 2 < in.length()) {
      String hex = in.substring(i + 1, i + 3);
      char* endPtr = nullptr;
      long val = strtol(hex.c_str(), &endPtr, 16);
      if (endPtr != hex.c_str() && *endPtr == '\0') {
        out += static_cast<char>(val);
        i += 2;
        continue;
      }
    }
    out += c;
  }
  return out;
}

// LED verde (GPIO 2): independiente del relé. Parpadeo rápido = ventana de emparejamiento; apagado en reposo.
void updateLed() {
  if (pairingOpen) {
    digitalWrite(LED_PIN, ((millis() / LED_FAST_BLINK_MS) % 2) ? HIGH : LOW);
  } else {
    digitalWrite(LED_PIN, LOW);
  }
}

// Relé (GPIO 23): única función que mueve la bobina del timbre. No toca el LED.
void setRelayOutput(bool active) {
  uint8_t level = active ? (RELAY_ACTIVE_HIGH ? HIGH : LOW)
                           : (RELAY_ACTIVE_HIGH ? LOW : HIGH);
  digitalWrite(RELAY_PIN, level);
  relayOn = active;
}

// Pulso temporizado del relé (horarios y "Probar"). La hora confiable se exige en processSchedules.
void startRelayPulse(uint16_t seconds) {
  if (seconds == 0) seconds = 2;
  if (seconds > 60) seconds = 60;

  setRelayOutput(true);
  relayManual = false;
  relayPulseActive = true;
  relayPulseEndMs = millis() + (static_cast<unsigned long>(seconds) * 1000UL);
  lastEventMessage = "TIMBRE_ACTIVO:" + String(seconds) + "s";
  Serial.printf("[RELE] Activado por %u s\n", seconds);
}

void updateRelayPulse() {
  if (relayPulseActive && static_cast<long>(millis() - relayPulseEndMs) >= 0) {
    setRelayOutput(false);
    relayPulseActive = false;
    if (relayManual) {
      relayManual = false;
      lastEventMessage = "AUTO_OFF_SEGURIDAD";
    }
    Serial.println("[RELE] Desactivado");
  }
}

// ============================================================================
// PERSISTENCIA NVS
// ============================================================================
void saveConfigToNvs() {
  prefs.begin("timbre_cfg", false);
  prefs.putBytes("alarms", alarms, sizeof(alarms));
  prefs.putString("pin", adminPin);
  prefs.putString("ssid", wifiSsid);
  prefs.putString("pass", wifiPass);
  prefs.end();
}

void loadConfigFromNvs() {
  memset(alarms, 0, sizeof(alarms));
  prefs.begin("timbre_cfg", true);
  if (prefs.getBytesLength("alarms") == sizeof(alarms)) {
    prefs.getBytes("alarms", alarms, sizeof(alarms));
  }
  String savedPin = prefs.getString("pin", DEFAULT_ADMIN_PIN);
  if (savedPin.length() >= 4) adminPin = savedPin;
  wifiSsid = prefs.getString("ssid", "");
  wifiPass = prefs.getString("pass", "");
  prefs.end();
}

// ============================================================================
// RELOJ RTC (I2C SDA=21, SCL=22)
// ============================================================================
static uint8_t bcdToBin(uint8_t v) { return static_cast<uint8_t>((v >> 4) * 10 + (v & 0x0F)); }
static uint8_t binToBcd(uint8_t v) { return static_cast<uint8_t>(((v / 10) << 4) | (v % 10)); }

static long daysFromCivil(int y, unsigned m, unsigned d) {
  y -= (m <= 2) ? 1 : 0;
  const long era = (y >= 0 ? y : y - 399) / 400;
  const unsigned yoe = static_cast<unsigned>(y - era * 400);
  const unsigned doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
  const unsigned doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
  return era * 146097L + static_cast<long>(doe) - 719468L;
}

bool rtcReadRegs(uint8_t reg, uint8_t* buf, uint8_t len) {
  for (int attempt = 0; attempt < 2; attempt++) {
    Wire.beginTransmission(RTC_I2C_ADDR);
    Wire.write(reg);
    if (Wire.endTransmission() != 0) continue;
    if (Wire.requestFrom(RTC_I2C_ADDR, static_cast<size_t>(len), true) != len) continue;
    for (uint8_t i = 0; i < len; i++) buf[i] = static_cast<uint8_t>(Wire.read());
    return true;
  }
  return false;
}

bool rtcWriteRegs(uint8_t reg, const uint8_t* buf, uint8_t len) {
  Wire.beginTransmission(RTC_I2C_ADDR);
  Wire.write(reg);
  for (uint8_t i = 0; i < len; i++) Wire.write(buf[i]);
  return Wire.endTransmission() == 0;
}

bool rtcRead(time_t& outUtc) {
  uint8_t r[7];
  if (!rtcReadRegs(0x00, r, sizeof(r))) {
    rtcState = RTC_NO_DETECTADO;
    return false;
  }
  bool lostPower = (r[0] & 0x80) != 0;
  if (RTC_HAS_OSF) {
    uint8_t status = 0;
    if (rtcReadRegs(0x0F, &status, 1) && (status & 0x80)) lostPower = true;
  }

  int sec = bcdToBin(r[0] & 0x7F);
  int min = bcdToBin(r[1] & 0x7F);
  int hour = (r[2] & 0x40) ? (bcdToBin(r[2] & 0x1F) % 12 + ((r[2] & 0x20) ? 12 : 0)) : bcdToBin(r[2] & 0x3F);
  int day = bcdToBin(r[4] & 0x3F);
  int month = bcdToBin(r[5] & 0x1F);
  int year = 2000 + bcdToBin(r[6]);

  bool fieldsOk = sec <= 59 && min <= 59 && hour <= 23 && day >= 1 && day <= 31 &&
                  month >= 1 && month <= 12 && year >= 2025 && year <= 2099;
  if (lostPower || !fieldsOk) {
    rtcState = RTC_SIN_HORA;
    return false;
  }

  time_t utc = static_cast<time_t>(daysFromCivil(year, month, day) * 86400L + hour * 3600L + min * 60L + sec);
  if (utc < MIN_VALID_EPOCH) {
    rtcState = RTC_SIN_HORA;
    return false;
  }
  rtcState = RTC_OK;
  rtcLastReadUtc = utc;
  outUtc = utc;
  return true;
}

bool rtcWrite(time_t utc) {
  struct tm t;
  if (!gmtime_r(&utc, &t)) return false;
  uint8_t r[7];
  r[0] = binToBcd(t.tm_sec) & 0x7F;
  r[1] = binToBcd(t.tm_min);
  r[2] = binToBcd(t.tm_hour);
  r[3] = binToBcd(t.tm_wday + 1);
  r[4] = binToBcd(t.tm_mday);
  r[5] = binToBcd(t.tm_mon + 1);
  r[6] = binToBcd((t.tm_year + 1900) - 2000);
  if (!rtcWriteRegs(0x00, r, sizeof(r))) {
    rtcState = RTC_NO_DETECTADO;
    return false;
  }
  if (RTC_HAS_OSF) {
    uint8_t ctrl = 0;
    if (rtcReadRegs(0x0E, &ctrl, 1) && (ctrl & 0x80)) {
      ctrl &= 0x7F;
      rtcWriteRegs(0x0E, &ctrl, 1);
    }
    uint8_t status = 0;
    if (rtcReadRegs(0x0F, &status, 1)) {
      status &= 0x7F;
      rtcWriteRegs(0x0F, &status, 1);
    }
  }
  rtcState = RTC_OK;
  rtcLastReadUtc = utc;
  return true;
}

void applySystemTime(time_t utc) {
  struct timeval tv;
  tv.tv_sec = utc;
  tv.tv_usec = 0;
  settimeofday(&tv, nullptr);
  setenv("TZ", TZ_INFO, 1);
  tzset();
}

bool loadTimeFromRtc(bool announce) {
  time_t utc = 0;
  if (!rtcRead(utc)) return false;
  applySystemTime(utc);
  timeSource = SRC_RTC;
  lastGoodSyncEpoch = utc;
  if (announce) lastEventMessage = "HORA_DESDE_RTC";
  return true;
}

const char* timeSourceName() {
  switch (timeSource) {
    case SRC_NTP: return "NTP";
    case SRC_TELEFONO: return "TELEFONO";
    case SRC_RTC: return "RTC";
    default: return "NINGUNO";
  }
}

const char* rtcStateName() {
  switch (rtcState) {
    case RTC_OK: return "OK";
    case RTC_SIN_HORA: return "SIN_HORA";
    default: return "NO_DETECTADO";
  }
}

// ============================================================================
// WI-FI & NTP
// ============================================================================
void startWifiConnect() {
  if (wifiSsid.length() == 0) return;
  WiFi.mode(WIFI_STA);
  WiFi.disconnect(false);
  WiFi.begin(wifiSsid.c_str(), wifiPass.c_str());
  lastWifiAttemptMs = millis();
  wifiConnectRequested = true;
}

void clearWifiConfig() {
  wifiSsid = "";
  wifiPass = "";
  wifiConnectRequested = false;
  WiFi.disconnect(true);
  WiFi.mode(WIFI_OFF);
  lastEventMessage = "WIFI_BORRADO";
  saveConfigToNvs();
}

bool getLocalDateTime(struct tm& outTm, time_t& outNow) {
  time(&outNow);
  if (outNow < MIN_VALID_EPOCH) return false;
  if (!localtime_r(&outNow, &outTm)) return false;
  if ((outTm.tm_year + 1900) < 2025) return false;
  return true;
}

void evaluateTimeReliability() {
  struct tm tmNow;
  time_t nowEpoch = 0;
  if (!getLocalDateTime(tmNow, nowEpoch)) {
    timeReliable = false;
    timeSource = SRC_NINGUNO;
    lastTimeStatusMsg = "SIN_HORA_VALIDA";
    return;
  }
  bool fresh = lastGoodSyncEpoch > 0 && (nowEpoch - lastGoodSyncEpoch) <= MAX_TIME_AGE_SEC &&
               (nowEpoch + 60) >= lastGoodSyncEpoch;
  if (fresh && timeSource != SRC_NINGUNO) {
    timeReliable = true;
    lastTimeStatusMsg = (timeSource == SRC_NTP) ? "NTP_OK"
                      : (timeSource == SRC_TELEFONO) ? "HORA_TELEFONO_OK" : "RTC_OK";
    return;
  }
  if (rtcState == RTC_OK) {
    timeReliable = true;
    timeSource = SRC_RTC;
    lastTimeStatusMsg = "RTC_OK";
    return;
  }
  timeReliable = false;
  lastTimeStatusMsg = (lastGoodSyncEpoch > 0) ? "HORA_DESACTUALIZADA" : "SIN_SINCRONIZAR";
}

void onSntpSynced(struct timeval* tv) { (void)tv; ntpSyncedFlag = true; }

bool beginNtpSync(bool forceNow) {
  unsigned long nowMs = millis();
  if (!forceNow && lastNtpAttemptMs != 0 && (nowMs - lastNtpAttemptMs) < NTP_SYNC_INTERVAL_MS) return true;
  if (WiFi.status() != WL_CONNECTED) return false;
  lastNtpAttemptMs = nowMs;
  ntpInProgress = true;
  ntpSyncedFlag = false;
  esp_sntp_set_time_sync_notification_cb(onSntpSynced);
  configTzTime(TZ_INFO, NTP_SERVER_1, NTP_SERVER_2);
  return true;
}

void pollNtpSync() {
  if (ntpSyncedFlag) {
    ntpSyncedFlag = false;
    ntpInProgress = false;
    struct tm tmNow;
    time_t nowEpoch = 0;
    if (getLocalDateTime(tmNow, nowEpoch)) {
      lastGoodSyncEpoch = nowEpoch;
      timeSource = SRC_NTP;
      rtcWrite(nowEpoch);
    }
  } else if (ntpInProgress && millis() - lastNtpAttemptMs > NTP_TIMEOUT_MS) {
    ntpInProgress = false;
    lastEventMessage = timeReliable ? "ALERTA:SIN_NTP_USANDO_RESPALDO" : "ALERTA:SIN_NTP";
  }
  evaluateTimeReliability();
}

void maintainRtc(bool force) {
  if (!force && (millis() - lastRtcCheckMs) < RTC_CHECK_INTERVAL_MS) return;
  lastRtcCheckMs = millis();
  struct tm tmNow;
  time_t nowEpoch = 0;
  bool sysValid = getLocalDateTime(tmNow, nowEpoch);
  bool externalFresh = sysValid && (timeSource == SRC_NTP || timeSource == SRC_TELEFONO) &&
                       (nowEpoch - lastGoodSyncEpoch) <= MAX_TIME_AGE_SEC;
  time_t rtcUtc = 0;
  bool rtcValid = rtcRead(rtcUtc);
  if (rtcValid && (!sysValid || !externalFresh)) {
    loadTimeFromRtc(!sysValid);
  } else if (!rtcValid && rtcState == RTC_SIN_HORA && externalFresh) {
    rtcWrite(nowEpoch);
  }
  evaluateTimeReliability();
}

void updateWifiAndAutoNtp() {
  unsigned long nowMs = millis();
  if (wifiSsid.length() > 0 && WiFi.status() != WL_CONNECTED) {
    if (nowMs - lastWifiAttemptMs >= WIFI_RECONNECT_INTERVAL_MS) startWifiConnect();
  }
  if (wifiConnectRequested && WiFi.status() == WL_CONNECTED) {
    wifiConnectRequested = false;
    beginNtpSync(true);
  }
  if (WiFi.status() == WL_CONNECTED) beginNtpSync(false);
}

bool setEpochFromPhone(time_t phoneEpoch) {
  if (phoneEpoch < MIN_VALID_EPOCH) return false;
  applySystemTime(phoneEpoch);
  lastGoodSyncEpoch = phoneEpoch;
  timeSource = SRC_TELEFONO;
  ntpInProgress = false;
  rtcWrite(phoneEpoch);
  evaluateTimeReliability();
  return true;
}

// ============================================================================
// BLUETOOTH & GESTIÓN DE EMPAREJAMIENTO
// ============================================================================
bool isTrusted(const uint8_t* addr) {
  bool found = false;
  portENTER_CRITICAL(&trustMux);
  for (int i = 0; i < trustedCount && !found; i++) {
    found = (memcmp(trusted[i], addr, ESP_BD_ADDR_LEN) == 0);
  }
  portEXIT_CRITICAL(&trustMux);
  return found;
}

void saveTrusted() {
  prefs.begin("timbre_bt", false);
  prefs.putBytes("list", trusted, sizeof(trusted));
  prefs.putInt("count", trustedCount);
  prefs.end();
}

bool loadTrusted() {
  memset(trusted, 0, sizeof(trusted));
  trustedCount = 0;
  prefs.begin("timbre_bt", true);
  bool exists = prefs.isKey("count");
  if (exists && prefs.getBytesLength("list") == sizeof(trusted)) {
    prefs.getBytes("list", trusted, sizeof(trusted));
    trustedCount = constrain(prefs.getInt("count", 0), 0, MAX_TRUSTED);
  }
  prefs.end();
  return exists;
}

void addTrusted(const uint8_t* addr) {
  if (isTrusted(addr)) return;
  portENTER_CRITICAL(&trustMux);
  if (trustedCount >= MAX_TRUSTED) {
    memmove(trusted[0], trusted[1], (MAX_TRUSTED - 1) * ESP_BD_ADDR_LEN);
    trustedCount = MAX_TRUSTED - 1;
  }
  memcpy(trusted[trustedCount++], addr, ESP_BD_ADDR_LEN);
  portEXIT_CRITICAL(&trustMux);
  saveTrusted();
}

int readBonds(esp_bd_addr_t* list) {
  int n = esp_bt_gap_get_bond_device_num();
  if (n <= 0) return 0;
  if (n > MAX_BONDS_READ) n = MAX_BONDS_READ;
  if (esp_bt_gap_get_bond_device_list(&n, list) != ESP_OK) return 0;
  return n;
}

void trustAllBondedNow() {
  esp_bd_addr_t bonds[MAX_BONDS_READ];
  int n = readBonds(bonds);
  for (int i = 0; i < n; i++) addTrusted(bonds[i]);
}

void applyScanMode() {
  esp_bt_gap_set_scan_mode(ESP_BT_CONNECTABLE,
                           pairingOpen ? ESP_BT_GENERAL_DISCOVERABLE : ESP_BT_NON_DISCOVERABLE);
}

void openPairingWindow() {
  pairingOpen = true;
  pairingEndMs = millis() + PAIR_WINDOW_MS;
  applyScanMode();
  lastEventMessage = "EMPAREJAMIENTO_ABIERTO";
  Serial.println("[BT] Ventana abierta (60 s) - LED parpadeando");
}

void closePairingWindow() {
  trustAllBondedNow();
  pairingOpen = false;
  applyScanMode();
  updateLed();
  lastEventMessage = "EMPAREJAMIENTO_CERRADO";
  Serial.println("[BT] Ventana cerrada - LED normal");
}

// Corre en la tarea de Bluetooth: solo marca banderas; el trabajo pesado (NVS, GAP) se hace en loop().
void onSppEvent(esp_spp_cb_event_t event, esp_spp_cb_param_t* param) {
  if (event == ESP_SPP_INIT_EVT) {
    applyScanMode();
  } else if (event == ESP_SPP_SRV_OPEN_EVT && param->srv_open.status == ESP_SPP_SUCCESS) {
    const uint8_t* addr = param->srv_open.rem_bda;
    if (pairingOpen) {
      memcpy(pendingTrust, addr, ESP_BD_ADDR_LEN);
      pendingTrustValid = true;
      pendingCloseWindow = true; // teléfono emparejado: se cierra la ventana desde loop()
    } else if (!trustMigrationPending && !isTrusted(addr)) {
      // Teléfono NO emparejado con el pulsador: se corta antes de que pueda enviar órdenes.
      esp_spp_disconnect(param->srv_open.handle);
      memcpy(pendingReject, addr, ESP_BD_ADDR_LEN);
      pendingRejectValid = true;
      return;
    }
    memcpy(currentClient, addr, ESP_BD_ADDR_LEN);
    clientConnected = true;
  } else if (event == ESP_SPP_CLOSE_EVT) {
    clientConnected = false;
  }
}

// Olvida todos los teléfonos menos el conectado ahora; guardBluetooth() borra los vínculos ajenos.
void resetTrustedKeepingCurrent() {
  portENTER_CRITICAL(&trustMux);
  trustedCount = 0;
  memset(trusted, 0, sizeof(trusted));
  portEXIT_CRITICAL(&trustMux);
  if (clientConnected) addTrusted(currentClient);
  saveTrusted();
}

void updatePairButton() {
  unsigned long nowMs = millis();
  int raw = digitalRead(PAIR_BUTTON_PIN);
  if (raw != btnLastRaw) {
    btnLastRaw = raw;
    btnChangeMs = nowMs;
  }
  if (nowMs - btnChangeMs < BUTTON_DEBOUNCE_MS) return;
  if (raw != btnStable) {
    btnStable = raw;
    if (btnStable == LOW) {
      btnPressStartMs = nowMs;
      btnFired = false;
    }
  }
  if (!btnArmed) {
    if (btnStable == HIGH) {
      btnArmed = true;
      Serial.println("[BTN] GPIO 4 listo (activo en LOW a GND)");
    }
    return;
  }

  if (btnStable == LOW && !btnFired) {
    unsigned long holdTime = nowMs - btnPressStartMs;
    if (pairingOpen && holdTime >= PAIR_CANCEL_HOLD_MS) {
      btnFired = true;
      closePairingWindow();
    } else if (!pairingOpen && holdTime >= PAIR_HOLD_MS) {
      btnFired = true;
      openPairingWindow();
    }
  }
}

void updatePairingWindow() {
  if (pairingOpen && static_cast<long>(millis() - pairingEndMs) >= 0) {
    closePairingWindow();
  }
  updateLed();
}

void guardBluetooth() {
  if (pendingTrustValid) {
    pendingTrustValid = false;
    addTrusted(pendingTrust);
  }
  if (pendingCloseWindow) {
    pendingCloseWindow = false;
    if (pairingOpen) closePairingWindow();
  }
  if (pendingRejectValid) {
    pendingRejectValid = false;
    esp_bt_gap_remove_bond_device(pendingReject);
    lastEventMessage = "BT_RECHAZADO";
  }

  if (millis() - lastBtGuardMs < BT_GUARD_INTERVAL_MS) return;
  lastBtGuardMs = millis();

  if (trustMigrationPending) {
    trustAllBondedNow();
    saveTrusted();
    trustMigrationPending = false;
    return;
  }

  esp_bd_addr_t bonds[MAX_BONDS_READ];
  int n = readBonds(bonds);
  for (int i = 0; i < n; i++) {
    if (pairingOpen) {
      addTrusted(bonds[i]);
    } else if (!isTrusted(bonds[i])) {
      esp_bt_gap_remove_bond_device(bonds[i]);
      lastEventMessage = "BT_RECHAZADO";
    }
  }
}

// ============================================================================
// CALENDARIO Y DISPARO AUTOMÁTICO
// ============================================================================
bool alarmMatchesDate(const AlarmRule& rule, const struct tm& tmNow) {
  if (!rule.enabled) return false;
  char dateBuf[11];
  snprintf(dateBuf, sizeof(dateBuf), "%04d-%02d-%02d", tmNow.tm_year + 1900, tmNow.tm_mon + 1, tmNow.tm_mday);
  bool hasDate = (rule.specificDate[0] != '\0');
  bool hasDays = (rule.daysMask != 0);

  if (hasDate && hasDays) return (strcmp(rule.specificDate, dateBuf) == 0) && ((rule.daysMask & (1U << tmNow.tm_wday)) != 0);
  if (hasDate) return (strcmp(rule.specificDate, dateBuf) == 0);
  if (hasDays) return ((rule.daysMask & (1U << tmNow.tm_wday)) != 0);
  return false;
}

// Minutos desde 1970: cabe en 32 bits (la fórmula anterior AAAAMMDDhhmm desbordaba un long de 32 bits).
long makeMinuteKey(time_t nowEpoch) {
  return static_cast<long>(nowEpoch / 60);
}

void processSchedules() {
  struct tm tmNow;
  time_t nowEpoch = 0;
  if (!getLocalDateTime(tmNow, nowEpoch)) return;

  long nowSecOfDay = (tmNow.tm_hour * 3600L) + (tmNow.tm_min * 60L) + tmNow.tm_sec;
  long minuteKey = makeMinuteKey(nowEpoch);

  for (int i = 0; i < MAX_ALARMS; i++) {
    if (!alarmMatchesDate(alarms[i], tmNow)) continue;
    long targetSecOfDay = (alarms[i].hour * 3600L) + (alarms[i].minute * 60L);

    if (nowSecOfDay >= targetSecOfDay && nowSecOfDay < (targetSecOfDay + 60L)) {
      if (alarms[i].lastTriggeredKey != minuteKey) {
        alarms[i].lastTriggeredKey = minuteKey;
        if (!timeReliable) {
          lastEventMessage = "BLOQUEADA#" + String(i) + ":SIN_HORA_CONFIABLE";
        } else {
          startRelayPulse(alarms[i].pulseSec);
        }
      }
    }
  }
}

// ============================================================================
// COMANDOS POR BLUETOOTH / SERIAL
// ============================================================================
String formatLocal(time_t epoch) {
  struct tm t;
  char buf[24] = "NO_SET";
  if (epoch >= MIN_VALID_EPOCH && localtime_r(&epoch, &t)) {
    snprintf(buf, sizeof(buf), "%04d-%02d-%02d %02d:%02d:%02d",
             t.tm_year + 1900, t.tm_mon + 1, t.tm_mday, t.tm_hour, t.tm_min, t.tm_sec);
  }
  return String(buf);
}

String buildStatusLine() {
  time_t rtcUtc = 0;
  bool rtcValid = rtcRead(rtcUtc);
  struct tm tmNow;
  time_t nowEpoch = 0;
  if (!getLocalDateTime(tmNow, nowEpoch) && rtcValid) loadTimeFromRtc(true);
  evaluateTimeReliability();
  bool sysValid = getLocalDateTime(tmNow, nowEpoch);

  bool wifiOk = (WiFi.status() == WL_CONNECTED);
  String ipStr = wifiOk ? WiFi.localIP().toString() : "0.0.0.0";
  String ssidStr = (wifiSsid.length() > 0) ? wifiSsid : "NONE";

  String alarmList = "";
  for (int i = 0; i < MAX_ALARMS; i++) {
    if (alarms[i].enabled || alarms[i].specificDate[0] != '\0' || alarms[i].daysMask != 0) {
      if (alarmList.length() > 0) alarmList += ",";
      alarmList += String(i) + ":" + (alarms[i].enabled ? "1" : "0") + "@" +
                   String(alarms[i].hour) + ":" + String(alarms[i].minute) +
                   "(" + String(alarms[i].pulseSec) + "s,d=" + String(alarms[i].daysMask) +
                   ",dt=" + (alarms[i].specificDate[0] ? String(alarms[i].specificDate) : "-") + ")";
    }
  }
  if (alarmList.length() == 0) alarmList = "NINGUNA";

  long relayLeftMs = relayPulseActive ? static_cast<long>(relayPulseEndMs - millis()) : 0;
  long relayLeft = (relayLeftMs > 0) ? (relayLeftMs + 999) / 1000 : 0;
  long pairLeftMs = pairingOpen ? static_cast<long>(pairingEndMs - millis()) : 0;
  long pairLeft = (pairLeftMs > 0) ? (pairLeftMs + 999) / 1000 : 0;

  String line = "OK|STATUS|WIFI=" + String(wifiOk ? "1" : "0") +
                "|SSID=" + ssidStr + "|IP=" + ipStr;
  if (wifiOk) line += "|RSSI=" + String(WiFi.RSSI());
  line += "|TIME=" + (sysValid ? formatLocal(nowEpoch) : String("NO_SET")) +
          "|EPOCH=" + String(sysValid ? static_cast<long>(nowEpoch) : 0L) +
          "|RELIABLE=" + String(timeReliable ? "1" : "0") +
          "|TSRC=" + String(timeSourceName()) +
          "|TSTAT=" + lastTimeStatusMsg +
          "|RTC=" + String(rtcStateName()) +
          "|RTC_TIME=" + (rtcValid ? formatLocal(rtcUtc) : String("NO_SET")) +
          "|RELAY=" + String(relayOn ? "1" : "0") +
          "|RELAY_LEFT=" + String(relayLeft) +
          "|PAIR=" + String(pairingOpen ? "1" : "0") +
          "|PAIR_LEFT=" + String(pairLeft) +
          "|BT_TRUSTED=" + String(trustedCount) +
          "|EVT=" + lastEventMessage +
          "|ALARMS=" + alarmList;
  return line;
}

String handleCommand(const String& rawLine) {
  String line = rawLine;
  line.trim();
  if (line.length() == 0) return "";

  String parts[9];
  int partCount = 0;
  int startIdx = 0;
  while (partCount < 9) {
    int sepIdx = line.indexOf('|', startIdx);
    if (sepIdx == -1) {
      parts[partCount++] = line.substring(startIdx);
      break;
    }
    parts[partCount++] = line.substring(startIdx, sepIdx);
    startIdx = sepIdx + 1;
  }

  String cmd = parts[0];
  cmd.toUpperCase();

  // Relé GPIO 23. Solo llega aquí desde un teléfono emparejado con el pulsador o por USB.
  // "ON" queda encendido hasta "OFF" o, por seguridad de la bobina, hasta 5 minutos.
  if (cmd == "ON" || cmd == "1") {
    setRelayOutput(true);
    relayManual = true;
    relayPulseActive = true;
    relayPulseEndMs = millis() + MANUAL_ON_MAX_MS;
    lastEventMessage = "MANUAL_ON";
    return "OK|RELE_ON";
  }
  if (cmd == "OFF" || cmd == "0") {
    setRelayOutput(false);
    relayManual = false;
    relayPulseActive = false;
    lastEventMessage = "MANUAL_OFF";
    return "OK|RELE_OFF";
  }

  String pin = (partCount >= 2) ? parts[1] : "";
  if (pin != adminPin) return "ERR|AUTH_INVALIDA";

  if (cmd == "PING") return "OK|PONG";
  if (cmd == "STATUS") return buildStatusLine();

  if (cmd == "SET_WIFI" && partCount >= 4) {
    String decodedSsid = urlDecodeSimple(parts[2]);
    String decodedPass = urlDecodeSimple(parts[3]);
    decodedSsid.trim();
    if (decodedSsid.length() == 0 || decodedSsid.length() > 32) return "ERR|SSID_INVALIDO";
    wifiSsid = decodedSsid;
    wifiPass = decodedPass;
    saveConfigToNvs();
    startWifiConnect();
    return "OK|WIFI_GUARDADO_CONECTANDO";
  }

  if (cmd == "CLEAR_WIFI") {
    clearWifiConfig();
    return "OK|WIFI_BORRADO";
  }

  if (cmd == "SYNC_NTP") {
    if (!beginNtpSync(true)) return "ERR|NO_WIFI";
    return "OK|NTP_SOLICITADO";
  }

  if (cmd == "SET_TIME" && partCount >= 3) {
    long ep = parts[2].toInt();
    if (setEpochFromPhone(static_cast<time_t>(ep))) {
      processSchedules();
      return (rtcState == RTC_OK) ? "OK|HORA_ACTUALIZADA" : "OK|HORA_ACTUALIZADA_SIN_RTC";
    }
    return "ERR|EPOCH_INVALIDO";
  }

  // Prueba manual: relé GPIO 23 durante 1..60 s, sin depender de la hora.
  if (cmd == "TEST_PULSE") {
    long secs = (partCount >= 3) ? parts[2].toInt() : 2;
    if (secs < 1) secs = 2;
    if (secs > 60) secs = 60;
    startRelayPulse(static_cast<uint16_t>(secs));
    return "OK|PULSO_INICIADO";
  }

  if (cmd == "BT_RESET") {
    resetTrustedKeepingCurrent();
    return "OK|BT_RESET";
  }

  if (cmd == "SET_ALARM" && partCount >= 9) {
    int idx = parts[2].toInt();
    int en = parts[3].toInt();
    int hr = parts[4].toInt();
    int mn = parts[5].toInt();
    int ps = parts[6].toInt();
    int dm = parts[7].toInt();
    String dt = parts[8];

    if (idx < 0 || idx >= MAX_ALARMS) return "ERR|ID_INVALIDO";
    if (hr < 0 || hr > 23 || mn < 0 || mn > 59) return "ERR|HORA_INVALIDA";
    if (ps < 1 || ps > 60) ps = 2;

    alarms[idx].enabled = (en != 0);
    alarms[idx].hour = static_cast<uint8_t>(hr);
    alarms[idx].minute = static_cast<uint8_t>(mn);
    alarms[idx].pulseSec = static_cast<uint16_t>(ps);
    alarms[idx].daysMask = static_cast<uint8_t>(dm & 0x7F);

    if (dt == "NONE" || dt == "-" || dt.length() == 0) {
      alarms[idx].specificDate[0] = '\0';
    } else if (dt.length() == 10) {
      dt.toCharArray(alarms[idx].specificDate, sizeof(alarms[idx].specificDate));
    } else {
      return "ERR|FECHA_INVALIDA";
    }

    saveConfigToNvs();
    return "OK|ALARMA_GUARDADA";
  }

  if (cmd == "DEL_ALARM" && partCount >= 3) {
    int idx = parts[2].toInt();
    if (idx < 0 || idx >= MAX_ALARMS) return "ERR|ID_INVALIDO";
    memset(&alarms[idx], 0, sizeof(AlarmRule));
    saveConfigToNvs();
    return "OK|ALARMA_ELIMINADA";
  }

  if (cmd == "SET_PIN" && partCount >= 3) {
    if (parts[2].length() < 4) return "ERR|PIN_CORTO";
    if (parts[2].length() > 16) return "ERR|PIN_LARGO";
    for (size_t i = 0; i < parts[2].length(); i++) {
      if (!isDigit(parts[2].charAt(i))) return "ERR|PIN_SOLO_NUMEROS";
    }
    adminPin = parts[2];
    saveConfigToNvs();
    return "OK|PIN_ACTUALIZADO";
  }

  return "ERR|COMANDO_DESCONOCIDO";
}

void readStreamLines(Stream& io, String& buf, bool echoToSerial) {
  // Responde por el mismo canal por el que llegó la orden (BT o USB).
  while (io.available() > 0) {
    char c = static_cast<char>(io.read());
    if (c == '\n') {
      String resp = handleCommand(buf);
      buf = "";
      if (resp.length() > 0) {
        io.println(resp);
        if (echoToSerial) Serial.println("[RESP] " + resp);
      }
    } else if (c != '\r') {
      buf += c;
      if (buf.length() > 256) buf = "";
    }
  }
}

// ============================================================================
// SETUP & LOOP
// ============================================================================
void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  setRelayOutput(false);          // relé en reposo lo antes posible
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);     // LED solo para emparejamiento
  pinMode(PAIR_BUTTON_PIN, INPUT_PULLUP);

  btnLastRaw = btnStable = digitalRead(PAIR_BUTTON_PIN);
  btnChangeMs = millis();
  btnArmed = (btnStable == HIGH); // GPIO 4 presionado al encender: se ignora hasta soltarlo
  if (!btnArmed) Serial.println("[BTN] GPIO 4 presionado al arrancar: suéltalo");

  setenv("TZ", TZ_INFO, 1);
  tzset();

  loadConfigFromNvs();

  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  Wire.setClock(100000);
  if (!loadTimeFromRtc(true)) {
    Serial.printf("[RTC] %s\n", rtcState == RTC_NO_DETECTADO ? "No detectado (SDA=21, SCL=22)"
                                                             : "Sin hora valida (sin pila?)");
  }
  lastRtcCheckMs = millis();
  evaluateTimeReliability();

  trustMigrationPending = !loadTrusted();

  // PIN legacy fijo 2026: setPin() guarda el PIN que la librería responde al teléfono
  // (antes de begin) y lo registra en la pila GAP (después de begin, ya iniciada).
  SerialBT.register_callback(onSppEvent);
  SerialBT.disableSSP();
  SerialBT.setPin(BT_PAIR_PIN, strlen(BT_PAIR_PIN));
  if (!SerialBT.begin(BT_DEVICE_NAME)) {
    Serial.println("[BT] Error al iniciar BluetoothSerial");
  } else {
    SerialBT.setPin(BT_PAIR_PIN, strlen(BT_PAIR_PIN));
    applyScanMode(); // invisible para teléfonos nuevos hasta usar el pulsador
    Serial.printf("[BT] Iniciado como '%s' (emparejar: mantener GPIO 4 durante 3 s)\n", BT_DEVICE_NAME);
  }

  if (wifiSsid.length() > 0) startWifiConnect();

  Serial.println("[SISTEMA] Listo");
}

void loop() {
  updatePairButton();
  updatePairingWindow();
  guardBluetooth();
  updateRelayPulse();
  updateWifiAndAutoNtp();
  pollNtpSync();
  maintainRtc(false);
  processSchedules();

  readStreamLines(SerialBT, btBuffer, true);
  readStreamLines(Serial, serialBuffer, false);
  delay(5);
}
