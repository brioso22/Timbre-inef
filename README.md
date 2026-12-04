# Timbre Escolar (Timbre-inef)

<img src="assets/icon.png" width="96" alt="Logo Timbre Escolar">

Timbre escolar automático con **ESP32** controlado desde una **app Android** por Bluetooth Classic.

- Relé del timbre en **GPIO 23**. Sin pulsador ni LED.
- Reloj **TinyRTC (DS1307)** en I2C (SDA 21, SCL 22) como respaldo de hora ante cortes de luz o Internet.
- Hora por NTP (Wi-Fi), desde el teléfono o desde el RTC; 16 horarios.
- Cada orden de la app lleva la contraseña/PIN (por defecto **2026**); si no coincide el ESP32 responde `ERR|AUTH_INVALIDA` y no hace nada.

| Carpeta / archivo | Contenido |
|---|---|
| `App.js`, `src/` | App móvil (Expo / React Native) |
| `firmware/Automatizacion_INEF/` | Firmware del ESP32 |
| `MANUAL_USUARIO.md` / `docs/MANUAL_USUARIO.pdf` / `.docx` | Manual de usuario |
| `docs/diagrama_conexiones.png` | Diagrama de conexiones |
| `LICENSE` | Licencia MIT |

## Compilar

```bash
# APK (EAS, perfil preview)
eas build -p android --profile preview
```

Firmware: Arduino IDE con núcleo ESP32 3.3.x, placa "ESP32 Dev Module", partición **Huge APP**.

Licencia: MIT — ver [LICENSE](LICENSE).
