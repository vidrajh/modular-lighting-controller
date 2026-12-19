console.log("main.js povezan");

// Inicializiraj MQTT klienta globalno
window.mqttClient = mqtt.connect(window.MQTT_WS_URL || "ws://localhost:9001");

mqttClient.on("connect", () => {
  console.log("MQTT povezan!");
});

mqttClient.on("error", (err) => {
  console.error("MQTT napaka:", err);
});

//Subscribe na topic glede priključene naprave
mqttClient.subscribe("device/connected");

mqttClient.on("message", (topic, message) => {
  if (topic === "device/connected") {
    const payload = message.toString();
    // Izpiši sporočilo v oba terminala
    logToTerminal_LED(`Device connected: ${message.toString()}`);
    logToTerminal_DMX(`Device connected: ${message.toString()}`);
  }
});

// Funkcija za preklapljanje med sekcijami (LED ali DMX)
function enterApp(section) {
  document.getElementById("initial-view").classList.add("hidden");
  document.getElementById("navbar").classList.remove("hidden");
  document.getElementById("content").classList.remove("hidden");
  showSection(section);
}

function showSection(section) {
  document.getElementById("led-section").classList.add("hidden");
  document.getElementById("dmx-section").classList.add("hidden");

  if (section === "led") {
    document.getElementById("led-section").classList.remove("hidden");
  } else if (section === "dmx") {
    document.getElementById("dmx-section").classList.remove("hidden");
  }
}
