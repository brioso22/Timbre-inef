# Manual de usuario — Timbre Escolar

Versión 2.1.0 · App Android "Timbre Escolar" · ESP32 + Wi-Fi + Bluetooth + RTC DS3231 · Guía para la Dirección

El Timbre Escolar hace sonar la campana del centro en los horarios que usted programe. Se maneja
desde la app del teléfono por Bluetooth. La hora se toma de **Internet (NTP)** por Wi-Fi y se
guarda en un reloj **RTC DS3231** con pila: si se va el Internet o la luz, el timbre sigue en hora.

---

## 1. Lo más importante

| Dato | Valor |
|---|---|
| Nombre Bluetooth del timbre | **Timbre-Escolar-BT** |
| PIN para vincularlo en el teléfono | **2026** |
| Contraseña de administración de la app | **2026** (se puede cambiar en Ajustes) |
| Horarios posibles | **16** (n.º 0 a 15) |
| Zona horaria | El Salvador (UTC-6) |

- La app envía la contraseña en **cada orden** y solo da una orden por hecha cuando el timbre
  responde **OK**. Si el timbre responde que la contraseña es incorrecta, la app muestra
  **"Contraseña inválida"** y la orden no se ejecuta.
- Fuentes de hora, en orden: **Internet (NTP)** → **teléfono** → **reloj RTC DS3231** (respaldo con pila).

## 2. Primera vez: instalar y conectar

1. Instale **timbre.apk** en el teléfono (si Android lo pide, permita instalar apps de este origen).
2. En *Ajustes del teléfono → Bluetooth → Vincular nuevo dispositivo*, elija
   **Timbre-Escolar-BT** y escriba el PIN **2026**.
3. Abra la app, acepte el permiso de *Dispositivos cercanos / Bluetooth* y pulse
   **Conectar al timbre**.
4. Vaya a **Ajustes → Configuración de red Wi-Fi del timbre**, pulse **Escanear redes Wi-Fi**,
   toque la red del centro, escriba su contraseña y pulse **Guardar y conectar Wi-Fi**.
5. Unos segundos después, en **Inicio** verá **Wi-Fi: Conectado** y la dirección IP. El timbre
   toma la hora de Internet solo. También puede pulsar **Sincronizar con Internet (NTP)**.
6. Si el centro no tiene Wi-Fi, pulse **Poner la hora con este teléfono**.

## 3. Cómo se ve la app

- Arriba, la barra azul muestra **Conectado** (verde) o **Desconectado** (rojo).
- Abajo están las pestañas **Inicio**, **Horarios** y **Ajustes**; la activa se resalta en azul.
- Los estados se muestran con etiquetas de color: **verde** = correcto, **rojo** = requiere atención.
- Sin conexión Bluetooth, los botones que envían órdenes aparecen en gris (desactivados).

### 3.1 Pantalla Inicio

- **Conexión Bluetooth:** botón **Conectar al timbre / Desconectar**. Si la conexión se corta
  sola, la app intenta reconectar una vez.
- **Diagnóstico:** la app revisa el timbre sola cada 30 segundos mientras está conectada y
  muestra **"Todo correcto"** (verde) o la lista de fallas con **qué hacer** en cada una:
  - ⛔ (rojo, grave): sin fecha/hora, fecha incorrecta, hora desfasada más de 2 minutos respecto
    al teléfono, hora no confiable, reloj RTC no detectado, horario que no sonó.
  - ⚠ (amarillo, aviso): Wi-Fi guardado sin conexión, fallo al tomar la hora de Internet, RTC sin
    hora (pila).
  - Con una falla grave **el timbre no suena en los horarios** (para no sonar a deshoras) y la app
    muestra una ventana **"⚠ Falla en el timbre"**; arriba aparece la etiqueta "⚠ N falla(s)".
- **Wi-Fi del timbre:** estado y botón **Configurar / Cambiar Wi-Fi**, que lleva a Ajustes.
- **Hora del timbre:** la hora interna del ESP32 en grande, con la fecha y la **fuente** activa:
  *Internet (NTP)*, *Teléfono* o *Reloj RTC DS3231*, y si la hora es **confiable**.
- **Estado del sistema:** etiquetas de **Wi-Fi** (Conectado / Desconectado), **Reloj RTC DS3231**
  (OK / Sin hora / No detectado) y **Timbre (relé GPIO 23)** (Apagado / Sonando). Debajo: red
  Wi-Fi, IP, señal, hora guardada en el RTC y último evento.
- **Si se pierde el Wi-Fi** y el RTC está bien, aparece el aviso:
  *"🔋 Sin Wi-Fi: el timbre sigue funcionando con la hora del reloj RTC DS3231, respaldado por su
  batería"*. Los horarios siguen sonando y el timbre reintenta el Wi-Fi cada 5 minutos.
  Si además el RTC no tiene hora, el aviso sale en rojo: ponga la hora con el teléfono.
- **Sincronizar hora:** **Sincronizar con Internet (NTP)** o **Poner la hora con este teléfono**.
  Ambas guardan la hora también en el RTC.
- **Control manual:** **Encender** (suena hasta pulsar **Apagar**), **Apagar** y
  **Pulso de prueba → Probar N s** (1 a 60 s; necesita hora confiable).
- **Próximos horarios:** lista de los horarios activos.

## 4. Pantalla Horarios (máximo 16)

- **+ Agregar horario:** hora (0-23), minutos, segundos que suena (1-60) y los días (*Lun a Vie*,
  *Todos* o los que marque; los elegidos se ven en azul con ✓). Opcional: una **fecha única**
  (AAAA-MM-DD) para un día especial; entonces suena solo ese día. Pulse **Guardar en el timbre**.
- Cada horario se puede **activar / desactivar**, **editar** o **borrar**.
- **Leer del timbre** muestra lo que el timbre tiene guardado.

## 5. Pantalla Ajustes

- **Configuración de red Wi-Fi del timbre:**
  - Estado: **Conectado / Desconectado**, red guardada, dirección IP y señal.
  - **Escanear redes Wi-Fi:** el timbre busca redes (tarda unos segundos) y las muestra de mejor a
    peor señal; toque una para elegirla, o escriba el nombre a mano si está oculta.
  - **Contraseña del Wi-Fi** (vacía si la red es abierta) → **Guardar y conectar Wi-Fi**.
  - **Sincronizar hora con Internet (NTP)**.
  - **Olvidar red Wi-Fi:** el timbre deja de usar esa red y sigue con el reloj RTC.
- **Contraseña de administración (PIN):** **Mostrar / Ocultar**, escribir la contraseña del timbre y
  **Guardar**, o **Volver a 2026**.
- **Cambiar la contraseña del timbre:** pone una nueva (4 a 16 números) dentro del ESP32. Este
  teléfono se actualiza solo; en otros teléfonos hay que escribir la nueva.
- **Equipo Bluetooth:** muestra el equipo elegido; **Elegir otro equipo** permite cambiarlo.

## 6. La hora: Internet, teléfono y reloj RTC DS3231

- **Con Wi-Fi:** el timbre se sincroniza con Internet al conectarse y luego **cada 6 horas**, y
  guarda la hora en el RTC.
- **Sin Wi-Fi o sin luz:** el **RTC DS3231** con su **pila** conserva la hora. Es muy preciso (unos
  segundos al mes) y los horarios siguen sonando.
- **Si la app muestra RTC: Sin hora**, la pila puede estar agotada: cámbiela (CR2032) y sincronice
  la hora.
- Si la hora no es confiable, el timbre **no suena** en los horarios para no sonar a deshoras; la
  app lo indica como "Hora NO confiable".

## 7. Diagrama de conexiones

![Diagrama de conexiones](docs/diagrama_conexiones.png)

```mermaid
flowchart LR
    APP["App Timbre Escolar<br/>(PIN 2026 en cada orden)"] -. "Bluetooth SPP<br/>Timbre-Escolar-BT" .-> ESP
    WIFI(["Router Wi-Fi / Internet<br/>hora NTP"]) -. "Wi-Fi" .-> ESP
    subgraph ESP["ESP32 DevKit"]
        G23["GPIO 23"]
        G21["GPIO 21 · SDA"]
        G22["GPIO 22 · SCL"]
        VIN["VIN 5V"]
        GND["GND"]
    end
    G23 -->|IN| R["Módulo relé"]
    R -->|COM / NO| T["Campana del timbre"]
    G21 <-->|SDA| RTC["RTC DS3231<br/>+ pila CR2032"]
    G22 <-->|SCL| RTC
    F["Fuente 5 V ≥ 2 A"] --> VIN
    F --> R
```

| ESP32 | Conectado a |
|---|---|
| GPIO 23 | IN del módulo relé (activo en ALTO) |
| GPIO 21 | SDA del RTC DS3231 |
| GPIO 22 | SCL del RTC DS3231 |
| VIN / 5V | Fuente de 5 V (≥ 2 A); VCC del relé |
| 3V3 o 5V | VCC del RTC DS3231 |
| GND | GND común de todos los módulos |

> ⚠️ **Peligro eléctrico.** La campana funciona con la corriente de la red. Solo un electricista
> debe conectar el relé (COM / NO) a la campana.

## 8. Mensajes y soluciones

| Mensaje en la app | Qué hacer |
|---|---|
| Primero vincule el timbre "Timbre-Escolar-BT"… | Vincúlelo en el Bluetooth del teléfono (PIN 2026). |
| No se pudo conectar con "…" | Compruebe que el timbre tenga corriente y acérquese. |
| **Contraseña inválida… La orden NO se ejecutó** | Escriba la contraseña correcta en Ajustes. |
| El timbre no está conectado a Wi-Fi… | Configure el Wi-Fi en Ajustes o ponga la hora con el teléfono. |
| El timbre no encontró redes Wi-Fi | Acerque el router o escriba el nombre de la red a mano. |
| 🔋 Sin Wi-Fi: el timbre sigue funcionando con el RTC… | Normal; no hace falta hacer nada. Revise el router. |
| Reloj RTC: Sin hora | Cambie la pila del RTC y sincronice la hora. |
| Reloj RTC: No detectado | Avise al técnico (cables GPIO 21/22). |
| El timbre no tiene una hora confiable… | Sincronice la hora (Internet o teléfono). |
| El timbre no respondió | Pulse "Actualizar estado"; si sigue, desconecte y vuelva a conectar. |

## 9. Información técnica (órdenes Bluetooth)

Cada orden termina en `\n`. La app envía siempre `<PIN>` (por defecto 2026) en el 2.º campo.
En `SET_WIFI`, los caracteres `%`, `|`, espacio y saltos de línea se envían codificados (`%25`,
`%7C`, `%20`, `%0A`); el ESP32 los decodifica.

| Orden | Respuesta |
|---|---|
| `STATUS\|<PIN>` | `OK\|STATUS\|WIFI=0/1\|SSID=…\|IP=…\|RSSI=…\|TIME=…\|EPOCH=…\|RELIABLE=0/1\|TSRC=NTP/TELEFONO/RTC/NINGUNO\|TSTAT=…\|RTC=OK/SIN_HORA/NO_DETECTADO\|RTC_TIME=…\|RELAY=0/1\|EVT=…\|ALARMS=…` |
| `SCAN_WIFI\|<PIN>` | `OK\|WIFI_LIST\|SSID:RSSI,…` (o `NINGUNA`) |
| `SET_WIFI\|<PIN>\|<SSID>\|<PASS>` | `OK\|WIFI_GUARDADO_CONECTANDO` / `ERR\|SSID_INVALIDO` |
| `CLEAR_WIFI\|<PIN>` | `OK\|WIFI_BORRADO` |
| `SYNC_NTP\|<PIN>` | `OK\|NTP_SOLICITADO` / `ERR\|NO_WIFI` |
| `SET_TIME\|<PIN>\|<EPOCH_SEG>` | `OK\|HORA_ACTUALIZADA` (`_SIN_RTC` si el RTC no respondió) |
| `ON\|<PIN>` / `OFF\|<PIN>` | `OK\|RELE_ON` / `OK\|RELE_OFF` |
| `TEST_PULSE\|<PIN>\|<SEG>` | `OK\|PULSO_INICIADO` / `ERR\|SIN_HORA_CONFIABLE` |
| `SET_ALARM\|<PIN>\|<ID>\|<EN>\|<HR>\|<MIN>\|<SEG>\|<DIAS>\|<FECHA_O_NONE>` | `OK\|ALARMA_GUARDADA` |
| `DEL_ALARM\|<PIN>\|<ID>` | `OK\|ALARMA_ELIMINADA` |
| `SET_PIN\|<PIN>\|<NUEVO_PIN>` | `OK\|PIN_ACTUALIZADO` |

- `ID`: 0 a 15. `DIAS`: bit 0 = domingo … bit 6 = sábado (lunes a viernes = 62). Con fecha única
  la app envía `DIAS = 0` (el firmware exige que coincidan fecha y día si hay ambos).
- Formato de cada alarma en `ALARMS`: `id:en@h:m(Ns,d=mask,dt=fecha_o_-)`.
- Aviso espontáneo: `ERR|ALARMA_BLOQUEADA|ID=n` (un horario no sonó por hora no confiable).
- **Seguridad:** el ESP32 exige la contraseña en todas las órdenes (salvo `PING`). Sin ella o
  incorrecta responde `ERR|AUTH_INVALIDA` y no ejecuta nada.
- **Hora de Internet:** con Wi-Fi, el ESP32 sincroniza por NTP cada 6 horas; si falla, reintenta
  cada 15 minutos. El Wi-Fi caído se reintenta cada 5 minutos.
- **Fallas:** `STATUS` termina en `NTP_LAST=<epoch>` y `FAULT=<códigos>` (o `NINGUNA`). Si aparece
  una falla grave con la app conectada, el ESP32 envía `ERR|FALLA|<códigos>`. Con fecha u hora no
  válida o no confiable, los horarios no suenan.
- Compilar en Arduino IDE con *Partition Scheme: Huge APP (3MB No OTA)*.

## 10. Licencia

Software libre bajo **licencia MIT** (archivo `LICENSE`).
