# Timbre Escolar (Timbre-inef)

<img src="assets/icon.png" width="96" alt="Logo Timbre Escolar">

App Android (Expo / React Native) para controlar el timbre escolar con un **ESP32**
("Timbre-Escolar-BT", Bluetooth SPP), **Wi-Fi + hora de Internet (NTP)** y reloj **RTC DS3231** de respaldo.

- Relé del timbre en **GPIO 23**; RTC DS3231 en **GPIO 21 (SDA) / GPIO 22 (SCL)**.
- La app envía la contraseña de administración (por defecto **2026**) en cada orden:
  `STATUS`, `SCAN_WIFI`, `SET_WIFI`, `CLEAR_WIFI`, `SYNC_NTP`, `SET_TIME`, `ON`, `OFF`, `TEST_PULSE`,
  `SET_ALARM`, `DEL_ALARM`, `SET_PIN`. `ERR|AUTH_INVALIDA` se muestra como "Contraseña inválida".
- Escaneo de redes Wi-Fi desde la app, hora con fuente visible (NTP / Teléfono / RTC) y aviso de
  respaldo por batería del RTC cuando no hay Wi-Fi.
- Hasta **16 horarios** (n.º 0 a 15).
- Interfaz de alto contraste (WCAG AA) con tokens de diseño en `src/theme.js`.

| Carpeta / archivo | Contenido |
|---|---|
| `App.js`, `src/` | App móvil |
| `src/theme.js` | Tokens de diseño: colores, espaciados, radios y tipografía |
| `firmware/Automatizacion_INEF/` | Firmware del ESP32 (Arduino IDE) |
| `assets/` | Ícono y ícono adaptativo |
| `MANUAL_USUARIO.md`, `docs/MANUAL_USUARIO.pdf` / `.docx` | Manual para la Dirección |
| `docs/diagrama_conexiones.png` | Diagrama de conexiones |
| `LICENSE` | Licencia MIT |

## Compilar el APK

```bash
eas build -p android --profile preview
```

Licencia: MIT — ver [LICENSE](LICENSE).
