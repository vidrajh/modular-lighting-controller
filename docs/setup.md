# Hardware and setup

[Overview](../README.md) · [MQTT reference](protocol.md)

## Hardware

The controller is a custom ESP32-C3 board. The PlatformIO project uses the `adafruit_qtpy_esp32c3` board profile. Pin numbers refer to ESP32 GPIOs.

| Signal | Pin | Purpose |
| --- | --- | --- |
| Module identification | GPIO 0 | Voltage divider read by the ADC |
| Output | GPIO 6 | Addressable LED data or transmit signal to the MAX485 module |
| OLED SDA | GPIO 1 | SSD1306 data |
| OLED SCL | GPIO 10 | SSD1306 clock |

The main board has a 12 kΩ pull-up. The LED module has a 4.7 kΩ identification resistor and the DMX module has a 10 kΩ resistor. At startup, the firmware selects DMX when the ADC reading is greater than 2200 and less than 3500. Other readings initialize the LED driver. The OLED reads the sensor separately and can display “No module” even when the LED driver is initialized.

Connect the intended module before powering the controller. Restart after changing modules. The firmware expects a 128 × 32 SSD1306 display at I²C address `0x3C` and an always-enabled transmitter on the DMX module.

## Network settings

Use an isolated test network with an MQTT broker that offers both TCP and WebSocket listeners. The original implementation uses plaintext MQTT without authentication. Keep these listeners off the public internet.

| Copy this template | Local destination | Settings |
| --- | --- | --- |
| [Firmware configuration](../firmware/include/config.example.h) | `firmware/include/config.h` | Wi-Fi name, password, broker hostname and MQTT TCP port |
| [Browser configuration](../web/config.example.js) | `web/config.js` | Broker WebSocket URL |

Replace the placeholders before connecting the hardware. Both destinations are ignored by Git. Anyone who can load the website can read its JavaScript settings, so keep secrets out of the browser file.

The ESP32 waits for Wi-Fi and then for a time signal from `pool.ntp.org` before connecting to MQTT. The original display clock uses a fixed UTC+2 offset.

## Firmware

Open the [firmware directory](../firmware) in PlatformIO or use PlatformIO Core from the repository root.

```sh
pio run -d firmware
```

With the intended board connected, upload the firmware and open the serial monitor.

```sh
pio run -d firmware -t upload
pio device monitor -b 115200
```

Check the serial output for the selected mode and connection status. The controller uses the MQTT client ID `ESP32Client`. Use a separate broker or a unique ID when operating multiple boards.

## Web interface

Serve the [web directory](../web) from the repository root.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory web
```

Open [the interface](http://127.0.0.1:8000/) and choose **LED krmilnik** or **DMX krmilnik** to match the attached module. The browser loads Tailwind CSS and MQTT.js from their original CDNs. The default WebSocket address is `ws://localhost:9001`.

- **LED** — Enter the strip length under *Število LED*. Set a color, enter a range such as `2,6,8,12-20,23` under *Razpon*, and select *Posveti*.
- **DMX** — Select *Dodaj napravo*, enter the fixture name, start address and channel count, then save. Select the fixture to adjust its levels. Use *Shrani novo sceno* to store a snapshot.

The interface stores fixtures and scenes in browser local storage. Use the same browser and origin to reopen them.

## Prototype constraints

The firmware subscribes to both output families. Use the controls for the attached module only. Keep strip lengths within 1–120 pixels and DMX channel addresses within 1–512. The prototype does not enforce every input limit. It includes serial diagnostics and a three-second delay before reporting static LED status. DMX frames are sent on command, so fixtures requiring continuous transmission may time out.
