# Modular Lighting Controller

Control a WS2812 LED strip or DMX512 stage lights from a browser. The same ESP32-C3 board runs both outputs, one at a time. Snap on a module before power-up and the firmware selects the protocol automatically.

[Setup guide](docs/setup.md) · [MQTT messages](docs/protocol.md) · [Firmware](firmware/src/main.cpp) · [Web interface](web/)

<p align="center">
  <img src="docs/images/strip-board.jpg" width="49%" alt="Controller with the LED strip module and its white four-pin socket">
  <img src="docs/images/dmx-board.jpg" width="49%" alt="Controller with the DMX512 module, MAX485 transceiver and three solder pads">
</p>

## From the browser to the lights

The [dashboard](web/index.html) publishes JSON over MQTT using WebSockets. The ESP32-C3 connects to the same broker over Wi-Fi and generates the output signal on GPIO 6. The OLED shows the selected module, Wi-Fi signal strength and broker connection.

### Addressable LED strip

[![USB-powered controller connected to a strip of ten illuminated RGB pixels](docs/images/strip-connected.jpg)](docs/images/strip-connected.jpg)

<details>
<summary>Watch the strip plug in and light up</summary>

![The four-pin plug slides into the LED module and the pixels light up in sequence](docs/images/strip-connect.gif)

</details>

In **LED krmilnik**, enter the strip length, choose a color and select pixels by index or range. For example, `2-6,10-14` lights two groups of five pixels. The first pixel is `0`. The board runs rainbow, fade and strobe effects locally with FastLED and publishes status on `led/status`.

### DMX512 fixtures

[![Three leads soldered to the DMX board run through an XLR connector to a blue and teal stage light](docs/images/dmx-connected.jpg)](docs/images/dmx-connected.jpg)

<details>
<summary>Watch the DMX leads connect to the board and the XLR plug mate with the fixture</summary>

![Leads land on D−, D+ and GND, solder joints form, then the XLR mates with the fixture and the lenses illuminate](docs/images/dmx-connect.gif)

</details>

In **DMX krmilnik**, give each fixture a starting address and a channel count. Three 10-channel lights can start at `1`, `11` and `21`. Set their levels and save a scene. Running it sends one `dmx/scene` message, and the controller updates the specified channels in a single DMX frame. The browser stores fixtures and scenes locally.

| [LED controls](web/js/led.js) | [DMX fixtures and scenes](web/js/dmx.js) |
| :---: | :---: |
| [![LED dashboard with groups of turquoise pixels selected on a 30-pixel strip](docs/images/led-dashboard.png)](docs/images/led-dashboard.png) | [![DMX dashboard with three fixtures on channels 1 through 30 and three saved scenes](docs/images/dmx-dashboard.png)](docs/images/dmx-dashboard.png) |

*The screenshots show the original Slovenian interface with example data. Select either image for a full-size view.*

## How the controller identifies a module

Four magnetic contacts carry power, ground, data and a sense signal. A resistor on each module forms a voltage divider with the main board’s 12 kΩ pull-up to 3.3 V. At startup, the firmware reads the voltage on GPIO 0 and initializes the corresponding driver.

| Module | ID resistor | Nominal sense voltage | Output |
| --- | ---: | ---: | --- |
| LED strip | 4.7 kΩ | 0.93 V | Up to 120 addressable pixels |
| DMX512 | 10 kΩ | 1.50 V | 512 channels through a MAX485 transceiver |

<p align="center">
  <img src="docs/images/contacts.jpg" width="49%" alt="Four spring contacts between two magnets on the separated boards">
  <img src="docs/images/display.jpg" width="49%" alt="Side view of the 128 × 32 OLED above the ESP32-C3 module">
</p>

*Blender renders based on the PCB designs. The display graphics, magnetic connector, wiring and lighting effects are illustrative.*

## Running the project

1. **Configure the broker.** Use a private test network with MQTT over TCP for the board and WebSockets for the browser. Copy [config.example.h](firmware/include/config.example.h) to `firmware/include/config.h` and [config.example.js](web/config.example.js) to `web/config.js`. Point both at the same broker. The board needs access to `pool.ntp.org` during startup.
2. **Attach one module and flash the board.** Check the [pinout](docs/setup.md#hardware) and follow the [PlatformIO instructions](docs/setup.md#firmware). Restart after changing modules.
3. **Serve the dashboard** from the repository root and open [localhost:8000](http://127.0.0.1:8000/). Choose the controls that match the attached module.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory web
```

**Prototype limits.** The MQTT connection uses plaintext without authentication. Keep the broker off the public internet. The firmware sends DMX frames on command, so fixtures that require a continuous signal may time out. See the [MQTT reference](docs/protocol.md) for packet limits and example payloads.

## Measured command delay

I compared the timestamp sent by the browser with the time logged by the ESP32-C3 after parsing each command. I synchronized the controller clock with NTP and ran ten trials per command type.

| Command | Mean delay |
| --- | ---: |
| Addressable LED strip | 139.0 ms |
| One 10-channel DMX fixture | 137.4 ms |
| Scene with three 10-channel fixtures | 143.8 ms |

The three-fixture scene took 6.4 ms longer on average than a single fixture. Individual delays occasionally reached two seconds. These measurements exclude the time it took the lights to respond.

---

This repository contains the July 2025 firmware and dashboard. The Altium source files and broker deployment are separate.

I designed the three PCBs, wrote the firmware and built the web interface as my bachelor’s degree project at the University of Ljubljana, Faculty of Electrical Engineering.

[Vid Rajh](https://github.com/vidrajh) · 2025
