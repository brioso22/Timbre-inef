# Timbre Escolar (Timbre-inef)

<img src="assets/icon.png" width="96" alt="Logo Timbre Escolar">

App Android (Expo / React Native) para controlar el timbre escolar de un **Arduino Uno** con módulo
Bluetooth **HC-05 / HC-06** (SPP) y reloj **RTC DS3231**.

- Relé del timbre en el **pin 8**; HC-05 en los **pines 10 (RX) / 11 (TX)**; RTC en **A4 (SDA) / A5 (SCL)**.
- Cada orden lleva la contraseña de administración (por defecto **2026**):
  `STATUS|PIN`, `ON|PIN`, `OFF|PIN`, `TEST_PULSE|PIN|SEG`, `SET_TIME|PIN|EPOCH`,
  `SET_ALARM|PIN|ID|EN|HR|MIN|SEG|DIAS|FECHA`, `DEL_ALARM|PIN|ID`, `SET_PIN|PIN|NUEVO`.
  Con contraseña incorrecta el Arduino responde `ERR|AUTH_INVALIDA` y la app lo muestra.
- Hasta **10 horarios** (n.º 0 a 9).

| Carpeta / archivo | Contenido |
|---|---|
| `App.js`, `src/` | App móvil |
| `src/theme.js` | Tokens de diseño: colores de alto contraste (WCAG AA), espaciados, radios y tipografía |
| `assets/` | Ícono y ícono adaptativo |
| `MANUAL_USUARIO.md`, `docs/MANUAL_USUARIO.pdf` / `.docx` | Manual para la Dirección |
| `docs/diagrama_conexiones.png` | Diagrama de conexiones |
| `LICENSE` | Licencia MIT |

## Compilar el APK

```bash
eas build -p android --profile preview
```

Licencia: MIT — ver [LICENSE](LICENSE).
