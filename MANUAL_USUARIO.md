# Manual de usuario — Timbre Escolar

Versión 1.1.0 · App Android "Timbre Escolar" + firmware ESP32 `Automatizacion_INEF.ino`

El Timbre Escolar hace sonar la campana de la escuela en los horarios programados. Se controla
desde un teléfono Android por Bluetooth. La hora se toma de Internet y se guarda en un reloj
RTC con pila para que siga siendo correcta aunque falte la luz o el Internet.

---

## 1. Componentes

| Componente | Función | Pin del ESP32 |
|---|---|---|
| ESP32 DevKit | Cerebro del timbre (Bluetooth, Wi-Fi, horarios) | — |
| Módulo relé | Activa la campana. **Única salida que la hace sonar.** | GPIO 23 |
| LED verde + resistencia 220 Ω | Parpadea rápido **solo** mientras se puede emparejar un teléfono | GPIO 2 |
| Pulsador | Mantener 3 s para emparejar un teléfono nuevo | GPIO 4 ↔ GND |
| TinyRTC (DS1307) con pila LIR2032 | Guarda la hora aunque se corte la luz | SDA = GPIO 21, SCL = GPIO 22 |
| Fuente de 5 V (2 A o más) | Alimenta el ESP32, el relé y el TinyRTC | VIN / 5V y GND |

## 2. Diagrama de conexiones

![Diagrama de conexiones](docs/diagrama_conexiones.png)

```mermaid
flowchart LR
    F["Fuente 5 V"] -->|+5V| VIN
    subgraph ESP32["ESP32 DevKit"]
        G23["GPIO 23"]
        G2["GPIO 2"]
        G4["GPIO 4 (INPUT_PULLUP)"]
        G21["GPIO 21 · SDA"]
        G22["GPIO 22 · SCL"]
        VIN["VIN / 5V"]
        GND["GND"]
    end
    G23 -->|IN| R["Módulo relé"]
    R -->|COM / NO| T["Campana del timbre (red eléctrica)"]
    G2 -->|220 Ω| L["LED verde de emparejamiento"]
    L --> GND
    G4 --- P["Pulsador"]
    P --- GND
    G21 <-->|SDA| RTC["TinyRTC DS1307 + pila LIR2032"]
    G22 <-->|SCL| RTC
    VIN -->|5V| R
    VIN -->|5V| RTC
```

### Notas importantes de conexión

- **Todos los GND unidos** (fuente, ESP32, relé y TinyRTC).
- **TinyRTC a 5 V, no a 3,3 V.** El DS1307 necesita entre 4,5 y 5,5 V. Con 3,3 V y la pila
  puesta, el chip se queda "dormido" y el ESP32 no lo detecta (la app muestra
  *Reloj RTC: No detectado*).
- El TinyRTC trae resistencias pull-up a 5 V en SDA/SCL. Funciona en la práctica, pero lo más
  seguro para el ESP32 es retirar esas dos resistencias del módulo (el bus funciona con cables
  cortos) o usar un adaptador de nivel.
- **Pila:** el TinyRTC carga la pila, por eso usa una **LIR2032 recargable**. Si pones una CR2032
  normal, hay que retirar el circuito de carga del módulo.
- **Pulsador en GPIO 4:** no lo mantengas presionado al encender o reiniciar el ESP32; si lo
  está, el timbre lo ignora hasta que lo sueltes.
- **Relé:** el firmware asume relé activo en ALTO (`RELAY_ACTIVE_HIGH = true`). Si tu módulo
  se activa con BAJO (suena al encender), cambia ese valor a `false` y vuelve a cargar el
  firmware.

> ⚠️ **Peligro eléctrico.** La campana funciona con la red eléctrica (120/220 V). La conexión
> COM/NO del relé a la campana debe hacerla un electricista. Desconecta la energía antes de
> manipular.

## 3. Instalar la app en el teléfono

1. Copia el archivo `timbre.apk` al teléfono (o instálalo con `adb install -r timbre.apk`).
2. Ábrelo y acepta "Instalar apps de origen desconocido" si Android lo pide.
3. Al abrir la app, acepta el permiso de **Dispositivos cercanos / Bluetooth**.

## 4. Emparejar un teléfono (primera vez o teléfono nuevo)

Por seguridad, **el timbre solo acepta teléfonos emparejados con el pulsador físico**. Un
teléfono que no se emparejó así es desconectado al instante y no puede dar órdenes.

1. Mantén presionado el **pulsador del timbre 3 segundos**.
2. El **LED verde parpadea rápido**: tienes **60 segundos**.
3. En el teléfono: *Ajustes → Bluetooth → Vincular nuevo dispositivo →* **Timbre-Escolar-BT**.
4. Escribe el PIN **2026**.
5. Abre la app y pulsa **Conectar BT**. Al conectarse, la ventana se cierra y el LED se apaga.

- Para cerrar la ventana antes de tiempo, pulsa brevemente el pulsador (medio segundo).
- Fuera de la ventana el timbre es invisible para teléfonos nuevos; los ya emparejados se
  conectan normalmente.
- Si la app dice **"Teléfono no autorizado"**: olvida "Timbre-Escolar-BT" en el Bluetooth del
  teléfono y repite estos pasos.

## 5. Uso de la app

### 5.1 Inicio

- **Aviso:** recuerda poner la pila del RTC y cómo emparejar con el pulsador.
- **Estado del timbre:** red Wi-Fi, conexión, IP, señal Wi-Fi (o *No reportada por ESP32*),
  fecha y hora del ESP32, origen de la hora (Internet, Teléfono o Reloj RTC), confiabilidad,
  estado del RTC, relé, último evento y horarios activos. Pulsa **Actualizar estado** para
  refrescar.
- **Bluetooth:** conectar o desconectar, teléfonos autorizados y estado de la ventana de
  emparejamiento. Si la conexión se corta sola, la app intenta reconectar una vez.
- **Control manual del timbre** (mueve **solo el relé GPIO 23**, nunca el LED):
  - **Activar Timbre / Relé (GPIO 23):** suena hasta pulsar **Apagar**. Por seguridad de la
    bobina se apaga solo a los **5 minutos**.
  - **Probar Timbre / Relé N s:** suena de 1 a 60 segundos y se apaga solo. Funciona aunque la
    hora no esté sincronizada.
- **Sincronizar hora:** *Internet (NTP)* o *Este teléfono*. Ambas actualizan también el RTC.

### 5.2 Horarios

- Hasta **16 horarios** (n.º 0 a 15).
- **+ Agregar horario:** hora (0-23), minutos, segundos que suena (1-60), días de la semana
  (atajos *Lun a Vie*, *Todos*) o una fecha única (AAAA-MM-DD).
- Cada horario se puede activar o desactivar con el interruptor, editar o borrar.
- **Leer horarios del timbre** muestra lo que realmente está guardado en el ESP32.
- Los horarios **solo suenan con hora confiable** (para no sonar a deshoras).

### 5.3 Ajustes

- **Wi-Fi del timbre:** escribe nombre y contraseña, y pulsa **Guardar y conectar Wi-Fi**. La
  red se guarda en la lista del teléfono para reutilizarla. **Olvidar red** desconecta el
  timbre de Internet.
- **Clave del timbre (PIN):** el PIN de órdenes (por defecto 2026) debe coincidir con el del
  timbre. **Cambiar PIN del timbre** lo cambia en el ESP32 (4 a 16 números) y en este teléfono.
  El PIN de vinculación Bluetooth sigue siendo **2026**.
- **Teléfonos autorizados:** **Dejar autorizado solo este teléfono** quita a todos los demás;
  tendrán que volver a emparejarse con el pulsador.

## 6. La hora: Internet, teléfono y RTC

| Origen | Cuándo se usa | Confiable |
|---|---|---|
| Internet (NTP) | Con Wi-Fi; se renueva sola | Sí, 24 h desde la última sincronización |
| Teléfono | Al pulsar "Este teléfono" | Sí, 24 h |
| Reloj RTC | Al encender, sin Internet o pasadas 24 h | Sí, si el RTC tiene hora válida |
| Ninguno | RTC sin pila o no detectado y sin Internet | **No**: los horarios no suenan |

Cada vez que se sincroniza por Internet o por el teléfono, la hora se guarda en el RTC. Si se
va la luz, al volver el timbre lee el RTC y sigue funcionando, aunque no haya Internet.
**Sin pila, el RTC pierde la hora al cortarse la luz.**

## 7. LED verde y pulsador

| LED verde (GPIO 2) | Significado |
|---|---|
| Apagado | Funcionamiento normal |
| Parpadeo rápido | Ventana de emparejamiento abierta (60 s) |

El LED **no** indica si el timbre está sonando; para eso mira *Relé del timbre* en la app.

## 8. Solución de problemas

| Problema | Solución |
|---|---|
| "Primero vincula Timbre-Escolar-BT" | Empareja el teléfono con el pulsador (sección 4). |
| "Teléfono no autorizado" | Olvida el dispositivo en el teléfono y empareja de nuevo con el pulsador. |
| "PIN incorrecto" | Escribe en Ajustes el PIN actual del timbre. |
| Los horarios no suenan | Revisa *Confiabilidad*; sincroniza la hora por Internet o con el teléfono. |
| Reloj RTC: No detectado | Revisa SDA→21, SCL→22, GND, y que el TinyRTC esté a **5 V**. |
| Reloj RTC: Sin hora (¿sin pila?) | Pon la pila LIR2032 y sincroniza la hora. |
| Wi-Fi desconectado | Revisa nombre y contraseña de la red; el timbre reintenta cada 20 s. |
| El timbre suena al encender | El relé es activo en BAJO: cambia `RELAY_ACTIVE_HIGH` a `false`. |
| El timbre siguió sonando | "Activar" se apaga solo a los 5 min; pulsa **Apagar** antes. |

## 9. Información técnica (protocolo Bluetooth)

Bluetooth Classic SPP, nombre `Timbre-Escolar-BT`, PIN de vinculación `2026`. Cada orden
termina en `\n`. `<PIN>` es el PIN de órdenes (por defecto 2026).

| Orden | Respuesta |
|---|---|
| `ON` / `OFF` | `OK\|RELE_ON` / `OK\|RELE_OFF` (relé GPIO 23) |
| `TEST_PULSE\|<PIN>\|<seg>` | `OK\|PULSO_INICIADO` |
| `STATUS\|<PIN>` | `OK\|STATUS\|WIFI=…\|SSID=…\|IP=…\|RSSI=…\|TIME=…\|RELIABLE=…\|TSRC=…\|TSTAT=…\|RTC=…\|RTC_TIME=…\|RELAY=…\|RELAY_LEFT=…\|PAIR=…\|PAIR_LEFT=…\|BT_TRUSTED=…\|EVT=…\|ALARMS=…` |
| `SET_WIFI\|<PIN>\|<ssid>\|<clave>` | `OK\|WIFI_GUARDADO_CONECTANDO` |
| `CLEAR_WIFI\|<PIN>` | `OK\|WIFI_BORRADO` |
| `SYNC_NTP\|<PIN>` | `OK\|NTP_SOLICITADO` o `ERR\|NO_WIFI` |
| `SET_TIME\|<PIN>\|<epoch>` | `OK\|HORA_ACTUALIZADA` |
| `SET_ALARM\|<PIN>\|<id>\|<activo>\|<h>\|<m>\|<seg>\|<días>\|<fecha o NONE>` | `OK\|ALARMA_GUARDADA` |
| `DEL_ALARM\|<PIN>\|<id>` | `OK\|ALARMA_ELIMINADA` |
| `SET_PIN\|<PIN>\|<nuevo>` | `OK\|PIN_ACTUALIZADO` |
| `BT_RESET\|<PIN>` | `OK\|BT_RESET` |

El firmware está en `firmware/Automatizacion_INEF/`. Se compila con el núcleo ESP32 3.3.x y el
esquema de particiones **Huge APP**.

## 10. Licencia

Software libre bajo **licencia MIT** (ver `LICENSE.md`).
