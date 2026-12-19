console.log("led.js povezan")



// Global LED number (update when message received)
let ledCount = 30;

// Subscribe to led/status
mqttClient.subscribe("led/status");

// Manage received messages on topic led/status
mqttClient.on("message", (topic, message) => {
  if (topic === "led/status") {
    handleLedStatusMessage(message.toString());// message is type buffer -> need string to  be readable (UTF-8)
  }
});

// Global value for rendering effects
let effectInterval = null;

function handleLedStatusMessage(msg) {
  clearInterval(effectInterval);  // abort all running animations

  try {
    const statusObj = JSON.parse(msg); //translate JSON string to JS object

    if (statusObj.effect) {  // if there is an "effect" section this runs
      logToTerminal_LED(`⬅️ Prejeto: Efekt: ${statusObj.effect.name}, hitrost: ${statusObj.effect.speed}, barva: ${statusObj.effect.color}`);
      updateVisualEffect(statusObj.effect);
    }
    else if (statusObj.activeLEDs) { // if there is no "effect", checks if there is "activeLEDs" section
      logToTerminal_LED(`⬅️ Prejeto: Aktivne LED: ${statusObj.activeLEDs.join(", ")}, Barva: ${statusObj.color}`);
      updateVisual(statusObj.activeLEDs.map(index => ({ index, color: statusObj.color })));
    }
    else { // if it is only a status message
      logToTerminal_LED(`⬅️ Prejeto: Status: ${statusObj.status} - ${statusObj.message}`);
    }
  } catch (e) { // error in communication
    logToTerminal_LED(`⬅️ Prejeto: Neveljavno sporočilo: ${msg}`);
  }
}

//
function logToTerminal_LED(data) {
  const term = document.getElementById("mqtt-terminal"); // search for HTML element
  const placeholder = term.querySelector("div.text-gray-400"); //find and delete placeholder
  if (placeholder) placeholder.remove();

  const line = document.createElement("div"); // create new div segment
  line.textContent = `${new Date().toLocaleTimeString()} | ${data}`; // local time
  term.appendChild(line);
  term.scrollTop = term.scrollHeight; // automatic scrolling
}

function clearTerminal() {
  const term = document.getElementById("mqtt-terminal");
  term.innerHTML = `<div class="text-gray-400 italic">MQTT terminal je prazen...</div>`;
}

// translates user range input to array of LEDs
function parseRanges(input, totalCount) {
    const indices = new Set(); // removes doubled numbers
    const parts = input.split(","); // divides string where "," is present

    for (const part of parts) {

      const trimmed = part.trim(); // removes spaces

      if (trimmed.includes("-")) {
          const [start, end] = trimmed.split("-").map(n => parseInt(n, 10));
          if (isNaN(start) || isNaN(end) || start > end) continue;
          for (let i = start; i <= end; i++) {
            if (i >= 0 && i < totalCount) indices.add(i);
          }
      } else {
          const num = parseInt(trimmed, 10);
          if (!isNaN(num) && num >= 0 && num < totalCount) {
            indices.add(num);
          }
      }
    }
    return Array.from(indices).sort((a, b) => a - b); // array of LEDs in order from low to high
}

  // Sending commands for individual LEDs
  function sendLED() {
      ledCount = parseInt(document.getElementById('led-count').value); // get the number of LEDs from input field -> string
      const useAll = document.getElementById('select-all').checked; // check if useAll in input field is enabled
      const rangeInput = document.getElementById('led-range').value.trim(); // gets the active LEDs from input
      const color = document.getElementById('led-color').value; // color in HEX from input

      const selectedLEDs = useAll // if useAll is enabled -> array for all the numbers
          ? Array.from({ length: ledCount }, (_, i) => i)
          : parseRanges(rangeInput, ledCount);

      if (selectedLEDs.length === 0) { // check if there are any LEDs selected
          alert("⚠️ Ni izbranih LED!");
          return;
      }

      const timestamp = Date.now();

      const payload = { // prepare payload object -> sent to ESP32
          type: "led",
          leds: selectedLEDs,
          color: color,
          brightness: parseInt(document.getElementById("led-brightness").value),
          count: ledCount,
          timestamp: timestamp
      };

      mqttClient.publish("led/control", JSON.stringify(payload)); // publish payload
      logToTerminal_LED(`➡️ Poslano: Tip: ${payload.type}, Aktivne LED: ${payload.leds.join(", ")}, Barva: ${payload.color}, Svetlost: ${payload.brightness}, Št. LED: ${payload.count}, Timestamp ${payload.timestamp}`);
  }

// Sending effect
function sendEffect() {
    ledCount = parseInt(document.getElementById('led-count').value); // get the number of LEDs from input field -> string
    const effect = document.getElementById('led-effect').value; // get effect from input field
    const speed = parseInt(document.getElementById('led-speed').value); // get the speed value from input
    const baseColor = document.getElementById('led-color').value; // get the color in HEX from input

    if (!effect) return alert("Izberi efekt"); // if efect is not selected

    const payload = { // prepare payload object -> sent to ESP32
        type: "effect",
        effect: effect,
        speed: speed,
        color: baseColor,
        count: ledCount
    };

    mqttClient.publish("led/control", JSON.stringify(payload)); // publish on topic
    logToTerminal_LED(`➡️ Poslano: Tip: ${payload.type}, Efekt: ${payload.effect}, Speed: ${payload.speed}, Color: ${payload.color}, Št. LED: ${payload.count}`);
}



// Translate HEX to HSL
function hexToHSL(hex) {
  let r = parseInt(hex.slice(1, 3), 16) / 255;
  let g = parseInt(hex.slice(3, 5), 16) / 255;
  let b = parseInt(hex.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b), min = Math.min(r, g, b);

  let h = 0, s = 0, l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h = Math.round(h * 60);
  }
  return { h, s: Math.round(s * 100), l: Math.round(l * 100) }; // retunr values for HUE (0- 360), Stauration (%), Lightness(%)
}

// Called when message is received from ESP32
function updateVisualEffect(effect) {
  const container = document.getElementById("led-visual");
  clearInterval(effectInterval); // slears currently playing effects

  if (!effect || !effect.name) { // if effect is not defined
    updateVisual([]);
    return;
  }

  const baseColorHSL = hexToHSL(effect.color || "#888"); // if there is no color, use gray

  let step = 0;

  if (effect.name === "rainbow") {
    effectInterval = setInterval(() => {
      container.innerHTML = "";
      for (let i = 0; i < ledCount; i++) {
        const hue = (i * 360 / ledCount + step) % 360;
        const color = `hsl(${hue}, 100%, 50%)`;
        const dot = document.createElement("div");
        dot.className = "led-dot";
        dot.style.backgroundColor = color;
        container.appendChild(dot);
      }
      step = (step + (effect.speed || 1)) % 360;
    }, 100);
  }
  else if (effect.name === "strobe") {
  let strobeOn = true;

  effectInterval = setInterval(() => {
    container.innerHTML = "";

    for (let i = 0; i < ledCount; i++) {
      const color = strobeOn ? effect.color : "#000000";
      const dot = document.createElement("div");
      dot.className = "led-dot";
      dot.style.backgroundColor = color;
      container.appendChild(dot);
    }
    strobeOn = !strobeOn;
    }, 1000 / (effect.speed || 1));
  }
  else if (effect.name === "fade") {
    effectInterval = setInterval(() => {
      container.innerHTML = "";
      for (let i = 0; i < ledCount; i++) {
        const light = 30 + (Math.sin(i / 5 + Date.now() / (1000 / (effect.speed || 1))) + 1) * 35;
        const color = `hsl(${baseColorHSL.h}, ${baseColorHSL.s}%, ${Math.round(light)}%)`;
        const dot = document.createElement("div");
        dot.className = "led-dot";
        dot.style.backgroundColor = color;
        container.appendChild(dot);
      }
    }, 100);
  }
  else {
    updateVisual([]); // reset for uknown effects
  }
}

// Called when message is received from ESP32
function updateVisual(activeLEDs) {
    const container = document.getElementById("led-visual");
    container.innerHTML = "";

    for (let i = 0; i < ledCount; i++) {
    const led = activeLEDs.find(l => l.index === i);
    const color = led ? led.color : "#1f1f1f";
    const dot = document.createElement("div");
    dot.className = "led-dot";
    dot.style.backgroundColor = color;
    container.appendChild(dot);
    }
}

/*
handleLedStatusMessage(`{
  "timestamp": "${new Date().toISOString()}",
  "activeLEDs": [0, 2, 4, 7],
  "color": "#ff0000",
  "brightness": 128
}`);

handleLedStatusMessage(`{
  "timestamp": "${new Date().toISOString()}",
  "effect": {
    "name": "fade",
    "speed": 4,
    "color": "#00ffcc"
  }
}`);

*/
