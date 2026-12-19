#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <FastLED.h>
#include <ArduinoJson.h>
#include <esp_dmx.h>
#include <time.h>
#include <sys/time.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#include "config.h"

const char* status_topic = "device/connected";
const char* led_status_topic = "led/status";
const char* led_control_topic = "led/control";
const char* dmx_device_topic = "dmx/device";
const char* dmx_scene_topic = "dmx/scene";

// ====== Klienti ======
WiFiClient espClient;
PubSubClient client(espClient);

// ====== SENSE pin ======
#define SENSE_PIN 0

// ====== FastLed variables ======
#define LED_PIN     6
#define MAX_LEDS    120
CRGB leds[MAX_LEDS];

String currentEffect = "";
int effectSpeed = 100;
CRGB effectColor = CRGB::White;
int ledCount = MAX_LEDS;
unsigned long lastUpdate = 0;
int rainbowHue = 0;
bool strobeState = false;

// ====== DMX variables ======
bool isDMX = false;

const int txPin = 6;         // TX pin
const int rxPin = DMX_PIN_NO_CHANGE;  // Not used
const int enPin = DMX_PIN_NO_CHANGE;  // Not used (permanently enabled transceiver)

const dmx_port_t dmxPort = DMX_NUM_1;
byte dmx_data[DMX_PACKET_SIZE] = {0};  // 513 bytes, start code + 512 channels

// ====== OLED variables ======
#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 32
#define SDA_PIN 1
#define SCL_PIN 10
#define OLED_ADDR 0x3C

Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);

// ---- Wi-Fi bar levels ----
const uint8_t wifiBars0[] PROGMEM = {
  0b00000000,
  0b00000000,
  0b00000000,
  0b00000000,
  0b00000000,
  0b00000000,
  0b00000000,
  0b00000000
};

const uint8_t wifiBars1[] PROGMEM = {
  0b00000000,
  0b00000000,
  0b00000000,
  0b00000000,
  0b10000000,
  0b10000000,
  0b10000000,
  0b00000000
};

const uint8_t wifiBars2[] PROGMEM = {
  0b00000000,
  0b00000000,
  0b00000000,
  0b00100000,
  0b10100000,
  0b10100000,
  0b10100000,
  0b00000000
};

const uint8_t wifiBars3[] PROGMEM = {
  0b00000000,
  0b00000000,
  0b00001000,
  0b00101000,
  0b10101000,
  0b10101000,
  0b10101000,
  0b00000000
};

const uint8_t wifiBars4[] PROGMEM = {
  0b00000000,
  0b00000010,
  0b00001010,
  0b00101010,
  0b10101010,
  0b10101010,
  0b10101010,
  0b00000000
};

const uint8_t checkIcon[] PROGMEM = {
  0b00000000,
  0b00000001,
  0b00000010,
  0b10000100,
  0b01001000,
  0b00110000,
  0b00000000,
  0b00000000
};

const uint8_t crossIcon[] PROGMEM = {
  0b00111100,
  0b01000010,
  0b10100001,
  0b10010001,
  0b10001001,
  0b10000101,
  0b01000010,
  0b00111100
};

// ====== Function prototypes ======
void connectToWiFi();
void reconnectMQTT();
void callback(char* topic, byte* payload, unsigned int length);
void handleLedControl(String msg);
void individualLedHandler(JsonDocument& doc);
void effectHandler(JsonDocument& doc);
void startEffect(const char* effectName, int speed, const char* hexColor, int count);
void loopEffect();
void handleDmxDevice(String msg);
void handleDmxScene(String msg);
void syncTimeWithNTP();
unsigned long long getUtcMillis();
void displayOLED(String msg, int size, int textX, int textY);
void loopOLED();
struct tm getSloveniaTime();
uint8_t getWifiLevel(int rssi);
bool isMqttConnected();


// ====== Setup ======
void setup() {
  // Ensure pin starts LOW to prevent startup LED glitch
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);
  delay(10);

  Serial.begin(115200);

  //== OLED ==
  Wire.begin(SDA_PIN, SCL_PIN);
  display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR);
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);

  display.clearDisplay();
  displayOLED("Initializing ...", 1, 0, 16);
  display.display();
  delay(1000);

  //== WIFI ==
  connectToWiFi();

  //== SYNC time to UTC ==
  syncTimeWithNTP();

  //== MQTT ==
  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(callback);


  int sense = analogRead(SENSE_PIN);
  isDMX = (sense > 2200 && sense < 3500);  // Adjust this threshold based on your resistor divider

  if (isDMX) {
    Serial.println("DMX mode");

    //== DMX ==
    dmx_config_t config = DMX_CONFIG_DEFAULT;
    dmx_personality_t personalities[] = {};  // No personalities needed for TX-only
    dmx_driver_install(dmxPort, &config, personalities, 0);
    dmx_set_pin(dmxPort, txPin, rxPin, enPin);

  } else {
    Serial.println("LED mode");

    //== LED ==
    FastLED.addLeds<NEOPIXEL, LED_PIN>(leds, MAX_LEDS);
    FastLED.clear();

    leds[2] = CRGB::Red;     // LED 0 → RED
    leds[0] = CRGB::Green;   // LED 1 → GREEN
    leds[1] = CRGB::Blue;    // LED 2 → BLUE

    FastLED.show();
    delay(1000);
  }

  //== DMX ==
  /*dmx_config_t config = DMX_CONFIG_DEFAULT;
  dmx_personality_t personalities[] = {};  // No personalities needed for TX-only
  dmx_driver_install(dmxPort, &config, personalities, 0);
  dmx_set_pin(dmxPort, txPin, rxPin, enPin);*/

    //== LED ==
  /*FastLED.addLeds<NEOPIXEL, LED_PIN>(leds, MAX_LEDS);
  FastLED.clear();

  leds[2] = CRGB::Red;     // LED 0 → RED
  leds[0] = CRGB::Green;   // LED 1 → GREEN
  leds[1] = CRGB::Blue;    // LED 2 → BLUE

  FastLED.show();
  delay(3000);*/
}

// ====== Loop ======
void loop() {
  if (!client.connected()) {
    reconnectMQTT();
  }
  client.loop();
  loopEffect();
  loopOLED();
}


// ====== Connect to WiFi ======
void connectToWiFi() {
  WiFi.begin(ssid, password);
  Serial.print("Povezovanje na WiFi");

  display.clearDisplay();
  displayOLED("Connecting ...", 1, 0, 16);
  display.display();

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println("\nPovezano na WiFi");
  Serial.print("IP naslov: ");
  Serial.println(WiFi.localIP());
}

// ====== Connect to MQTT brooker ======
void reconnectMQTT() {
  while (!client.connected()) {

    Serial.print("Povezovanje na MQTT...");
    if (client.connect("ESP32Client")) {
      Serial.println("Uspešno!");
      client.subscribe(led_status_topic);
      client.subscribe(led_control_topic);
      client.subscribe(dmx_device_topic);
      client.subscribe(dmx_scene_topic);
      client.publish(status_topic, "connected");
    } else {
      Serial.print("Napaka, koda: ");
      Serial.println(client.state());
      delay(5000);
    }
  }
}

// ====== Function at received MQTT message ======
void callback(char* topic, byte* payload, unsigned int length) {
  // translate payload to readable
  String msg;
  for (unsigned int i = 0; i < length; i++) {
    msg += (char)payload[i];
  }

  // serial print message and topic
  Serial.println("────────────────────────────");
  Serial.print("MQTT prejeto\n Topic: ");
  Serial.println(topic);
  Serial.print(" Vsebina: ");
  Serial.println(msg);
  Serial.println("────────────────────────────");

  // check the topic
  if (strcmp(topic, "led/control") == 0) {
    handleLedControl(msg);
  }
  else if (strcmp(topic, "dmx/device") == 0) {
    handleDmxDevice(msg);
  }
  else if (strcmp(topic, "dmx/scene") == 0) {
    handleDmxScene(msg);
  }
  // ... more topics
  else {
    Serial.println("⚠️ Neznan topic – brez akcije.");
  }
}

// ====== led/control handler ======
void handleLedControl(String msg) {
  StaticJsonDocument<768> doc;
  DeserializationError err = deserializeJson(doc, msg);

  unsigned long long espTime = getUtcMillis();
  unsigned long long webTime = doc["timestamp"];


  Serial.printf("ESP čas (UTC ms): %llu\n", espTime);
  Serial.printf("Web čas (UTC ms): %llu\n", webTime);
  Serial.printf("Zakasnitev: %lld ms\n", espTime - webTime);


  if (err) {
    Serial.println("❌ Napaka pri parsiranju LED JSON!");
    return;
  }

  const char* type = doc["type"];
  if (!type) {
    Serial.println("❌ Ni podan type v sporočilu!");
    return;
  }

  if (strcmp(type, "led") == 0) {

    Serial.println("Prejeto sporočilo za individualne LED.");
    individualLedHandler(doc);

  } else if (strcmp(type, "effect") == 0) {
    Serial.println("Prejeto sporočilo za efekt.");
    effectHandler(doc);

  } else {
    Serial.print("⚠️ Neznan type: ");
    Serial.println(type);
  }
}

// ====== Individual LED handler ======
void individualLedHandler(JsonDocument& doc) {
  currentEffect = ""; // cancel effects

  int count = doc["count"] | MAX_LEDS;
  if (count > MAX_LEDS) count = MAX_LEDS;

  int brightness = doc["brightness"] | 255;
  const char* hexColor = doc["color"] | "#FFFFFF";
  JsonArray activeLEDs = doc["leds"];

  long color = strtol(&hexColor[1], NULL, 16);
  uint8_t r = (color >> 16) & 0xFF;
  uint8_t g = (color >> 8) & 0xFF;
  uint8_t b = color & 0xFF;

  FastLED.clear();
  FastLED.setBrightness(brightness);

  for (int i : activeLEDs) {
    Serial.printf("🔍 Prejet indeks: %d\n", i);
    if (i >= 0 && i < count) {
      leds[i] = CRGB(r, g, b);
      Serial.printf("🔷 LED[%d] = R:%d G:%d B:%d\n", i, leds[i].r, leds[i].g, leds[i].b);
    }
  }

  for (int i = 0; i < MAX_LEDS; i++) {
    Serial.printf("zacetek: LED[%d] = R:%3d G:%3d B:%3d\n", i, leds[i].r, leds[i].g, leds[i].b);
  }

  FastLED.show();

  for (int i = 0; i < MAX_LEDS; i++) {
    Serial.printf("konec: LED[%d] = R:%3d G:%3d B:%3d\n", i, leds[i].r, leds[i].g, leds[i].b);
  }

  Serial.println("LED posodobitev izvedena.");

  delay(3000);

  // ====== Publish LED status ======
  StaticJsonDocument<512> statusDoc;
  statusDoc["color"] = hexColor;
  statusDoc["timestamp"] = millis() / 1000;

  JsonArray arr = statusDoc.createNestedArray("activeLEDs");
  for (int i : activeLEDs) {
    arr.add(i);
  }

  char buffer[1024];
  size_t len = serializeJson(statusDoc, buffer);
  client.publish("led/status", buffer, len);

  Serial.println("LED status poslan na MQTT.");
}

// ====== LED effect handler ======
void effectHandler(JsonDocument& doc){

  const char* effect = doc["effect"];
  int speed = doc["speed"] | 100;
  const char* hexColor = doc["color"] | "#FFFFFF";
  int count = doc["count"] | MAX_LEDS;

  startEffect(effect, speed, hexColor, count);

  // pošlji povratno informacijo
  StaticJsonDocument<256> statusDoc;
  statusDoc["timestamp"] = millis();
  JsonObject eff = statusDoc.createNestedObject("effect");
  eff["name"] = effect;
  eff["speed"] = speed;
  eff["color"] = hexColor;

  char buffer[256];
  serializeJson(statusDoc, buffer);
  client.publish("led/status", buffer);

}

void startEffect(const char* effectName, int speed, const char* hexColor, int count) {
  currentEffect = String(effectName);

  effectSpeed = map(speed, 0, 100, 100, 1);

  ledCount = min(count, MAX_LEDS);

  long colorVal = strtol(hexColor + 1, NULL, 16);
  effectColor = CRGB((colorVal >> 16) & 0xFF, (colorVal >> 8) & 0xFF, colorVal & 0xFF);

  lastUpdate = 0;
  rainbowHue = 0;
  strobeState = false;
}

void loopEffect() {
  if (currentEffect == "") return;  // ni efekta

  if (millis() - lastUpdate < effectSpeed) return;
  lastUpdate = millis();

  if (currentEffect == "rainbow") {
    for (int i = 0; i < ledCount; i++) {
      leds[i] = CHSV((rainbowHue + i * 256 / ledCount) % 256, 255, 255);
    }
    rainbowHue = (rainbowHue + 1) % 256;
    FastLED.show();

  } else if (currentEffect == "fade") {
    static int pos = 0;

    // najprej zatemni vse LED (ustvari "sledenje")
    for (int i = 0; i < ledCount; i++) {
      leds[i].fadeToBlackBy(40);  // moč sledenja (večja = krajši rep)
    }

    // trenutna svetla pika
    leds[pos] = effectColor;

    // pomik pozicije
    pos = (pos + 1) % ledCount;

    FastLED.show();

  } else if (currentEffect == "strobe") {
    strobeState = !strobeState;
    for (int i = 0; i < ledCount; i++) {
      leds[i] = strobeState ? effectColor : CRGB::Black;
    }
    FastLED.show();
  }
}

// ====== DMX Device handler ======
void handleDmxDevice(String msg){

  StaticJsonDocument<768> doc;
  DeserializationError err = deserializeJson(doc, msg);
  if (err) {
    Serial.println("Error parsing DMX JSON payload");
    return;
  }

  unsigned long long espTime = getUtcMillis();
  unsigned long long webTime = doc["timestamp"] | 0;

  Serial.printf("ESP čas (UTC ms): %llu\n", espTime);
  Serial.printf("Web čas (UTC ms): %llu\n", webTime);
  Serial.printf("Zakasnitev: %lld ms\n", espTime - webTime);


  const char* name = doc["name"];
  int channels = doc["channels"];
  JsonArray values = doc["channel_val"];

  Serial.printf("DMX Device: %s (%d channels)\n", name, channels);

  for (JsonObject val : values) {
    int channel = val["channel"];
    int value = val["value"];

    if (channel >= 1 && channel <= DMX_PACKET_SIZE) {
      dmx_data[channel] = value;  // DMX is 1-based; array is 0-based
      Serial.printf("  → Ch %d = %d\n", channel, value);
    } else {
      Serial.printf("Channel %d out of range!\n", channel);
    }
  }
  // Send updated DMX data
  dmx_write(dmxPort, dmx_data, DMX_PACKET_SIZE);
  dmx_send_num(dmxPort, DMX_PACKET_SIZE);

  dmx_wait_sent(dmxPort, DMX_TIMEOUT_TICK);  // Wait until transmission is done
}

void handleDmxScene(String msg){

  StaticJsonDocument<2048> doc;  // Adjust size depending on your max scene size
  DeserializationError err = deserializeJson(doc, msg);
  if (err) {
    Serial.println("Error parsing DMX Scene JSON payload");
    return;
  }

  unsigned long long espTime = getUtcMillis();
  unsigned long long webTime = doc["timestamp"] | 0;

  Serial.printf("ESP čas (UTC ms): %llu\n", espTime);
  Serial.printf("Web čas (UTC ms): %llu\n", webTime);
  Serial.printf("Zakasnitev: %lld ms\n", espTime - webTime);


  const char* sceneName = doc["scene"];
  JsonArray devices = doc["devices"];

  Serial.printf("DMX Scene: %s (%d devices)\n", sceneName, devices.size());

  for (JsonObject device : devices) {
    const char* deviceName = device["name"];
    JsonArray channels = device["channels"];

    Serial.printf("Device: %s\n", deviceName);

    for (JsonObject ch : channels) {
      int channel = ch["channel"];
      int value = ch["value"];

      if (channel >= 1 && channel <= DMX_PACKET_SIZE) {
        dmx_data[channel] = value;
        Serial.printf("  → Ch %d = %d\n", channel, value);
      } else {
        Serial.printf("Channel %d out of range!\n", channel);
      }
    }
  }

  // Send updated DMX data
  dmx_write(dmxPort, dmx_data, DMX_PACKET_SIZE);
  dmx_send_num(dmxPort, DMX_PACKET_SIZE);

  dmx_wait_sent(dmxPort, DMX_TIMEOUT_TICK);
}

void syncTimeWithNTP() {
  configTime(0, 0, "pool.ntp.org");  // 0,0 = UTC brez offseta

  Serial.print("Čakam na NTP... ");

  display.clearDisplay();
  displayOLED("synchronizing ...", 1, 0, 16);
  display.display();

  while (time(nullptr) < 100000) {
    delay(100);
    Serial.print(".");
  }
  Serial.println("\n✅ NTP sinhronizacija uspešna!");

  time_t now = time(nullptr);
  Serial.print("🌐 Trenutni UTC čas (sekunde): ");
  Serial.println(now);
}

unsigned long long getUtcMillis() {
  struct timeval tv;
  gettimeofday(&tv, nullptr);
  return (unsigned long long)tv.tv_sec * 1000ULL + tv.tv_usec / 1000;
}

void displayOLED(String msg, int size, int textX, int textY){
  display.setCursor(textX, textY);
  display.setTextSize(size);
  display.print(msg);
}

void loopOLED(){
  display.clearDisplay();

  // ===Time===
  struct tm t = getSloveniaTime();

  char buffer[16];
  snprintf(buffer, sizeof(buffer), "%02d:%02d", t.tm_hour, t.tm_min);

  displayOLED(buffer, 1, 0, 0);

  // ===WIFI strength===
  int rssi = WiFi.RSSI();

  displayOLED(String(rssi) + "dBm", 1, SCREEN_WIDTH - 36, 0);

  const uint8_t* wifiIcon;
  uint8_t WiFiLevel = getWifiLevel(rssi);
  switch (WiFiLevel) {
    case 4: wifiIcon = wifiBars4; break;
    case 3: wifiIcon = wifiBars3; break;
    case 2: wifiIcon = wifiBars2; break;
    case 1: wifiIcon = wifiBars1; break;
    default: wifiIcon = wifiBars0; break;
  }
  display.drawBitmap(35, 0, wifiIcon, 8, 8, SSD1306_WHITE);

  // ===MQTT connected===
  bool conn = isMqttConnected();
  const uint8_t* statusIcon = conn ? checkIcon : crossIcon;
  display.drawBitmap(48, 0, statusIcon, 8, 8, SSD1306_WHITE);

  // ===Module===

  int value = analogRead(SENSE_PIN);
  display.setTextSize(2);

  String label;
  if (value < 2200) {
    label = "LED";
  } else if (value < 3500) {
    label = "DMX";
  } else {
    label = "No module";
  }

  int16_t textWidth = label.length() * 12;
  int16_t textX = (128 - textWidth) / 2;
  int16_t textY = 13;  // visually centered in lower area

  displayOLED(label, 2, textX, textY);

  display.display();
}

struct tm getSloveniaTime() {
  unsigned long long utcMillis = getUtcMillis();
  time_t utcSec = utcMillis / 1000;

  int offset = 2;  // Summer = 2 (CEST), Winter = 1 (CET) — change manually if needed
  time_t localSec = utcSec + offset * 3600;

  struct tm timeinfo;
  localtime_r(&localSec, &timeinfo);
  return timeinfo;
}

uint8_t getWifiLevel(int rssi) {
  if (rssi >= -60) return 4;
  else if (rssi >= -70) return 3;
  else if (rssi >= -80) return 2;
  else if (rssi >= -90) return 1;
  else return 0;
}

bool isMqttConnected() {
  return client.connected();
}
