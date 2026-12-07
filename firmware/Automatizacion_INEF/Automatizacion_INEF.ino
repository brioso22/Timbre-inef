#include <Arduino.h>
#include <WiFi.h>
#include <Wire.h>
#include <Preferences.h>
#include <BluetoothSerial.h>
#include <esp_gap_bt_api.h>
#include <esp_sntp.h>
#include <time.h>
#include <sys/time.h>

// ============================================================================
// CONFIGURACIÓN DE HARDWARE Y TIEMPO (ESP32)
// ============================================================================
static const int RELAY_PIN = 23;
static const int I2C_SDA_PIN = 21;
static const int I2C_SCL_PIN = 22;
static const bool RELAY_ACTIVE_HIGH = true; // false si activa con LOW

// RTC I2C (DS3231 / DS1307 en 0x68)
static const uint8_t RTC_I2C_ADDR = 0x68;
static const bool RTC_HAS_OSF = true;

// El Salvador (UTC-6)
static const char* TZ_INFO = "CST6";
static const char* NTP_SERVER_1 = "pool.ntp.org";
static const char* NTP_SERVER_2 = "time.nist.gov";

static const unsigned long NTP_SYNC_INTERVAL_MS = 6UL * 60UL * 60UL * 1000UL;  // con éxito: cada 6 h
static const unsigned long NTP_RETRY_INTERVAL_MS = 15UL * 60UL * 1000UL;     // si falló: reintento cada 15 min
static const unsigned long FAULT_CHECK_INTERVAL_MS = 60UL * 1000UL;          // revisión de fallas cada minuto
static const unsigned long NTP_TIMEOUT_MS = 15000UL;
static const unsigned long WIFI_RECONNECT_INTERVAL_MS = 5UL * 60UL * 1000UL; // 5 MINUTOS DE REINTENTO
static const unsigned long RTC_CHECK_INTERVAL_MS = 60UL * 60UL * 1000UL;
static const time_t MAX_TIME_AGE_SEC = 86400;
static const time_t MIN_VALID_EPOCH = 1735689600; // 2025-01-01 UTC
static const time_t MAX_VALID_EPOCH = 4102444800; // 2100-01-01 UTC
static const int MAX_ALARMS = 16;
static const char* DEFAULT_ADMIN_PIN = "2026";
static const char* BT_DEVICE_NAME = "Timbre-Escolar-BT";
static const char* BT_PAIR_PIN = "2026";

// ============================================================================
// ESTRUCTURAS Y ESTADO GLOBAL
// ============================================================================
struct AlarmRule {
  bool enabled;
  uint8_t hour;
  uint8_t minute;
  uint16_t pulseSec;
  uint8_t daysMask;      // Bit 0 = Dom .. Bit 6 = Sab
  char specificDate[11]; // "YYYY-MM-DD" o ""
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
bool ntpFailed = false;          // último intento NTP sin respuesta
time_t lastNtpOkEpoch = 0;       // última sincronización NTP correcta (se informa como NTP_LAST)
String lastFaults = "";          // fallas graves ya avisadas a la app
unsigned long lastFaultCheckMs = 0;
String lastTimeStatusMsg = "SIN_SINCRONIZAR";

RtcState rtcState = RTC_NO_DETECTADO;
time_t rtcLastReadUtc = 0;
unsigned long lastRtcCheckMs = 0;

bool relayOn = false;
bool relayPulseActive = false;
unsigned long relayPulseEndMs = 0;
String lastEventMessage = "SISTEMA_LISTO";

// ============================================================================
// UTILIDADES DE CADENA Y RELÉ (GPIO 23)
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

void setRelayOutput(bool active) {
  uint8_t level = active ? (RELAY_ACTIVE_HIGH ? HIGH : LOW)
                           : (RELAY_ACTIVE_HIGH ? LOW : HIGH);
  digitalWrite(RELAY_PIN, level);
  relayOn = active;
}

void startRelayPulse(uint16_t seconds) {
  if (!timeReliable) {
    lastEventMessage = "BLOQUEADO:SIN_HORA_CONFIABLE";
    return;
  }
  if (seconds == 0) seconds = 2;
  if (seconds > 60) seconds = 60;

  setRelayOutput(true);
  relayPulseActive = true;
  relayPulseEndMs = millis() + (static_cast<unsigned long>(seconds) * 1000UL);
  lastEventMessage = "TIMBRE_ACTIVO:" + String(seconds) + "s";
  Serial.printf("[RELE] Activado por %u s\n", seconds);
}

void updateRelayPulse() {
  if (relayPulseActive && static_cast<long>(millis() - relayPulseEndMs) >= 0) {
    setRelayOutput(false);
    relayPulseActive = false;
    Serial.println("[RELE] Desactivado");
  }
}

// ============================================================================
// PERSISTENCIA EN NVS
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
  int hour;
  if (r[2] & 0x40) {
    hour = bcdToBin(r[2] & 0x1F) % 12 + ((r[2] & 0x20) ? 12 : 0);
  } else {
    hour = bcdToBin(r[2] & 0x3F);
  }
  int day = bcdToBin(r[4] & 0x3F);
  int month = bcdToBin(r[5] & 0x1F);
  int year = 2000 + bcdToBin(r[6]);

  bool fieldsOk = sec <= 59 && min <= 59 && hour <= 23 && day >= 1 && day <= 31 &&
                  month >= 1 && month <= 12 && year >= 2025 && year <= 2099;
  if (lostPower || !fieldsOk) {
    rtcState = RTC_SIN_HORA;
    return false;
  }

  time_t utc = static_cast<time_t>(daysFromCivil(year, month, day) * 86400L +
                                   hour * 3600L + min * 60L + sec);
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
// WI-FI, RELOJ Y NTP (REINTENTOS CADA 5 MINUTOS)
// ============================================================================
void startWifiConnect() {
  if (wifiSsid.length() == 0) return;
  WiFi.mode(WIFI_STA); // Solo estación: no se abre ningún punto de acceso Wi-Fi
  WiFi.begin(wifiSsid.c_str(), wifiPass.c_str());
  lastWifiAttemptMs = millis();
  wifiConnectRequested = true;
  Serial.printf("[WIFI] Intentando conectar a %s...\n", wifiSsid.c_str());
}

void clearWifiConfig() {
  wifiSsid = "";
  wifiPass = "";
  wifiConnectRequested = false;
  WiFi.disconnect(true);
  lastEventMessage = "WIFI_BORRADO";
  saveConfigToNvs();
}

bool getLocalDateTime(struct tm& outTm, time_t& outNow) {
  time(&outNow);
  if (outNow < MIN_VALID_EPOCH || outNow >= MAX_VALID_EPOCH) return false;
  if (!localtime_r(&outNow, &outTm)) return false;
  int y = outTm.tm_year + 1900;
  if (y < 2025 || y > 2099) return false;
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

void onSntpSynced(struct timeval* tv) {
  (void)tv;
  ntpSyncedFlag = true;
}

bool beginNtpSync(bool forceNow) {
  unsigned long nowMs = millis();
  unsigned long every = (ntpFailed || lastNtpOkEpoch == 0) ? NTP_RETRY_INTERVAL_MS : NTP_SYNC_INTERVAL_MS;
  if (ntpInProgress && !forceNow) return true;
  if (!forceNow && lastNtpAttemptMs != 0 && (nowMs - lastNtpAttemptMs) < every) return true;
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
      lastNtpOkEpoch = nowEpoch;
      ntpFailed = false;
      timeSource = SRC_NTP;
      rtcWrite(nowEpoch); // Guarda la hora NTP en el RTC
      lastEventMessage = "HORA_NTP_OK";
    } else {
      ntpFailed = true;
    }
  } else if (ntpInProgress && millis() - lastNtpAttemptMs > NTP_TIMEOUT_MS) {
    ntpInProgress = false;
    ntpFailed = true;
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
  // Reintento de conexión cada 5 minutos si se desconectó
  if (wifiSsid.length() > 0 && WiFi.status() != WL_CONNECTED) {
    if (nowMs - lastWifiAttemptMs >= WIFI_RECONNECT_INTERVAL_MS) {
      startWifiConnect();
    }
  }
  if (wifiConnectRequested && WiFi.status() == WL_CONNECTED) {
    wifiConnectRequested = false;
    beginNtpSync(true);
  }
  if (WiFi.status() == WL_CONNECTED) {
    beginNtpSync(false);
  }
}

bool setEpochFromPhone(time_t phoneEpoch) {
  if (phoneEpoch < MIN_VALID_EPOCH || phoneEpoch >= MAX_VALID_EPOCH) return false;
  applySystemTime(phoneEpoch);
  lastGoodSyncEpoch = phoneEpoch;
  timeSource = SRC_TELEFONO;
  ntpInProgress = false;
  rtcWrite(phoneEpoch);
  evaluateTimeReliability();
  return true;
}

String scanWifiNetworks() {
  if (WiFi.getMode() == WIFI_OFF) WiFi.mode(WIFI_STA);
  int n = WiFi.scanNetworks();
  if (n <= 0) { WiFi.scanDelete(); return "OK|WIFI_LIST|NINGUNA"; }
  String list = "OK|WIFI_LIST|";
  for (int i = 0; i < n && i < 10; ++i) {
    if (i > 0) list += ",";
    list += WiFi.SSID(i) + ":" + String(WiFi.RSSI(i));
  }
  WiFi.scanDelete();
  return list;
}

// ============================================================================
// CALENDARIO Y DISPARO
// ============================================================================
bool alarmMatchesDate(const AlarmRule& rule, const struct tm& tmNow) {
  if (!rule.enabled) return false;
  char dateBuf[11];
  snprintf(dateBuf, sizeof(dateBuf), "%04d-%02d-%02d",
           tmNow.tm_year + 1900, tmNow.tm_mon + 1, tmNow.tm_mday);

  bool hasDate = (rule.specificDate[0] != '\0');
  bool hasDays = (rule.daysMask != 0);

  if (hasDate && hasDays) {
    return (strcmp(rule.specificDate, dateBuf) == 0) &&
           ((rule.daysMask & (1U << tmNow.tm_wday)) != 0);
  }
  if (hasDate) return (strcmp(rule.specificDate, dateBuf) == 0);
  if (hasDays) return ((rule.daysMask & (1U << tmNow.tm_wday)) != 0);
  return false;
}

long makeMinuteKey(const struct tm& tmNow) {
  return ((tmNow.tm_year + 1900L) * 100000000L) +
         ((tmNow.tm_mon + 1L) * 1000000L) +
         (tmNow.tm_mday * 10000L) +
         (tmNow.tm_hour * 100L) +
         tmNow.tm_min;
}

void processSchedules() {
  struct tm tmNow;
  time_t nowEpoch = 0;
  if (!getLocalDateTime(tmNow, nowEpoch)) return;

  long nowSecOfDay = (tmNow.tm_hour * 3600L) + (tmNow.tm_min * 60L) + tmNow.tm_sec;
  long minuteKey = makeMinuteKey(tmNow);

  for (int i = 0; i < MAX_ALARMS; i++) {
    if (!alarmMatchesDate(alarms[i], tmNow)) continue;
    long targetSecOfDay = (alarms[i].hour * 3600L) + (alarms[i].minute * 60L);

    if (nowSecOfDay >= targetSecOfDay && nowSecOfDay < (targetSecOfDay + 60L)) {
      if (alarms[i].lastTriggeredKey != minuteKey) {
        alarms[i].lastTriggeredKey = minuteKey;
        if (!timeReliable) {
          lastEventMessage = "BLOQUEADA#" + String(i) + ":SIN_HORA_CONFIABLE";
          SerialBT.printf("ERR|ALARMA_BLOQUEADA|ID=%d\n", i);
        } else {
          startRelayPulse(alarms[i].pulseSec);
        }
      }
    }
  }
}

// ============================================================================
// ESTADO Y COMANDOS DE ATENCIÓN DE LA APP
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

// Fallas actuales separadas por coma (códigos que entiende la app). Vacío = sin fallas.
String buildFaults(bool graveOnly) {
  String f = "";
  auto add = [&](const char* c) { if (f.length()) f += ","; f += c; };
  struct tm tmNow;
  time_t nowEpoch = 0;
  if (!getLocalDateTime(tmNow, nowEpoch)) add("SIN_HORA");
  else if (!timeReliable) add("HORA_NO_CONFIABLE");
  if (rtcState == RTC_NO_DETECTADO) add("RTC_NO_DETECTADO");
  if (graveOnly) return f;
  if (rtcState == RTC_SIN_HORA) add("RTC_SIN_HORA");
  if (wifiSsid.length() > 0 && WiFi.status() != WL_CONNECTED) add("WIFI_CAIDO");
  if (ntpFailed) add("NTP_FALLO");
  return f;
}

// Si aparece una falla grave nueva y la app está conectada, se le avisa: ERR|FALLA|<códigos>
void checkFaults() {
  if (millis() - lastFaultCheckMs < FAULT_CHECK_INTERVAL_MS) return;
  lastFaultCheckMs = millis();
  evaluateTimeReliability();
  String f = buildFaults(true);
  if (f != lastFaults) {
    lastFaults = f;
    if (f.length() && SerialBT.hasClient()) SerialBT.println("ERR|FALLA|" + f);
  }
}

String buildStatusLine() {
  time_t rtcUtc = 0;
  bool rtcValid = rtcRead(rtcUtc);
  struct tm tmNow;
  time_t nowEpoch = 0;
  if (!getLocalDateTime(tmNow, nowEpoch) && rtcValid) {
    loadTimeFromRtc(true);
  }
  evaluateTimeReliability();
  bool sysValid = getLocalDateTime(tmNow, nowEpoch);

  bool wifiOk = (WiFi.status() == WL_CONNECTED);
  String ipStr = wifiOk ? WiFi.localIP().toString() : "0.0.0.0";
  String ssidStr = (wifiSsid.length() > 0) ? wifiSsid : "NONE";

  String alarmList = "";
  for (int i = 0; i < MAX_ALARMS; i++) {
    if (alarms[i].enabled || alarms[i].specificDate[0] != '\0' || alarms[i].daysMask != 0) {
      if (alarmList.length() > 0) alarmList += ",";
      alarmList += String(i) + ":" +
                   (alarms[i].enabled ? "1" : "0") + "@" +
                   String(alarms[i].hour) + ":" + String(alarms[i].minute) +
                   "(" + String(alarms[i].pulseSec) + "s,d=" + String(alarms[i].daysMask) +
                   ",dt=" + (alarms[i].specificDate[0] ? String(alarms[i].specificDate) : "-") + ")";
    }
  }
  if (alarmList.length() == 0) alarmList = "NINGUNA";

  String line = "OK|STATUS|WIFI=" + String(wifiOk ? "1" : "0") +
                "|SSID=" + ssidStr +
                "|IP=" + ipStr;
  if (wifiOk) line += "|RSSI=" + String(WiFi.RSSI());
  line += "|TIME=" + (sysValid ? formatLocal(nowEpoch) : String("NO_SET")) +
          "|EPOCH=" + String(sysValid ? static_cast<long>(nowEpoch) : 0L) +
          "|RELIABLE=" + String(timeReliable ? "1" : "0") +
          "|TSRC=" + String(timeSourceName()) +
          "|TSTAT=" + lastTimeStatusMsg +
          "|RTC=" + String(rtcStateName()) +
          "|RTC_TIME=" + (rtcValid ? formatLocal(rtcUtc) : String("NO_SET")) +
          "|RELAY=" + String(relayOn ? "1" : "0") +
          "|EVT=" + lastEventMessage +
          "|ALARMS=" + alarmList;
  // Al final para no mezclarse con otros campos en versiones anteriores de la app.
  String faults = buildFaults(false);
  line += "|NTP_LAST=" + String(static_cast<long>(lastNtpOkEpoch)) +
          "|FAULT=" + (faults.length() ? faults : String("NINGUNA"));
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

  if (cmd == "PING") return "OK|PONG";

  // Contraseña obligatoria: ORDEN|<PIN>|... . Sin ella o incorrecta, no se ejecuta nada.
  if (partCount < 2 || parts[1] != adminPin) {
    lastEventMessage = "AUTH_INVALIDA";
    return "ERR|AUTH_INVALIDA";
  }
  const int offset = 1;
  if (cmd == "STATUS") return buildStatusLine();
  if (cmd == "SCAN_WIFI") return scanWifiNetworks();

  if (cmd == "ON") {
    setRelayOutput(true);
    relayPulseActive = false;
    lastEventMessage = "MANUAL_ON";
    return "OK|RELE_ON";
  }

  if (cmd == "OFF") {
    setRelayOutput(false);
    relayPulseActive = false;
    lastEventMessage = "MANUAL_OFF";
    return "OK|RELE_OFF";
  }

  if (cmd == "SET_WIFI" && partCount >= (3 + offset)) {
    String decodedSsid = urlDecodeSimple(parts[1 + offset]);
    String decodedPass = urlDecodeSimple(parts[2 + offset]);
    decodedSsid.trim();
    if (decodedSsid.length() == 0 || decodedSsid.length() > 32) {
      return "ERR|SSID_INVALIDO";
    }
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

  if (cmd == "SET_TIME" && partCount >= (2 + offset)) {
    long ep = parts[1 + offset].toInt();
    if (setEpochFromPhone(static_cast<time_t>(ep))) {
      processSchedules();
      return (rtcState == RTC_OK) ? "OK|HORA_ACTUALIZADA" : "OK|HORA_ACTUALIZADA_SIN_RTC";
    }
    return "ERR|EPOCH_INVALIDO";
  }

  if (cmd == "TEST_PULSE") {
    evaluateTimeReliability();
    uint16_t secs = (partCount >= (2 + offset)) ? static_cast<uint16_t>(parts[1 + offset].toInt()) : 2;
    if (!timeReliable) return "ERR|SIN_HORA_CONFIABLE";
    startRelayPulse(secs);
    return "OK|PULSO_INICIADO";
  }

  if (cmd == "SET_ALARM" && partCount >= (8 + offset)) {
    int idx = parts[1 + offset].toInt();
    int en = parts[2 + offset].toInt();
    int hr = parts[3 + offset].toInt();
    int mn = parts[4 + offset].toInt();
    int ps = parts[5 + offset].toInt();
    int dm = parts[6 + offset].toInt();
    String dt = parts[7 + offset];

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

  if (cmd == "DEL_ALARM" && partCount >= (2 + offset)) {
    int idx = parts[1 + offset].toInt();
    if (idx < 0 || idx >= MAX_ALARMS) return "ERR|ID_INVALIDO";
    memset(&alarms[idx], 0, sizeof(AlarmRule));
    saveConfigToNvs();
    return "OK|ALARMA_ELIMINADA";
  }

  if (cmd == "SET_PIN" && partCount >= (2 + offset)) {
    String np = parts[1 + offset];
    if (np.length() < 4) return "ERR|PIN_CORTO";
    if (np.length() > 16) return "ERR|PIN_LARGO";
    for (size_t i = 0; i < np.length(); i++) if (!isDigit(np.charAt(i))) return "ERR|PIN_CORTO";
    adminPin = np;
    saveConfigToNvs();
    return "OK|PIN_ACTUALIZADO";
  }

  return "ERR|COMANDO_DESCONOCIDO";
}

void readStreamLines(Stream& io, String& buf, bool echoToSerial) {
  while (io.available() > 0) {
    char c = static_cast<char>(io.read());
    if (c == '\n') {
      String resp = handleCommand(buf);
      buf = "";
      if (resp.length() > 0) {
        SerialBT.println(resp);
        if (echoToSerial) Serial.println("[RESP] " + resp);
      }
    } else if (c != '\r') {
      buf += c;
      if (buf.length() > 256) buf = "";
    }
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  setRelayOutput(false);

  setenv("TZ", TZ_INFO, 1);
  tzset();

  loadConfigFromNvs();

  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  loadTimeFromRtc(true);
  lastRtcCheckMs = millis();
  evaluateTimeReliability();

  esp_bt_pin_type_t pinType = ESP_BT_PIN_TYPE_FIXED;
  esp_bt_pin_code_t pinCode;
  memset(pinCode, 0, sizeof(pinCode));
  size_t pinLen = min(strlen(BT_PAIR_PIN), sizeof(esp_bt_pin_code_t));
  memcpy(pinCode, BT_PAIR_PIN, pinLen);
  esp_bt_gap_set_pin(pinType, static_cast<uint8_t>(pinLen), pinCode);

  if (!SerialBT.begin(BT_DEVICE_NAME)) {
    Serial.println("[BT] Error al iniciar BluetoothSerial");
  } else {
    Serial.printf("[BT] Iniciado como '%s'\n", BT_DEVICE_NAME);
  }

  if (wifiSsid.length() > 0) {
    startWifiConnect();
  }

  Serial.println("[SISTEMA] Listo");
}

void loop() {
  updateRelayPulse();
  updateWifiAndAutoNtp();
  pollNtpSync();
  maintainRtc(false);
  processSchedules();
  checkFaults();

  readStreamLines(SerialBT, btBuffer, true);
  readStreamLines(Serial, serialBuffer, false);
  delay(5);
}
