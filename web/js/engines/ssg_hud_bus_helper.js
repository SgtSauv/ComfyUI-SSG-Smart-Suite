import {
    SSG_DEFAULT_WIDTH,
    updateNodeBounds,
    getChannelRecord,
    registerChannel,
    sanitizeAndTruncateText,
    getActiveCanvasState
} from "../ssg_core_utils.js";

export const HUD_COLOR_CYAN = "#00e5ff";
export const HUD_COLOR_YELLOW = "#ffcc00";
export const HUD_COLOR_ORANGE = "#ff7700";
export const HUD_COLOR_RED = "#ff3333";
export const HUD_COLOR_PLAYBACK = "#00ff88";
export const HUD_COLOR_FROZEN = "#38bdf8";
export const HUD_COLOR_PURPLE = "#b026ff";
export const HUD_COLOR_MUTED = "#555b66";

export const HUD_BUS_LANE_COLORS = {
    0: { text: "#94A3B8", bg: "rgba(100, 116, 139, 0.15)", hoverBg: "rgba(100, 116, 139, 0.28)", glow: "rgba(100, 116, 139, 0.35)" },
    1: { text: "#00E5FF", bg: "rgba(0, 229, 255, 0.15)", hoverBg: "rgba(0, 229, 255, 0.28)", glow: "rgba(0, 229, 255, 0.45)" },
    2: { text: "#6ED3B4", bg: "rgba(110, 211, 180, 0.14)", hoverBg: "rgba(110, 211, 180, 0.26)", glow: "rgba(110, 211, 180, 0.38)" },
    3: { text: "#C4A1E6", bg: "rgba(196, 161, 230, 0.14)", hoverBg: "rgba(196, 161, 230, 0.26)", glow: "rgba(196, 161, 230, 0.38)" },
    4: { text: "#E091A3", bg: "rgba(224, 145, 163, 0.14)", hoverBg: "rgba(224, 145, 163, 0.26)", glow: "rgba(224, 145, 163, 0.38)" },
    5: { text: "#DCC978", bg: "rgba(220, 201, 120, 0.14)", hoverBg: "rgba(220, 201, 120, 0.26)", glow: "rgba(220, 201, 120, 0.38)" }
};

const TITLE_BAR_OFFSET_Y = 15;

function getActiveCanvasGraph(app) {
    return app?.canvas?.subgraph || app?.canvas?.graph || app?.graph;
}

export function attachNodeToCursor(app, node, onDropCallback = null) {
    if (!app?.canvas || !node) return;

    const canvas = app.canvas;
    const activeGraph = getActiveCanvasGraph(app);

    canvas.selectNode(node);
    if (activeGraph) activeGraph.setDirtyCanvas(true, true);

    const originalMouse = node.onMouseDown;
    node._ssgDragging = true;

    function onPointerMove(ev) {
        const ds = canvas.ds;
        const canvasRect = canvas.canvas.getBoundingClientRect();
        const graphX = (ev.clientX - canvasRect.left) / ds.scale - ds.offset[0];
        const graphY = (ev.clientY - canvasRect.top) / ds.scale - ds.offset[1];

        node.pos = [graphX - (node.size[0] / 2), graphY + TITLE_BAR_OFFSET_Y];
        if (activeGraph) activeGraph.setDirtyCanvas(true, false);
    }

    function onPointerDown(ev) {
        if (ev.target.closest(".ssg-hud-container") || ev.target.closest(".ssg-docs-window")) return;

        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();

        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerdown", onPointerDown, true);

        delete node._ssgDragging;
        if (originalMouse) node.onMouseDown = originalMouse;

        if (typeof onDropCallback === "function") {
            onDropCallback(node);
        }

        canvas.selectNode(node);
        if (activeGraph) activeGraph.setDirtyCanvas(true, true);
    }

    window.addEventListener("pointermove", onPointerMove);
    setTimeout(() => {
        window.addEventListener("pointerdown", onPointerDown, true);
    }, 60);
}

export function spawnPaletteNode(nodeType, app, e) {
    const activeGraph = getActiveCanvasGraph(app);
    if (!activeGraph || typeof LiteGraph === "undefined") return;

    const node = LiteGraph.createNode(nodeType);
    if (!node) return;

    activeGraph.add(node);

    const ds = app.canvas.ds;
    const canvasRect = app.canvas.canvas.getBoundingClientRect();
    const graphX = (e.clientX - canvasRect.left) / ds.scale - ds.offset[0];
    const graphY = (e.clientY - canvasRect.top) / ds.scale - ds.offset[1];
    node.pos = [graphX - (node.size[0] / 2), graphY + TITLE_BAR_OFFSET_Y];

    attachNodeToCursor(app, node);
}

export function spawnBoundSatellite(channelId, app, e) {
    const activeGraph = getActiveCanvasGraph(app);
    if (!activeGraph || typeof LiteGraph === "undefined") return;

    const satNode = LiteGraph.createNode("SSGSmartSatellite");
    if (!satNode) return;

    activeGraph.add(satNode);

    const record = getChannelRecord(channelId);
    const gen = record?.generation || 1;

    satNode.properties = satNode.properties || {};
    satNode.properties.bound_channel = channelId;
    satNode.properties.bound_generation = gen;
    satNode._ssgBoundChannel = channelId;
    satNode._ssgBoundGeneration = gen;

    const chW = satNode.widgets?.find(w => w.name === "channel");
    if (chW) {
        if (!chW.options) chW.options = {};
        if (!chW.options.values) chW.options.values = [];
        if (!chW.options.values.includes(channelId)) chW.options.values.push(channelId);
        chW.value = channelId;
    }

    const boundGenW = satNode.widgets?.find(w => w.name === "bound_generation");
    if (boundGenW) {
        boundGenW.value = gen;
    }

    if (record && record.tracks && record.tracks.length > 0) {
        while (satNode.outputs && satNode.outputs.length > 0) {
            satNode.removeOutput(0);
        }
        satNode.outputs = [];

        record.tracks.forEach((track, idx) => {
            const cleanName = sanitizeAndTruncateText(track.name, 16);
            const cleanType = track.type || "*";
            satNode.addOutput(cleanName, cleanType);
            const newSlot = satNode.outputs[idx];
            if (newSlot) {
                newSlot._trackIdx = track.index !== undefined ? track.index : idx;
            }
        });

        satNode.properties.satellite_manifest = record.tracks.map(track => ({
            index: track.index,
            name: track.name,
            type: track.type
        }));

        satNode._ssgTrackMismatch = false;
        satNode._isSpawned = true;
        satNode.properties.is_pruned = false;
        satNode.properties.setup_completed = false;

        const actionBtn = satNode.widgets?.find(
            w => w.name === "ssg_satellite_action" || w.label === "[ Prune Unused ]" || w.label === "[ Spawn Tracks ]"
        );
        if (actionBtn) {
            actionBtn.label = "[ Prune Unused ]";
            actionBtn.triggerDraw?.();
        }

        const bannerW = satNode.widgets?.find(w => w.name === "channel_display");
        if (bannerW) bannerW.triggerDraw?.();

        const targetHeight = Math.max(80, (satNode.outputs.length * 20) + 95);
        updateNodeBounds(satNode, SSG_DEFAULT_WIDTH, targetHeight);
    }

    const ds = app.canvas.ds;
    const canvasRect = app.canvas.canvas.getBoundingClientRect();
    const graphX = (e.clientX - canvasRect.left) / ds.scale - ds.offset[0];
    const graphY = (e.clientY - canvasRect.top) / ds.scale - ds.offset[1];
    satNode.pos = [graphX - (satNode.size[0] / 2), graphY + TITLE_BAR_OFFSET_Y];

    attachNodeToCursor(app, satNode);
}

export function spawnBoundGatePair(channelId, app, e) {
    const activeGraph = getActiveCanvasGraph(app);
    if (!activeGraph || typeof LiteGraph === "undefined") return;

    const cleanBase = channelId.replace(/_(TX|RX)$/, "");
    const relayChan = `${cleanBase}_TX`;
    const returnChan = `${cleanBase}_RX`;

    const relayNode = LiteGraph.createNode("SSGSmartGateRelay");
    const returnNode = LiteGraph.createNode("SSGSmartGateReturn");
    if (!relayNode || !returnNode) return;

    activeGraph.add(relayNode);
    activeGraph.add(returnNode);

    const txRecord = getChannelRecord(relayChan);
    const tracks = txRecord?.tracks || [];
    const gen = txRecord?.generation || 1;

    relayNode.properties = relayNode.properties || {};
    relayNode.properties.channel_id = relayChan;
    relayNode.properties.bound_channel = relayChan;
    relayNode.properties.bound_generation = gen;
    relayNode.properties.relay_manifest = JSON.stringify(tracks);
    relayNode._ssgBoundGeneration = gen;
    relayNode._ssgBoundChannel = relayChan;

    const relayChW = relayNode.widgets?.find(w => w.name === "channel");
    if (relayChW) {
        if (!relayChW.options) relayChW.options = {};
        if (!relayChW.options.values) relayChW.options.values = [];
        if (!relayChW.options.values.includes(relayChan)) relayChW.options.values.push(relayChan);
        relayChW.value = relayChan;
    }

    while (relayNode.outputs && relayNode.outputs.length > 0) relayNode.removeOutput(0);
    tracks.forEach((track, idx) => {
        relayNode.addOutput(track.name || `SSG_${idx}`, track.type || "*");
    });
    const targetRelayHeight = Math.max(80, (tracks.length * 20) + 95);
    updateNodeBounds(relayNode, SSG_DEFAULT_WIDTH, targetRelayHeight);

    returnNode.properties = returnNode.properties || {};
    returnNode.properties.channel_id = returnChan;
    returnNode.properties.bound_channel = returnChan;
    returnNode.properties.bound_generation = gen;
    returnNode.properties.return_manifest = JSON.stringify(tracks);
    returnNode._ssgBoundGeneration = gen;
    returnNode._ssgBoundChannel = returnChan;

    const returnChW = returnNode.widgets?.find(w => w.name === "channel");
    if (returnChW) {
        if (!returnChW.options) returnChW.options = {};
        if (!returnChW.options.values) returnChW.options.values = [];
        if (!returnChW.options.values.includes(returnChan)) returnChW.options.values.push(returnChan);
        returnChW.value = returnChan;
    }

    while (returnNode.inputs && returnNode.inputs.length > 0) returnNode.removeInput(0);
    tracks.forEach((track, idx) => {
        returnNode.addInput(track.name || `SSG_${idx}`, track.type || "*");
    });
    const targetReturnHeight = Math.max(80, (tracks.length * 20) + 95);
    updateNodeBounds(returnNode, SSG_DEFAULT_WIDTH, targetReturnHeight);

    if (tracks.length > 0) {
        registerChannel(returnChan, tracks, gen, false);
    }

    const ds = app.canvas.ds;
    const canvasRect = app.canvas.canvas.getBoundingClientRect();
    const graphX = (e.clientX - canvasRect.left) / ds.scale - ds.offset[0];
    const graphY = (e.clientY - canvasRect.top) / ds.scale - ds.offset[1];
    relayNode.pos = [graphX - (relayNode.size[0] / 2), graphY + TITLE_BAR_OFFSET_Y];
    returnNode.pos = [relayNode.pos[0] + relayNode.size[0] + 40, relayNode.pos[1]];

    attachNodeToCursor(app, relayNode, (droppedRelay) => {
        returnNode.pos = [droppedRelay.pos[0] + droppedRelay.size[0] + 40, droppedRelay.pos[1]];
        activeGraph.setDirtyCanvas(true, true);
    });
}

function resolveModuleNodeType(modId, schema) {
    if (schema?.node_type && LiteGraph.registered_node_types[schema.node_type]) {
        return schema.node_type;
    }
    if (schema?.class_type && LiteGraph.registered_node_types[schema.class_type]) {
        return schema.class_type;
    }

    const cleanId = modId.replace(/^ssg_module_/, "");
    const pascal = cleanId.split("_").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join("");
    const directCandidate = `SSG${pascal}`;

    if (LiteGraph.registered_node_types[directCandidate]) {
        return directCandidate;
    }

    const registeredKeys = Object.keys(LiteGraph.registered_node_types || {});
    for (const k of registeredKeys) {
        const lowerK = k.toLowerCase();
        if (lowerK === directCandidate.toLowerCase() || (schema?.display_name && lowerK.includes(schema.display_name.toLowerCase().replace(/\s+/g, "")))) {
            return k;
        }
    }

    return null;
}

export function spawnBoundModule(socketChanId, modId, app, e) {
    const activeGraph = getActiveCanvasGraph(app);
    if (!activeGraph || typeof LiteGraph === "undefined" || !modId) return;

    const schema = window.SSG_ModuleRegistry ? window.SSG_ModuleRegistry[modId] : null;
    const nodeType = resolveModuleNodeType(modId, schema);

    if (!nodeType) {
        console.warn(`[SSG Bus Helper] Could not resolve LiteGraph node type for module '${modId}'.`);
        return;
    }

    const modNode = LiteGraph.createNode(nodeType);
    if (!modNode) return;

    activeGraph.add(modNode);

    modNode.properties = modNode.properties || {};
    modNode.properties.target_socket = socketChanId;

    const sockW = modNode.widgets?.find(w => w.name === "target_socket");
    if (sockW) {
        if (!sockW.options) sockW.options = {};
        if (!sockW.options.values) sockW.options.values = [];
        if (!sockW.options.values.includes(socketChanId)) sockW.options.values.push(socketChanId);
        sockW.value = socketChanId;
        if (typeof sockW.callback === "function") sockW.callback(socketChanId);
    }

    const socketRegistry = getActiveCanvasState(app).socketRegistry || {};
    const socketNode = socketRegistry[socketChanId]?.node;
    if (socketNode?.properties?.hud_custom_title) {
        modNode.properties.hud_custom_title = socketNode.properties.hud_custom_title;
        modNode.title = socketNode.properties.hud_custom_title;
    }

    const ds = app.canvas.ds;
    const canvasRect = app.canvas.canvas.getBoundingClientRect();
    const graphX = (e.clientX - canvasRect.left) / ds.scale - ds.offset[0];
    const graphY = (e.clientY - canvasRect.top) / ds.scale - ds.offset[1];
    modNode.pos = [graphX - (modNode.size[0] / 2), graphY + TITLE_BAR_OFFSET_Y];

    attachNodeToCursor(app, modNode);
}

export function buildBusPillButton(item, app, onRefresh) {
    const busBtn = document.createElement("span");
    const rawLane = Number(item.busLane);
    const lane = Number.isFinite(rawLane) ? Math.max(0, Math.min(5, Math.trunc(rawLane))) : 1;
    const isShadow = item.busRole === "SHADOW";
    const isParked = lane === 0;

    const busLabel = `B${lane}${isShadow ? "*" : ""}`;
    busBtn.textContent = busLabel;

    let badgeClass = `ssg-hud-bus-btn bus-lane-${lane}`;

    if (item.hasBusCollision) {
        badgeClass += " bus-collision";
        busBtn.title = `Lane ${lane} (COLLISION: Duplicate module on lane). Click to cycle.`;
    } else if (isParked) {
        badgeClass += " bus-parked";
        busBtn.title = `Lane 0 (Parked / Standby Router Bank B). Click to cycle active lanes.`;
    } else if (isShadow) {
        badgeClass += " bus-shadow";
        busBtn.title = `Lane ${lane} (Hot-Standby Router Bank B / Read-Only). Click to cycle ganged lane.`;
    } else {
        badgeClass += " bus-active";
        busBtn.title = `Lane ${lane} (Active Transceiver / Read-Write). Click to cycle lane.`;
    }

    busBtn.className = badgeClass;
    busBtn.onclick = (e) => {
        e.stopPropagation();
        if (typeof item.onCycleBus === "function") {
            item.onCycleBus();
            if (typeof onRefresh === "function") onRefresh();
        }
    };

    return busBtn;
}

const STORAGE_KEY_BRB_UNLOCKED = "ssg_brb_unlocked";
let _brbUnlocked = (() => {
    try {
        return localStorage.getItem(STORAGE_KEY_BRB_UNLOCKED) === "true";
    } catch (_) {
        return false;
    }
})();
let _brbStatusFetchInFlight = false;
let _brbStatusFetchedOnce = false;
let _brbUnlockListenerBound = false;
const _mountedDispensaryDocks = new Set();

export function isBrbUnlocked() {
    return Boolean(_brbUnlocked);
}

function setBrbUnlockedState(unlocked) {
    const next = Boolean(unlocked);
    const changed = _brbUnlocked !== next;
    _brbUnlocked = next;
    try {
        localStorage.setItem(STORAGE_KEY_BRB_UNLOCKED, next ? "true" : "false");
    } catch (_) {}
    if (changed) {
        _mountedDispensaryDocks.forEach((entry) => {
            if (entry?.el?.isConnected) {
                refreshDispensaryDock(entry.el, entry.app);
            } else {
                _mountedDispensaryDocks.delete(entry);
            }
        });
    }
}

async function probeBrbBackendUnlockStatus(force = false) {
    if (_brbStatusFetchInFlight) return;
    if (_brbStatusFetchedOnce && !force) return;
    if (typeof LiteGraph === "undefined" || !LiteGraph.registered_node_types?.["TheBigRedButton"]) return;
    _brbStatusFetchInFlight = true;
    try {
        const res = await fetch("/api/ssg/brb/state", { cache: "no-store" });
        if (res.ok) {
            const data = await res.json();
            _brbStatusFetchedOnce = true;
            setBrbUnlockedState(Boolean(data?.brb_manual_unlocked));
        }
    } catch (_) {
    } finally {
        _brbStatusFetchInFlight = false;
    }
}

function ensureBrbUnlockListener() {
    if (_brbUnlockListenerBound || typeof window === "undefined") return;
    _brbUnlockListenerBound = true;
    window.addEventListener("ssg:brb_unlocked", () => {
        _brbStatusFetchedOnce = true;
        setBrbUnlockedState(true);
    });
}

function isRegisteredNodeType(nodeType) {
    return Boolean(typeof LiteGraph !== "undefined" && LiteGraph.registered_node_types && LiteGraph.registered_node_types[nodeType]);
}

export function refreshDispensaryDock(dockWrapper, app) {
    if (!dockWrapper) return;
    const palette = dockWrapper.querySelector(".ssg-hud-palette");
    if (!palette) return;

    const PACK1_NODES = [
        { label: "Pipe", type: "SSGSmartPipe" },
        { label: "Satellite", type: "SSGSmartSatellite" },
        { label: "Router", type: "SSGSmartRouter" },
        { label: "Vault", type: "SSGSmartVault" },
        { label: "Gate", type: "SSGSmartGate" },
        { label: "Relay", type: "SSGSmartGateRelay" },
        { label: "Return", type: "SSGSmartGateReturn" },
        { label: "Tag", type: "SSGSmartTag" },
        { label: "Socket", type: "SSGSmartSocket" }
    ];

    const PACK2_NODES = [
        { label: "Model Aud.", type: "SSGModelAudition", pack2: true },
        { label: "LoRA Aud.", type: "SSGLoraAudition", pack2: true },
        { label: "BRB", type: "TheBigRedButton", pack2: true, isBrb: true }
    ];

    const items = [...PACK1_NODES];
    let hasPack2Brb = false;
    for (const p2 of PACK2_NODES) {
        if (isRegisteredNodeType(p2.type)) {
            items.push(p2);
            if (p2.isBrb) hasPack2Brb = true;
        }
    }

    palette.classList.toggle("ssg-hud-palette-3col", items.length === 9);
    palette.innerHTML = "";

    items.forEach(item => {
        const chip = document.createElement("div");
        if (item.isBrb) {
            const unlocked = isBrbUnlocked();
            chip.className = `ssg-hud-palette-chip ${unlocked ? "ssg-chip-brb-unlocked" : "ssg-chip-brb-locked"}`;
            chip.textContent = unlocked ? "BRB" : "🔒 ???";
            chip.setAttribute("data-ssg-chip", "brb");
            chip.setAttribute("aria-disabled", String(!unlocked));
            if (unlocked) {
                chip.title = "Spawn The Big Red Button to cursor";
                chip.onclick = async (e) => {
                    e.stopPropagation();
                    const clickEvent = { clientX: e.clientX, clientY: e.clientY };
                    try {
                        const res = await fetch("/api/ssg/brb/state", { cache: "no-store" });
                        if (res.ok) {
                            const data = await res.json();
                            const isUnlocked = Boolean(data?.brb_manual_unlocked);
                            const dropAnim = data?.dispensary_drop_animation === true;
                            if (isUnlocked && dropAnim) {
                                const detail = { handled: false, source: "dispensary" };
                                window.dispatchEvent(new CustomEvent("ssg:brb_dispensary_drop", { detail }));
                                if (detail.handled) return;
                            }
                        }
                    } catch (_) {}
                    spawnPaletteNode(item.type, app, clickEvent);
                };
            } else {
                chip.title = "Encrypted. See User Manual.";
                chip.onclick = (e) => {
                    e.stopPropagation();
                };
            }
        } else {
            chip.className = "ssg-hud-palette-chip";
            chip.textContent = item.label;
            chip.title = `Spawn ${item.label} to cursor`;
            chip.onclick = (e) => {
                e.stopPropagation();
                spawnPaletteNode(item.type, app, e);
            };
        }
        palette.appendChild(chip);
    });

    if (hasPack2Brb && !_brbStatusFetchedOnce) {
        probeBrbBackendUnlockStatus(false);
    }
}

export function buildDispensaryDock(app) {
    ensureBrbUnlockListener();

    const dockWrapper = document.createElement("div");
    dockWrapper.className = "ssg-hud-dock-wrapper";

    const dockHeader = document.createElement("div");
    dockHeader.className = "ssg-hud-dock-header";
    dockHeader.textContent = "NODE DISPENSARY • CLICK TO DROP";
    dockWrapper.appendChild(dockHeader);

    const palette = document.createElement("div");
    palette.className = "ssg-hud-palette";
    dockWrapper.appendChild(palette);

    _mountedDispensaryDocks.add({ el: dockWrapper, app });
    refreshDispensaryDock(dockWrapper, app);
    return dockWrapper;
}