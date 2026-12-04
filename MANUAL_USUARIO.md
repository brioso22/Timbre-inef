# Manual de usuario — Timbre Escolar

Versión 1.1.0 · App Android "Timbre Escolar" · Guía para la Dirección

El Timbre Escolar hace sonar la campana de la escuela en los horarios que usted programe. Se
maneja desde la app del teléfono por Bluetooth. Toma la hora de Internet y la guarda en un
reloj con pila (RTC) para seguir en hora aunque se vaya la luz o el Internet.

---

## 1. Lo más importante

| Dato | Valor |
|---|---|
| Nombre del timbre en Bluetooth | **Timbre-Escolar-BT** |
| PIN para vincular (si el teléfono lo pide) | **2026** |
| Contraseña de la app (PIN de órdenes) | **2026** (se puede cambiar en Ajustes) |
| Horarios posibles | 16 (n.º 0 a 15) |

- **Cada orden** que envía la app (encender, apagar, probar, horarios, Wi-Fi, hora) lleva la
  contraseña. Si no coincide con la del timbre, la app muestra **"Contraseña inválida"** y el
  timbre **no hace nada**.
- **El reloj RTC necesita su pila** (LIR2032) para conservar la hora cuando se va la luz.

## 2. Instalar la app y conectarse (solo la primera vez)

1. Instale el archivo **timbre.apk** en el teléfono. Si Android lo pide, permita instalar apps
   de este origen.
2. Encienda el Bluetooth del teléfono.
3. Vaya a *Ajustes del teléfono → Bluetooth → Vincular nuevo dispositivo* y elija
   **Timbre-Escolar-BT**. Si pide un PIN, escriba **2026**.
4. Abra la app **Timbre Escolar**, acepte el permiso de *Dispositivos cercanos / Bluetooth* y
   pulse **Conectar**.
5. Si aparece **"Contraseña inválida"**, vaya a **Ajustes → Contraseña del timbre**, escriba la
   contraseña correcta y pulse **Guardar contraseña**.

## 3. Uso diario

### Pantalla Inicio

- **Conexión Bluetooth:** botón **Conectar / Desconectar**. Si la conexión se corta sola, la app
  intenta reconectar una vez.
- **Estado del timbre:** red Wi-Fi, IP, señal Wi-Fi (o *No reportada por ESP32*), fecha y hora
  del timbre, origen de la hora, si la hora es confiable, estado del reloj RTC, si el timbre está
  sonando, último evento y cuántos horarios hay activos. Pulse **Actualizar estado** para ver los
  datos al momento.
- **Control manual del timbre:**
  - **Encender timbre:** suena hasta que pulse **Apagar timbre**.
  - **Apagar timbre:** lo detiene.
  - **Probar timbre N s:** suena de 1 a 60 segundos y se apaga solo. **Solo funciona si la hora
    del timbre es confiable**; si no, la app lo explica (sincronice la hora o use Encender y
    Apagar).
- **Sincronizar hora:** *Por Internet (NTP)* o *Con este teléfono*. Las dos actualizan también
  el reloj RTC.

La app solo da una orden por hecha cuando el timbre responde "OK". Si el timbre no responde, la
app lo avisa y no da la orden por hecha.

### Pantalla Horarios

- **+ Agregar horario:** hora (0-23), minutos, segundos que suena (1-60) y los días (*Lun a Vie*,
  *Todos* o los que marque). También puede poner una **fecha única** (AAAA-MM-DD), por ejemplo
  para un acto.
- Cada horario se puede **activar o desactivar**, **editar** o **borrar**.
- **Leer horarios del timbre** muestra lo que el timbre tiene guardado de verdad.
- Los horarios **solo suenan si la hora es confiable**, para no sonar a deshoras.

### Pantalla Ajustes

- **Wi-Fi del timbre:** escriba el nombre de la red y su contraseña y pulse **Guardar y conectar
  Wi-Fi**. La red queda guardada en este teléfono para usarla otra vez (*Redes guardadas*).
  **Olvidar red del timbre** lo desconecta de Internet.
- **Contraseña del timbre (PIN):**
  - *Contraseña usada por este teléfono:* debe ser igual a la del timbre (por defecto 2026).
  - *Cambiar la contraseña dentro del timbre:* pone una nueva (4 a 16 números). Este teléfono
    se actualiza solo; en los demás teléfonos hay que escribir la nueva.

## 4. La hora del timbre

| Origen | Cuándo se usa | ¿Confiable? |
|---|---|---|
| Internet (NTP) | Cuando el timbre tiene Wi-Fi | Sí |
| Teléfono | Al pulsar "Con este teléfono" | Sí |
| Reloj RTC | Al volver la luz o sin Internet | Sí, si el RTC tiene pila y hora válida |
| Ninguno | Sin Internet y RTC sin pila o desconectado | **No**: los horarios no suenan |

Si después de un corte de luz la app muestra **"No confiable"**, pulse **Con este teléfono** en
*Sincronizar hora*.

## 5. Diagrama de conexiones

![Diagrama de conexiones](docs/diagrama_conexiones.png)

```mermaid
flowchart LR
    APP["App en el teléfono<br/>(cada orden con PIN 2026)"] -. "Bluetooth SPP<br/>Timbre-Escolar-BT" .-> ESP
    WIFI["Wi-Fi / Internet (NTP)"] -. hora .-> ESP
    F["Fuente 5 V"] -->|+5V| VIN
    subgraph ESP["ESP32 DevKit"]
        G23["GPIO 23"]
        G21["GPIO 21 · SDA"]
        G22["GPIO 22 · SCL"]
        VIN["VIN / 5V"]
        GND["GND"]
    end
    G23 -->|IN| R["Módulo relé"]
    R -->|COM / NO| T["Campana del timbre"]
    G21 <-->|SDA| RTC["TinyRTC DS1307<br/>+ pila LIR2032"]
    G22 <-->|SCL| RTC
    VIN -->|5V| R
    VIN -->|5V| RTC
```

Versión en texto:

```
 Teléfono (app) ──Bluetooth "Timbre-Escolar-BT", órdenes con PIN──┐
                                                                  ▼
 Fuente 5V ──► VIN ┌──────────── ESP32 ────────────┐
                   │ GPIO 23 ──► IN  Módulo relé ──► COM/NO ──► Campana
                   │ GPIO 21 ◄─► SDA ┐
                   │ GPIO 22 ◄─► SCL ┴─ TinyRTC (DS1307, pila LIR2032, VCC 5V)
                   │ GND ───── GND común (fuente, relé, TinyRTC)
                   └───────────────────────────────┘
```

> ⚠️ **Peligro eléctrico.** La campana funciona con la corriente de la red. Solo un electricista
> debe conectar el relé a la campana.

**Notas para el técnico:**
- El TinyRTC (DS1307) debe alimentarse a **5 V**; a 3,3 V el ESP32 no lo detecta (la app muestra
  *Reloj RTC: No detectado*).
- Pila **LIR2032** recargable (el TinyRTC la carga).
- Si el timbre suena solo al encender, el relé es activo en BAJO: cambie
  `RELAY_ACTIVE_HIGH` a `false` en el firmware.

## 6. Mensajes y soluciones

| Mensaje en la app | Qué hacer |
|---|---|
| Primero vincula "Timbre-Escolar-BT"… | Vincule el timbre en el Bluetooth del teléfono (sección 2). |
| No se pudo conectar | Compruebe que el timbre tenga corriente y acérquese. |
| **Contraseña inválida. La orden NO se ejecutó** | Escriba la contraseña correcta en Ajustes (por defecto 2026). |
| El timbre no respondió | Pulse "Actualizar estado"; si sigue, desconecte y vuelva a conectar. |
| El timbre no tiene la hora confiable… | Sincronice la hora con el teléfono o por Internet. |
| El timbre no tiene Internet | Revise el Wi-Fi en Ajustes. |
| Reloj RTC: Sin hora (¿sin pila?) | Coloque la pila y sincronice la hora. |
| Reloj RTC: No detectado | Avise al técnico (cables o alimentación del RTC). |

## 7. Información técnica

Órdenes Bluetooth (cada una termina en salto de línea `\n`; `<PIN>` = contraseña, por defecto 2026):

| Orden | Respuesta correcta |
|---|---|
| `ON\|<PIN>` / `OFF\|<PIN>` | `OK\|RELE_ON` / `OK\|RELE_OFF` |
| `STATUS\|<PIN>` | `OK\|STATUS\|WIFI=…\|SSID=…\|IP=…\|RSSI=…\|TIME=…\|EPOCH=…\|RELIABLE=…\|TSRC=…\|TSTAT=…\|RTC=…\|RTC_TIME=…\|RELAY=…\|EVT=…\|ALARMS=…` |
| `TEST_PULSE\|<PIN>\|<SEG>` | `OK\|PULSO_INICIADO` (o `ERR\|SIN_HORA_CONFIABLE`) |
| `SET_WIFI\|<PIN>\|<SSID>\|<PASS>` | `OK\|WIFI_GUARDADO_CONECTANDO` |
| `CLEAR_WIFI\|<PIN>` | `OK\|WIFI_BORRADO` |
| `SYNC_NTP\|<PIN>` | `OK\|NTP_SOLICITADO` (o `ERR\|NO_WIFI`) |
| `SET_TIME\|<PIN>\|<EPOCH_SEG>` | `OK\|HORA_ACTUALIZADA` |
| `SET_ALARM\|<PIN>\|<ID>\|<EN>\|<HR>\|<MIN>\|<PULSE_SEC>\|<DAYS_MASK>\|<FECHA_O_NONE>` | `OK\|ALARMA_GUARDADA` |
| `DEL_ALARM\|<PIN>\|<ID>` | `OK\|ALARMA_ELIMINADA` |
| `SET_PIN\|<PIN>\|<NUEVO_PIN>` | `OK\|PIN_ACTUALIZADO` |

Con contraseña incorrecta o sin ella, cualquier orden responde `ERR|AUTH_INVALIDA`.
`DAYS_MASK`: bit 0 = domingo … bit 6 = sábado (lunes a viernes = 62). El firmware está en
`firmware/Automatizacion_INEF/`.

## 8. Licencia

Software libre bajo **licencia MIT** (archivo `LICENSE`).
