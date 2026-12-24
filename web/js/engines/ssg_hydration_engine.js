// ==========================================================================
// SSG CUSTOM NODE ECOSYSTEM (V4 ARCHITECTURE)
// Engine: Canvas-Scoped Graph Hydration & Coalescing Coordinator
// File: /web/js/engines/ssg_hydration_engine.js
// ==========================================================================

import {
    resolveRootGraph,
    getCanvasIdForGraph,
    getCanvasIdForNode,
    getActiveCanvasId,
    syncActiveCanvasGlobals,
    getAllGraphNodes,
    hydrateSSGNetwork,
    scanActiveBroadcasters,
    scanActiveSockets
} from "../ssg_core_utils.js";

const WATCHDOG_TIMEOUT_MS = 250;
const RAF_FALLBACK_MS = 16;

/**
 * Per-canvas hydration & coalescing registry keyed strictly by canvasId.
 * Background tabs never overwrite the active tab's HUD or global registries.
 */
const canvasHydrationMap = new Map();

function getDefaultApp(appInstance = null) {
    if (appInstance) return appInstance;
    if (typeof window !== "undefined" && window.app) return window.app;
    return null;
}

function getOrCreateRecord(canvasId) {
    const cleanId = (canvasId && typeof canvasId === "string" && canvasId.trim())
        ? canvasId.trim()
        : "ssg_canvas_default";

    let record = canvasHydrationMap.get(cleanId);
    if (!record) {
        record = {
            canvasId: cleanId,
            isHydrating: false,
            isFlushing: false,
            dirtyNetwork: false,
            dirtyHud: false,
            dirtyDropdowns: false,
            rafId: null,
            rafIsTimeout: false,
            watchdogTimer: null,
            lastFlushTs: 0,
            graphRef: null,
            lastApp: null
        };
        canvasHydrationMap.set(cleanId, record);
    }
    return record;
}

function setRecordGraph(record, graph) {
    if (!record || !graph || typeof graph !== "object") return;
    const root = resolveRootGraph(graph);
    if (!root) return;
    record.graphRef = typeof WeakRef !== "undefined" ? new WeakRef(root) : root;
}

function getRecordGraph(record) {
    if (!record || !record.graphRef) return null;
    if (typeof record.graphRef.deref === "function") {
        return record.graphRef.deref() || null;
    }
    return record.graphRef;
}

function isNodeLike(obj) {
    if (!obj || typeof obj !== "object") return false;
    return Boolean(
        typeof obj.type === "string" ||
        typeof obj.comfyClass === "string" ||
        Array.isArray(obj.inputs) ||
        Array.isArray(obj.outputs) ||
        Array.isArray(obj.widgets)
    );
}

function isGraphLike(obj) {
    if (!obj || typeof obj !== "object") return false;
    if (isNodeLike(obj)) return false;
    return Boolean(
        Array.isArray(obj._nodes) ||
        Array.isArray(obj.nodes) ||
        (obj.links && typeof obj.links === "object") ||
        (obj.extra && typeof obj.extra === "object")
    );
}

function resolveTarget(graphOrNodeOrCanvasId, appInstance = null) {
    const activeApp = getDefaultApp(appInstance);
    let canvasId = null;
    let targetGraph = null;

    if (typeof graphOrNodeOrCanvasId === "string" && graphOrNodeOrCanvasId.trim()) {
        canvasId = graphOrNodeOrCanvasId.trim();
        const existing = canvasHydrationMap.get(canvasId);
        if (existing) {
            targetGraph = getRecordGraph(existing);
        }
        if (!targetGraph && typeof window !== "undefined" && window._SSG_CanvasIdOwners) {
            const ownerRef = window._SSG_CanvasIdOwners.get(canvasId);
            const ownerGraph = ownerRef && typeof ownerRef.deref === "function" ? ownerRef.deref() : ownerRef;
            if (ownerGraph) {
                targetGraph = resolveRootGraph(ownerGraph);
            }
        }
        if (!targetGraph && activeApp?.graph && getCanvasIdForGraph(activeApp.graph) === canvasId) {
            targetGraph = resolveRootGraph(activeApp.graph);
        }
    } else if (graphOrNodeOrCanvasId && typeof graphOrNodeOrCanvasId === "object") {
        if (graphOrNodeOrCanvasId.graph) {
            targetGraph = resolveRootGraph(graphOrNodeOrCanvasId.graph);
            canvasId = getCanvasIdForNode(graphOrNodeOrCanvasId, activeApp);
        } else if (isGraphLike(graphOrNodeOrCanvasId)) {
            targetGraph = resolveRootGraph(graphOrNodeOrCanvasId);
            canvasId = getCanvasIdForGraph(targetGraph);
        } else {
            canvasId = getCanvasIdForNode(graphOrNodeOrCanvasId, activeApp);
            targetGraph = activeApp?.graph ? resolveRootGraph(activeApp.graph) : null;
        }
    } else {
        targetGraph = activeApp?.graph ? resolveRootGraph(activeApp.graph) : null;
        canvasId = targetGraph ? getCanvasIdForGraph(targetGraph) : getActiveCanvasId(activeApp);
    }

    if (!canvasId) {
        canvasId = getActiveCanvasId(activeApp);
    }

    return { canvasId, targetGraph, activeApp };
}

function cancelPendingRaf(record) {
    if (!record || record.rafId === null) return;
    if (record.rafIsTimeout) {
        clearTimeout(record.rafId);
    } else if (typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(record.rafId);
    } else {
        clearTimeout(record.rafId);
    }
    record.rafId = null;
    record.rafIsTimeout = false;
}

function cancelPendingWatchdog(record) {
    if (!record || record.watchdogTimer === null) return;
    clearTimeout(record.watchdogTimer);
    record.watchdogTimer = null;
}

function armWatchdog(record, activeApp) {
    cancelPendingWatchdog(record);
    record.watchdogTimer = setTimeout(() => {
        record.watchdogTimer = null;
        if (record.isHydrating || record.dirtyNetwork || record.dirtyHud || record.dirtyDropdowns) {
            flushGraphHydration(record.canvasId, activeApp || record.lastApp || getDefaultApp(null));
        }
    }, WATCHDOG_TIMEOUT_MS);
}

function dispatchCanvasEvent(eventName, canvasId) {
    if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
    const detail = { canvas_id: canvasId };
    if (typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent(eventName, { detail }));
    } else {
        window.dispatchEvent({ type: eventName, detail });
    }
}

/**
 * Marks a specific canvasId as hydrating, cancels stale timers for that
 * canvas, and arms a 250ms watchdog so hydration always settles even if
 * afterConfigureGraph does not fire.
 */
export function beginGraphHydration(graphOrCanvasId, appInstance = null) {
    const { canvasId, targetGraph, activeApp } = resolveTarget(graphOrCanvasId, appInstance);
    const record = getOrCreateRecord(canvasId);

    if (targetGraph) setRecordGraph(record, targetGraph);
    if (activeApp) record.lastApp = activeApp;

    record.isHydrating = true;
    cancelPendingRaf(record);
    armWatchdog(record, activeApp);

    return canvasId;
}

/**
 * Returns true if the target graph, node, or canvasId is currently hydrating.
 */
export function isHydratingCanvas(graphOrNodeOrCanvasId, appInstance = null) {
    const { canvasId } = resolveTarget(graphOrNodeOrCanvasId, appInstance);
    const record = canvasHydrationMap.get(canvasId);
    return Boolean(record && record.isHydrating);
}

/**
 * Coalesces network, dropdown, and HUD refresh requests for a specific canvas.
 * - While isHydrating === true: marks dirty flags and holds execution until flush.
 * - While isHydrating === false: batches into a single animation frame (or 16ms fallback).
 */
export function requestCoalescedRefresh(
    graphOrNodeOrCanvasId,
    { network = true, hud = true, dropdowns = true } = {},
    appInstance = null
) {
    const { canvasId, targetGraph, activeApp } = resolveTarget(graphOrNodeOrCanvasId, appInstance);
    const record = getOrCreateRecord(canvasId);

    if (record.isFlushing) return false;

    if (targetGraph) setRecordGraph(record, targetGraph);
    if (activeApp) record.lastApp = activeApp;

    if (network) record.dirtyNetwork = true;
    if (hud) record.dirtyHud = true;
    if (dropdowns) record.dirtyDropdowns = true;

    if (record.isHydrating) {
        if (record.watchdogTimer === null) {
            armWatchdog(record, activeApp);
        }
        return false;
    }

    if (record.rafId === null) {
        const runFlush = () => {
            record.rafId = null;
            record.rafIsTimeout = false;
            flushGraphHydration(canvasId, record.lastApp || activeApp || getDefaultApp(null));
        };

        if (typeof requestAnimationFrame === "function") {
            record.rafIsTimeout = false;
            record.rafId = requestAnimationFrame(runFlush);
        } else {
            record.rafIsTimeout = true;
            record.rafId = setTimeout(runFlush, RAF_FALLBACK_MS);
        }
    }

    return true;
}

/**
 * Executes a single deterministic, ordered hydration & refresh pass for a
 * specific canvasId. Background canvases update their own isolated registries
 * without touching the active tab's globals or HUD.
 */
export function flushGraphHydration(graphOrCanvasId, appInstance = null) {
    const { canvasId, targetGraph: resolvedGraph, activeApp } = resolveTarget(graphOrCanvasId, appInstance);
    const record = getOrCreateRecord(canvasId);

    if (record.isFlushing) return false;

    if (resolvedGraph) setRecordGraph(record, resolvedGraph);
    if (activeApp) record.lastApp = activeApp;

    const appRef = activeApp || record.lastApp || getDefaultApp(null);
    const activeCanvasId = getActiveCanvasId(appRef);
    const isActiveCanvas = (canvasId === activeCanvasId);

    let targetGraph = resolvedGraph || getRecordGraph(record);
    if (!targetGraph && isActiveCanvas && appRef?.graph) {
        targetGraph = resolveRootGraph(appRef.graph);
        setRecordGraph(record, targetGraph);
    }

    const wasHydrating = record.isHydrating;
    const hadAnyDirty = record.dirtyNetwork || record.dirtyHud || record.dirtyDropdowns;
    const doNetwork = wasHydrating || !hadAnyDirty || record.dirtyNetwork;
    const doDropdowns = wasHydrating || !hadAnyDirty || record.dirtyDropdowns;
    const doHud = wasHydrating || !hadAnyDirty || record.dirtyHud;

    record.isHydrating = false;
    cancelPendingRaf(record);
    cancelPendingWatchdog(record);
    record.dirtyNetwork = false;
    record.dirtyHud = false;
    record.dirtyDropdowns = false;

    record.isFlushing = true;
    try {
        // 1. Sync active canvas globals strictly for the active canvas
        if (isActiveCanvas) {
            syncActiveCanvasGlobals(appRef);
        }

        // 2. Single deterministic network & registry sweep scoped to targetGraph
        if (targetGraph && doNetwork) {
            hydrateSSGNetwork(appRef, targetGraph);
            scanActiveBroadcasters(appRef, targetGraph);
            scanActiveSockets(appRef, targetGraph);
        }

        // 3. Refresh dropdowns, sockets, and Smart Tags for nodes in this canvas
        if (targetGraph && doDropdowns) {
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

                if (node.type === "SSGSmartSocket") {
                    if (typeof node._ssgRefreshModuleDropdown === "function") {
                        node._ssgRefreshModuleDropdown();
                    }
                    if (typeof node.updateSocketBannerState === "function") {
                        node.updateSocketBannerState();
                    }
                }

                if (node.type === "SSGSmartTag" || node.comfyClass === "SSGSmartTag") {
                    if (typeof node.updateTagSlotState === "function") {
                        node.updateTagSlotState();
                    }
                    if (typeof node._ssgNotifyDownstream === "function") {
                        node._ssgNotifyDownstream();
                    }
                }
            }
        }

        // 4. Update HUD strictly once and strictly for the active canvas
        if (isActiveCanvas && doHud) {
            if (typeof window !== "undefined" && typeof window.SSG_updateHUDState === "function") {
                window.SSG_updateHUDState(appRef);
            }
        }

        record.lastFlushTs = Date.now();

        // 5. Dispatch network_updated and canvas_hydrated events with canvas_id
        dispatchCanvasEvent("ssg:network_updated", canvasId);
        dispatchCanvasEvent("ssg:canvas_hydrated", canvasId);

        // 6. Repaint target graph
        targetGraph?.setDirtyCanvas?.(true, true);
    } finally {
        record.isFlushing = false;
    }

    return true;
}

export function getCanvasHydrationRecord(graphOrNodeOrCanvasId, appInstance = null) {
    const { canvasId } = resolveTarget(graphOrNodeOrCanvasId, appInstance);
    return canvasHydrationMap.get(canvasId) || null;
}

export function resetCanvasHydrationState(graphOrCanvasId = null, appInstance = null) {
    if (graphOrCanvasId === null || graphOrCanvasId === undefined) {
        for (const rec of canvasHydrationMap.values()) {
            cancelPendingRaf(rec);
            cancelPendingWatchdog(rec);
        }
        canvasHydrationMap.clear();
        return;
    }
    const { canvasId } = resolveTarget(graphOrCanvasId, appInstance);
    const rec = canvasHydrationMap.get(canvasId);
    if (rec) {
        cancelPendingRaf(rec);
        cancelPendingWatchdog(rec);
        canvasHydrationMap.delete(canvasId);
    }
}

export const SSG_HydrationEngine = {
    WATCHDOG_TIMEOUT_MS,
    canvasMap: canvasHydrationMap,
    beginGraphHydration,
    isHydratingCanvas,
    requestCoalescedRefresh,
    flushGraphHydration,
    getCanvasHydrationRecord,
    resetCanvasHydrationState
};

if (typeof window !== "undefined") {
    window.SSG_HydrationEngine = SSG_HydrationEngine;
}

export default SSG_HydrationEngine;
