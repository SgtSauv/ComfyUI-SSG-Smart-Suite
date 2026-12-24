// ==========================================================================
// SSG CUSTOM NODE ECOSYSTEM (V4 ARCHITECTURE)
// Module: SSG Smart Pipe (Master Multi-Track Broadcaster)
// File: /web/js/ssg_smart_pipe.js
// ==========================================================================

import {
    SSG_DEFAULT_WIDTH,
    SSG_COLOR_YELLOW_TOPAZ,
    SSG_COLOR_MUTED,
    findTrueUpstreamAnchor,
    registerChannel,
    isChannelBypassed,
    forceNetworkUpdate,
    syncIncomingProperties,
    getAllGraphNodes,
    updateNodeBounds,
    resolveRootGraph,
    getGraphLink,
    getCanvasStateForNode,
    isNodeOnActiveCanvas
} from "./ssg_core_utils.js";
import { createSSGDOMBanner, SSG_COLOR_NOMINAL } from "./ssg_dom_banner.js";

function getInputLinkId(node, slotIdx, inputObj) {
    if (node && node.graph && typeof node.getInputLink === "function") {
        const linkObj = node.getInputLink(slotIdx);
        return linkObj ? linkObj.id : null;
    }
    return inputObj ? inputObj.link : null;
}

function getNextSequentialPipeName(app, currentNode) {
    const basePrefix = "SSG_Pipe_";
    let highestIndex = 0;

    const targetGraph = resolveRootGraph(currentNode?.graph || app?.graph);
    const allNodes = targetGraph ? getAllGraphNodes(targetGraph) : [];

    for (const n of allNodes) {
        if (n && n.type === "SSGSmartPipe" && n !== currentNode) {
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

export function setupSmartPipe(nodeType, nodeData, app) {
    const origClone = nodeType.prototype.clone;
    nodeType.prototype.clone = function () {
        const clonedNode = origClone ? origClone.apply(this, arguments) : null;
        if (clonedNode) {
            clonedNode._isEditMode = true;
            if (!clonedNode.properties) clonedNode.properties = {};
            clonedNode.properties.is_locked = false;
            clonedNode.properties.pipe_manifest = "";
            clonedNode.properties.channel_id = getNextSequentialPipeName(app, clonedNode);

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
            } else {
                clonedNode.addInput("SSG_0", "*");
                clonedNode.inputs[0].label = "◦";
                clonedNode.inputs[0].type = "*";
            }

            if (typeof clonedNode.updatePipeBannerState === "function") {
                clonedNode.updatePipeBannerState();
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

        const genW = node.widgets?.find(w => w.name === "schema_generation");
        const manifestVal = node.properties.pipe_manifest;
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

            while (node.inputs && node.inputs.length < savedTracks.length) {
                const idx = node.inputs.length;
                node.addInput(`SSG_${idx}`, "*");
                node.inputs[idx].label = "◦";
            }
            while (node.inputs && node.inputs.length > savedTracks.length) {
                node.removeInput(node.inputs.length - 1);
            }

            if (node.inputs) {
                node.inputs.forEach((input, idx) => {
                    const track = savedTracks[idx];
                    if (track) {
                        input.name = `SSG_${idx}`;
                        input.label = track.name || `SSG_${idx}`;
                        input.type = track.type || "*";
                    }
                });
            }

            node.properties.pipe_manifest = JSON.stringify(savedTracks);

            if (channelName && savedTracks.length > 0) {
                registerChannel(channelName, savedTracks, genW?.value || 1, false, false, node);
            }

            const targetHeight = Math.max(100, (node.inputs ? node.inputs.length * 20 : 0) + 70);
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

        if (typeof node.updatePipeBannerState === "function") {
            node.updatePipeBannerState();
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

        if (!node.properties.channel_id) {
            node.properties.channel_id = getNextSequentialPipeName(app, node);
        }

        if (node.properties.pipe_manifest === undefined) {
            node.properties.pipe_manifest = "";
        }

        if (!Array.isArray(node.outputs)) node.outputs = [];
        while (node.outputs.length > 0) {
            node.removeOutput(0);
        }

        if (!Array.isArray(node.inputs)) node.inputs = [];
        while (node.inputs.length > 1) {
            node.removeInput(node.inputs.length - 1);
        }
        while (node.inputs.length < 1) {
            node.addInput("SSG_0", "*");
        }
        node.inputs[0].name = "SSG_0";
        node.inputs[0].label = "◦";
        node.inputs[0].type = "*";

        // Slot 0: Native DOM Status Banner Widget
        const domBannerWidget = createSSGDOMBanner(node, {
            widgetName: "channel_display",
            initialText: `CH: ${node.properties.channel_id} [Edit Mode]`,
            initialColor: SSG_COLOR_YELLOW_TOPAZ
        });

        node.updatePipeBannerState = function () {
            const chanId = node.properties?.channel_id || "UNASSIGNED";
            const isBypassed = isChannelBypassed(chanId, node);

            let displayText = `CH: ${chanId}`;
            let bannerColor = SSG_COLOR_NOMINAL; // Tier 0 Nominal: Native ComfyUI

            if (isBypassed) {
                displayText = "Injection Bypass Detected";
                bannerColor = SSG_COLOR_MUTED;
            } else if (node._isEditMode) {
                displayText = `CH: ${chanId} [Edit Mode]`;
                bannerColor = SSG_COLOR_YELLOW_TOPAZ;
            }

            if (typeof node.updateSSGBanner === "function") {
                node.updateSSGBanner(displayText, bannerColor);
            }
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
                    const connectedCount = node.inputs?.filter((inp, idx) => getInputLinkId(node, idx, inp) != null).length || 0;
                    const targetCount = Math.min(24, connectedCount + 1);

                    while (node.inputs.length < targetCount) {
                        const idx = node.inputs.length;
                        node.addInput(`SSG_${idx}`, "*");
                        node.inputs[idx].label = "◦";
                    }
                    while (node.inputs.length > targetCount && getInputLinkId(node, node.inputs.length - 1, node.inputs[node.inputs.length - 1]) == null) {
                        node.removeInput(node.inputs.length - 1);
                    }

                    const currentTracks = [];
                    node.inputs.forEach((input, idx) => {
                        input.name = `SSG_${idx}`;
                        const linkId = getInputLinkId(node, idx, input);
                        if (linkId != null) {
                            const link = getGraphLink(node?.graph, linkId, app?.graph);
                            if (link) {
                                const resolved = findTrueUpstreamAnchor(app, node, link.origin_id, link.origin_slot);
                                input.label = resolved.name;
                                input.type = resolved.type;
                                currentTracks.push({ index: idx, name: resolved.name, type: resolved.type });
                            }
                        } else {
                            input.label = "◦";
                            input.type = "*";
                        }
                    });

                    node.properties.pipe_manifest = JSON.stringify(currentTracks);

                    if (channelName) {
                        registerChannel(channelName, currentTracks, genWidget?.value || 1, true, false, node);
                    }
                } else {
                    let savedTracks = [];
                    try {
                        savedTracks = JSON.parse(node.properties.pipe_manifest || "[]");
                    } catch (e) {
                        savedTracks = [];
                    }

                    const targetCount = savedTracks.length;

                    while (node.inputs.length < targetCount) {
                        const idx = node.inputs.length;
                        node.addInput(`SSG_${idx}`, "*");
                        node.inputs[idx].label = "◦";
                    }

                    while (node.inputs.length > targetCount) {
                        node.removeInput(node.inputs.length - 1);
                    }

                    const currentTracks = [];
                    node.inputs.forEach((input, idx) => {
                        input.name = `SSG_${idx}`;
                        const linkId = getInputLinkId(node, idx, input);
                        if (linkId != null) {
                            const link = getGraphLink(node?.graph, linkId, app?.graph);
                            if (link) {
                                const resolved = findTrueUpstreamAnchor(app, node, link.origin_id, link.origin_slot);
                                input.label = resolved.name;
                                input.type = resolved.type;
                            }
                        }
                        currentTracks.push({ index: idx, name: input.label || input.name, type: input.type });
                    });

                    node.properties.pipe_manifest = JSON.stringify(currentTracks);

                    if (channelName) {
                        registerChannel(channelName, currentTracks, genWidget?.value || 1, false, false, node);
                    }
                }

                const targetHeight = Math.max(100, (node.inputs.length * 20) + 70);
                updateNodeBounds(node, SSG_DEFAULT_WIDTH, targetHeight);
                node.updatePipeBannerState();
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
                node._isEditMode = !node._isEditMode;
                node.properties.is_locked = !node._isEditMode;

                lockButton.label = node._isEditMode ? "[ Lock Schema ]" : "[ Edit Schema ]";

                if (typeof node.onWidgetChanged === "function") {
                    node.onWidgetChanged(lockButton.name, lockButton.value, null, lockButton);
                }

                if (!node._isEditMode) {
                    for (let i = node.inputs.length - 1; i >= 0; i--) {
                        if (getInputLinkId(node, i, node.inputs[i]) == null) {
                            node.removeInput(i);
                        }
                    }

                    const currentTracks = [];
                    node.inputs.forEach((input, idx) => {
                        input.name = `SSG_${idx}`;
                        const linkId = getInputLinkId(node, idx, input);
                        if (linkId != null) {
                            const link = getGraphLink(node?.graph, linkId, app?.graph);
                            if (link) {
                                const resolved = findTrueUpstreamAnchor(app, node, link.origin_id, link.origin_slot);
                                input.label = resolved.name;
                                input.type = resolved.type || "*";
                            }
                        }
                        currentTracks.push({ index: idx, name: input.label, type: input.type });
                    });

                    node.properties.pipe_manifest = JSON.stringify(currentTracks);

                    if (genWidget) {
                        genWidget.value = (genWidget.value || 0) + 1;
                    }

                    const channelName = node.properties.channel_id;
                    if (channelName) {
                        registerChannel(channelName, currentTracks, genWidget?.value || 1, false, false, node);
                    }
                }

                node.refreshSlotLayout();
                node.updatePipeBannerState();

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

        const remainingWidgets = (node.widgets || []).filter(
            w => w !== domBannerWidget && w !== lockButton
        );
        node.widgets = [domBannerWidget, lockButton, ...remainingWidgets].filter(Boolean);

        node.onConnectionsChange = function () {
            if (node._isEditMode) {
                node.refreshSlotLayout();
            }
            node.updatePipeBannerState();
        };

        node.refreshSlotLayout();
        node.updatePipeBannerState();
        updateNodeBounds(node, SSG_DEFAULT_WIDTH, 120);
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