# Modular Lighting Controller

**Bachelor’s thesis in Electrical Engineering · Vid Rajh · University of Ljubljana · 2025**

I designed a modular lighting controller that lets a user operate addressable LED strips and DMX512 fixtures from a web browser. The same ESP32-C3 board drives either output. A resistor on each interchangeable module tells the microcontroller which protocol to use at startup.

<p align="center">
  <img src="docs/images/controller.png" width="46%" alt="ESP32-C3 controller board with USB-C and a module header">
  <img src="docs/images/led.png" width="21%" alt="Addressable LED output module">
  <img src="docs/images/dmx.png" width="27%" alt="DMX512 module with a MAX485 transceiver">
</p>
<p align="center"><em>PCB models from the thesis, from left to right — main controller, LED module and DMX512 module.</em></p>

[Embedded firmware](firmware/src/main.cpp) · [Web interface](web) · [Hardware and setup](docs/setup.md) · [MQTT reference](docs/protocol.md)

## System design

The browser sends JSON commands to an MQTT broker over WebSockets. The ESP32-C3 connects to the same broker over Wi-Fi. The browser stores fixture definitions and scenes, while the firmware generates the electrical signals that drive the lighting hardware.

| Component | Implementation |
| --- | --- |
| Main board | Custom ESP32-C3 PCB with USB-C power, a module identification input and an OLED display |
| LED module | FastLED control of up to 120 addressable pixels, with individual selection, brightness and animated effects |
| DMX512 module | MAX485 transceiver and a 512-channel frame for individual fixtures or groups of fixtures |
| Firmware | C++ with the Arduino framework and PlatformIO |
| Web interface | HTML, Tailwind CSS, JavaScript and MQTT.js |

## Web interface

The interface retains the original Slovenian labels and layout. The screenshots below are Figures 19 and 21 from the thesis.

| LED control | DMX512 control |
| :---: | :---: |
| [![Original LED interface showing selected orange pixels](docs/images/led-interface.png)](docs/images/led-interface.png) | [![Original DMX interface showing two fixtures and a saved scene](docs/images/dmx-interface.png)](docs/images/dmx-interface.png) |

**LED krmilnik** lets the user select individual pixels or ranges, adjust the color and brightness, and run rainbow, fade or strobe effects. The strip visualization updates when the controller publishes its status.

**DMX krmilnik** groups channels into fixtures and lets the user save their levels as a scene. Running the scene sends all its fixture settings in one MQTT message.

## Response time

For the thesis, I measured the delay between sending a command from the browser and receiving it on the ESP32-C3. I used NTP to synchronize the controller clock and recorded ten measurements for each command type.

| Command | Mean delay |
| --- | ---: |
| Addressable LED strip | 139.0 ms |
| One 10-channel DMX fixture | 137.4 ms |
| Three 10-channel fixtures in a scene | 143.8 ms |

These are the original prototype results from section 4.1, Table 3. They measure message delivery and exclude the physical response of the lights.

## Running the project

Start with the [setup guide](docs/setup.md) for the pin assignments, local configuration and PlatformIO build commands. The [MQTT reference](docs/protocol.md) explains the payloads exchanged between the browser and the controller.

This repository contains the July 2025 firmware and web interface. Network settings are supplied through local configuration files. The PCB models illustrate the hardware design. Altium source files and the original broker deployment are outside the repository.

---

*Inteligentno krmiljenje razsvetljave z mikrokrmilniškim sistemom*

Vid Rajh · Faculty of Electrical Engineering, University of Ljubljana · 2025
