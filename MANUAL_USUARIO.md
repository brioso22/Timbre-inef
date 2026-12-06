# Manual de usuario — Timbre Escolar

Versión 1.3.0 · App Android "Timbre Escolar" · Arduino Uno + Bluetooth HC-05 / HC-06 · Guía para la Dirección

El Timbre Escolar hace sonar la campana del centro en los horarios que usted programe. Se maneja
desde la app del teléfono por Bluetooth. Un reloj **RTC DS3231** con pila guarda la hora aunque
se vaya la luz.

---

## 1. Lo más importante

| Dato | Valor |
|---|---|
| Módulo Bluetooth del timbre | **HC-05 / HC-06** (o el nombre que le haya puesto el técnico) |
| PIN para vincular el módulo en el teléfono | **2026** (si el técnico no lo cambió, **1234**) |
| Contraseña de administración de la app | **2026** (se puede cambiar en Ajustes) |
| Horarios posibles | **10** (n.º 0 a 9) |

- **Cada orden** de la app (encender, apagar, probar, poner la hora, horarios, cambiar
  contraseña) lleva la contraseña. Si no coincide con la del timbre, la app muestra
  **"Contraseña inválida — Contraseña (PIN) incorrecta. La orden NO se ejecutó"** y el timbre
  **no hace nada**.
- La app solo da una orden por hecha cuando el timbre responde **OK**.

## 2. Primera vez: instalar y conectar

1. Instale **timbre.apk** en el teléfono. Si Android lo pide, permita instalar apps de este
   origen.
2. Encienda el Bluetooth del teléfono.
3. En *Ajustes del teléfono → Bluetooth → Vincular nuevo dispositivo*, elija el módulo
   (**HC-05**, **HC-06** o el nombre del timbre) y escriba el PIN **2026** (o **1234**).
4. Abra la app **Timbre Escolar**, acepte el permiso de *Dispositivos cercanos / Bluetooth* y
   pulse **Conectar al timbre**.
5. Si el teléfono tiene varios equipos vinculados, la app pregunta **"¿Cuál es el timbre?"**:
   toque el módulo del timbre. La app lo recuerda para las próximas veces.
6. Si aparece **"Contraseña inválida"**, vaya a **Ajustes**, escriba la contraseña correcta y
   pulse **Guardar y comprobar**.
7. Pulse **Poner la hora con este teléfono** (pantalla Inicio) para poner en hora el timbre y el
   reloj RTC.

## 3. Cómo se ve la app

- Arriba, la barra azul muestra **Conectado** (verde) o **Desconectado** (rojo).
- Abajo están las pestañas **Inicio**, **Horarios** y **Ajustes**; la activa se resalta en azul.
- Mientras no haya conexión, los botones que envían órdenes aparecen en gris (desactivados).

## 3.1 Pantalla Inicio

- **Conexión Bluetooth:** botón **Conectar al timbre / Desconectar** y el módulo elegido. Si la conexión
  se corta sola, la app intenta reconectar una vez.
- **Estado del timbre** (lo que responde el timbre a STATUS):
  - **Fecha y hora del timbre.**
  - **Reloj RTC (DS3231):** *OK* (tiene hora válida) o *SIN_HORA* (hay que poner la hora).
  - **Timbre (relé, pin 8):** *Encendido (sonando)* o *Apagado*.
  - **Horarios activos:** lista con la hora, los días y los segundos de cada uno.
  - **Actualizar estado:** vuelve a preguntar al timbre.
- **Control manual del timbre** (actúa directamente sobre el relé del pin 8):
  - **Encender:** suena hasta que pulse **Apagar**.
  - **Apagar:** lo detiene.
  - **Pulso de prueba → Probar N s:** suena de 1 a 60 segundos y se apaga solo.
- **Hora del timbre:** **Poner la hora con este teléfono** pone la hora del teléfono en el
  Arduino y en el reloj RTC DS3231.

## 4. Pantalla Horarios (máximo 10)

- **+ Agregar horario:** hora (0-23), minutos, segundos que suena (1-60) y los días (*Lun a Vie*,
  *Todos* o los que marque; los días elegidos se ven en azul con ✓). Pulse **Guardar en el timbre**. Opcional: una **fecha única** (AAAA-MM-DD), por ejemplo para un acto.
- Cada horario se puede **activar / desactivar**, **editar** o **borrar**.
- **Leer del timbre** muestra lo que el timbre tiene guardado.
- Si ya hay 10 horarios, la app pide borrar uno antes de crear otro.

## 5. Pantalla Ajustes

- **Contraseña de administración (PIN):**
  - **Mostrar contraseña** permite consultar la que usa este teléfono.
  - **Escribir la contraseña del timbre → Guardar y comprobar:** la guarda en el teléfono y la
    comprueba con el timbre (avisa si es incorrecta).
  - **Volver a 2026:** recupera la contraseña de fábrica en este teléfono.
- **Cambiar la contraseña en el timbre:** pone una nueva (4 a 16 números) dentro del Arduino.
  Este teléfono se actualiza solo; en otros teléfonos hay que escribir la nueva. Anótela en un
  lugar seguro.
- **Módulo Bluetooth del timbre:** muestra el módulo elegido; **Elegir otro módulo** permite
  cambiarlo.

## 6. La hora y el reloj RTC DS3231

- El Arduino lleva la hora con el **RTC DS3231**, que tiene una **pila de respaldo**: si se va la
  luz, al volver el timbre sigue en hora.
- **Sincronizar:** pulse **Poner la hora con este teléfono**. Se envía la hora exacta del teléfono
  (`SET_TIME`) y se guarda en el RTC.
- Hágalo **la primera vez**, **al cambiar la pila** y cuando la app muestre **RTC: SIN_HORA**.
- El DS3231 es muy preciso (unos pocos segundos al mes); revise la hora una vez al mes.

## 7. Diagrama de conexiones

![Diagrama de conexiones](docs/diagrama_conexiones.png)

```mermaid
flowchart LR
    APP["App Timbre Escolar<br/>(cada orden con PIN 2026)"] -. "Bluetooth SPP" .-> HC
    subgraph UNO["Arduino Uno"]
        D10["Pin 10 (RX)"]
        D11["Pin 11 (TX)"]
        D8["Pin 8"]
        A4["A4 · SDA"]
        A5["A5 · SCL"]
        V5["5V"]
        GND["GND"]
    end
    HC["Módulo HC-05 / HC-06"] -->|TXD| D10
    D11 -->|"divisor 1 kΩ / 2 kΩ"| HC
    D8 -->|IN| R["Módulo relé"]
    R -->|COM / NO| T["Campana del timbre"]
    A4 <-->|SDA| RTC["RTC DS3231<br/>+ pila"]
    A5 <-->|SCL| RTC
    V5 --> HC
    V5 --> R
    V5 --> RTC
```

| Arduino Uno | Conectado a |
|---|---|
| Pin 10 (RX) | TXD del HC-05 / HC-06 |
| Pin 11 (TX) | RXD del HC-05 / HC-06 **a través de un divisor 1 kΩ / 2 kΩ** (el RXD trabaja a 3,3 V) |
| Pin 8 | IN del módulo relé |
| A4 | SDA del RTC DS3231 |
| A5 | SCL del RTC DS3231 |
| 5V | VCC del HC-05, del relé y del RTC |
| GND | GND común de todos los módulos |

> ⚠️ **Peligro eléctrico.** La campana funciona con la corriente de la red. Solo un electricista
> debe conectar el relé (COM / NO) a la campana.

## 8. Mensajes y soluciones

| Mensaje en la app | Qué hacer |
|---|---|
| Primero vincule el módulo del timbre… | Vincúlelo en el Bluetooth del teléfono (sección 2). |
| ¿Cuál es el timbre? | Toque el módulo del timbre en la lista. |
| No se pudo conectar con "…" | Compruebe que el timbre tenga corriente y acérquese. |
| **Contraseña inválida… La orden NO se ejecutó** | Escriba la contraseña correcta en Ajustes (por defecto 2026). |
| El timbre no respondió | Pulse "Actualizar estado"; si sigue, desconecte y vuelva a conectar. |
| Reloj RTC: SIN_HORA | Pulse "Poner la hora con este teléfono". Si vuelve a pasar tras un corte de luz, cambie la pila del RTC. |
| Ya hay 10 horarios | Borre uno antes de crear otro. |

## 9. Información técnica (órdenes Bluetooth)

Cada orden termina en salto de línea `\n`. `<PIN>` es la contraseña de administración (por
defecto 2026). Con contraseña incorrecta o sin ella, el Arduino responde `ERR|AUTH_INVALIDA`.

| Orden | Respuesta esperada |
|---|---|
| `STATUS\|<PIN>` | `OK\|STATUS\|TIME=…\|RTC=OK o SIN_HORA\|RELAY=0 o 1\|ALARMS=…` |
| `ON\|<PIN>` / `OFF\|<PIN>` | `OK\|RELE_ON` / `OK\|RELE_OFF` |
| `TEST_PULSE\|<PIN>\|<SEG>` | `OK\|PULSO_INICIADO` |
| `SET_TIME\|<PIN>\|<EPOCH_SEG>` | `OK\|HORA_ACTUALIZADA` |
| `SET_ALARM\|<PIN>\|<ID>\|<EN>\|<HR>\|<MIN>\|<PULSE_SEC>\|<DAYS_MASK>\|<FECHA_O_NONE>` | `OK\|ALARMA_GUARDADA` |
| `DEL_ALARM\|<PIN>\|<ID>` | `OK\|ALARMA_ELIMINADA` |
| `SET_PIN\|<PIN>\|<NUEVO_PIN>` | `OK\|PIN_ACTUALIZADO` |

- `ID`: 0 a 9. `EN`: 1 activo, 0 inactivo. `DAYS_MASK`: bit 0 = domingo … bit 6 = sábado
  (lunes a viernes = 62). `FECHA_O_NONE`: `AAAA-MM-DD` o `NONE`.
- Formato de cada alarma en `ALARMS`: `id:en@hh:mm(Ns,d=mask,dt=fecha_o_-)`, separadas por comas.
- `EPOCH_SEG`: segundos Unix (UTC) del teléfono.

## 10. Licencia

Software libre bajo **licencia MIT** (archivo `LICENSE`).
