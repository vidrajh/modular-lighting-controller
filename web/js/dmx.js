// dmx.js – JS for DMX controller

console.log("dmx.js povezan")

// Subscribe to led/status
mqttClient.subscribe("dmx/status");

// Manage received messages on topic led/status
mqttClient.on("message", (topic, message) => {
  if (topic === "dmx/status") {
    handleDmxStatusMessage(message.toString());// message is type buffer -> need string to  be readable (UTF-8)
  }
});

function handleDmxStatusMessage(msg) {
    try {
        const obj = JSON.parse(msg);
        const message = obj.message || "Neznano sporočilo";

        logToTerminal_DMX(`⬅️ Prejeto: ${message}`);
    } catch (e) {
        logToTerminal_DMX("⚠️ Neveljavno status sporočilo.");
    }
}

// At startup prevous devices are loaded from localStorage
const devices = JSON.parse(localStorage.getItem("dmxDevices") || "[]");
const scenes = JSON.parse(localStorage.getItem("dmxScenes") || "[]");

// Globalne spremenljivke za delovanje aplikacije
let selectedForScene = new Set();   // Začasno shranimo ID-je izbranih naprav
let currentEdit = null;             // Trenutno izbrana naprava za urejanje
let creatingScene = false;          // Ali uporabnik ustvarja sceno
let editSceneIndex = null;          // Katera scena se trenutno ureja

// Terminal: izpis poslanih/prejetih MQTT sporočil
function logToTerminal_DMX(data) {
    const term = document.getElementById("mqtt-dmx-terminal");
    const placeholder = term.querySelector("div.text-gray-400");
    if (placeholder) placeholder.remove(); // odstrani začetno sporočilo

    const line = document.createElement("div");
    line.textContent = `${new Date().toLocaleTimeString()} | ${data}`;
    term.appendChild(line);
    term.scrollTop = term.scrollHeight;
}

function clearTerminal_DMX() {
    const term = document.getElementById("mqtt-dmx-terminal");
    term.innerHTML = `<div class="text-gray-400 italic">MQTT terminal je prazen...</div>`;
}

// Saving all devices and scenes to localStorage
function saveDevices() {
    localStorage.setItem("dmxDevices", JSON.stringify(devices));
}
function saveScenes() {
    localStorage.setItem("dmxScenes", JSON.stringify(scenes));
}


// opens a window for adding new device
function addDevice() {
    const name = document.getElementById('device-name').value.trim(); // read values from input fields
    const address = parseInt(document.getElementById('device-address').value); // read values from input fields
    const channels = parseInt(document.getElementById('device-channels').value); // read values from input fields
    if (!name || isNaN(address) || isNaN(channels)) return;
    const id = Date.now();
    devices.push({ id, name, address, channels, values: Array(channels).fill(0) });
    saveDevices(); // save to localStorage
    renderDevices(); // show device in UI
    closeAddModal(); // close Add Device window
}

function deleteDevice(id) {
    const i = devices.findIndex(d => d.id === id);
    if (i !== -1 && confirm("🗑️ Izbrišem napravo?")) {
        devices.splice(i, 1); saveDevices(); renderDevices();
    }
}

// Modalna okna za dodajanje in urejanje naprav
function openAddModal() {
    document.getElementById('modal-add').classList.remove('hidden');
}
function closeAddModal() {
    document.getElementById('modal-add').classList.add('hidden');
}

// Editing the device
function openEditModal(id) {
    const device = devices.find(d => d.id === id);
    currentEdit = device; // save edited device to variable for sendEdit()

    document.getElementById("edit-title").textContent = `${device.name} (CH ${device.address}–${device.address + device.channels - 1})`;
    const sliders = document.getElementById("edit-sliders");
    sliders.innerHTML = "";

    device.values.forEach((value, i) => {
        const wrap = document.createElement("div");
        wrap.className = "text-sm space-y-1";

        const label = document.createElement("div");
        label.className = "flex justify-between items-center";
        label.innerHTML = `
            <span>Kanal ${device.address + i}</span>
            <input type="number" min="0" max="255" value="${value}"
                class="w-16 bg-[#444] text-white rounded px-1 py-0.5 text-sm text-right"
                onchange="devices.find(d => d.id === ${id}).values[${i}] = parseInt(this.value); saveDevices();" />
            `;

        const input = document.createElement("input");
        input.type = "range"; input.min = 0; input.max = 255; input.value = value;
        input.className = "w-full accent-blue-500";
        input.oninput = e => {
            device.values[i] = parseInt(e.target.value);
            label.querySelector("input").value = e.target.value;
            saveDevices();
        };

        wrap.appendChild(label);
        wrap.appendChild(input);
        sliders.appendChild(wrap);
    });

    document.getElementById("modal-edit").classList.remove("hidden");
}

function closeEditModal() {
    currentEdit = null;
    document.getElementById("modal-edit").classList.add("hidden");
}

// Publishing to topic dmx/device
function sendEdit() {
    if (!currentEdit) return;

    const timestamp = Date.now();

    const payload = {
        type: "DMX_device",
        name: currentEdit.name,
        channels: currentEdit.channels,
        timestamp: timestamp,
        channel_val: currentEdit.values.map((value, i) => ({
            channel: currentEdit.address + i,
            value: value
        }))
    };
    mqttClient.publish("dmx/device", JSON.stringify(payload));
    logToTerminal_DMX(`➡️ Poslano: Tip: ${payload.type}, Ime naprave: ${payload.name}, Št. Kanalov: ${payload.channels}, Timestamp: ${payload.timestamp}, Kanali: ${payload.channel_val.map(c => `CH ${c.channel}: ${c.value}`).join(", ")}`);
    closeEditModal();
}


// enables functionality to select devices you wanna add to scene
function startSceneCreation() {
    selectedForScene = new Set();
    creatingScene = true;
    renderDevices();
    document.getElementById("scene-next-wrapper").classList.remove("hidden");
}

// Window for naming the scene pops up
function continueSceneNaming() {
    if (selectedForScene.size === 0) {
        alert("⚠️ Izberi vsaj eno napravo."); return;
    }
    document.getElementById("modal-scene-name").classList.remove("hidden");
}

// cancels and clears creating a scene
function cancelSceneCreation() {
    selectedForScene = new Set(); creatingScene = false;
    document.getElementById("scene-name-input").value = "";
    document.getElementById("modal-scene-name").classList.add("hidden");
    document.getElementById("scene-next-wrapper").classList.add("hidden");
    renderDevices();
}

// saves scene to localstorage
function saveScene() {
    const name = document.getElementById("scene-name-input").value.trim();
    if (!name) return;
    const selectedDevices = devices.filter(d => selectedForScene.has(d.id));
    const scene = {
        name,
        devices: selectedDevices.map(d => ({
            id: d.id,
            name: d.name,
            address: d.address,
            channels: d.channels,
            values: [...d.values]
        }))
    };
    scenes.push(scene);
    saveScenes();
    cancelSceneCreation();
    renderScenes();
}

// publish to topic dmx/scene
function sendScene(scene) {

    const timestamp = Date.now();

    const payload = {
        type: "DMX_scene",
        scene: scene.name,
        timestamp: timestamp,
        devices: scene.devices.map(device => ({
            name: device.name,
            channels: device.values.map((value, i) => ({
                channel: device.address + i,
                value: value
            }))
        }))
    };

    mqttClient.publish("dmx/scene", JSON.stringify(payload));
    logToTerminal_DMX(`➡️ Poslano: Tip: ${payload.type}, Ime scene: ${payload.scene}, Timestamp ${payload.timestamp}, Naprave: ${payload.devices.map(dev =>`${dev.name} [${dev.channels.map(c => `CH ${c.channel}: ${c.value}`).join(", ")}]`).join(" | ")}`);
}


// window for editing
function openSceneEditModal(index) {
    editSceneIndex = index;
    const scene = scenes[index];

    document.getElementById("edit-scene-title").textContent = `Uredi sceno: ${scene.name}`;
    const container = document.getElementById("scene-devices-edit");
    container.innerHTML = "";

    scene.devices.forEach((device, i) => {
        const card = document.createElement("div");
        card.className = "bg-[#3b3b3b] p-4 rounded border border-gray-600 w-52 relative cursor-pointer hover:ring ring-blue-500";
        card.onclick = () => openDeviceEditInScene(index, i);

        const title = document.createElement("h3");
        title.className = "text-md font-semibold mb-1";
        title.textContent = device.name;

        const info = document.createElement("p");
        info.className = "text-xs text-gray-400";
        info.textContent = `CH ${device.address}–${device.address + device.channels - 1}`;

        const del = document.createElement("button");
        del.textContent = "🗑️";
        del.className = "absolute top-2 right-2 text-red-400 hover:text-red-300 text-sm";
        del.onclick = e => {
            e.stopPropagation();
            scenes[index].devices.splice(i, 1);
            saveScenes();
            openSceneEditModal(index);
        };

        card.append(title, info, del);
        container.appendChild(card);
    });

    document.getElementById("modal-scene-edit").classList.remove("hidden");
}

// editing device inside scene
function openDeviceEditInScene(sceneIndex, deviceIndex) {
    const device = scenes[sceneIndex].devices[deviceIndex];
    const modal = document.createElement("div");
    modal.className = "fixed inset-0 modal-bg flex items-center justify-center z-[999]";

    const inner = document.createElement("div");
    inner.className = "bg-[#2b2b2b] p-6 rounded-xl w-full max-w-md space-y-4 border border-gray-700 max-h-[90vh] overflow-y-auto";

    const title = document.createElement("h2");
    title.className = "text-xl font-semibold";
    title.textContent = `Uredi: ${device.name}`;

    const sliders = document.createElement("div");

    device.values.forEach((val, i) => {
        const label = document.createElement("label");
        label.className = "block text-sm mb-1";
        label.textContent = `Kanal ${device.address + i}`;
        const range = document.createElement("input");
        range.type = "range";
        range.min = 0;
        range.max = 255;
        range.value = val;
        range.className = "w-full accent-blue-500 mb-2";

        range.oninput = (e) => {
            device.values[i] = parseInt(e.target.value);
            saveScenes();
        };

        sliders.appendChild(label);
        sliders.appendChild(range);
    });

    const close = document.createElement("button");
    close.textContent = "✔ Shrani";
    close.className = "bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded w-full";
    close.onclick = () => modal.remove();
    inner.appendChild(title);
    inner.appendChild(sliders);
    inner.appendChild(close);
    modal.appendChild(inner);
    document.body.appendChild(modal);
}

function closeSceneEditModal() {
    editSceneIndex = null;
    document.getElementById("modal-scene-edit").classList.add("hidden");
}


// Called everytime device is added
function renderDevices() {
    const c = document.getElementById("device-list"); c.innerHTML = "";

    devices.forEach(d => {
        const card = document.createElement("div");
        card.className = "bg-[#2b2b2b] p-4 rounded-lg border border-gray-600 w-64 relative cursor-pointer hover:ring ring-blue-500 transition";
        card.onclick = () => {
            if (creatingScene) {
                if (selectedForScene.has(d.id)) {
                    selectedForScene.delete(d.id); card.classList.remove("card-selected");
                } else {
                    selectedForScene.add(d.id); card.classList.add("card-selected");
                }
            } else openEditModal(d.id);
        };
        if (selectedForScene.has(d.id)) card.classList.add("card-selected");

        const delBtn = document.createElement("button");
        delBtn.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-5 h-5 text-red-400 hover:text-red-300">
            <path stroke-linecap="round" stroke-linejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107
                1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
            </svg>
            `;
        delBtn.className = "absolute top-2 right-2 text-red-400 hover:text-red-300 text-sm";
        delBtn.onclick = e => { e.stopPropagation();
            deleteDevice(d.id);
        };

        const title = document.createElement("h3");
        title.className = "text-lg font-semibold mb-1"; title.textContent = d.name;
        const info = document.createElement("p");
        info.className = "text-sm text-gray-400"; info.textContent = `CH ${d.address} – ${d.address + d.channels - 1}`;

        card.append(delBtn, title, info);
        c.appendChild(card);
    });
}

// called everytime scene is saved or edited
function renderScenes() {
    const c = document.getElementById("scene-list");
    c.innerHTML = "";

    scenes.forEach((s, index) => {
        const card = document.createElement("div");
        card.className = "bg-[#2b2b2b] p-4 rounded-lg border border-gray-600 w-64";

        const title = document.createElement("h3");
        title.className = "text-lg font-semibold mb-1";
        title.textContent = s.name;

        const info = document.createElement("p");
        info.className = "text-sm text-gray-400 mb-2";
        info.textContent = `Naprave: ${s.devices.length}`;

        const run = document.createElement("button");
        run.textContent = "▶️ Zaženi";
        run.className = "w-full bg-blue-600 hover:bg-blue-500 text-white py-1.5 rounded";
        run.onclick = () => {
            sendScene(s);
        };

        const edit = document.createElement("button");
        edit.textContent = "🛠 Uredi";
        edit.className = "w-full bg-gray-600 hover:bg-gray-500 text-white py-1.5 rounded mt-2";
        edit.onclick = () => openSceneEditModal(index);

        const del = document.createElement("button");
        del.textContent = "🗑️ Izbriši";
        del.className = "w-full bg-red-600 hover:bg-red-500 text-white py-1.5 rounded mt-2";
        del.onclick = () => {
            if (confirm(`Izbrišem sceno "${s.name}"?`)) {
                scenes.splice(index, 1);
                saveScenes();
                renderScenes();
            }
        };

        card.append(title, info, run, edit, del);
        c.appendChild(card);
    });
}


// INIT
renderDevices();
renderScenes();
