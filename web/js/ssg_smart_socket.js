// ==========================================================================
// SSG CUSTOM NODE ECOSYSTEM (V4 ARCHITECTURE)
// Module: SSG Smart Socket (Dynamic In-Line Transceiver & Pin Morpher)
// File: /web/js/ssg_smart_socket.js
// Status: Bus Master SSOT, B0 Parking Lane Arbitration,
//         Universal Subgraph Scope & Cross-Boundary Module Pairing
// ==========================================================================

import { app } from "../../../scripts/app.js";
import {
    SSG_DEFAULT_WIDTH,
    SSG_COLOR_YELLOW_TOPAZ,
    SSG_COLOR_FIRE_OPAL,
    SSG_COLOR_MUTED,
    syncIncomingProperties,
    forceNetworkUpdate,
    isChannelBypassed,
    updateNodeBounds,
    resolveRootGraph,
    getGraphLink,
    getCanvasIdForNode,
    getCanvasStateForNode,
    isNodeOnActiveCanvas
} from "./ssg_core_utils.js";
import { createSSGDOMBanner, SSG_COLOR_NOMINAL } from "./ssg_dom_banner.js";

// Initialize 6-channel architecture: Channel 0 is isolated parking, 1-5 active lanes
if (!window.SSG_BUS) {
    window.SSG_BUS = {
        channels: { 0: {}, 1: {}, 2: {}, 3: {}, 4: {}, 5: {} }
    };
} else if (!window.SSG_BUS.channels) {
    window.SSG_BUS.channels = { 0: {}, 1: {}, 2: {}, 3: {}, 4: {}, 5: {} };
} else if (window.SSG_BUS.channels[0] === undefined) {
    window.SSG_BUS.channels[0] = {};
}

// ── UNIVERSAL RECURSIVE GRAPH RESOLUTION (SUBGRAPH TRANSPARENCY) ──
function getUniversalGraphNodes(appInstance, fallbackNode = null) {
    const baseGraph = fallbackNode?.graph || appInstance?.graph;
    const topGraph = resolveRootGraph(baseGraph);
    if (!topGraph) return [];

    const nodes = [];
    const visited = new Set();

    function collect(g) {
        if (!g || !g._nodes || visited.has(g)) return;
        visited.add(g);

        for (const n of g._nodes) {
            if (!n) continue;
            nodes.push(n);

            if (n.subgraph) collect(n.subgraph);
            if (n.innerGraph) collect(n.innerGraph);
        }
    }

    collect(topGraph);
    return nodes;
}

function getInputLinkId(node, slotIdx, inputObj) {
    if (node && node.graph && typeof node.getInputLink === "function") {
        const linkObj = node.getInputLink(slotIdx);
        return linkObj ? linkObj.id : null;
    }
    return inputObj ? inputObj.link : null;
}

function getOutputLinkIds(node, slotIdx, outputObj) {
    if (node && node.graph && typeof node.getOutputLinks === "function") {
        const links = node.getOutputLinks(slotIdx);
        return Array.isArray(links)
            ? links.map(l => (l && typeof l === "object" ? l.id : l)).filter(id => id != null)
            : [];
    }
    if (node && node.graph && typeof node.isOutputConnected === "function" && !node.isOutputConnected(slotIdx)) {
        return [];
    }
    return Array.isArray(outputObj?.links) ? outputObj.links : [];
}

function getNextSequentialSocketName(app, currentNode) {
    const basePrefix = "SSG_Socket_";
    let highestIndex = 0;

    const allNodes = getUniversalGraphNodes(app, currentNode);

    for (const n of allNodes) {
        if (n && n.type === "SSGSmartSocket" && n !== currentNode) {
            const val = n.properties?.channel_id;
            if (val && val.startsWith(basePrefix)) {
                const num = parseInt(val.substring(basePrefix.length), 10);
                if (!isNaN(num) && num > highestIndex) {
                    highestIndex = num;
                }
            }
        }
    }

    return `${basePrefix}${highestIndex + 1}`;
}

export function isTransceiverModule(moduleId) {
    if (!moduleId || moduleId === "Select Module..." || moduleId === "No Modules Found") {
        return false;
    }
    return true;
}

export function isNodeInstanceOfModule(node, moduleId) {
    if (!node || !moduleId) return false;

    const schema = window.SSG_ModuleRegistry ? window.SSG_ModuleRegistry[moduleId] : null;
    if (schema) {
        if (schema.node_type && (node.type === schema.node_type || node.comfyClass === schema.node_type)) {
            return true;
        }
        if (schema.class_type && (node.type === schema.class_type || node.comfyClass === schema.class_type)) {
            return true;
        }
    }

    if (node.properties?.module_id === moduleId) {
        return true;
    }

    const nodeType = (node.type || node.comfyClass || "").toLowerCase();
    const cleanMod = moduleId.toLowerCase().replace(/^ssg_module_/, "").replace(/^ssg_/, "").replace(/_/g, "");
    const cleanNode = nodeType.replace(/^ssg/, "").replace(/_/g, "");

    if (cleanNode === cleanMod || cleanNode.includes(cleanMod) || cleanMod.includes(cleanNode)) {
        return true;
    }

    return false;
}

export function setupSmartSocket(nodeType, nodeData, app) {
    const origClone = nodeType.prototype.clone;
    nodeType.prototype.clone = function () {
        const clonedNode = origClone ? origClone.apply(this, arguments) : null;
        if (clonedNode) {
            clonedNode._isCloning = true;

            if (!clonedNode.properties) clonedNode.properties = {};
            const nextChannelId = getNextSequentialSocketName(app, clonedNode);
            clonedNode.properties.channel_id = nextChannelId;
            clonedNode.properties.module_id = null;
            clonedNode.properties.socket_manifest = "";
            clonedNode.properties.bus_lane = 1;
            clonedNode.properties.bus_role = "ACTIVE";
            clonedNode._cachedBusLane = 1;
            clonedNode._isDormant = false;
            clonedNode._isInGateLoop = false;
            clonedNode._isMorphingTopology = false;

            while (clonedNode.inputs && clonedNode.inputs.length > 0) {
                clonedNode.removeInput(0);
            }
            clonedNode.inputs = [];

            while (clonedNode.outputs && clonedNode.outputs.length > 0) {
                clonedNode.removeOutput(0);
            }
            clonedNode.outputs = [];

            if (typeof clonedNode.updateSSGBanner === "function") {
                clonedNode.updateSSGBanner(`${nextChannelId} (Unassigned)`, SSG_COLOR_YELLOW_TOPAZ);
            }

            if (typeof clonedNode._ssgRefreshModuleDropdown === "function") {
                clonedNode._ssgRefreshModuleDropdown();
            }

            if (typeof clonedNode.updateSocketBannerState === "function") {
                clonedNode.updateSocketBannerState();
            }

            updateNodeBounds(clonedNode, SSG_DEFAULT_WIDTH, 120);

            const clonedSockReg = getCanvasStateForNode(clonedNode, app).socketRegistry;
            if (clonedSockReg) {
                clonedSockReg[nextChannelId] = {
                    node: clonedNode,
                    module_id: null,
                    channel_id: nextChannelId,
                    bus_lane: 1,
                    bus_role: "ACTIVE",
                    is_dormant: false,
                    is_transceiver: false
                };
            }

            clonedNode._isCloning = false;

            if (typeof window !== "undefined" && window.SSG_HydrationEngine) {
                window.SSG_HydrationEngine.requestCoalescedRefresh(
                    clonedNode,
                    { network: true, hud: true, dropdowns: true },
                    app
                );
            } else if (isNodeOnActiveCanvas(clonedNode, app)) {
                forceNetworkUpdate(app);
            }
        }
        return clonedNode;
    };

    const origOnConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function (info) {
        this._isConfiguring = true;
        syncIncomingProperties(this, info);

        if (origOnConfigure) origOnConfigure.apply(this, arguments);

        const node = this;
        node.properties = node.properties || {};
        node._isInGateLoop = false;

        if (node.properties.bus_lane === undefined) {
            node.properties.bus_lane = 1;
        }
        if (node._cachedBusLane === undefined) {
            node._cachedBusLane = node.properties.bus_lane === 0 ? 1 : node.properties.bus_lane;
        }
        if (node._isDormant === undefined) {
            node._isDormant = (node.properties.bus_lane === 0);
        }
        if (!node.properties.bus_role) {
            node.properties.bus_role = node._isDormant ? "PARKED" : "ACTIVE";
        }

        const manifestVal = node.properties.socket_manifest;
        const moduleId = node.properties.module_id;

        if (moduleId && manifestVal) {
            let schema = null;
            try {
                schema = JSON.parse(manifestVal);
            } catch (e) {
                schema = null;
            }

            if (schema) {
                node.applySchemaTopology(schema);
            }
        }

        if (node.properties.channel_id) {
            const nodeSockReg = getCanvasStateForNode(node, app).socketRegistry;
            nodeSockReg[node.properties.channel_id] = {
                node: node,
                module_id: node.properties.module_id || null,
                channel_id: node.properties.channel_id,
                bus_lane: node.properties.bus_lane,
                bus_role: node.properties.bus_role,
                is_dormant: !!node._isDormant,
                is_transceiver: isTransceiverModule(node.properties.module_id)
            };
        }

        if (node._ssgRefreshModuleDropdown) {
            node._ssgRefreshModuleDropdown();
        }

        if (typeof node.detectGateLoopContext === "function") {
            node.detectGateLoopContext();
        }

        node._isConfiguring = false;

        if (typeof node.updateSocketBannerState === "function") {
            node.updateSocketBannerState();
        }

        if (typeof window !== "undefined" && window.SSG_HydrationEngine) {
            window.SSG_HydrationEngine.requestCoalescedRefresh(
                node,
                { network: true, hud: true, dropdowns: true },
                app
            );
        } else if (isNodeOnActiveCanvas(node, app)) {
            forceNetworkUpdate(app);
            if (node.graph) node.graph.setDirtyCanvas(true, true);
        }
    };

    const origOnNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
        if (origOnNodeCreated) origOnNodeCreated.apply(this, arguments);

        const node = this;
        node.properties = node.properties || {};
        node.properties.module_id = null;
        node.properties.socket_manifest = "";
        node.properties.bus_lane = 1;
        node.properties.bus_role = "ACTIVE";
        node._cachedBusLane = 1;
        node._isDormant = false;
        node._isMorphingTopology = false;
        node._isCloning = false;
        node._isInGateLoop = false;
        node._isConfiguring = false;

        if (!node.properties.channel_id) {
            node.properties.channel_id = getNextSequentialSocketName(app, node);
        }

        while (node.inputs && node.inputs.length > 0) {
            node.removeInput(0);
        }
        node.inputs = [];

        while (node.outputs && node.outputs.length > 0) {
            node.removeOutput(0);
        }
        node.outputs = [];

        const domBannerWidget = createSSGDOMBanner(node, {
            widgetName: "channel_display",
            initialText: `${node.properties.channel_id} (Unassigned)`,
            initialColor: SSG_COLOR_YELLOW_TOPAZ
        });

        node.updateSocketBannerState = function () {
            const chanId = node.properties?.channel_id || "UNASSIGNED";
            const modId = node.properties?.module_id;
            const schema = modId && window.SSG_ModuleRegistry ? window.SSG_ModuleRegistry[modId] : null;
            const alias = schema?.display_name || (modId ? modId.replace("ssg_module_", "") : "Unassigned");
            const isGateBypassed = isChannelBypassed(chanId, node);
            const isDormant = !!node._isDormant || node.properties.bus_lane === 0;

            let displayText = `${chanId} (${alias})`;
            let bannerColor = SSG_COLOR_NOMINAL;
            let subBadge = isDormant ? "[B0: PARKED]" : `[B${node.properties.bus_lane || 1}]`;
            let badgeColor = isDormant ? SSG_COLOR_MUTED : null;

            const inputs = node.inputs || [];
            let connectedInputCount = 0;
            for (let i = 0; i < inputs.length; i++) {
                if (inputs[i] && getInputLinkId(node, i, inputs[i]) != null) {
                    connectedInputCount++;
                }
            }

            const outputs = node.outputs || [];
            let connectedOutputCount = 0;
            for (let i = 0; i < outputs.length; i++) {
                if (outputs[i] && getOutputLinkIds(node, i, outputs[i]).length > 0) {
                    connectedOutputCount++;
                }
            }

            const allGraphNodes = getUniversalGraphNodes(app, node);
            let hasPairedModule = false;
            let pairedModuleHardBypassed = false;
            let pairedModuleNode = null;

            if (modId && modId !== "Select Module..." && modId !== "No Modules Found") {
                for (const n of allGraphNodes) {
                    if (!n || n === node) continue;
                    const targetSock = n.properties?.target_socket || n.widgets?.find(w => w.name === "target_socket")?.value;
                    if (targetSock === chanId) {
                        hasPairedModule = true;
                        pairedModuleNode = n;
                        if (n.mode === 4) {
                            pairedModuleHardBypassed = true;
                        }
                        break;
                    }
                }
            }

            const isHardBypassed = (node.mode === 4) || Boolean(node.properties?.bypass) || pairedModuleHardBypassed;
            const isBypassed = isGateBypassed || isHardBypassed;

            const allowUnwiredOutputs = Boolean(
                schema?.allow_unwired_outputs === true ||
                schema?.OUTPUT_NODE === true ||
                schema?.output_node === true ||
                pairedModuleNode?.type === "SSGChoreographer" ||
                pairedModuleNode?.comfyClass === "SSGChoreographer" ||
                pairedModuleNode?.constructor?.nodeData?.output_node === true ||
                modId === "SSGChoreographer"
            );

            const isUnwired = inputs.length > 0
                ? (connectedInputCount === 0)
                : (allowUnwiredOutputs ? false : (outputs.length > 0 ? (connectedOutputCount === 0) : true));

            if (isGateBypassed) {
                displayText = "Injection Bypass Detected";
                bannerColor = SSG_COLOR_MUTED;
            } else if (isHardBypassed) {
                displayText = `${chanId} (${alias}) · BYPASSED`;
                bannerColor = SSG_COLOR_MUTED;
                badgeColor = SSG_COLOR_MUTED;
            } else if (!modId || alias === "Unassigned") {
                displayText = `${chanId} (Unassigned)`;
                bannerColor = SSG_COLOR_YELLOW_TOPAZ;
            } else if (isDormant) {
                displayText = `${chanId} (${alias})`;
                bannerColor = SSG_COLOR_MUTED;
            } else if (!hasPairedModule || isUnwired) {
                displayText = `${chanId} (${alias})`;
                bannerColor = SSG_COLOR_FIRE_OPAL;
            } else {
                displayText = `${chanId} (${alias})`;
                bannerColor = SSG_COLOR_NOMINAL;
            }

            if (typeof node.updateSSGBanner === "function") {
                node.updateSSGBanner(displayText, bannerColor, subBadge, badgeColor);
            }
            if (typeof window.SSG_applyHardBypassVisualState === "function") {
                window.SSG_applyHardBypassVisualState(node, isHardBypassed);
            } else if (node._ssgDOMBannerEl) {
                node._ssgDOMBannerEl.style.opacity = isHardBypassed ? "0.42" : "1";
                node._ssgDOMBannerEl.style.filter = isHardBypassed ? "grayscale(0.65)" : "";
            }
        };

        let moduleCombo = node.widgets?.find(w => w.name === "module_select");
        if (!moduleCombo) {
            moduleCombo = node.addWidget(
                "combo",
                "module_select",
                "Select Module...",
                (val) => {
                    const cleanVal = (val || "").trim();
                    if (cleanVal && cleanVal !== "Select Module..." && cleanVal !== "No Modules Found") {
                        node.morphSchema(cleanVal);
                    }
                },
                { values: ["Select Module..."] }
            );
        }

        node._ssgRefreshModuleDropdown = function () {
            if (!moduleCombo) return;
            const availableModules = Object.keys(window.SSG_ModuleRegistry || {});

            if (availableModules.length === 0) {
                moduleCombo.options.values = ["No Modules Found"];
                moduleCombo.value = "No Modules Found";
                return;
            }

            const menuOptions = ["Select Module...", ...availableModules];
            moduleCombo.options.values = menuOptions;

            if (node.properties.module_id && availableModules.includes(node.properties.module_id)) {
                moduleCombo.value = node.properties.module_id;
            } else {
                moduleCombo.value = "Select Module...";
            }
        };

        node.detectGateLoopContext = function () {
            let fedByRelay = false;
            let feedsReturn = false;

            if (node.inputs) {
                for (let i = 0; i < node.inputs.length; i++) {
                    const linkId = getInputLinkId(node, i, node.inputs[i]);
                    if (linkId != null) {
                        const link = getGraphLink(node?.graph, linkId, app?.graph);
                        if (link) {
                            const upNode = node.graph?.getNodeById ? node.graph.getNodeById(link.origin_id) : app.graph?.getNodeById(link.origin_id);
                            if (upNode && upNode.type === "SSGSmartGateRelay") {
                                fedByRelay = true;
                                break;
                            }
                        }
                    }
                }
            }

            if (node.outputs) {
                for (let i = 0; i < node.outputs.length; i++) {
                    const outLinks = getOutputLinkIds(node, i, node.outputs[i]);
                    if (outLinks.length > 0) {
                        for (const lId of outLinks) {
                            const link = getGraphLink(node?.graph, lId, app?.graph);
                            if (link) {
                                const dsNode = node.graph?.getNodeById ? node.graph.getNodeById(link.target_id) : app.graph?.getNodeById(link.target_id);
                                if (dsNode && dsNode.type === "SSGSmartGateReturn") {
                                    feedsReturn = true;
                                    break;
                                }
                            }
                        }
                    }
                    if (feedsReturn) break;
                }
            }

            node._isInGateLoop = fedByRelay || feedsReturn;
            node.updateSocketBannerState();
        };

        /**
         * Sole Authority Handler for Active Bus Lane Assignment.
         * Validates bounds [0..5] (Lane 0 reserved for B0 Parking).
         */
        node.setBusLane = function (laneNum) {
            const nextLane = Math.max(0, Math.min(5, parseInt(laneNum, 10) || 0));

            if (nextLane === 0) {
                if (!node._isDormant && node.properties.bus_lane > 0) {
                    node._cachedBusLane = node.properties.bus_lane;
                }
                node.properties.bus_lane = 0;
                node.properties.bus_role = "PARKED";
                node._isDormant = true;
            } else {
                node._cachedBusLane = nextLane;
                node.properties.bus_lane = nextLane;
                node.properties.bus_role = "ACTIVE";
                node._isDormant = false;
            }

            const chanId = node.properties.channel_id;
            const nodeCanvasState = getCanvasStateForNode(node, app);
            if (chanId && nodeCanvasState.socketRegistry) {
                nodeCanvasState.socketRegistry[chanId] = {
                    node: node,
                    module_id: node.properties.module_id || null,
                    channel_id: chanId,
                    bus_lane: node.properties.bus_lane,
                    bus_role: node.properties.bus_role,
                    is_dormant: !!node._isDormant,
                    is_transceiver: isTransceiverModule(node.properties.module_id)
                };
            }

            node.updateSocketBannerState();

            window.dispatchEvent(new CustomEvent("ssg:socket_lane_changed", {
                detail: {
                    canvas_id: nodeCanvasState.canvasId,
                    channel_id: chanId,
                    bus_lane: node.properties.bus_lane,
                    is_dormant: node._isDormant
                }
            }));

            if (isNodeOnActiveCanvas(node, app)) {
                forceNetworkUpdate(app);
            }
        };

        /**
         * State Handshake Handler invoked by downstream traffic switches (SSGSmartRouter).
         * Derives lane shunt vs. restoration based strictly on activation state.
         */
        node.setActiveState = function (isActive) {
            const chanId = node.properties.channel_id;
            const nodeCanvasState = getCanvasStateForNode(node, app);
            const nodeSockReg = nodeCanvasState.socketRegistry;

            if (isActive) {
                const wasDormant = Boolean(node._isDormant) || node.properties.bus_lane === 0;
                if (wasDormant) {
                    const restoredLane = (node._cachedBusLane && node._cachedBusLane >= 1 && node._cachedBusLane <= 5)
                        ? node._cachedBusLane
                        : 1;

                    node.properties.bus_lane = restoredLane;
                    node.properties.bus_role = "ACTIVE";
                    node._isDormant = false;

                    if (chanId) {
                        nodeSockReg[chanId] = {
                            node: node,
                            module_id: node.properties.module_id || null,
                            channel_id: chanId,
                            bus_lane: node.properties.bus_lane,
                            bus_role: "ACTIVE",
                            is_dormant: false,
                            is_transceiver: isTransceiverModule(node.properties.module_id)
                        };
                    }

                    node.updateSocketBannerState();

                    const detail = {
                        canvas_id: nodeCanvasState.canvasId,
                        channel_id: chanId,
                        bus_lane: node.properties.bus_lane,
                        is_dormant: false,
                        module_id: node.properties.module_id || null
                    };
                    window.dispatchEvent(new CustomEvent("ssg:socket_lane_changed", { detail }));
                    window.dispatchEvent(new CustomEvent("ssg:bus_sync_tick", { detail }));

                    if (isNodeOnActiveCanvas(node, app)) {
                        forceNetworkUpdate(app);
                    }
                } else if (chanId) {
                    nodeSockReg[chanId] = {
                        node: node,
                        module_id: node.properties.module_id || null,
                        channel_id: chanId,
                        bus_lane: node.properties.bus_lane,
                        bus_role: "ACTIVE",
                        is_dormant: false,
                        is_transceiver: isTransceiverModule(node.properties.module_id)
                    };
                }
            } else {
                const wasActive = !node._isDormant || node.properties.bus_lane !== 0;
                if (wasActive) {
                    if (node.properties.bus_lane >= 1 && node.properties.bus_lane <= 5) {
                        node._cachedBusLane = node.properties.bus_lane;
                    }
                    node.properties.bus_lane = 0;
                    node.properties.bus_role = "PARKED";
                    node._isDormant = true;

                    if (chanId) {
                        nodeSockReg[chanId] = {
                            node: node,
                            module_id: node.properties.module_id || null,
                            channel_id: chanId,
                            bus_lane: 0,
                            bus_role: "PARKED",
                            is_dormant: true,
                            is_transceiver: isTransceiverModule(node.properties.module_id)
                        };
                    }

                    node.updateSocketBannerState();

                    const detail = {
                        canvas_id: nodeCanvasState.canvasId,
                        channel_id: chanId,
                        bus_lane: 0,
                        is_dormant: true,
                        module_id: node.properties.module_id || null
                    };
                    window.dispatchEvent(new CustomEvent("ssg:socket_lane_changed", { detail }));
                    window.dispatchEvent(new CustomEvent("ssg:bus_sync_tick", { detail }));

                    if (isNodeOnActiveCanvas(node, app)) {
                        forceNetworkUpdate(app);
                    }
                } else if (chanId) {
                    nodeSockReg[chanId] = {
                        node: node,
                        module_id: node.properties.module_id || null,
                        channel_id: chanId,
                        bus_lane: 0,
                        bus_role: "PARKED",
                        is_dormant: true,
                        is_transceiver: isTransceiverModule(node.properties.module_id)
                    };
                }
            }
        };

        node.applySchemaTopology = function (schema) {
            if (!schema || node._isMorphingTopology) return;
            node._isMorphingTopology = true;

            try {
                const desiredInputs = schema.inputs || [];
                const desiredOutputs = schema.outputs || [];

                while (node.inputs && node.inputs.length < desiredInputs.length) {
                    const idx = node.inputs.length;
                    node.addInput(`SSG_${idx}`, "*");
                }
                while (node.inputs && node.inputs.length > desiredInputs.length) {
                    node.removeInput(node.inputs.length - 1);
                }

                if (node.inputs) {
                    node.inputs.forEach((inp, idx) => {
                        const inDef = desiredInputs[idx];
                        if (inDef) {
                            inp.name = `SSG_${idx}`;
                            inp.label = inDef.name || `Input_${idx}`;
                            inp.type = inDef.type || "*";
                        }
                    });
                }

                while (node.outputs && node.outputs.length < desiredOutputs.length) {
                    const idx = node.outputs.length;
                    node.addOutput(`SSG_${idx}`, "*");
                }
                while (node.outputs && node.outputs.length > desiredOutputs.length) {
                    node.removeOutput(node.outputs.length - 1);
                }

                if (node.outputs) {
                    node.outputs.forEach((out, idx) => {
                        const outDef = desiredOutputs[idx];
                        if (outDef) {
                            out.name = `SSG_${idx}`;
                            out.label = outDef.name || `Output_${idx}`;
                            out.type = outDef.type || "*";
                        }
                    });
                }

                const maxPins = Math.max(desiredInputs.length, desiredOutputs.length);
                const targetHeight = Math.max(120, (maxPins * 20) + 95);
                updateNodeBounds(node, SSG_DEFAULT_WIDTH, targetHeight);
            } finally {
                node._isMorphingTopology = false;
            }
        };

        node.morphSchema = function (moduleId) {
            if (!moduleId || !window.SSG_ModuleRegistry || !window.SSG_ModuleRegistry[moduleId]) {
                return;
            }

            const schema = window.SSG_ModuleRegistry[moduleId];
            const chanId = node.properties.channel_id;

            if (!node._isConfiguring) {
                const allGraphNodes = getUniversalGraphNodes(app, node);
                allGraphNodes.forEach(n => {
                    if (!n || n === node) return;
                    const targetSock = n.properties?.target_socket || n.widgets?.find(w => w.name === "target_socket")?.value;
                    if (targetSock === chanId && !isNodeInstanceOfModule(n, moduleId)) {
                        if (n.properties) {
                            n.properties.target_socket = "";
                        }
                        const sockW = n.widgets?.find(w => w.name === "target_socket");
                        if (sockW) {
                            sockW.value = "Available";
                            if (typeof sockW.callback === "function") sockW.callback("Available");
                        }
                        if (typeof n.onSocketUnbound === "function") {
                            n.onSocketUnbound();
                        }
                        if (typeof n.updateSSGBanner === "function") {
                            n.updateSSGBanner();
                        }
                        n.setDirtyCanvas(true, true);
                    }
                });
            }

            node.properties.module_id = moduleId;
            node.properties.socket_manifest = JSON.stringify(schema);

            node.applySchemaTopology(schema);

            if (typeof node._ssgRefreshModuleDropdown === "function") {
                node._ssgRefreshModuleDropdown();
            }

            if (chanId) {
                const nodeSockReg = getCanvasStateForNode(node, app).socketRegistry;
                nodeSockReg[chanId] = {
                    node: node,
                    module_id: moduleId,
                    channel_id: chanId,
                    bus_lane: node.properties.bus_lane,
                    bus_role: node.properties.bus_role || "ACTIVE",
                    is_dormant: !!node._isDormant,
                    is_transceiver: isTransceiverModule(moduleId)
                };
            }

            const genWidget = node.widgets?.find(w => w.name === "schema_generation");
            if (genWidget) {
                genWidget.value = (genWidget.value || 0) + 1;
            }

            node.detectGateLoopContext();
            node.updateSocketBannerState();

            moduleCombo?.triggerDraw?.();
            node.setDirtyCanvas(true, true);

            if (node.graph) {
                node.graph._version = (node.graph._version || 0) + 1;
                if (typeof node.graph.change === "function") {
                    node.graph.change();
                }
            }
            app.canvas?.setDirty(true, true);

            if (typeof app.canvas?.draw === "function") {
                app.canvas.draw(true, true);
            }
            requestAnimationFrame(() => {
                app.canvas?.draw?.(true, true);
            });

            forceNetworkUpdate(app);
        };

        const remainingWidgets = (node.widgets || []).filter(
            w => w !== domBannerWidget && w !== moduleCombo
        );
        node.widgets = [domBannerWidget, moduleCombo, ...remainingWidgets].filter(Boolean);

        node.onConnectionsChange = function () {
            if (node._isCloning || node._isMorphingTopology) return;

            if (typeof node.detectGateLoopContext === "function") {
                node.detectGateLoopContext();
            }
            node.updateSocketBannerState();
            forceNetworkUpdate(app);
        };

        const initSockReg = getCanvasStateForNode(node, app).socketRegistry;
        initSockReg[node.properties.channel_id] = {
            node: node,
            module_id: null,
            channel_id: node.properties.channel_id,
            bus_lane: node.properties.bus_lane,
            bus_role: "ACTIVE",
            is_dormant: false,
            is_transceiver: false
        };

        node._ssgRefreshModuleDropdown();
        node.updateSocketBannerState();
        updateNodeBounds(node, SSG_DEFAULT_WIDTH, 120);

        if (typeof window !== "undefined" && window.SSG_HydrationEngine) {
            window.SSG_HydrationEngine.requestCoalescedRefresh(
                node,
                { network: true, hud: true, dropdowns: true },
                app
            );
        } else if (isNodeOnActiveCanvas(node, app)) {
            forceNetworkUpdate(app);
            if (node.graph) node.graph.setDirtyCanvas(true, true);
        }
    };

    const origOnRemoved = nodeType.prototype.onRemoved;
    nodeType.prototype.onRemoved = function () {
        const node = this;
        const hostGraph = node.graph;
        const chanId = node.properties?.channel_id;
        const nodeSockReg = getCanvasStateForNode(node, app).socketRegistry;

        if (origOnRemoved) origOnRemoved.apply(this, arguments);

        if (chanId && nodeSockReg && nodeSockReg[chanId]) {
            delete nodeSockReg[chanId];
        }

        if (typeof window !== "undefined" && window.SSG_HydrationEngine) {
            window.SSG_HydrationEngine.requestCoalescedRefresh(
                hostGraph || node,
                { network: true, hud: true, dropdowns: true },
                app
            );
        } else if (!node.graph || isNodeOnActiveCanvas(node, app)) {
            forceNetworkUpdate(app);
        }
    };

    const origOnModeChange = nodeType.prototype.onModeChange;
    nodeType.prototype.onModeChange = function (mode) {
        if (origOnModeChange) origOnModeChange.apply(this, arguments);
        const node = this;
        const chanId = node.properties?.channel_id;
        const isHardBypassed = node.mode === 4 || Boolean(node.properties?.bypass);
        if (typeof node.updateSocketBannerState === "function") {
            node.updateSocketBannerState();
        }
        if (chanId) {
            const allNodes = getUniversalGraphNodes(app, node);
            for (const n of allNodes) {
                if (!n || n === node) continue;
                const targetSock = n.properties?.target_socket || n.widgets?.find(w => w.name === "target_socket")?.value;
                if (targetSock === chanId) {
                    if (typeof window.SSG_applyHardBypassVisualState === "function") {
                        window.SSG_applyHardBypassVisualState(n, isHardBypassed || n.mode === 4);
                    }
                    if (typeof n.updateStatusBanner === "function") {
                        n.updateStatusBanner();
                    }
                    n.setDirtyCanvas?.(true, true);
                }
            }
        }
        window.dispatchEvent(new CustomEvent("ssg:hard_bypass_changed", {
            detail: { canvas_id: getCanvasIdForNode(node, app), channel_id: chanId, node_id: node.id, mode: node.mode, bypassed: isHardBypassed }
        }));
        if (isNodeOnActiveCanvas(node, app) && typeof window.SSG_updateHUDState === "function") {
            window.SSG_updateHUDState(app);
        }
        node.setDirtyCanvas?.(true, true);
    };

    const origOnDrawForeground = nodeType.prototype.onDrawForeground;
    nodeType.prototype.onDrawForeground = function (ctx) {
        if (origOnDrawForeground) origOnDrawForeground.apply(this, arguments);
        const node = this;
        const chanId = node.properties?.channel_id;
        let isHardBypassed = node.mode === 4 || Boolean(node.properties?.bypass);
        if (!isHardBypassed && typeof window.SSG_isNodeHardBypassed === "function") {
            isHardBypassed = window.SSG_isNodeHardBypassed(node);
        }
        if (node._ssgSocketHardBypassed !== isHardBypassed) {
            node._ssgSocketHardBypassed = isHardBypassed;
            if (typeof node.updateSocketBannerState === "function") {
                node.updateSocketBannerState();
            }
            window.dispatchEvent(new CustomEvent("ssg:hard_bypass_changed", {
                detail: { canvas_id: getCanvasIdForNode(node, app), channel_id: chanId, node_id: node.id, mode: node.mode, bypassed: isHardBypassed }
            }));
            if (isNodeOnActiveCanvas(node, app) && typeof window.SSG_updateHUDState === "function") {
                window.SSG_updateHUDState(app);
            }
        }
        if (isHardBypassed && ctx && node.size) {
            const titleH = (typeof LiteGraph !== "undefined" && LiteGraph.NODE_TITLE_HEIGHT) ? LiteGraph.NODE_TITLE_HEIGHT : 30;
            const collapsed = Boolean(node.flags?.collapsed);
            const w = node.size[0] || 200;
            const h = collapsed ? titleH : (node.size[1] + titleH);
            ctx.save();
            ctx.fillStyle = node.mode === 4 ? "rgba(8, 11, 16, 0.36)" : "rgba(8, 11, 16, 0.52)";
            ctx.beginPath();
            if (typeof ctx.roundRect === "function") {
                ctx.roundRect(0, -titleH, w, h, [8]);
            } else {
                ctx.rect(0, -titleH, w, h);
            }
            ctx.fill();
            ctx.strokeStyle = "rgba(100, 116, 139, 0.55)";
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();
        }
    };
}

app.registerExtension({
    name: "SSG.SmartSocket.Engine",

    afterConfigureGraph() {
        if (typeof window !== "undefined" && window.SSG_HydrationEngine?.isHydratingCanvas(app?.graph, app)) {
            return;
        }
        const allNodes = getUniversalGraphNodes(app);
        allNodes.forEach(n => {
            if (n && n.type === "SSGSmartSocket" && typeof n.updateSocketBannerState === "function") {
                n.updateSocketBannerState();
            }
        });
        if (app.graph) app.graph.setDirtyCanvas(true, true);
    }
});