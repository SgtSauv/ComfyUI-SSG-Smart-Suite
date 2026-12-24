// ==========================================================================
// SSG CUSTOM NODE ECOSYSTEM (V4 ARCHITECTURE)
// Module: SSG Smart Router (Dual-Bank A/B Multi-Track Broadcaster)
// File: /web/js/ssg_smart_router.js
// Status: Traffic Switch Engine, Upstream Socket Arbitration & Bank Handshake
// ==========================================================================

import {
    SSG_DEFAULT_WIDTH,
    SSG_COLOR_ICE_BLUE,
    SSG_COLOR_YELLOW_TOPAZ,
    SSG_COLOR_RUBY_RED,
    SSG_COLOR_MUTED,
    findTrueUpstreamAnchor,
    findGraphAndNode,
    registerChannel,
    isChannelBypassed,
    forceNetworkUpdate,
    syncIncomingProperties,
    getAllGraphNodes,
    updateNodeBounds,
    resolveRootGraph,
    getGraphLink,
    getCanvasIdForNode,
    getCanvasStateForNode,
    isNodeOnActiveCanvas
} from "./ssg_core_utils.js";
import { createSSGDOMBanner, SSG_COLOR_NOMINAL } from "./ssg_dom_banner.js";

function isRouterBankB(val) {
    return val === true || val === "Bank B" || val === "B" || val === 1 || val === "1";
}

/**
 * Triggers a non-blocking RAM & VRAM purge on the ComfyUI backend when the
 * user switches banks on SSGSmartRouter, falling back to /free if unavailable.
 */
async function triggerBankSwitchMemoryPurge(node, fromBank, toBank) {
    if (typeof fetch !== "function") return;

    const channelId = node?.properties?.channel_id || "";
    const purgePayload = {
        source: "smart_router_bank_switch",
        channel_id: channelId,
        from_bank: fromBank,
        to_bank: toBank,
        clear_pipe_registry: true
    };

    try {
        const res = await fetch("/ssg/purge_memory", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(purgePayload)
        });

        if (res && res.ok) {
            try {
                const data = await res.json();
                if (data?.purged) {
                    const vramUsed = data?.vram_after?.vram_used_gb;
                    const vramSuffix = typeof vramUsed === "number" ? ` (VRAM: ${vramUsed} GB)` : "";
                    console.info(`[SSG Smart Router] Bank ${fromBank} -> ${toBank} memory purge complete${vramSuffix}.`);
                } else if (data?.reason === "queue_busy") {
                    console.debug(`[SSG Smart Router] Bank ${fromBank} -> ${toBank} purge skipped (queue busy).`);
                }
            } catch (_jsonErr) {
                // Ignore non-JSON bodies cleanly
            }
            return;
        }

        // Graceful fallback to ComfyUI native /free if /ssg/purge_memory is unavailable
        await fetch("/free", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ unload_models: true, free_memory: true })
        }).catch(() => {});
    } catch (_err) {
        try {
            await fetch("/free", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ unload_models: true, free_memory: true })
            }).catch(() => {});
        } catch (_fallbackErr) {
            // Never crash or block UI if server is busy or disconnected
        }
    }
}

/**
 * Traverses upstream through link connections to locate any originating SSGSmartSocket.
 * Resolves transparently across reroutes and subgraphs.
 */
function findOriginSocket(app, node, linkId) {
    const link = getGraphLink(node?.graph, linkId, app?.graph);
    if (!link || link.origin_id == null) return null;

    const search = findGraphAndNode(app, node, link.origin_id);
    if (!search || !search.node) return null;

    let current = search.node;
    const visited = new Set();

    while (current && current.type === "Reroute" && !visited.has(current)) {
        visited.add(current);
        const rLink = current.inputs?.[0]?.link;
        if (rLink !== null && rLink !== undefined) {
            const upLink = getGraphLink(current?.graph, rLink, app?.graph);
            if (upLink && upLink.origin_id != null) {
                const upSearch = findGraphAndNode(app, current, upLink.origin_id);
                current = upSearch ? upSearch.node : null;
            } else {
                current = null;
            }
        } else {
            current = null;
        }
    }

    if (current && (current.type === "SSGSmartSocket" || current.comfyClass === "SSGSmartSocket")) {
        return current;
    }

    return null;
}

/**
 * Anti-LoRA Intercept Sniffer:
 * Traverses upstream through any active router input connections and reroute chains.
 * If an SSGLoraLoader is detected upstream of the Router before prompt encoding,
 * flags an illegal architectural intercept.
 */
function checkUpstreamIllegalLoRA(app, node) {
    if (!node.inputs || node.inputs.length === 0) return false;

    for (const input of node.inputs) {
        if (input.link !== null && input.link !== undefined) {
            const link = getGraphLink(node?.graph, input.link, app?.graph);
            if (link && link.origin_id != null) {
                const search = findGraphAndNode(app, node, link.origin_id);
                if (search && search.node) {
                    let current = search.node;
                    const visited = new Set();

                    while (current && current.type === "Reroute" && !visited.has(current)) {
                        visited.add(current);
                        const rLink = current.inputs?.[0]?.link;
                        if (rLink !== null && rLink !== undefined) {
                            const upLink = getGraphLink(current?.graph, rLink, app?.graph);
                            if (upLink && upLink.origin_id != null) {
                                const upSearch = findGraphAndNode(app, current, upLink.origin_id);
                                current = upSearch ? upSearch.node : null;
                            } else {
                                current = null;
                            }
                        } else {
                            current = null;
                        }
                    }

                    if (current) {
                        const candidateType = current.type || current.comfyClass || "";
                        if (candidateType === "SSGLoraLoader" || candidateType === "SSG_LoraLoader") {
                            return true;
                        }
                    }
                }
            }
        }
    }

    return false;
}

function getNextSequentialRouterName(app, currentNode) {
    const basePrefix = "SSG_Router_";
    let highestIndex = 0;

    const targetGraph = resolveRootGraph(currentNode?.graph || app?.graph);
    const allNodes = targetGraph ? getAllGraphNodes(targetGraph) : [];

    for (const n of allNodes) {
        if (n && n.type === "SSGSmartRouter" && n !== currentNode) {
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

function syncNodeCanvasRedraw(node, app) {
    if (!node) return;
    let didBumpGraph = false;

    node.setDirtyCanvas?.(true, true);

    if (node.graph) {
        didBumpGraph = true;
        node.graph._version = (node.graph._version || 0) + 1;
        if (typeof node.graph.change === "function") {
            node.graph.change();
        }
        node.graph.setDirtyCanvas?.(true, true);
    }

    if (!node.graph || isNodeOnActiveCanvas(node, app)) {
        app?.canvas?.setDirty?.(true, true);
        if (typeof app?.canvas?.draw === "function") {
            app.canvas.draw(true, true);
        }
    }

    if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => {
            if (!didBumpGraph && node.graph) {
                didBumpGraph = true;
                node.graph._version = (node.graph._version || 0) + 1;
                if (typeof node.graph.change === "function") {
                    node.graph.change();
                }
                node.graph.setDirtyCanvas?.(true, true);
            }
            node.setDirtyCanvas?.(true, true);
            if (!node.graph || isNodeOnActiveCanvas(node, app)) {
                app?.canvas?.setDirty?.(true, true);
                app?.canvas?.draw?.(true, true);
            }
        });
    }
}

export function setupSmartRouter(nodeType, nodeData, app) {
    const origClone = nodeType.prototype.clone;
    nodeType.prototype.clone = function () {
        const clonedNode = origClone ? origClone.apply(this, arguments) : null;
        if (clonedNode) {
            clonedNode._isEditMode = true;
            clonedNode._lastPurgedBank = null;
            if (!clonedNode.properties) clonedNode.properties = {};
            clonedNode.properties.is_locked = false;
            clonedNode.properties.router_manifest = "";
            clonedNode.properties.channel_id = getNextSequentialRouterName(app, clonedNode);

            const lockBtn = clonedNode.widgets?.find(
                w => w.name === "ssg_schema_toggle" || w.label === "[ Lock Schema ]" || w.label === "[ Edit Schema ]"
            );
            if (lockBtn) {
                lockBtn.label = "[ Lock Schema ]";
                lockBtn.triggerDraw?.();
            }

            while (clonedNode.inputs && clonedNode.inputs.length > 0) {
                clonedNode.removeInput(clonedNode.inputs.length - 1);
            }
            clonedNode.inputs = [];

            while (clonedNode.outputs && clonedNode.outputs.length > 0) {
                clonedNode.removeOutput(clonedNode.outputs.length - 1);
            }
            clonedNode.outputs = [];

            if (typeof clonedNode.refreshSlotLayout === "function") {
                clonedNode.refreshSlotLayout();
            }

            if (typeof clonedNode.updateRouterBannerState === "function") {
                clonedNode.updateRouterBannerState();
            }

            syncNodeCanvasRedraw(clonedNode, app);
        }
        return clonedNode;
    };

    const origOnConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function (info) {
        syncIncomingProperties(this, info);

        if (origOnConfigure) origOnConfigure.apply(this, arguments);

        const node = this;
        node.properties = node.properties || {};

        // Baseline bank state on workflow load so onConfigure never triggers a spurious purge
        const configuredSwW = node.widgets?.find(w => w.name === "router_switch");
        node._lastPurgedBank = isRouterBankB(configuredSwW?.value) ? "B" : "A";

        const genW = node.widgets?.find(w => w.name === "schema_generation");
        const manifestVal = node.properties.router_manifest;
        const channelName = node.properties.channel_id;

        if (node.properties.is_locked) {
            node._isEditMode = false;
            const lockBtn = node.widgets?.find(
                w => w.name === "ssg_schema_toggle" || w.label === "[ Lock Schema ]" || w.label === "[ Edit Schema ]"
            );
            if (lockBtn) {
                lockBtn.label = "[ Edit Schema ]";
                lockBtn.triggerDraw?.();
            }

            let savedTracks = [];
            try {
                savedTracks = JSON.parse(manifestVal || "[]");
            } catch (e) {
                savedTracks = [];
            }

            while (node.outputs && node.outputs.length > 0) {
                node.removeOutput(0);
            }
            node.outputs = [];

            const totalSlots = savedTracks.length * 2;
            while (node.inputs && node.inputs.length < totalSlots) {
                const idx = node.inputs.length;
                node.addInput(`Slot_${idx}`, "*");
            }
            while (node.inputs && node.inputs.length > totalSlots) {
                node.removeInput(node.inputs.length - 1);
            }

            if (node.inputs) {
                savedTracks.forEach((track, i) => {
                    const idxA = i * 2;
                    const idxB = (i * 2) + 1;
                    const cleanName = track.name || `Track_${i}`;
                    const cleanType = track.type || "*";

                    if (node.inputs[idxA]) {
                        if (node.inputs[idxA].widget) delete node.inputs[idxA].widget;
                        node.inputs[idxA].name = `SSG_${i}_A`;
                        node.inputs[idxA].label = `${cleanName} (A)`;
                        node.inputs[idxA].type = cleanType;
                    }
                    if (node.inputs[idxB]) {
                        if (node.inputs[idxB].widget) delete node.inputs[idxB].widget;
                        node.inputs[idxB].name = `SSG_${i}_B`;
                        node.inputs[idxB].label = `${cleanName} (B)`;
                        node.inputs[idxB].type = cleanType;
                    }
                });
            }

            node.properties.router_manifest = JSON.stringify(savedTracks);

            if (channelName && savedTracks.length > 0) {
                registerChannel(channelName, savedTracks, genW?.value || 1, false, false, node);
            }

            const targetHeight = Math.max(120, (savedTracks.length * 40) + 115);
            updateNodeBounds(node, SSG_DEFAULT_WIDTH, targetHeight);
        } else {
            node._isEditMode = true;
            const lockBtn = node.widgets?.find(
                w => w.name === "ssg_schema_toggle" || w.label === "[ Lock Schema ]" || w.label === "[ Edit Schema ]"
            );
            if (lockBtn) {
                lockBtn.label = "[ Lock Schema ]";
                lockBtn.triggerDraw?.();
            }
            if (node.refreshSlotLayout) {
                node.refreshSlotLayout();
            }
        }

        if (typeof node.updateRouterBannerState === "function") {
            node.updateRouterBannerState();
        }

        if (typeof node.syncUpstreamSockets === "function") {
            node.syncUpstreamSockets();
        }

        syncNodeCanvasRedraw(node, app);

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
        node.properties.is_locked = false;
        node._isEditMode = true;
        node._lastPurgedBank = null;

        if (!node.properties.channel_id) {
            node.properties.channel_id = getNextSequentialRouterName(app, node);
        }

        if (node.properties.router_manifest === undefined) {
            node.properties.router_manifest = "";
        }

        while (node.outputs && node.outputs.length > 0) {
            node.removeOutput(0);
        }

        while (node.inputs && node.inputs.length > 0) {
            node.removeInput(node.inputs.length - 1);
        }
        node.inputs = [];
        while (node.inputs.length < 2) {
            node.addInput(`Slot_${node.inputs.length}`, "*");
        }

        node.inputs[0].name = "SSG_0_A";
        node.inputs[0].label = "Track_0 (A)";
        node.inputs[0].type = "*";

        node.inputs[1].name = "SSG_0_B";
        node.inputs[1].label = "Track_0 (B)";
        node.inputs[1].type = "*";

        let switchWidget = node.widgets?.find(w => w.name === "router_switch");

        const domBannerWidget = createSSGDOMBanner(node, {
            widgetName: "channel_display",
            initialText: `CH: ${node.properties.channel_id} [Edit Mode]`,
            initialColor: SSG_COLOR_YELLOW_TOPAZ,
            initialBadge: "[A]",
            badgeColor: SSG_COLOR_YELLOW_TOPAZ
        });

        node.updateRouterBannerState = function () {
            const chanId = node.properties?.channel_id || "UNASSIGNED";
            const swW = node.widgets?.find(w => w.name === "router_switch");
            const isBankB = isRouterBankB(swW?.value);
            const isBypassed = isChannelBypassed(chanId, node);
            const hasIllegalLoRA = checkUpstreamIllegalLoRA(app, node);

            let displayText = `CH: ${chanId}`;
            let bannerColor = SSG_COLOR_NOMINAL;
            let subBadge = isBankB ? "[B]" : "[A]";
            let badgeColor = isBankB ? SSG_COLOR_ICE_BLUE : SSG_COLOR_NOMINAL;

            if (hasIllegalLoRA) {
                displayText = "[ILLEGAL INTERCEPT: ROUTER CANNOT PRECEDE PROMPT ENCODER]";
                bannerColor = SSG_COLOR_RUBY_RED;
                subBadge = null;
                badgeColor = null;
            } else if (isBypassed) {
                displayText = "Injection Bypass Detected";
                bannerColor = SSG_COLOR_MUTED;
                subBadge = null;
                badgeColor = null;
            } else if (node._isEditMode) {
                displayText = `CH: ${chanId} [Edit Mode]`;
                bannerColor = SSG_COLOR_YELLOW_TOPAZ;
                badgeColor = isBankB ? SSG_COLOR_ICE_BLUE : SSG_COLOR_YELLOW_TOPAZ;
            }

            if (typeof node.updateSSGBanner === "function") {
                node.updateSSGBanner(displayText, bannerColor, subBadge, badgeColor);
            }
        };

        /**
         * Upstream Traffic Switch Dispatcher:
         * Traverses connections on SSG_{i}_A and SSG_{i}_B, parking all inactive-bank
         * sockets first before activating selected-bank sockets so newly awakened
         * SSGModelOmnibus instances never collide with a still-active previous bank.
         */
        node.syncUpstreamSockets = function () {
            const swW = node.widgets?.find(w => w.name === "router_switch");
            const isBankB = isRouterBankB(swW?.value);
            const currentBank = isBankB ? "B" : "A";
            const prevBank = node._lastPurgedBank;
            const isBankTransition =
                prevBank !== null &&
                prevBank !== undefined &&
                prevBank !== currentBank;
            node._lastPurgedBank = currentBank;

            if (!node.inputs || node.inputs.length === 0) {
                if (isBankTransition) {
                    void triggerBankSwitchMemoryPurge(node, prevBank, currentBank);
                }
                return;
            }

            const inactiveSockets = new Set();
            const activeSockets = new Set();
            const trackCount = Math.floor(node.inputs.length / 2);

            for (let i = 0; i < trackCount; i++) {
                const inA = node.inputs[i * 2];
                const inB = node.inputs[(i * 2) + 1];

                if (inA && inA.link !== null && inA.link !== undefined) {
                    const socketA = findOriginSocket(app, node, inA.link);
                    if (socketA) {
                        if (isBankB) {
                            inactiveSockets.add(socketA);
                        } else {
                            activeSockets.add(socketA);
                        }
                    }
                }

                if (inB && inB.link !== null && inB.link !== undefined) {
                    const socketB = findOriginSocket(app, node, inB.link);
                    if (socketB) {
                        if (isBankB) {
                            activeSockets.add(socketB);
                        } else {
                            inactiveSockets.add(socketB);
                        }
                    }
                }
            }

            // Phase 1: Park all inactive-bank sockets first (skipping any shared with active bank)
            for (const sock of inactiveSockets) {
                if (activeSockets.has(sock)) continue;
                if (typeof sock.setActiveState === "function") {
                    sock.setActiveState(false);
                }
            }

            // Phase 1.5: On real A <-> B bank switch, purge parked models from VRAM/RAM asynchronously
            if (isBankTransition) {
                void triggerBankSwitchMemoryPurge(node, prevBank, currentBank);
            }

            // Phase 2: Wake all active-bank sockets second
            for (const sock of activeSockets) {
                if (typeof sock.setActiveState === "function") {
                    sock.setActiveState(true);
                }
            }

            const eventDetail = {
                canvas_id: getCanvasIdForNode(node, app),
                router_channel_id: node.properties?.channel_id || null,
                active_bank: currentBank
            };
            window.dispatchEvent(new CustomEvent("ssg:socket_lane_changed", { detail: eventDetail }));
            window.dispatchEvent(new CustomEvent("ssg:bus_sync_tick", { detail: eventDetail }));
        };

        const genWidget = node.widgets?.find(w => w.name === "schema_generation");

        node.refreshSlotLayout = function () {
            if (node._isRefreshingSlots) return;
            node._isRefreshingSlots = true;

            try {
                while (node.outputs && node.outputs.length > 0) {
                    node.removeOutput(0);
                }

                const channelName = node.properties.channel_id;

                if (node._isEditMode) {
                    let connectedPairs = 0;
                    const totalInputs = node.inputs ? node.inputs.length : 0;
                    const currentTrackCount = Math.floor(totalInputs / 2);

                    for (let i = 0; i < currentTrackCount; i++) {
                        const inA = node.inputs[i * 2];
                        const inB = node.inputs[(i * 2) + 1];
                        const hasLinkA = inA && inA.link !== null && inA.link !== undefined;
                        const hasLinkB = inB && inB.link !== null && inB.link !== undefined;

                        if (hasLinkA || hasLinkB) {
                            connectedPairs = i + 1;
                        }
                    }

                    const targetTrackCount = Math.min(12, connectedPairs + 1);
                    const targetInputCount = targetTrackCount * 2;

                    while (node.inputs.length < targetInputCount) {
                        const idx = node.inputs.length;
                        node.addInput(`Slot_${idx}`, "*");
                    }
                    while (node.inputs.length > targetInputCount) {
                        node.removeInput(node.inputs.length - 1);
                    }

                    const currentTracks = [];
                    for (let i = 0; i < targetTrackCount; i++) {
                        const idxA = i * 2;
                        const idxB = (i * 2) + 1;
                        const inA = node.inputs[idxA];
                        const inB = node.inputs[idxB];

                        if (inA && inA.widget) delete inA.widget;
                        if (inB && inB.widget) delete inB.widget;

                        inA.name = `SSG_${i}_A`;
                        inB.name = `SSG_${i}_B`;

                        let trackName = `Track_${i}`;
                        let trackType = "*";

                        if (inA.link !== null && inA.link !== undefined) {
                            const link = getGraphLink(node?.graph, inA.link, app?.graph);
                            if (link) {
                                const resolved = findTrueUpstreamAnchor(app, node, link.origin_id, link.origin_slot);
                                trackName = resolved.name;
                                trackType = resolved.type;
                            }
                        } else if (inB.link !== null && inB.link !== undefined) {
                            const link = getGraphLink(node?.graph, inB.link, app?.graph);
                            if (link) {
                                const resolved = findTrueUpstreamAnchor(app, node, link.origin_id, link.origin_slot);
                                trackName = resolved.name;
                                trackType = resolved.type;
                            }
                        }

                        inA.label = `${trackName} (A)`;
                        inA.type = trackType;

                        inB.label = `${trackName} (B)`;
                        inB.type = trackType;

                        currentTracks.push({ index: i, name: trackName, type: trackType });
                    }

                    node.properties.router_manifest = JSON.stringify(currentTracks);

                    if (channelName) {
                        registerChannel(channelName, currentTracks, genWidget?.value || 1, true, false, node);
                    }
                } else {
                    let savedTracks = [];
                    try {
                        savedTracks = JSON.parse(node.properties.router_manifest || "[]");
                    } catch (e) {
                        savedTracks = [];
                    }

                    const targetTrackCount = savedTracks.length;
                    const targetInputCount = targetTrackCount * 2;

                    while (node.inputs.length < targetInputCount) {
                        const idx = node.inputs.length;
                        node.addInput(`Slot_${idx}`, "*");
                    }
                    while (node.inputs.length > targetInputCount) {
                        node.removeInput(node.inputs.length - 1);
                    }

                    savedTracks.forEach((track, i) => {
                        const idxA = i * 2;
                        const idxB = (i * 2) + 1;
                        const inA = node.inputs[idxA];
                        const inB = node.inputs[idxB];

                        if (inA && inA.widget) delete inA.widget;
                        if (inB && inB.widget) delete inB.widget;

                        inA.name = `SSG_${i}_A`;
                        inB.name = `SSG_${i}_B`;

                        inA.label = `${track.name || `Track_${i}`} (A)`;
                        inA.type = track.type || "*";

                        inB.label = `${track.name || `Track_${i}`} (B)`;
                        inB.type = track.type || "*";
                    });

                    node.properties.router_manifest = JSON.stringify(savedTracks);

                    if (channelName) {
                        registerChannel(channelName, savedTracks, genWidget?.value || 1, false, false, node);
                    }
                }

                const targetHeight = Math.max(120, ((node.inputs.length / 2) * 40) + 115);
                updateNodeBounds(node, SSG_DEFAULT_WIDTH, targetHeight);
                node.updateRouterBannerState();
                node.syncUpstreamSockets();
            } finally {
                node._isRefreshingSlots = false;
            }
        };

        const lockButton = {
            type: "button",
            name: "ssg_schema_toggle",
            label: node._isEditMode ? "[ Lock Schema ]" : "[ Edit Schema ]",
            value: null,
            callback: () => {
                if (node._isEditMode && checkUpstreamIllegalLoRA(app, node)) {
                    node.updateRouterBannerState();
                    return;
                }

                node._isEditMode = !node._isEditMode;
                node.properties.is_locked = !node._isEditMode;

                lockButton.label = node._isEditMode ? "[ Lock Schema ]" : "[ Edit Schema ]";

                if (typeof node.onWidgetChanged === "function") {
                    node.onWidgetChanged(lockButton.name, lockButton.value, null, lockButton);
                }

                if (!node._isEditMode) {
                    const totalInputs = node.inputs ? node.inputs.length : 0;
                    const trackCount = Math.floor(totalInputs / 2);
                    const validTracks = [];

                    for (let i = 0; i < trackCount; i++) {
                        const inA = node.inputs[i * 2];
                        const inB = node.inputs[(i * 2) + 1];
                        const hasLinkA = inA && inA.link !== null && inA.link !== undefined;
                        const hasLinkB = inB && inB.link !== null && inB.link !== undefined;

                        if (hasLinkA || hasLinkB) {
                            let cleanName = `Track_${validTracks.length}`;
                            let cleanType = "*";

                            if (hasLinkA) {
                                const link = getGraphLink(node?.graph, inA.link, app?.graph);
                                if (link) {
                                    const res = findTrueUpstreamAnchor(app, node, link.origin_id, link.origin_slot);
                                    cleanName = res.name;
                                    cleanType = res.type;
                                }
                            } else if (hasLinkB) {
                                const link = getGraphLink(node?.graph, inB.link, app?.graph);
                                if (link) {
                                    const res = findTrueUpstreamAnchor(app, node, link.origin_id, link.origin_slot);
                                    cleanName = res.name;
                                    cleanType = res.type;
                                }
                            }

                            validTracks.push({
                                index: validTracks.length,
                                name: cleanName,
                                type: cleanType
                            });
                        }
                    }

                    node.properties.router_manifest = JSON.stringify(validTracks);

                    if (genWidget) {
                        genWidget.value = (genWidget.value || 0) + 1;
                    }

                    const channelName = node.properties.channel_id;
                    if (channelName) {
                        registerChannel(channelName, validTracks, genWidget?.value || 1, false, false, node);
                    }
                }

                node.refreshSlotLayout();
                node.updateRouterBannerState();
                node.syncUpstreamSockets();

                lockButton.triggerDraw?.();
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
            }
        };

        const handleSwitchChange = (val) => {
            node.updateRouterBannerState();
            node.syncUpstreamSockets();
            forceNetworkUpdate(app);
            if (node.graph) {
                node.graph._version = (node.graph._version || 0) + 1;
                node.graph.setDirtyCanvas(true, true);
            }
        };

        if (!switchWidget) {
            switchWidget = node.addWidget(
                "toggle",
                "router_switch",
                false,
                handleSwitchChange,
                { on: "Bank B", off: "Bank A" }
            );
        } else {
            const origSwitchCb = switchWidget.callback;
            switchWidget.callback = function (val) {
                const isBankB = isRouterBankB(val);
                if (origSwitchCb) origSwitchCb.call(this, isBankB);
                handleSwitchChange(isBankB);
            };
        }

        const remainingWidgets = (node.widgets || []).filter(
            w => w !== switchWidget && w !== domBannerWidget && w !== lockButton
        );
        node.widgets = [domBannerWidget, lockButton, ...remainingWidgets, switchWidget].filter(Boolean);

        node.onConnectionsChange = function () {
            if (node._isEditMode) {
                node.refreshSlotLayout();
            }
            node.updateRouterBannerState();
            node.syncUpstreamSockets();
        };

        node.refreshSlotLayout();
        node.updateRouterBannerState();
        node.syncUpstreamSockets();
        updateNodeBounds(node, SSG_DEFAULT_WIDTH, 140);
        syncNodeCanvasRedraw(node, app);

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
        const pipeRegistry = getCanvasStateForNode(node, app).pipeRegistry;

        if (origOnRemoved) origOnRemoved.apply(this, arguments);

        if (chanId && pipeRegistry && pipeRegistry[chanId]) {
            delete pipeRegistry[chanId];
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
}