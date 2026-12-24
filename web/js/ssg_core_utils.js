// ==========================================================================
// SSG CUSTOM NODE ECOSYSTEM (V4 ARCHITECTURE)
// Core Engine Utilities, Recursive Drill & Canvas Telemetry
// File: /web/js/ssg_core_utils.js
// ==========================================================================

import { SSG_HydrationEngine } from "./engines/ssg_hydration_engine.js";

export const SSG_DEFAULT_WIDTH = 250;

// Semantic Diagnostic & Identity Palette (Calibrated Neon Specification)
export const SSG_COLOR_AWBLUE = "#00e5ff";        // Tier 0 - Diagnostics Base Cyan
export const SSG_COLOR_EMERALD_GREEN = "#00ff88"; // Playback Active / Mint
export const SSG_COLOR_ICE_BLUE = "#38bdf8";      // Frozen / Idle Retention / Bank B
export const SSG_COLOR_RUBY_RED = "#ff3333";      // Tier 3 - Fault / Unavailable
export const SSG_COLOR_YELLOW_TOPAZ = "#ffcc00";  // Tier 1 - Edit Mode / Available
export const SSG_COLOR_FIRE_OPAL = "#ff7700";     // Tier 2 - Desync / Missing Module Warning
export const SSG_COLOR_ELECTRIC_PURPLE = "#b026ff"; // Vault Latent Buffer Active
export const SSG_COLOR_MUTED = "#555b66";         // Inactive Loop / Injection Bypass

export const AW_BLUE = SSG_COLOR_AWBLUE;

export const DIAGNOSTIC_TIERS = {
    TIER_0_NOMINAL: null,
    TIER_1_YELLOW: SSG_COLOR_YELLOW_TOPAZ,
    TIER_2_ORANGE: SSG_COLOR_FIRE_OPAL,
    TIER_3_RED: SSG_COLOR_RUBY_RED
};

// ==========================================================================
// PER-CANVAS ISOLATION ENGINE (canvas_id Partitioning Across Multi-Tab Graphs)
// ==========================================================================

window.SSG_CANVASES = window.SSG_CANVASES || {};
window._SSG_GraphCanvasIdMap = window._SSG_GraphCanvasIdMap || new WeakMap();
window._SSG_CanvasIdOwners = window._SSG_CanvasIdOwners || new Map();
window._SSG_CanvasIdSeq = window._SSG_CanvasIdSeq || 0;

function createEmptyBusChannels() {
    return { 0: {}, 1: {}, 2: {}, 3: {}, 4: {}, 5: {} };
}

export function resolveRootGraph(graph) {
    if (!graph || typeof graph !== "object") return null;
    let curr = graph;
    const visited = new Set();
    while (curr && !visited.has(curr)) {
        visited.add(curr);
        const parentGraph =
            curr._subgraph_node?.graph ||
            curr.parent_node?.graph ||
            curr._parent_graph ||
            (curr.rootGraph && curr.rootGraph !== curr ? curr.rootGraph : null);
        if (!parentGraph || parentGraph === curr) break;
        curr = parentGraph;
    }
    return curr;
}

export function getCanvasIdForGraph(graph) {
    const root = resolveRootGraph(graph);
    if (!root) return "ssg_canvas_default";

    const idMap = window._SSG_GraphCanvasIdMap;
    const owners = window._SSG_CanvasIdOwners;

    const cached = idMap.get(root);
    if (cached) {
        return cached;
    }

    window._SSG_CanvasIdSeq = (window._SSG_CanvasIdSeq || 0) + 1;
    const rand = Math.random().toString(36).slice(2, 6);
    const candidateId = `ssg_canvas_${Date.now().toString(36)}_${window._SSG_CanvasIdSeq.toString(36)}_${rand}`;

    idMap.set(root, candidateId);
    owners.set(candidateId, typeof WeakRef !== "undefined" ? new WeakRef(root) : root);

    return candidateId;
}

export function getCanvasState(canvasId) {
    const cleanId = (canvasId && typeof canvasId === "string") ? canvasId : "ssg_canvas_default";
    window.SSG_CANVASES = window.SSG_CANVASES || {};
    if (!window.SSG_CANVASES[cleanId]) {
        window.SSG_CANVASES[cleanId] = {
            canvasId: cleanId,
            pipeRegistry: {},
            socketRegistry: {},
            bus: { channels: createEmptyBusChannels() },
            activeHighlights: new Set()
        };
    } else {
        const st = window.SSG_CANVASES[cleanId];
        if (!st.pipeRegistry) st.pipeRegistry = {};
        if (!st.socketRegistry) st.socketRegistry = {};
        if (!st.bus) st.bus = { channels: createEmptyBusChannels() };
        if (!st.bus.channels) st.bus.channels = createEmptyBusChannels();
        if (st.bus.channels[0] === undefined) st.bus.channels[0] = {};
        if (!st.activeHighlights) st.activeHighlights = new Set();
    }
    return window.SSG_CANVASES[cleanId];
}

export function getActiveCanvasId(appInstance = null) {
    const activeApp = appInstance || window.app;
    if (activeApp?.graph) return getCanvasIdForGraph(activeApp.graph);
    return window.SSG_ACTIVE_CANVAS_ID || "ssg_canvas_default";
}

export function getActiveCanvasState(appInstance = null) {
    return getCanvasState(getActiveCanvasId(appInstance));
}

export function getCanvasIdForNode(node, appInstance = null) {
    if (node?.graph) return getCanvasIdForGraph(node.graph);
    return getActiveCanvasId(appInstance);
}

export function getCanvasStateForNode(node, appInstance = null) {
    return getCanvasState(getCanvasIdForNode(node, appInstance));
}

export function getCanvasStateForTarget(targetOrGraph = null, appInstance = null) {
    if (targetOrGraph && typeof targetOrGraph === "object") {
        if (targetOrGraph.graph) return getCanvasState(getCanvasIdForGraph(targetOrGraph.graph));
        const isNode = typeof targetOrGraph.type === "string" || typeof targetOrGraph.comfyClass === "string" || Array.isArray(targetOrGraph.widgets);
        if (!isNode && (Array.isArray(targetOrGraph._nodes) || Array.isArray(targetOrGraph.nodes) || targetOrGraph.links || targetOrGraph.extra)) {
            return getCanvasState(getCanvasIdForGraph(targetOrGraph));
        }
    }
    return getActiveCanvasState(appInstance);
}

export function isNodeOnActiveCanvas(node, appInstance = null) {
    if (!node || !node.graph) return false;
    const activeApp = appInstance || window.app;
    if (!activeApp?.graph) return true;
    return getCanvasIdForGraph(node.graph) === getCanvasIdForGraph(activeApp.graph);
}

export function syncActiveCanvasGlobals(appInstance = null) {
    const state = getActiveCanvasState(appInstance);
    window.SSG_ACTIVE_CANVAS_ID = state.canvasId;
    window.SSG_PipeRegistry = state.pipeRegistry;
    window.SSG_SocketRegistry = state.socketRegistry;
    window.SSG_ActiveHighlights = state.activeHighlights;
    if (!window.SSG_BUS) {
        window.SSG_BUS = { channels: state.bus.channels };
    } else {
        window.SSG_BUS.channels = state.bus.channels;
    }
    return state;
}

window.SSG_CanvasManager = {
    resolveRootGraph,
    getCanvasIdForGraph,
    getCanvasState,
    getActiveCanvasId,
    getActiveCanvasState,
    getCanvasIdForNode,
    getCanvasStateForNode,
    getCanvasStateForTarget,
    isNodeOnActiveCanvas,
    syncActiveCanvasGlobals
};

syncActiveCanvasGlobals(null);

if (!window.SSG_ModuleRegistry) {
    window.SSG_ModuleRegistry = {};
}

/**
 * Universal property synchronizer for LiteGraph configure lifecycle.
 */
export function syncIncomingProperties(node, info) {
    if (!node || !info || !info.properties) return;
    node.properties = node.properties || {};
    for (const key in info.properties) {
        if (info.properties[key] !== undefined) {
            node.properties[key] = info.properties[key];
        }
    }
}

export function sanitizeAndTruncateText(str, maxLen = 16) {
    if (!str || typeof str !== "string") return "";
    const cleanStr = str.trim();
    const sliced = cleanStr.length > maxLen ? cleanStr.substring(0, maxLen) : cleanStr;
    return sliced.trim();
}

/**
 * Nodes 2.0 and Classic compatible bounding size synchronizer.
 * Enforces elastic minimum floor while preserving user-expanded width geometry.
 */
export function updateNodeBounds(node, width, height) {
    if (!node) return;
    const currentWidth = (node.size && node.size[0]) ? node.size[0] : SSG_DEFAULT_WIDTH;
    const targetWidth = Math.max(SSG_DEFAULT_WIDTH, width || currentWidth);
    const targetHeight = Math.max(60, height || (node.size ? node.size[1] : 100));

    node.size = [targetWidth, targetHeight];

    if (typeof node.setSize === "function") {
        node.setSize(node.size);
    }

    if (node.graph) {
        node.graph._version = (node.graph._version || 0) + 1;
        if (typeof node.graph.change === "function") {
            node.graph.change();
        }
        node.graph.setDirtyCanvas(true, true);
    }
}

function findLinkInCollection(links, linkId, strId) {
    if (!links) return null;
    if (typeof links.get === "function") {
        const direct = links.get(linkId) ?? links.get(Number(linkId)) ?? links.get(strId);
        if (direct) return direct;
        for (const val of links.values()) {
            if (val && String(val.id) === strId) return val;
        }
        return null;
    }
    if (Array.isArray(links)) {
        return links.find(l => l && String(l.id) === strId) || null;
    }
    if (typeof links === "object") {
        if (links[linkId]) return links[linkId];
        if (links[strId]) return links[strId];
        for (const k in links) {
            if (links[k] && String(links[k].id) === strId) return links[k];
        }
    }
    return null;
}

/**
 * Universal graph link lookup supporting Array, Object, and Map `graph.links`
 * across Classic ComfyUI, Nodes 2.0, and nested Subgraphs.
 */
export function getGraphLink(graph, linkId, fallbackGraph = null) {
    if (linkId == null) return null;
    const strId = String(linkId);

    const candidates = [];
    const pushCandidate = (g) => {
        if (g && typeof g === "object" && !candidates.includes(g)) {
            candidates.push(g);
        }
    };

    pushCandidate(graph);
    if (graph) {
        pushCandidate(resolveRootGraph(graph));
    }
    pushCandidate(fallbackGraph);
    if (fallbackGraph) {
        pushCandidate(resolveRootGraph(fallbackGraph));
    }
    if (typeof window !== "undefined" && window.app?.graph) {
        pushCandidate(window.app.graph);
    }

    for (const g of candidates) {
        const found = findLinkInCollection(g.links, linkId, strId) || findLinkInCollection(g._links, linkId, strId);
        if (found) return found;
    }

    return null;
}

export function getAllGraphNodes(targetGraph) {
    const nodes = [];
    function recurse(g) {
        if (!g) return;
        const localNodes = g._nodes || g.nodes || [];
        for (const n of localNodes) {
            if (!n) continue;
            nodes.push(n);
            const sub = n.subgraph || n.inner_graph;
            if (sub) recurse(sub);
        }
    }
    recurse(targetGraph);
    return nodes;
}

export function findGraphAndNode(app, callingNode, nodeId) {
    if (nodeId == null) return null;
    const strId = String(nodeId);

    if (callingNode?.graph) {
        const localNode = callingNode.graph.getNodeById(nodeId);
        if (localNode) return { node: localNode, graph: callingNode.graph };
    }

    if (app?.graph) {
        const rootNode = app.graph.getNodeById(nodeId);
        if (rootNode) return { node: rootNode, graph: app.graph };

        let found = null;
        function searchSubgraphs(targetGraph) {
            if (!targetGraph || found) return;
            const nodes = targetGraph._nodes || targetGraph.nodes || [];
            for (const n of nodes) {
                if (n && String(n.id) === strId) {
                    found = { node: n, graph: targetGraph };
                    return;
                }
                const sub = n?.subgraph || n?.inner_graph;
                if (sub) searchSubgraphs(sub);
            }
        }
        searchSubgraphs(app.graph);
        if (found) return found;
    }

    return null;
}

export function focusAndCenterOnNode(app, targetNode) {
    if (!targetNode || !app?.canvas) return;

    if (targetNode.graph && app.canvas.graph !== targetNode.graph) {
        if (typeof app.canvas.openSubgraph === "function") {
            app.canvas.openSubgraph(targetNode.graph);
        } else if (typeof app.canvas.setGraph === "function") {
            app.canvas.setGraph(targetNode.graph);
        }
    }

    if (typeof app.canvas.centerOnNode === "function") {
        app.canvas.centerOnNode(targetNode);
    } else {
        app.canvas.ds.offset[0] = -targetNode.pos[0] + (app.canvas.canvas.width / 2) - (targetNode.size[0] / 2);
        app.canvas.ds.offset[1] = -targetNode.pos[1] + (app.canvas.canvas.height / 2) - (targetNode.size[1] / 2);
    }

    app.canvas.selectNode(targetNode);
    app.graph?.setDirtyCanvas(true, true);
}

export function toggleChannelHighlight(channelId) {
    if (!channelId) return;
    if (window.SSG_ActiveHighlights.has(channelId)) {
        window.SSG_ActiveHighlights.delete(channelId);
    } else {
        window.SSG_ActiveHighlights.add(channelId);
    }
}

export function isChannelHighlighted(channelId) {
    return !!channelId && window.SSG_ActiveHighlights.has(channelId);
}

export function isNodeChannelHighlighted(node) {
    if (!node || window.SSG_ActiveHighlights.size === 0) return false;

    const chanId = node.properties?.channel_id || node.properties?.bound_channel || node.properties?.vault_id;
    if (chanId) {
        const cleanBase = chanId.replace(/_TX$/, "").replace(/_RX$/, "");
        if (
            window.SSG_ActiveHighlights.has(chanId) ||
            window.SSG_ActiveHighlights.has(cleanBase) ||
            window.SSG_ActiveHighlights.has(`${cleanBase}_TX`) ||
            window.SSG_ActiveHighlights.has(`${cleanBase}_RX`)
        ) {
            return true;
        }
    }

    const targetSockProp = node.properties?.target_socket;
    if (targetSockProp) {
        const cleanTarget = String(targetSockProp).trim();
        if (window.SSG_ActiveHighlights.has(cleanTarget)) {
            return true;
        }
    }

    if (node.widgets) {
        const chW = node.widgets.find(w => w.name === "channel" || w.name === "target_socket");
        if (chW && chW.value) {
            const rawVal = String(chW.value).trim();
            const cleanBase = rawVal.replace(/_TX$/, "").replace(/_RX$/, "");
            if (
                window.SSG_ActiveHighlights.has(rawVal) ||
                window.SSG_ActiveHighlights.has(cleanBase) ||
                window.SSG_ActiveHighlights.has(`${cleanBase}_TX`) ||
                window.SSG_ActiveHighlights.has(`${cleanBase}_RX`)
            ) {
                return true;
            }
        }
    }

    return false;
}

const KNOWN_MULTI_OUTPUT_MAPS = {
    "CheckpointLoaderSimple": ["MODEL", "CLIP", "VAE"],
    "CheckpointLoader": ["MODEL", "CLIP", "VAE"],
    "DualCLIPLoader": ["CLIP"],
    "UNETLoader": ["MODEL"],
    "VAELoader": ["VAE"]
};

export function findTrueUpstreamAnchor(app, callingNode, originNodeId, originSlotIndex) {
    const searchResult = findGraphAndNode(app, callingNode, originNodeId);
    if (!searchResult) return { name: "◦", type: "*" };

    const { node: originNode, graph: currentGraph } = searchResult;

    // 1. Reroute Nodes: Trace straight through
    if (originNode.type === "Reroute") {
        if (originNode.inputs && originNode.inputs[0] && originNode.inputs[0].link !== null) {
            const linkId = originNode.inputs[0].link;
            const linkObj = getGraphLink(currentGraph, linkId, app?.graph);
            if (linkObj) {
                return findTrueUpstreamAnchor(app, originNode, linkObj.origin_id, linkObj.origin_slot);
            }
        }
    }

    // 2. SSG Smart Tag: Explicit Hard-Stop Boundary
    if (originNode.type === "SSGSmartTag" || originNode.comfyClass === "SSGSmartTag") {
        const tagWidget = originNode.widgets?.find(w => w.name === "tag_name" || w.name === "tag");
        const typeWidget = originNode.widgets?.find(w => w.name === "type_override");

        let resolvedTagValue = tagWidget?.value;
        if ((!resolvedTagValue || resolvedTagValue === "Tag_1") && originNode.properties?.tag_name) {
            resolvedTagValue = originNode.properties.tag_name;
        } else if ((!resolvedTagValue || resolvedTagValue === "Tag_1") && originNode.widgets_values?.[0]) {
            resolvedTagValue = originNode.widgets_values[0];
        }

        const resolvedTag = sanitizeAndTruncateText(resolvedTagValue || "Tag", 16);

        let resolvedType = typeWidget?.value;
        if (!resolvedType || resolvedType === "AUTO") {
            const tagInputLink = originNode.inputs?.[0]?.link;
            if (tagInputLink !== null && tagInputLink !== undefined) {
                const innerLink = getGraphLink(currentGraph, tagInputLink, app?.graph);
                if (innerLink) {
                    const upstream = findTrueUpstreamAnchor(app, originNode, innerLink.origin_id, innerLink.origin_slot);
                    resolvedType = upstream.type || "*";
                }
            } else {
                resolvedType = originNode.outputs?.[0]?.type || "*";
            }
        }

        return { name: resolvedTag, type: resolvedType || "*" };
    }

    const slotDef = originNode.outputs?.[originSlotIndex];
    const rawSlotLabel = slotDef?.label || slotDef?.name;

    // 3. SSG Smart Satellite: Direct Terminal Slot Reading
    if (originNode.type === "SSGSmartSatellite" || originNode.comfyClass === "SSGSmartSatellite") {
        if (slotDef) {
            if (rawSlotLabel && rawSlotLabel !== "◦" && !rawSlotLabel.startsWith("SSG_")) {
                return {
                    name: sanitizeAndTruncateText(rawSlotLabel, 16),
                    type: slotDef.type || "*"
                };
            }
            if (slotDef.type && slotDef.type !== "*") {
                return {
                    name: sanitizeAndTruncateText(slotDef.type, 16),
                    type: slotDef.type
                };
            }
        }
    }

    // 4. Subgraph Input Bridges: Recurse into Outer Graph Connections
    if (originNode.type === "GraphInput" || originNode.type === "SubgraphInput") {
        const parentNode = currentGraph.parent_node;
        if (parentNode && parentNode.inputs) {
            const inputIdx = originNode.properties?.subgraph_input_idx ?? originSlotIndex ?? 0;
            const parentInput = parentNode.inputs[inputIdx];
            if (parentInput && parentInput.link != null) {
                const parentGraph = parentNode.graph || app.graph;
                const outerLink = getGraphLink(parentGraph, parentInput.link, app?.graph);
                if (outerLink) {
                    return findTrueUpstreamAnchor(app, parentNode, outerLink.origin_id, outerLink.origin_slot);
                }
            }
            const fallbackTitle = parentInput?.label || parentInput?.name || originNode.properties?.name || originNode.title;
            return {
                name: sanitizeAndTruncateText(fallbackTitle, 16),
                type: parentInput?.type || originNode.outputs?.[originSlotIndex]?.type || "*"
            };
        }
    }

    // 5. Known Multi-Output Signatures (Checkpoints, DualCLIP, etc.)
    if (KNOWN_MULTI_OUTPUT_MAPS[originNode.type]) {
        const slotMap = KNOWN_MULTI_OUTPUT_MAPS[originNode.type];
        if (slotMap[originSlotIndex]) {
            return { name: slotMap[originSlotIndex], type: slotMap[originSlotIndex] };
        }
    }

    // 6. Generic Multi-Output Slot Label Prioritization
    if (originNode.outputs && originNode.outputs.length > 1) {
        if (rawSlotLabel && rawSlotLabel !== "◦" && rawSlotLabel !== "") {
            return {
                name: sanitizeAndTruncateText(rawSlotLabel, 16),
                type: slotDef?.type || "*"
            };
        }
        if (slotDef?.type && slotDef.type !== "*") {
            return {
                name: sanitizeAndTruncateText(slotDef.type, 16),
                type: slotDef.type
            };
        }
    }

    // 7. Custom User-Renamed Nodes (Excluding SSG Multiplexers)
    const isSSGNode = (originNode.type && (originNode.type.startsWith("SSGSmart") || originNode.type.startsWith("SSG"))) ||
                      (originNode.comfyClass && (originNode.comfyClass.startsWith("SSGSmart") || originNode.comfyClass.startsWith("SSG")));

    if (!isSSGNode && originNode.title && originNode.title !== originNode.type && originNode.title !== originNode.comfyClass) {
        const cleanTitle = sanitizeAndTruncateText(originNode.title, 16);
        const slotType = slotDef?.type || "*";
        return { name: cleanTitle, type: slotType };
    }

    // 8. Output Slot Explicit Label Fallback
    if (rawSlotLabel && rawSlotLabel !== "◦" && rawSlotLabel !== "") {
        return {
            name: sanitizeAndTruncateText(rawSlotLabel, 16),
            type: slotDef?.type || "*"
        };
    }

    // 9. Root Type Fallback
    const fallbackType = (slotDef?.type && slotDef.type !== "*") ? slotDef.type : originNode.type;
    const cleanFallback = fallbackType ? sanitizeAndTruncateText(fallbackType, 16) : "Track";

    return {
        name: cleanFallback,
        type: slotDef?.type || "*"
    };
}

export function scanActiveBroadcasters(app, targetGraph = null) {
    const graph = targetGraph ? resolveRootGraph(targetGraph) : (app?.graph ? resolveRootGraph(app.graph) : null);
    if (!graph) return [];

    const canvasId = getCanvasIdForGraph(graph);
    const isActive = !app?.graph || canvasId === getActiveCanvasId(app);
    const canvasState = isActive ? syncActiveCanvasGlobals(app) : getCanvasState(canvasId);
    const pipeRegistry = canvasState.pipeRegistry;
    const activeChannels = new Set();
    const allNodes = getAllGraphNodes(graph);

    for (const node of allNodes) {
        if (!node) continue;

        if (node.type === "SSGSmartPipe" || node.type === "SSGSmartRouter") {
            const val = node.properties?.channel_id;
            if (val) activeChannels.add(val);
        } else if (node.type === "SSGSmartGate") {
            const val = node.properties?.channel_id || node.widgets?.find(w => w.name === "channel_name")?.value?.trim();
            if (val && val !== "UNASSIGNED" && val !== "Default") {
                activeChannels.add(`${val}_TX`);
                activeChannels.add(`${val}_RX`);
            }
        }
    }

    for (const chan in pipeRegistry) {
        if (!activeChannels.has(chan)) {
            delete pipeRegistry[chan];
        }
    }

    return Array.from(activeChannels);
}

export function scanActiveSockets(app, targetGraph = null) {
    const graph = targetGraph ? resolveRootGraph(targetGraph) : (app?.graph ? resolveRootGraph(app.graph) : null);
    if (!graph) return [];

    const canvasId = getCanvasIdForGraph(graph);
    const isActive = !app?.graph || canvasId === getActiveCanvasId(app);
    const canvasState = isActive ? syncActiveCanvasGlobals(app) : getCanvasState(canvasId);
    const socketRegistry = canvasState.socketRegistry;
    const activeSocketIds = new Set();
    const allNodes = getAllGraphNodes(graph);

    for (const node of allNodes) {
        if (node && node.type === "SSGSmartSocket") {
            const chanId = node.properties?.channel_id;
            if (chanId) {
                activeSocketIds.add(chanId);
                const lane = node.properties?.bus_lane !== undefined ? node.properties.bus_lane : 1;
                const isDormant = !!node._isDormant || lane === 0;
                socketRegistry[chanId] = {
                    node: node,
                    module_id: node.properties?.module_id || null,
                    channel_id: chanId,
                    bus_lane: lane,
                    bus_role: node.properties?.bus_role || (isDormant ? "PARKED" : "ACTIVE"),
                    is_dormant: isDormant,
                    bypass: !!node.properties?.bypass || node.mode === 4
                };
            }
        }
    }

    for (const chan in socketRegistry) {
        if (!activeSocketIds.has(chan)) {
            delete socketRegistry[chan];
        }
    }

    return Array.from(activeSocketIds);
}

export function registerChannel(channelName, tracks, explicitGen = null, is_editing = false, is_bypassed = false, targetNodeOrGraph = null) {
    if (!channelName || channelName === "UNASSIGNED") return;

    const pipeRegistry = getCanvasStateForTarget(targetNodeOrGraph).pipeRegistry;
    const currentRecord = pipeRegistry[channelName] || { generation: 0 };
    const nextGen = explicitGen !== null ? explicitGen : currentRecord.generation + 1;

    pipeRegistry[channelName] = {
        tracks: [...tracks],
        generation: nextGen,
        is_editing: is_editing,
        is_bypassed: is_bypassed,
        timestamp: Date.now()
    };
}

export function registerGateLoopState(channelBaseName, isLoopActive, targetNodeOrGraph = null) {
    if (!channelBaseName) return;
    const pipeRegistry = getCanvasStateForTarget(targetNodeOrGraph).pipeRegistry;
    const isBypassed = !isLoopActive;
    if (pipeRegistry[`${channelBaseName}_TX`]) {
        pipeRegistry[`${channelBaseName}_TX`.trim()].is_bypassed = isBypassed;
    }
    if (pipeRegistry[`${channelBaseName}_RX`]) {
        pipeRegistry[`${channelBaseName}_RX`.trim()].is_bypassed = isBypassed;
    }
}

export function isChannelBypassed(channelName, targetNodeOrGraph = null) {
    if (!channelName) return false;
    const pipeRegistry = getCanvasStateForTarget(targetNodeOrGraph).pipeRegistry;
    if (!pipeRegistry) return false;
    const record = pipeRegistry[channelName];
    if (record && record.is_bypassed === true) return true;

    const baseName = channelName.replace(/_TX$/, "").replace(/_RX$/, "");
    const baseTx = pipeRegistry[`${baseName}_TX`];
    if (baseTx && baseTx.is_bypassed === true) return true;

    return false;
}

export function getChannelRecord(channelName, targetNodeOrGraph = null) {
    const pipeRegistry = getCanvasStateForTarget(targetNodeOrGraph).pipeRegistry;
    return pipeRegistry?.[channelName] || null;
}

export function checkSchemaGenerationMismatch(node, channelName) {
    const record = getChannelRecord(channelName, node);
    if (!record) return false;
    return node._ssgBoundGeneration !== undefined && node._ssgBoundGeneration !== record.generation;
}

export function forceNetworkUpdate(app, options = {}) {
    const target = options?.target || options?.node || options?.graph || app?.graph || null;
    const engine = (typeof window !== "undefined" && window.SSG_HydrationEngine) || SSG_HydrationEngine;

    if (engine && options?.immediate !== true) {
        engine.requestCoalescedRefresh(
            target,
            {
                network: options?.network !== false,
                hud: options?.hud !== false,
                dropdowns: options?.dropdowns !== false
            },
            app
        );
        return;
    }

    const isTargetNode = target && (typeof target.type === "string" || typeof target.comfyClass === "string" || Array.isArray(target.widgets));
    const targetGraph = (target && !isTargetNode && (Array.isArray(target._nodes) || Array.isArray(target.nodes) || target.links || target.extra))
        ? resolveRootGraph(target)
        : (target?.graph ? resolveRootGraph(target.graph) : (app?.graph ? resolveRootGraph(app.graph) : null));

    if (targetGraph) {
        const canvasId = getCanvasIdForGraph(targetGraph);
        const isActive = !app?.graph || canvasId === getActiveCanvasId(app);
        const canvasState = isActive ? syncActiveCanvasGlobals(app) : getCanvasState(canvasId);
        hydrateSSGNetwork(app, targetGraph);
        scanActiveBroadcasters(app, targetGraph);
        scanActiveSockets(app, targetGraph);

        const allNodes = getAllGraphNodes(targetGraph);

        for (const node of allNodes) {
            if (!node) continue;

            if (
                (node.type === "SSGSmartSatellite" ||
                 node.type === "SSGSmartGateRelay" ||
                 node.type === "SSGSmartGateReturn") &&
                typeof node._ssgRefreshDropdown === "function"
            ) {
                node._ssgRefreshDropdown();
            }

            if (typeof node._ssgRefreshSocketDropdown === "function") {
                node._ssgRefreshSocketDropdown();
            }

            if (
                (node.type === "SSGSmartTag" || node.comfyClass === "SSGSmartTag") &&
                typeof node.updateTagSlotState === "function"
            ) {
                node.updateTagSlotState();
            }
        }

        if (isActive && typeof window !== "undefined" && typeof window.SSG_updateHUDState === "function") {
            window.SSG_updateHUDState(app);
        }

        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
            window.dispatchEvent(new CustomEvent("ssg:network_updated", {
                detail: { canvas_id: canvasState.canvasId }
            }));
        }

        targetGraph.setDirtyCanvas?.(true, true);
    }
}

export function hydrateSSGNetwork(app, targetGraph = null) {
    const graph = targetGraph ? resolveRootGraph(targetGraph) : (app?.graph ? resolveRootGraph(app.graph) : null);
    if (!graph) return;
    const canvasId = getCanvasIdForGraph(graph);
    const isActive = !app?.graph || canvasId === getActiveCanvasId(app);
    const canvasState = isActive ? syncActiveCanvasGlobals(app) : getCanvasState(canvasId);
    const pipeRegistry = canvasState.pipeRegistry;
    const allNodes = getAllGraphNodes(graph);

    for (const node of allNodes) {
        if (!node) continue;

        if (node.type === "SSGSmartPipe" || node.type === "SSGSmartRouter") {
            const isLocked = node.properties?.is_locked === true;
            if (isLocked) {
                node._isEditMode = false;
                const channelName = node.properties?.channel_id;
                const manifestStr = node.properties?.pipe_manifest || node.properties?.router_manifest;
                const genW = node.widgets?.find(w => w.name === "schema_generation");

                if (channelName && manifestStr) {
                    try {
                        const tracks = JSON.parse(manifestStr);
                        registerChannel(channelName, tracks, genW?.value || 1, false, false, node);
                    } catch (e) {
                        console.warn("[SSG] Failed to parse manifest during hydration:", e);
                    }
                }
            }
        } else if (node.type === "SSGSmartGate") {
            const isLocked = node.properties?.is_locked === true;
            const channelName = node.properties?.channel_id;
            const injectWidget = node.widgets?.find(w => w.name === "injection_loop");
            
            const isLoopActive = (node.properties?.injection_loop !== undefined)
                ? !!node.properties.injection_loop
                : (injectWidget ? !!injectWidget.value : false);

            if (injectWidget && node.properties?.injection_loop !== undefined) {
                injectWidget.value = !!node.properties.injection_loop;
            }

            if (isLocked) {
                node._isEditMode = false;
                const manifestStr = node.properties?.gate_manifest;
                const genW = node.widgets?.find(w => w.name === "schema_generation");

                if (channelName && manifestStr) {
                    try {
                        const tracks = JSON.parse(manifestStr);
                        registerChannel(`${channelName}_TX`, tracks, genW?.value || 1, false, !isLoopActive, node);
                        registerChannel(`${channelName}_RX`, tracks, genW?.value || 1, false, !isLoopActive, node);
                    } catch (e) {
                        console.warn("[SSG] Failed to parse Gate manifest during hydration:", e);
                    }
                }
            }

            if (channelName) {
                registerGateLoopState(channelName, isLoopActive, node);
            }
        } else if (node.type === "SSGSmartTag" || node.comfyClass === "SSGSmartTag") {
            if (typeof node.updateTagSlotState === "function") {
                node.updateTagSlotState();
            }
        }
    }

    for (const node of allNodes) {
        if (!node) continue;
        if (node.type === "SSGSmartSatellite" || node.type === "SSGSmartGateRelay" || node.type === "SSGSmartGateReturn") {
            const channelW = node.widgets?.find(w => w.name === "channel");
            const targetChannel = channelW?.value || node.properties?.bound_channel;
            if (targetChannel && pipeRegistry[targetChannel]) {
                const record = pipeRegistry[targetChannel];
                node._ssgBoundGeneration = record.generation;
            }
        }
    }

    graph.setDirtyCanvas?.(true, true);
}