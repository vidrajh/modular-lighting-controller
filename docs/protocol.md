# MQTT reference

[Overview](../README.md) · [Hardware setup](setup.md)

The browser publishes UTF-8 JSON. Pixel indices start at **0** and DMX addresses start at **1**. One board controls one output module at a time.

| Topic | Publisher | Message |
| --- | --- | --- |
| `led/control` | Console | Static pixel selection or effect |
| `led/status` | Board | Applied selection or effect settings |
| `dmx/device` | Console | Absolute channel levels for a fixture |
| `dmx/scene` | Console | A snapshot of one or more fixtures |
| `device/connected` | Board | Plain text `connected` when MQTT connects |

The firmware uses a 1024-byte MQTT packet buffer. Allow room for the topic and protocol header. Keep scenes small enough to fit in one packet.

## Static LEDs

Publish to `led/control`. This stops the current effect and clears all unselected pixels. Use an empty `leds` array for blackout.

```json
{
  "type": "led",
  "count": 30,
  "leds": [0, 1, 2, 8],
  "color": "#67E8CB",
  "brightness": 64
}
```

The board replies on `led/status` with `activeLEDs`, `color` and a timestamp in seconds since boot. The interface uses the last strip length entered in the browser.

## Effects

Publish to `led/control`. Choose `rainbow`, `fade` or `strobe`. The animation runs on the ESP32. The browser animates a preview when it receives the effect settings on `led/status`. The strobe effect flashes both the preview and the strip.

```json
{
  "type": "effect",
  "effect": "fade",
  "speed": 50,
  "count": 30,
  "color": "#67E8CB"
}
```

Use 1–120 pixels, a brightness of 0–255 for static selections and an effect speed of 1–100. Effects inherit the current strip brightness. Higher speeds shorten the interval between updates.

## Fixtures

Publish to `dmx/device`. A fixture can use up to 32 channels in the console. The last address must be at most 512. Levels range from 0 to 255.

```json
{
  "type": "DMX_device",
  "name": "Stage left",
  "channels": 3,
  "channel_val": [
    { "channel": 1, "value": 64 },
    { "channel": 2, "value": 0 },
    { "channel": 3, "value": 160 }
  ]
}
```

## Scenes

Publish to `dmx/scene`. The board writes the listed channels into one frame. Check each address before publishing. Unlisted channels keep their previous values. If an address appears twice, the last entry wins.

```json
{
  "type": "DMX_scene",
  "scene": "Blue hour",
  "devices": [
    { "name": "Stage left", "channels": [{ "channel": 3, "value": 160 }] },
    { "name": "Stage right", "channels": [{ "channel": 6, "value": 90 }] }
  ]
}
```

The original browser code includes a `timestamp` in Unix milliseconds on static LED, fixture and scene commands. Effect commands omit it. The firmware logs timing diagnostics over serial. Effect status messages report uptime in milliseconds, while static LED status messages use seconds. The firmware does not publish DMX acknowledgments.
