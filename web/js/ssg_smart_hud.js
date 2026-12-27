import { api } from "../../../scripts/api.js";
import {
    SSG_DEFAULT_WIDTH,
    getAllGraphNodes,
    focusAndCenterOnNode,
    toggleChannelHighlight,
    isChannelHighlighted,
    getChannelRecord,
    sanitizeAndTruncateText,
    forceNetworkUpdate,
    findTrueUpstreamAnchor,
    getGraphLink,
    getCanvasIdForGraph,
    syncActiveCanvasGlobals
} from "./ssg_core_utils.js";
import { isTransceiverModule } from "./ssg_smart_socket.js";
import {
    openDocsModal,
    fetchSuiteMetadata,
    getCachedSuiteVersion
} from "./engines/ssg_docs_engine.js";
import {
    installCanvasHaloRenderer,
    syncHaloPulseLoop,
    buildCrtTimerBezel,
    initCrtExecutionTelemetry,
    setFeedButtonState
} from "./engines/ssg_hud_overlay_engine.js";
import {
    initMediaFeed,
    setMediaFeedEnabled,
    toggleMediaFeed,
    isMediaFeedOpen,
    openFeedSettingsModal
} from "./engines/ssg_hud_feed_engine.js";
import {
    spawnBoundSatellite,
    spawnBoundGatePair,
    spawnBoundModule,
    buildBusPillButton,
    buildDispensaryDock,
    refreshDispensaryDock
} from "./engines/ssg_hud_bus_helper.js";
import { SSG_HydrationEngine } from "./engines/ssg_hydration_engine.js";
import { createHUDStyles } from "./engines/ssg_hud_styles.js";
import {
    createMasterResetState,
    isPack2ModulesInstalled,
    isMasterResetChordHeld,
    syncMasterResetCluster,
    setMasterResetArmed
} from "./engines/ssg_hud_master_reset.js";
import {
    createMetersState,
    updateHudMetersDisplay,
    buildMetersBar,
    shouldPollMetrics,
    stopMetricsPolling,
    fetchHudMetricsNow,
    syncMetricsPolling
} from "./engines/ssg_hud_meters.js";
import {
    computePipelineOrderMap,
    orderCategoryItems,
    createRowDragHandle,
    wireCategoryRowDrag
} from "./engines/ssg_hud_order_engine.js";
import {
    resolveWorkflowRootGraph,
    readWorkflowHudState,
    writeWorkflowHudState,
    updateWorkflowCustomRowOrder,
    getWorkflowHudStateFingerprint
} from "./engines/ssg_hud_state_engine.js";

export const HUD_COLOR_CYAN = "#00e5ff";
export const HUD_COLOR_YELLOW = "#ffcc00";
export const HUD_COLOR_ORANGE = "#ff7700";
export const HUD_COLOR_RED = "#ff3333";
export const HUD_COLOR_PLAYBACK = "#00ff88";
export const HUD_COLOR_FROZEN = "#38bdf8";
export const HUD_COLOR_PURPLE = "#b026ff";
export const HUD_COLOR_MUTED = "#555b66";

let hudContainer = null;
let hudToggleBtn = null;
let dispensaryDockEl = null;
let hudContextMenu = null;
let activeHudApp = null;
let isHudVisible = false;
let hasAppliedInitialHudOpen = false;
let initialHudReopenScheduled = false;
let hudSettingsRegistered = false;
let dispensaryToggleBtnEl = null;
let metersBarEl = null;
let metersToggleBtnEl = null;
let showIdsToggleBtnEl = null;
let assistantToggleBtnEl = null;

// ==========================================================================
// UNIFIED HUD PERSISTENCE & STATE (GLOBAL PILL + PER-WORKFLOW graph.extra.ssg_hud)
// ==========================================================================

// Global keys (shared across all tabs & workflows)
const STORAGE_KEY_TOGGLE_POS = "ssg_hud_toggle_pos";
const STORAGE_KEY_ALWAYS_SHOW_HUD = "ssg_setting_always_show_hud";
const STORAGE_KEY_HUD_SHORTCUT = "ssg_setting_hud_shortcut";
const STORAGE_KEY_ENABLE_FEED = "ssg_setting_enable_feed";
const SETTING_ID_ALWAYS_SHOW_HUD = "SSGSuite.AlwaysShowHud";
const SETTING_ID_HUD_SHORTCUT = "SSGSuite.HudShortcut";
const SETTING_ID_ENABLE_FEED = "SSG.SmartHUD.EnableFeed";
const DEFAULT_HUD_SHORTCUT = "Alt+S";

let lastLoadedRootGraph = null;
let lastLoadedExtraRef = null;
let lastLoadedHudStateRef = null;
let lastLoadedConfigureSeq = 0;
let cachedHudPosition = null;
let cachedTogglePosition = null;
let globalTogglePositionFetched = false;
let globalTogglePositionDirty = false;

function readGlobalStorageValue(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
}

function writeGlobalStorageValue(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (_) {}
}

function parseSavedPosition(raw) {
    if (!raw || raw === "null") return null;
    try {
        const parsed = JSON.parse(raw);
        if (
            parsed &&
            typeof parsed.left === "number" &&
            Number.isFinite(parsed.left) &&
            typeof parsed.top === "number" &&
            Number.isFinite(parsed.top)
        ) {
            return { left: parsed.left, top: parsed.top };
        }
    } catch (_) {}
    return null;
}

function syncTrackedWorkflowFingerprint(app = null) {
    const fp = getWorkflowHudStateFingerprint(app || activeHudApp);
    lastLoadedRootGraph = fp.rootGraph;
    lastLoadedExtraRef = fp.extraRef;
    lastLoadedHudStateRef = fp.hudRef;
    lastLoadedConfigureSeq = fp.configureSeq;
    return fp;
}

function hasWorkflowHudSourceChanged(app = null) {
    const fp = getWorkflowHudStateFingerprint(app || activeHudApp);
    return (
        fp.rootGraph !== lastLoadedRootGraph ||
        fp.extraRef !== lastLoadedExtraRef ||
        fp.hudRef !== lastLoadedHudStateRef ||
        fp.configureSeq !== lastLoadedConfigureSeq
    );
}

// --- Global Preferences & Global Pill Position ---
function readGlobalAlwaysShowHudPref() {
    return readGlobalStorageValue(STORAGE_KEY_ALWAYS_SHOW_HUD) === "true";
}

function writeGlobalAlwaysShowHudPref(nextVal) {
    alwaysShowHudPref = Boolean(nextVal);
    writeGlobalStorageValue(STORAGE_KEY_ALWAYS_SHOW_HUD, String(alwaysShowHudPref));
}

function readGlobalHudShortcutPref() {
    return readGlobalStorageValue(STORAGE_KEY_HUD_SHORTCUT) || DEFAULT_HUD_SHORTCUT;
}

function writeGlobalHudShortcutPref(nextVal) {
    hudShortcutPref = normalizeHudShortcut(nextVal);
    writeGlobalStorageValue(STORAGE_KEY_HUD_SHORTCUT, hudShortcutPref);
}

function readGlobalEnableFeedPref() {
    return readGlobalStorageValue(STORAGE_KEY_ENABLE_FEED) === "true";
}

function writeGlobalEnableFeedPref(nextVal) {
    enableFeedPref = Boolean(nextVal);
    writeGlobalStorageValue(STORAGE_KEY_ENABLE_FEED, String(enableFeedPref));
}

function readGlobalTogglePosition() {
    return parseSavedPosition(readGlobalStorageValue(STORAGE_KEY_TOGGLE_POS));
}

function persistGlobalTogglePosition(pos) {
    try {
        fetch("/ssg/hud/state", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(pos)
        }).catch(() => {});
    } catch (_) {}
}

function writeGlobalTogglePosition(pos) {
    globalTogglePositionDirty = true;
    if (pos && typeof pos.left === "number" && Number.isFinite(pos.left) && typeof pos.top === "number" && Number.isFinite(pos.top)) {
        cachedTogglePosition = { left: pos.left, top: pos.top };
        writeGlobalStorageValue(STORAGE_KEY_TOGGLE_POS, JSON.stringify(cachedTogglePosition));
        persistGlobalTogglePosition({ toggle_left: cachedTogglePosition.left, toggle_top: cachedTogglePosition.top });
    } else {
        cachedTogglePosition = null;
        writeGlobalStorageValue(STORAGE_KEY_TOGGLE_POS, "null");
        persistGlobalTogglePosition({ toggle_left: null, toggle_top: null });
    }
}

async function fetchGlobalTogglePositionOnce() {
    if (globalTogglePositionFetched) return;
    globalTogglePositionFetched = true;
    try {
        const resp = await fetch("/ssg/hud/state");
        if (!resp.ok) return;
        const data = await resp.json();
        if (globalTogglePositionDirty) return;
        if (
            data &&
            typeof data.toggle_left === "number" &&
            Number.isFinite(data.toggle_left) &&
            typeof data.toggle_top === "number" &&
            Number.isFinite(data.toggle_top)
        ) {
            cachedTogglePosition = { left: data.toggle_left, top: data.toggle_top };
            writeGlobalStorageValue(STORAGE_KEY_TOGGLE_POS, JSON.stringify(cachedTogglePosition));
            if (hudToggleBtn) {
                applySavedToggleBadgePosition(hudToggleBtn);
            }
        }
    } catch (_) {}
}

// --- Per-Workflow Scoped HUD State (graph.extra.ssg_hud) ---
let isShowNodeIdsEnabled = false;
let isMetersVisible = true;
let isDispensaryVisible = true;
let collapsedCategories = new Set();
let customRowOrder = {};
let alwaysShowHudPref = readGlobalAlwaysShowHudPref();
let hudShortcutPref = readGlobalHudShortcutPref();
let enableFeedPref = readGlobalEnableFeedPref();
cachedHudPosition = null;
cachedTogglePosition = readGlobalTogglePosition();

function syncScopedHudToggleDom() {
    if (dispensaryToggleBtnEl) {
        dispensaryToggleBtnEl.classList.toggle("active", isDispensaryVisible);
        dispensaryToggleBtnEl.setAttribute("aria-pressed", String(isDispensaryVisible));
    }
    if (dispensaryDockEl) {
        dispensaryDockEl.classList.toggle("hidden", !isDispensaryVisible);
    }
    if (metersToggleBtnEl) {
        metersToggleBtnEl.classList.toggle("active", isMetersVisible);
        metersToggleBtnEl.setAttribute("aria-pressed", String(isMetersVisible));
    }
    if (metersBarEl) {
        metersBarEl.classList.toggle("hidden", !isMetersVisible);
    }
    if (showIdsToggleBtnEl) {
        showIdsToggleBtnEl.classList.toggle("active", isShowNodeIdsEnabled);
        showIdsToggleBtnEl.setAttribute("aria-pressed", String(isShowNodeIdsEnabled));
    }
}

function readStoredHudOpen(app = null) {
    return readWorkflowHudState(app || activeHudApp).isOpen === true;
}

function writeStoredHudOpen(isOpen, app = null) {
    const targetApp = app || activeHudApp;
    writeWorkflowHudState(targetApp, { isOpen: Boolean(isOpen) });
    syncTrackedWorkflowFingerprint(targetApp);
}

function saveCollapsedCategories(app = null) {
    const targetApp = app || activeHudApp;
    const next = writeWorkflowHudState(targetApp, {
        collapsedCategories: Array.from(collapsedCategories)
    });
    collapsedCategories = new Set(next.collapsedCategories);
    syncTrackedWorkflowFingerprint(targetApp);
}

function saveCustomRowOrder(catKey, orderedIds, app = null) {
    if (!catKey) return;
    const targetApp = app || activeHudApp;
    const next = updateWorkflowCustomRowOrder(targetApp, catKey, orderedIds);
    customRowOrder = next.customRowOrder;
    syncTrackedWorkflowFingerprint(targetApp);
}

function saveShowNodeIds(enabled, app = null) {
    const targetApp = app || activeHudApp;
    const next = writeWorkflowHudState(targetApp, { showNodeIds: Boolean(enabled) });
    isShowNodeIdsEnabled = next.showNodeIds;
    syncTrackedWorkflowFingerprint(targetApp);
}

function saveMetersVisible(visible, app = null) {
    const targetApp = app || activeHudApp;
    const next = writeWorkflowHudState(targetApp, { showMeters: Boolean(visible) });
    isMetersVisible = next.showMeters;
    syncTrackedWorkflowFingerprint(targetApp);
}

function saveDispensaryVisible(visible, app = null) {
    const targetApp = app || activeHudApp;
    const next = writeWorkflowHudState(targetApp, { showDispensary: Boolean(visible) });
    isDispensaryVisible = next.showDispensary;
    syncTrackedWorkflowFingerprint(targetApp);
}

function saveHudPosition(pos, app = null) {
    const targetApp = app || activeHudApp;
    const next = writeWorkflowHudState(targetApp, {
        position: pos ? { left: pos.left, top: pos.top } : null
    });
    cachedHudPosition = next.position;
    syncTrackedWorkflowFingerprint(targetApp);
}

function resetHudPosition(app = null) {
    const targetApp = app || activeHudApp;
    const next = writeWorkflowHudState(targetApp, { position: null });
    cachedHudPosition = next.position;
    syncTrackedWorkflowFingerprint(targetApp);
}

function loadScopedHudStateForWorkflow(app = null) {
    const targetApp = app || activeHudApp;
    const state = readWorkflowHudState(targetApp);
    isShowNodeIdsEnabled = state.showNodeIds;
    isMetersVisible = state.showMeters;
    isDispensaryVisible = state.showDispensary;
    collapsedCategories = new Set(state.collapsedCategories);
    customRowOrder = state.customRowOrder;
    cachedHudPosition = state.position;
    cachedTogglePosition = readGlobalTogglePosition();
    syncTrackedWorkflowFingerprint(targetApp);
    syncScopedHudToggleDom();
    return state;
}

// ==========================================================================
// END UNIFIED HUD PERSISTENCE & STATE
// ==========================================================================

const masterResetState = createMasterResetState();
const metersState = createMetersState();
const getMasterResetCtx = () => ({ hudContainer, state: masterResetState });
const getMetersPollCtx = () => ({
    state: metersState,
    canPoll: () => shouldPollMetrics({ isHudVisible, isMetersVisible, hudContainer })
});

const expandedChannels = new Set();
const ALL_CATEGORIES = ["pipes", "routers", "gates", "vaults", "sockets", "tags"];

function updateHUDTitleDisplay() {
    if (!hudContainer) return;
    const titleEl = hudContainer.querySelector(".ssg-hud-title");
    if (!titleEl) return;

    const v = getCachedSuiteVersion();
    const versionToken = v ? ` v${v}` : "";
    titleEl.textContent = `SSG COMMAND DECK${versionToken}`;
}

function isRouterBankB(val) {
    return val === true || val === "Bank B" || val === "B" || val === 1 || val === "1";
}

function findSubgraphContainerNode(targetGraph, searchGraph, visited) {
    if (!targetGraph || !searchGraph || visited.has(searchGraph)) return null;
    visited.add(searchGraph);
    const nodes = searchGraph._nodes || [];
    for (const candidate of nodes) {
        if (!candidate) continue;
        const inner = candidate.subgraph || candidate.inner_graph;
        if (!inner) continue;
        if (inner === targetGraph) {
            return { containerNode: candidate, parentGraph: searchGraph };
        }
        const nested = findSubgraphContainerNode(targetGraph, inner, visited);
        if (nested) return nested;
    }
    return null;
}

function getNodeDisplayId(node) {
    if (!node || node.id === null || node.id === undefined) return null;
    const parts = [];
    const rootGraph = (typeof app !== "undefined" && app?.graph) ? app.graph : null;
    const visited = new Set();
    let currentGraph = node.graph || null;

    while (currentGraph && currentGraph !== rootGraph && !visited.has(currentGraph)) {
        visited.add(currentGraph);
        let containerNode = currentGraph._subgraph_node || null;
        let parentGraph = containerNode?.graph || currentGraph.rootGraph || null;

        if (!containerNode && rootGraph) {
            const match = findSubgraphContainerNode(currentGraph, rootGraph, new Set());
            if (match) {
                containerNode = match.containerNode;
                parentGraph = match.parentGraph;
            }
        }

        if (!containerNode) break;
        if (containerNode.id !== null && containerNode.id !== undefined) {
            parts.unshift(String(containerNode.id));
        }
        if (parentGraph && parentGraph !== currentGraph) {
            currentGraph = parentGraph;
        } else {
            break;
        }
    }

    parts.push(String(node.id));
    return parts.join(":");
}

function formatNodeLabel(baseName, node) {
    if (!isShowNodeIdsEnabled || !node) return baseName;
    const nodeId = getNodeDisplayId(node);
    return nodeId ? `${baseName} #${nodeId}` : baseName;
}

function isStatusPillText(rawText) {
    const upper = String(rawText || "").trim().toUpperCase();
    return upper === "ACTIVE" || upper === "BYPASS" || upper === "BYPASSED";
}

function isTruthyBypassFlag(val) {
    if (val === true || val === 1) return true;
    if (typeof val === "string") return val.trim().toLowerCase() === "true";
    return false;
}

function inspectSocketBypassAndBadges(socketNode, attachedModNode) {
    const isHardBypassed = Boolean(
        socketNode?.mode === 4 ||
        socketNode?.properties?.bypass ||
        attachedModNode?.mode === 4 ||
        (typeof window !== "undefined" && typeof window.SSG_isNodeHardBypassed === "function" && (
            (socketNode && window.SSG_isNodeHardBypassed(socketNode)) ||
            (attachedModNode && window.SSG_isNodeHardBypassed(attachedModNode))
        ))
    );

    const rawModeData = attachedModNode?.getHUDModeBadge?.() || socketNode?.getHUDModeBadge?.();
    const rawList = Array.isArray(rawModeData) ? rawModeData : (rawModeData ? [rawModeData] : []);

    const visibleBadges = [];
    let softStatusBadge = null;
    let badgeReportsBypass = false;

    for (const badge of rawList) {
        if (!badge || !badge.text) continue;
        if (isStatusPillText(badge.text)) {
            if (!softStatusBadge) softStatusBadge = badge;
            const upper = String(badge.text).trim().toUpperCase();
            if (upper === "BYPASS" || upper === "BYPASSED") {
                badgeReportsBypass = true;
            }
            continue;
        }
        visibleBadges.push(badge);
    }

    let isSoftBypassed = false;
    if (!isHardBypassed && attachedModNode) {
        const bypassWidget = attachedModNode.widgets?.find(w => w?.name === "bypass");
        if (
            isTruthyBypassFlag(bypassWidget?.value) ||
            Boolean(attachedModNode.properties?.bypassed) ||
            badgeReportsBypass ||
            (typeof attachedModNode.isBypassed === "function" && Boolean(attachedModNode.isBypassed()))
        ) {
            isSoftBypassed = true;
        }
    }

    const bypassMode = isHardBypassed ? "hard" : (isSoftBypassed ? "soft" : null);
    const softBypassToggle = softStatusBadge
        ? (softStatusBadge.onToggle || softStatusBadge.onClick || null)
        : null;

    return {
        isHardBypassed,
        isSoftBypassed,
        bypassMode,
        visibleBadges,
        softBypassToggle
    };
}

function resolveStandardNodeBypassMode(node) {
    if (!node) return null;
    if (node.mode === 4) return "soft";
    if (Boolean(node.properties?.bypass)) return "hard";
    return null;
}

function isNodeInstanceOfModule(node, moduleId) {
    if (!node || !moduleId) return false;
    const schema = window.SSG_ModuleRegistry ? window.SSG_ModuleRegistry[moduleId] : null;

    if (schema) {
        if (schema.node_type && (node.type === schema.node_type || node.comfyClass === schema.node_type)) return true;
        if (schema.class_type && (node.type === schema.class_type || node.comfyClass === schema.class_type)) return true;
    }

    if (node.properties?.module_id === moduleId) return true;

    const cleanId = moduleId.replace(/^ssg_module_/, "");
    const pascal = "SSG" + cleanId.split("_").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join("");
    if (node.type === pascal || node.comfyClass === pascal) return true;

    if (schema?.display_name) {
        const cleanDisplay = schema.display_name.toLowerCase().replace(/\s+/g, "");
        const nodeTypeLower = (node.type || "").toLowerCase();
        const comfyLower = (node.comfyClass || "").toLowerCase();
        if (nodeTypeLower.includes(cleanDisplay) || comfyLower.includes(cleanDisplay)) return true;
    }

    return false;
}

function isSameModuleType(modA, modB) {
    if (!modA || !modB) return false;
    if (modA === modB) return true;
    const cleanA = modA.toLowerCase().replace(/^ssg_module_/, "").replace(/^ssg_/, "");
    const cleanB = modB.toLowerCase().replace(/^ssg_module_/, "").replace(/^ssg_/, "");
    return cleanA === cleanB;
}

function findAttachedModuleNode(socketChanId, modId, allGraphNodes) {
    if (!socketChanId || !allGraphNodes || allGraphNodes.length === 0) return null;
    for (const node of allGraphNodes) {
        if (!node) continue;
        const targetSock = node.properties?.target_socket || node.widgets?.find(w => w.name === "target_socket")?.value;
        if (targetSock === socketChanId) {
            if (!modId || isNodeInstanceOfModule(node, modId)) return node;
        }
    }
    return null;
}

function checkSocketHasModule(socketChanId, modId, allGraphNodes) {
    if (!socketChanId || !allGraphNodes || allGraphNodes.length === 0) return false;
    for (const node of allGraphNodes) {
        if (!node) continue;
        const targetSock = node.properties?.target_socket || node.widgets?.find(w => w.name === "target_socket")?.value;
        if (targetSock === socketChanId) return true;
    }
    return false;
}

function getTagDiagnosticTier(node, app) {
    if (!node) return "tier-nominal";
    const inLink = node.inputs?.[0]?.link;
    if (inLink === null || inLink === undefined) return "tier-yellow";

    const typeWidget = node.widgets?.find(w => w.name === "type_override");
    const explicitType = typeWidget?.value;

    if (explicitType && explicitType !== "AUTO" && explicitType !== "*") {
        const link = getGraphLink(node?.graph, inLink, app?.graph);
        if (link) {
            const upstream = findTrueUpstreamAnchor(app, node, link.origin_id, link.origin_slot);
            if (upstream && upstream.type && upstream.type !== "*" && upstream.type !== explicitType) {
                return "tier-orange";
            }
        }
    }
    return "tier-nominal";
}

function findSchemaToggleWidget(node) {
    return node?.widgets?.find(
        w => w.name === "ssg_schema_toggle" || w.label === "[ Lock Schema ]" || w.label === "[ Edit Schema ]"
    ) || null;
}

function getNodeDiagnosticTier(node, chanRecord = null) {
    if (!node) return "tier-nominal";
    if (node._isEditMode || node.properties?.is_editing) return "tier-yellow";

    if (node.type === "SSGSmartGate") {
        const injectW = node.widgets?.find(w => w.name === "injection_loop" || w.name === "injection_switch" || w.name === "injection");
        if (injectW?.value === true && node.properties?.channel_id) {
            const txRecord = getChannelRecord(`${node.properties.channel_id}_TX`);
            const rxRecord = getChannelRecord(`${node.properties.channel_id}_RX`);
            if (!txRecord || txRecord.is_editing || !rxRecord || rxRecord.is_editing || (txRecord.tracks.length !== rxRecord.tracks.length)) {
                return "tier-orange";
            }
        }
    }

    const trackInputs = node.inputs?.filter(inp => inp && inp.name && inp.name.startsWith("SSG_")) || [];
    if (!node._isEditMode && trackInputs.length > 0) {
        if (node.type === "SSGSmartRouter") {
            const bankW = node.widgets?.find(w => w.name === "router_switch");
            const isBankB = isRouterBankB(bankW?.value);
            const isBankA = !isBankB;
            const pairCount = Math.floor(trackInputs.length / 2);
            for (let i = 0; i < pairCount; i++) {
                const activeSlot = isBankA ? trackInputs[i * 2] : trackInputs[(i * 2) + 1];
                if (activeSlot && (activeSlot.link === null || activeSlot.link === undefined)) {
                    return "tier-orange";
                }
            }
        } else {
            if (trackInputs.some(i => i.link === null || i.link === undefined)) {
                return "tier-orange";
            }
        }
    }

    if (chanRecord && chanRecord.is_editing) return "tier-yellow";
    return "tier-nominal";
}

function clampHudPosition(el, left, top) {
    const width = (el && el.offsetWidth) || 310;
    const height = (el && el.offsetHeight) || 0;
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    const maxBottomTop = height > 0
        ? Math.max(8, window.innerHeight - height - 16)
        : Math.max(8, window.innerHeight - 60);
    const maxTop = Math.min(Math.max(8, window.innerHeight - 60), maxBottomTop);
    return {
        left: Math.round(Math.min(Math.max(8, left), maxLeft)),
        top: Math.round(Math.min(Math.max(8, top), maxTop))
    };
}

function ensureHudWithinViewportBottom(el) {
    if (!el || el.style.display === "none") return;
    const height = el.offsetHeight || 0;
    if (height <= 0) return;

    const maxBottomY = window.innerHeight - 16;
    const maxTop = Math.max(8, maxBottomY - height);

    if (
        cachedHudPosition &&
        typeof cachedHudPosition.top === "number" &&
        Number.isFinite(cachedHudPosition.top)
    ) {
        const preferredTop = Math.max(8, cachedHudPosition.top);
        el.style.top = Math.round(Math.min(preferredTop, maxTop)) + "px";
        return;
    }

    if (el.dataset && el.dataset.ssgAutoClamped === "true") {
        const defaultTop = 60;
        const nextTop = Math.round(Math.min(defaultTop, maxTop));
        el.style.top = nextTop + "px";
        if (defaultTop <= maxTop) {
            delete el.dataset.ssgAutoClamped;
        }
        return;
    }

    const parsedTop = parseFloat(el.style.top);
    const currentTop = Number.isFinite(parsedTop) ? parsedTop : (el.offsetTop || 60);
    if (currentTop + height > maxBottomY) {
        el.style.top = Math.round(maxTop) + "px";
        if (el.dataset && !el.style.left) {
            el.dataset.ssgAutoClamped = "true";
        }
    }
}

function reclampHudAfterResize(el) {
    if (!el || el.style.display === "none") return;
    ensureHudWithinViewportBottom(el);
    if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => ensureHudWithinViewportBottom(el));
    }
}

function applySavedHudPosition(el) {
    if (!el) return;
    if (
        !cachedHudPosition ||
        typeof cachedHudPosition.left !== "number" ||
        !Number.isFinite(cachedHudPosition.left) ||
        typeof cachedHudPosition.top !== "number" ||
        !Number.isFinite(cachedHudPosition.top)
    ) {
        el.style.left = "";
        el.style.top = "";
        el.style.right = "";
        if (el.dataset) {
            delete el.dataset.ssgAutoClamped;
        }
        ensureHudWithinViewportBottom(el);
        return;
    }
    const { left, top } = cachedHudPosition;
    const clamped = clampHudPosition(el, left, top);
    el.style.left = clamped.left + "px";
    el.style.top = clamped.top + "px";
    el.style.right = "auto";
    ensureHudWithinViewportBottom(el);
}

function clampToggleBadgePosition(el, left, top) {
    const width = (el && el.offsetWidth) || 124;
    const height = (el && el.offsetHeight) || 28;
    const margin = 8;
    const maxLeft = Math.max(margin, window.innerWidth - width - margin);
    const maxTop = Math.max(margin, window.innerHeight - height - margin);
    return {
        left: Math.round(Math.min(Math.max(margin, left), maxLeft)),
        top: Math.round(Math.min(Math.max(margin, top), maxTop))
    };
}

function applySavedToggleBadgePosition(el) {
    if (!el) return;
    if (
        !cachedTogglePosition ||
        typeof cachedTogglePosition.left !== "number" ||
        !Number.isFinite(cachedTogglePosition.left) ||
        typeof cachedTogglePosition.top !== "number" ||
        !Number.isFinite(cachedTogglePosition.top)
    ) {
        el.style.left = "";
        el.style.top = "";
        el.style.right = "";
        return;
    }
    const { left, top } = cachedTogglePosition;
    const clamped = clampToggleBadgePosition(el, left, top);
    el.style.left = clamped.left + "px";
    el.style.top = clamped.top + "px";
    el.style.right = "auto";
}

function makeToggleBadgeDraggable(el, app) {
    const DRAG_THRESHOLD_PX = 4;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;
    let isDragging = false;
    let suppressNextClick = false;

    function cleanupListeners() {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerUp);
    }

    function onPointerMove(e) {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (!isDragging && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
            isDragging = true;
            suppressNextClick = true;
            el.classList.add("is-dragging");
        }
        if (isDragging) {
            e.preventDefault();
            const clamped = clampToggleBadgePosition(el, origLeft + dx, origTop + dy);
            el.style.left = clamped.left + "px";
            el.style.top = clamped.top + "px";
            el.style.right = "auto";
        }
    }

    function onPointerUp(e) {
        cleanupListeners();
        if (!isDragging) return;

        isDragging = false;
        el.classList.remove("is-dragging");
        const rect = el.getBoundingClientRect();
        const clamped = clampToggleBadgePosition(el, rect.left, rect.top);
        el.style.left = clamped.left + "px";
        el.style.top = clamped.top + "px";
        el.style.right = "auto";

        writeGlobalTogglePosition(clamped);
    }

    el.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        suppressNextClick = false;
        isDragging = false;
        const rect = el.getBoundingClientRect();
        startX = e.clientX;
        startY = e.clientY;
        origLeft = rect.left;
        origTop = rect.top;
        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", onPointerUp);
        window.addEventListener("pointercancel", onPointerUp);
    });

    el.addEventListener("click", (e) => {
        if (suppressNextClick) {
            suppressNextClick = false;
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        toggleHUD(app);
    });

    el.addEventListener("dblclick", (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.style.left = "";
        el.style.right = "";
        el.style.top = "";
        writeGlobalTogglePosition(null);
    });
}

function makeDraggable(element, handle) {
    let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
    let didMove = false;
    handle.onmousedown = dragMouseDown;

    function dragMouseDown(e) {
        if (e.target.closest("input, button")) return;
        e.preventDefault();
        pos3 = e.clientX;
        pos4 = e.clientY;
        didMove = false;
        document.onmouseup = closeDragElement;
        document.onmousemove = elementDrag;
    }

    function elementDrag(e) {
        e.preventDefault();
        pos1 = pos3 - e.clientX;
        pos2 = pos4 - e.clientY;
        if (pos1 !== 0 || pos2 !== 0) {
            didMove = true;
        }
        pos3 = e.clientX;
        pos4 = e.clientY;
        element.style.top = (element.offsetTop - pos2) + "px";
        element.style.left = (element.offsetLeft - pos1) + "px";
        element.style.right = "auto";
    }

    function closeDragElement() {
        document.onmouseup = null;
        document.onmousemove = null;
        if (!didMove) return;

        const clamped = clampHudPosition(element, element.offsetLeft, element.offsetTop);
        element.style.left = clamped.left + "px";
        element.style.top = clamped.top + "px";
        element.style.right = "auto";
        if (element.dataset) {
            delete element.dataset.ssgAutoClamped;
        }

        saveHudPosition(clamped);
    }
}

function closeContextMenu() {
    if (hudContextMenu) {
        hudContextMenu.remove();
        hudContextMenu = null;
    }
}

function promptForNodeRename(itemData, app) {
    if (!itemData.node) return;

    if (itemData.isSocket) {
        if (!itemData.moduleId || itemData.moduleId === "Select Module..." || itemData.moduleId === "No Modules Found") return;

        const socketNode = itemData.node;
        const attachedNode = itemData.attachedNode;
        const currentTargetName = attachedNode?.properties?.hud_custom_title || socketNode.properties?.hud_custom_title || itemData.display || "";

        const input = prompt("Rename Module (Max 16 chars):", currentTargetName);
        if (input === null) return;

        const trimmed = input.trim().substring(0, 16);
        if (trimmed) {
            socketNode.properties = socketNode.properties || {};
            socketNode.properties.hud_custom_title = trimmed;
            if (attachedNode) {
                attachedNode.properties = attachedNode.properties || {};
                attachedNode.properties.hud_custom_title = trimmed;
                attachedNode.title = trimmed;
            }
        } else {
            if (socketNode.properties) delete socketNode.properties.hud_custom_title;
            if (attachedNode) {
                if (attachedNode.properties) delete attachedNode.properties.hud_custom_title;
                const schema = itemData.moduleId && window.SSG_ModuleRegistry ? window.SSG_ModuleRegistry[itemData.moduleId] : null;
                attachedNode.title = schema?.display_name || attachedNode.comfyClass || attachedNode.type || "SSG Module";
            }
        }

        if (app.graph) app.graph.setDirtyCanvas(true, true);
        renderHUDContent(app);
        return;
    }

    const node = itemData.node;
    const currentName = node.title || "";
    const input = prompt("Rename Node (Max 16 chars):", currentName);
    if (input === null) return;

    const trimmed = input.trim().substring(0, 16);
    if (!node.properties) node.properties = {};

    if (trimmed) {
        node.properties.hud_custom_title = trimmed;
        node.title = trimmed;
    } else {
        delete node.properties.hud_custom_title;
        node.title = node.comfyClass || node.type || "SSG Node";
    }

    if (app.graph) app.graph.setDirtyCanvas(true, true);
    renderHUDContent(app);
}

function promptForTagText(tagNode, app) {
    if (!tagNode) return;
    const tagWidget = tagNode.widgets?.find(w => w.name === "tag_name" || w.name === "tag");
    const currentText = tagWidget ? tagWidget.value : (tagNode.properties?.tag_name || tagNode.title || "");

    const input = prompt("Edit Tag Name (Max 16 chars):", currentText);
    if (input === null) return;

    const clean = input.trim().substring(0, 16);
    if (tagWidget) {
        tagWidget.value = clean;
        if (typeof tagWidget.callback === "function") tagWidget.callback(clean);
    }
    if (!tagNode.properties) tagNode.properties = {};
    tagNode.properties.tag_name = clean;

    if (tagNode.outputs?.[0]) {
        tagNode.outputs[0].name = clean || "◦";
    }

    if (app.graph) app.graph.setDirtyCanvas(true, true);
    renderHUDContent(app);
}

function toggleHardBypass(itemData, app) {
    if (!itemData?.isSocket || (!itemData.node && !itemData.attachedNode)) return;
    const socketNode = itemData.node;
    const attachedNode = itemData.attachedNode;
    const isBypassed = (socketNode && (socketNode.mode === 4 || Boolean(socketNode.properties?.bypass)))
        || (attachedNode && attachedNode.mode === 4);
    const targetMode = isBypassed ? 0 : 4;
    if (socketNode) {
        socketNode.mode = targetMode;
        if (targetMode === 0 && socketNode.properties) {
            socketNode.properties.bypass = false;
        }
        if (typeof socketNode.onModeChange === "function") {
            socketNode.onModeChange(targetMode);
        }
        if (typeof socketNode.updateSocketBannerState === "function") {
            socketNode.updateSocketBannerState();
        }
        if (typeof window.SSG_applyHardBypassVisualState === "function") {
            window.SSG_applyHardBypassVisualState(socketNode, targetMode === 4);
        }
    }
    if (attachedNode) {
        attachedNode.mode = targetMode;
        if (typeof attachedNode.onModeChange === "function") {
            attachedNode.onModeChange(targetMode);
        }
        if (typeof attachedNode._ssgSyncHardBypass === "function") {
            attachedNode._ssgSyncHardBypass();
        } else if (typeof window.SSG_applyHardBypassVisualState === "function") {
            window.SSG_applyHardBypassVisualState(attachedNode, targetMode === 4);
        }
        if (typeof attachedNode.updateStatusBanner === "function") {
            attachedNode.updateStatusBanner();
        }
        if (typeof attachedNode.syncModuleState === "function") {
            attachedNode.syncModuleState();
        }
    }

    window.dispatchEvent(new CustomEvent("ssg:hard_bypass_changed", {
        detail: { channel_id: itemData.id, bypassed: targetMode === 4 }
    }));

    if (app.graph) {
        app.graph._version = (app.graph._version || 0) + 1;
        app.graph.setDirtyCanvas(true, true);
    }
    if (app.canvas) {
        app.canvas.setDirty(true, true);
    }
    renderHUDContent(app);
}

function toggleSoftBypass(itemData, app) {
    if (!itemData?.isSocket || typeof itemData.softBypassToggle !== "function" || itemData.bypassMode === "hard") {
        return;
    }
    itemData.softBypassToggle();
    if (typeof window.SSG_updateHUDState === "function") {
        window.SSG_updateHUDState(app);
    } else {
        renderHUDContent(app);
    }
}

function showContextMenu(e, itemData, app) {
    e.preventDefault();
    e.stopPropagation();
    closeContextMenu();

    const menu = document.createElement("div");
    menu.className = "ssg-hud-context-menu";
    menu.style.left = `${e.clientX}px`;
    menu.style.top = `${e.clientY}px`;

    if (itemData.isTag) {
        const focusItem = document.createElement("div");
        focusItem.className = "ssg-hud-context-item";
        const focusOuter = document.createElement("span");
        const focusIcon = document.createElement("span");
        focusIcon.textContent = "🎯";
        focusOuter.appendChild(focusIcon);
        focusOuter.appendChild(document.createTextNode(` ${formatNodeLabel("Focus Tag", itemData.node)}`));
        focusItem.appendChild(focusOuter);
        focusItem.onclick = () => {
            closeContextMenu();
            focusAndCenterOnNode(app, itemData.node);
        };
        menu.appendChild(focusItem);

        const sep = document.createElement("div");
        sep.className = "ssg-hud-context-separator";
        menu.appendChild(sep);

        const editItem = document.createElement("div");
        editItem.className = "ssg-hud-context-item";
        editItem.innerHTML = `<span><span>✏️</span> Edit Tag Name</span>`;
        editItem.onclick = () => {
            closeContextMenu();
            promptForTagText(itemData.node, app);
        };
        menu.appendChild(editItem);

        const typeWidget = itemData.node?.widgets?.find(w => w.name === "type_override");
        if (typeWidget && typeWidget.options?.values) {
            const typeSubItem = document.createElement("div");
            typeSubItem.className = "ssg-hud-context-item";
            typeSubItem.innerHTML = `<span><span>🏷️</span> Datatype</span><span>▶</span>`;

            const subMenu = document.createElement("div");
            subMenu.className = "ssg-hud-submenu";

            typeWidget.options.values.forEach(val => {
                const subOpt = document.createElement("div");
                subOpt.className = "ssg-hud-context-item";
                const isSelected = typeWidget.value === val;
                const subOptSpan = document.createElement("span");
                subOptSpan.textContent = `${isSelected ? "● " : "○ "}${val}`;
                subOpt.appendChild(subOptSpan);
                subOpt.onclick = (ev) => {
                    ev.stopPropagation();
                    closeContextMenu();
                    typeWidget.value = val;
                    if (typeof typeWidget.callback === "function") typeWidget.callback(val);
                    if (itemData.node.updateTagSlotState) itemData.node.updateTagSlotState();
                    if (app.graph) app.graph.setDirtyCanvas(true, true);
                    renderHUDContent(app);
                };
                subMenu.appendChild(subOpt);
            });

            typeSubItem.appendChild(subMenu);
            menu.appendChild(typeSubItem);
        }

        document.body.appendChild(menu);
        hudContextMenu = menu;

        const onOutsideClick = (ev) => {
            if (!menu.contains(ev.target)) {
                closeContextMenu();
                document.removeEventListener("pointerdown", onOutsideClick);
            }
        };
        setTimeout(() => document.addEventListener("pointerdown", onOutsideClick), 10);
        return;
    }

    const appendSeparator = () => {
        const sep = document.createElement("div");
        sep.className = "ssg-hud-context-separator";
        menu.appendChild(sep);
    };

    const canRenameSocket = itemData.isSocket && itemData.moduleId && itemData.moduleId !== "Select Module..." && itemData.moduleId !== "No Modules Found";
    let hasTopSection = false;

    if (itemData.node && (!itemData.isSocket || canRenameSocket)) {
        const renameItem = document.createElement("div");
        renameItem.className = "ssg-hud-context-item";
        renameItem.innerHTML = `<span><span>✏️</span> ${itemData.isSocket ? "Rename Module" : "Rename Node"}</span>`;
        renameItem.onclick = () => {
            closeContextMenu();
            promptForNodeRename(itemData, app);
        };
        menu.appendChild(renameItem);
        hasTopSection = true;
    }

    // Bypass section: Soft Bypass (Bypass Module) then Hard Bypass (Bypass Socket)
    const canBypassSocket = itemData.isSocket && (itemData.node || itemData.attachedNode);
    const canSoftBypass = canBypassSocket && typeof itemData.softBypassToggle === "function" && itemData.bypassMode !== "hard";
    if (canBypassSocket) {
        if (hasTopSection) appendSeparator();

        if (canSoftBypass) {
            const isSoft = itemData.bypassMode === "soft";
            const softBypassItem = document.createElement("div");
            softBypassItem.className = "ssg-hud-context-item";
            softBypassItem.innerHTML = `<span><span>${isSoft ? "▶" : "⏸"}</span> ${isSoft ? "Enable Module" : "Bypass Module"}</span><span class="ssg-hud-context-hint">Ctrl+Click</span>`;
            softBypassItem.onclick = () => {
                closeContextMenu();
                toggleSoftBypass(itemData, app);
            };
            menu.appendChild(softBypassItem);
        }

        const socketNode = itemData.node;
        const attachedNode = itemData.attachedNode;
        const isBypassed = (socketNode && (socketNode.mode === 4 || Boolean(socketNode.properties?.bypass)))
            || (attachedNode && attachedNode.mode === 4);

        const bypassItem = document.createElement("div");
        bypassItem.className = "ssg-hud-context-item";
        bypassItem.innerHTML = `<span><span>${isBypassed ? "⚡" : "⊘"}</span> ${isBypassed ? "Enable Socket" : "Bypass Socket"}</span><span class="ssg-hud-context-hint">Ctrl+Alt+Click</span>`;
        bypassItem.onclick = () => {
            closeContextMenu();
            toggleHardBypass(itemData, app);
        };
        menu.appendChild(bypassItem);
    }

    if (menu.children.length > 0) appendSeparator();

    const focusMasterItem = document.createElement("div");
    focusMasterItem.className = "ssg-hud-context-item";
    const focusMasterOuter = document.createElement("span");
    const focusMasterIcon = document.createElement("span");
    focusMasterIcon.textContent = "🎯";
    focusMasterOuter.appendChild(focusMasterIcon);
    focusMasterOuter.appendChild(document.createTextNode(` ${formatNodeLabel(itemData.masterFocusLabel || "Focus Transmitter", itemData.node)}`));
    focusMasterItem.appendChild(focusMasterOuter);
    focusMasterItem.onclick = () => {
        closeContextMenu();
        if (itemData.node) focusAndCenterOnNode(app, itemData.node);
    };
    menu.appendChild(focusMasterItem);

    if (itemData.extraFocus && Array.isArray(itemData.extraFocus)) {
        itemData.extraFocus.forEach(extra => {
            if (extra.node) {
                const subFocusItem = document.createElement("div");
                subFocusItem.className = "ssg-hud-context-item";
                const subFocusOuter = document.createElement("span");
                const subFocusIcon = document.createElement("span");
                subFocusIcon.textContent = "🎯";
                subFocusOuter.appendChild(subFocusIcon);
                subFocusOuter.appendChild(document.createTextNode(` ${formatNodeLabel(extra.label, extra.node)}`));
                subFocusItem.appendChild(subFocusOuter);
                subFocusItem.onclick = () => {
                    closeContextMenu();
                    focusAndCenterOnNode(app, extra.node);
                };
                menu.appendChild(subFocusItem);
            }
        });
    }

    // Category & node utilities below focus section
    const utilityItems = [];

    if (itemData.catKey && Array.isArray(customRowOrder[itemData.catKey]) && customRowOrder[itemData.catKey].length > 0) {
        const resetOrderItem = document.createElement("div");
        resetOrderItem.className = "ssg-hud-context-item";
        resetOrderItem.innerHTML = `<span><span>↺</span> Reset Category Order (Pipeline)</span>`;
        resetOrderItem.onclick = () => {
            closeContextMenu();
            saveCustomRowOrder(itemData.catKey, null, app);
            renderHUDContent(app);
        };
        utilityItems.push(resetOrderItem);
    }

    const lockBtn = findSchemaToggleWidget(itemData.node);
    if (itemData.node && (typeof itemData.onToggleSchema === "function" || lockBtn)) {
        const isEdit = itemData.node._isEditMode === true || itemData.isEditing === true;
        const schemaItem = document.createElement("div");
        schemaItem.className = "ssg-hud-context-item";
        schemaItem.innerHTML = `<span><span>${isEdit ? "🔒" : "🔓"}</span> ${isEdit ? "Lock Schema" : "Edit Schema"}</span>`;
        schemaItem.onclick = () => {
            closeContextMenu();
            if (typeof itemData.onToggleSchema === "function") {
                itemData.onToggleSchema();
            } else if (lockBtn && typeof lockBtn.callback === "function") {
                lockBtn.callback();
            }
            renderHUDContent(app);
        };
        utilityItems.push(schemaItem);
    }

    if (itemData.canSpawnRx && typeof itemData.onSpawnRx === "function") {
        const spawnRxItem = document.createElement("div");
        spawnRxItem.className = "ssg-hud-context-item";
        spawnRxItem.innerHTML = `<span><span>⚡</span> Spawn Receiver (RX)</span>`;
        spawnRxItem.onclick = (ev) => {
            closeContextMenu();
            itemData.onSpawnRx(ev);
        };
        utilityItems.push(spawnRxItem);
    } else if (itemData.isSocket && itemData.moduleId && typeof itemData.onSpawnModule === "function" && itemData.canSpawnModule) {
        const spawnModItem = document.createElement("div");
        spawnModItem.className = "ssg-hud-context-item";
        spawnModItem.innerHTML = `<span><span>⚡</span> Spawn Companion Module</span>`;
        spawnModItem.onclick = (ev) => {
            closeContextMenu();
            itemData.onSpawnModule(ev);
        };
        utilityItems.push(spawnModItem);
    }

    if (utilityItems.length > 0) {
        appendSeparator();
        utilityItems.forEach(el => menu.appendChild(el));
    }

    document.body.appendChild(menu);
    hudContextMenu = menu;

    const onOutsideClick = (ev) => {
        if (!menu.contains(ev.target)) {
            closeContextMenu();
            document.removeEventListener("pointerdown", onOutsideClick);
        }
    };
    setTimeout(() => document.addEventListener("pointerdown", onOutsideClick), 10);
}

export function renderHUDContent(app) {
    if (app) activeHudApp = app;
    if (!hudContainer) return;

    const body = hudContainer.querySelector(".ssg-hud-body");
    if (!body) return;

    body.innerHTML = "";

    const pipes = [];
    const routers = [];
    const gates = [];
    const vaults = [];
    const sockets = [];
    const tags = [];

    const canvasState = syncActiveCanvasGlobals(app);
    const activeCanvasId = canvasState.canvasId;
    if (hasWorkflowHudSourceChanged(app)) {
        syncScopedHudStateIfNeeded(app, { skipRender: true });
    }
    const registry = canvasState.pipeRegistry || {};
    const socketRegistry = canvasState.socketRegistry || {};
    const allGraphNodes = app?.graph
        ? getAllGraphNodes(app.graph).filter(n => n && (!n.graph || getCanvasIdForGraph(n.graph) === activeCanvasId))
        : [];

    function findBoundSatellites(channelId) {
        const sats = [];
        allGraphNodes.forEach(n => {
            if (n && n.type === "SSGSmartSatellite") {
                const bChan = n.properties?.bound_channel || n.widgets?.find(w => w.name === "channel")?.value;
                if (bChan === channelId) sats.push({ label: "Focus Satellite", node: n });
            }
        });
        return sats;
    }

    function resolveCustomDisplay(sourceNode, fallbackChanId) {
        if (!sourceNode) return fallbackChanId;
        if (sourceNode.title && sourceNode.title !== sourceNode.type && sourceNode.title !== sourceNode.comfyClass) {
            return sanitizeAndTruncateText(sourceNode.title, 16);
        }
        if (sourceNode.properties?.hud_custom_title) {
            return sanitizeAndTruncateText(sourceNode.properties.hud_custom_title, 16);
        }
        return fallbackChanId;
    }

    for (const [chanId, record] of Object.entries(registry)) {
        if (!record) continue;

        const isHigh = isChannelHighlighted(chanId);
        const isEditing = record.is_editing === true;

        if (chanId.startsWith("SSG_Pipe_")) {
            let sourceNode = null;
            for (const n of allGraphNodes) {
                if (n && n.type === "SSGSmartPipe" && n.properties?.channel_id === chanId) {
                    sourceNode = n;
                    break;
                }
            }

            const boundSats = findBoundSatellites(chanId);
            let tier = isEditing ? "tier-yellow" : getNodeDiagnosticTier(sourceNode, record);
            let satTelemetryItem = null;

            if (tier !== "tier-orange") {
                const masterGen = record.generation || 1;
                for (const satItem of boundSats) {
                    const sat = satItem.node;
                    const isSatActiveSetup = sat._isSpawned || sat.properties?.is_pruned === false || sat.properties?.setup_completed === false;
                    if (isSatActiveSetup) {
                        tier = "tier-yellow";
                        satTelemetryItem = `⚠ SAT [#${getNodeDisplayId(sat)}] Setup Active (Unpruned)`;
                        break;
                    }
                    const satGen = sat.properties?.bound_generation ?? sat._ssgBoundGeneration;
                    if (satGen !== undefined && satGen < masterGen) {
                        tier = "tier-yellow";
                        satTelemetryItem = `⚠ SAT [#${getNodeDisplayId(sat)}] Desync (v${satGen} < v${masterGen})`;
                        break;
                    }
                    if (sat._ssgTrackMismatch) {
                        tier = "tier-yellow";
                        satTelemetryItem = `⚠ SAT [#${getNodeDisplayId(sat)}] Schema Mismatch`;
                        break;
                    }
                }
            }

            pipes.push({
                id: chanId,
                catKey: "pipes",
                display: resolveCustomDisplay(sourceNode, chanId),
                node: sourceNode,
                masterFocusLabel: "Focus Pipe",
                extraFocus: boundSats,
                isEditing: isEditing,
                tracks: record.tracks || [],
                badgeText: null,
                tierClass: tier,
                isHighlighted: isHigh,
                bypassMode: resolveStandardNodeBypassMode(sourceNode),
                satelliteAlert: satTelemetryItem,
                canSpawnRx: true,
                onSpawnRx: (e) => spawnBoundSatellite(chanId, app, e),
                onToggleSchema: () => {
                    if (sourceNode) {
                        const lockBtn = findSchemaToggleWidget(sourceNode);
                        if (lockBtn && typeof lockBtn.callback === "function") lockBtn.callback();
                    }
                }
            });
        } else if (chanId.startsWith("SSG_Router_")) {
            let sourceNode = null;
            for (const n of allGraphNodes) {
                if (n && n.type === "SSGSmartRouter" && n.properties?.channel_id === chanId) {
                    sourceNode = n;
                    break;
                }
            }

            const switchW = sourceNode?.widgets?.find(w => w.name === "router_switch");
            const isBankB = isRouterBankB(switchW?.value);
            const boundSats = findBoundSatellites(chanId);
            let tier = isEditing ? "tier-yellow" : getNodeDiagnosticTier(sourceNode, record);
            let satTelemetryItem = null;

            if (tier !== "tier-orange") {
                const masterGen = record.generation || 1;
                for (const satItem of boundSats) {
                    const sat = satItem.node;
                    const isSatActiveSetup = sat._isSpawned || sat.properties?.is_pruned === false || sat.properties?.setup_completed === false;
                    if (isSatActiveSetup) {
                        tier = "tier-yellow";
                        satTelemetryItem = `⚠ SAT [#${getNodeDisplayId(sat)}] Setup Active (Unpruned)`;
                        break;
                    }
                    const satGen = sat.properties?.bound_generation ?? sat._ssgBoundGeneration;
                    if (satGen !== undefined && satGen < masterGen) {
                        tier = "tier-yellow";
                        satTelemetryItem = `⚠ SAT [#${getNodeDisplayId(sat)}] Desync (v${satGen} < v${masterGen})`;
                        break;
                    }
                    if (sat._ssgTrackMismatch) {
                        tier = "tier-yellow";
                        satTelemetryItem = `⚠ SAT [#${getNodeDisplayId(sat)}] Schema Mismatch`;
                        break;
                    }
                }
            }

            routers.push({
                id: chanId,
                catKey: "routers",
                display: resolveCustomDisplay(sourceNode, chanId),
                node: sourceNode,
                masterFocusLabel: "Focus Router",
                extraFocus: boundSats,
                isEditing: isEditing,
                tracks: record.tracks || [],
                badgeText: isBankB ? "BANK B" : "BANK A",
                badgeClass: isBankB ? "ssg-hud-badge-bank-b" : "ssg-hud-badge-active",
                tierClass: tier,
                isHighlighted: isHigh,
                bypassMode: resolveStandardNodeBypassMode(sourceNode),
                satelliteAlert: satTelemetryItem,
                canSpawnRx: true,
                onSpawnRx: (e) => spawnBoundSatellite(chanId, app, e),
                onToggleState: () => {
                    if (sourceNode) {
                        const bankW = sourceNode.widgets?.find(w => w.name === "router_switch");
                        if (bankW) {
                            const nextVal = !isRouterBankB(bankW.value);
                            bankW.value = nextVal;
                            if (typeof bankW.callback === "function") bankW.callback(nextVal);
                            forceNetworkUpdate(app);
                        }
                    }
                },
                onToggleSchema: () => {
                    if (sourceNode) {
                        const lockBtn = findSchemaToggleWidget(sourceNode);
                        if (lockBtn && typeof lockBtn.callback === "function") lockBtn.callback();
                    }
                }
            });
        } else if (chanId.endsWith("_TX")) {
            const cleanBase = chanId.replace(/_(TX|RX)$/, "");
            let masterGateNode = null;
            let relayNode = null;
            let returnNode = null;

            for (const n of allGraphNodes) {
                if (!n) continue;
                if (n.type === "SSGSmartGate" && (n.properties?.channel_id === cleanBase || n.widgets?.find(w => w.name === "channel_name")?.value?.trim() === cleanBase)) {
                    masterGateNode = n;
                } else if (n.type === "SSGSmartGateRelay" && (n.properties?.bound_channel === chanId || n.widgets?.find(w => w.name === "channel")?.value === chanId)) {
                    relayNode = n;
                } else if (n.type === "SSGSmartGateReturn" && (n.properties?.bound_channel === `${cleanBase}_RX` || n.widgets?.find(w => w.name === "channel")?.value === `${cleanBase}_RX`)) {
                    returnNode = n;
                }
            }

            const injectW = masterGateNode?.widgets?.find(w => w.name === "injection_loop" || w.name === "injection_switch" || w.name === "injection");
            const isInjecting = injectW ? injectW.value === true : (masterGateNode?.properties?.injection_loop !== undefined ? !!masterGateNode.properties.injection_loop : true);
            let tier = isEditing ? "tier-yellow" : getNodeDiagnosticTier(masterGateNode, record);

            let affiliateAlert = null;
            const masterGen = record.generation || 1;
            const trackCount = record.tracks ? record.tracks.length : 0;

            const relayOutputs = relayNode?.outputs?.filter(o => o && o.type !== -1 && o.widget === undefined) || [];
            const returnInputs = returnNode?.inputs?.filter(i => i && i.type !== -1 && i.widget === undefined) || [];

            if (isInjecting) {
                if (!relayNode || !returnNode) {
                    tier = "tier-orange";
                    affiliateAlert = "✖ Gate Pair Missing on Canvas";
                } else {
                    if (returnInputs.length > 0 && returnInputs.some(i => i.link === null || i.link === undefined)) {
                        tier = "tier-orange";
                        affiliateAlert = `✖ Return [#${getNodeDisplayId(returnNode)}] Loop Missing Wire`;
                    } else if (relayOutputs.length !== trackCount || returnInputs.length !== trackCount) {
                        if (tier !== "tier-orange") {
                            tier = "tier-yellow";
                            affiliateAlert = "⚠ Affiliates Sync Required";
                        }
                    } else {
                        const rGen = relayNode.properties?.bound_generation ?? relayNode._ssgBoundGeneration;
                        const retGen = returnNode.properties?.bound_generation ?? returnNode._ssgBoundGeneration;
                        if ((rGen !== undefined && rGen < masterGen) || (retGen !== undefined && retGen < masterGen)) {
                            if (tier !== "tier-orange") {
                                tier = "tier-yellow";
                                affiliateAlert = "⚠ Affiliates Desync (Pending Sync)";
                            }
                        }
                    }
                }
            } else {
                if (relayNode && relayOutputs.length !== trackCount) {
                    if (tier !== "tier-orange") {
                        tier = "tier-yellow";
                        affiliateAlert = `⚠ Relay [#${getNodeDisplayId(relayNode)}] Sync Required`;
                    }
                }
                if (returnNode && returnInputs.length !== trackCount) {
                    if (tier !== "tier-orange") {
                        tier = "tier-yellow";
                        affiliateAlert = `⚠ Return [#${getNodeDisplayId(returnNode)}] Sync Required`;
                    }
                }
            }

            const extraFocus = [];
            if (relayNode) extraFocus.push({ label: "Focus Relay", node: relayNode });
            if (returnNode) extraFocus.push({ label: "Focus Return", node: returnNode });

            const hasPair = !!(relayNode || returnNode);

            gates.push({
                id: chanId,
                catKey: "gates",
                display: resolveCustomDisplay(masterGateNode, cleanBase),
                node: masterGateNode,
                masterFocusLabel: "Focus Gate",
                extraFocus: extraFocus,
                isEditing: isEditing,
                tracks: record.tracks || [],
                badgeText: isInjecting ? "INJECT" : "BYPASS",
                badgeClass: isInjecting ? "ssg-hud-badge-active" : "ssg-hud-badge-bypass",
                tierClass: tier,
                isHighlighted: isHigh,
                bypassMode: resolveStandardNodeBypassMode(masterGateNode),
                affiliateAlert: affiliateAlert,
                canSpawnRx: !hasPair,
                isPairSpawned: hasPair,
                onSpawnRx: (e) => spawnBoundGatePair(cleanBase, app, e),
                onToggleState: () => {
                    if (masterGateNode) {
                        if (injectW) {
                            injectW.value = !injectW.value;
                            masterGateNode.properties.injection_loop = injectW.value;
                            if (typeof injectW.callback === "function") injectW.callback(injectW.value);
                        } else {
                            masterGateNode.properties.injection_loop = !masterGateNode.properties.injection_loop;
                        }
                        forceNetworkUpdate(app);
                    }
                },
                onToggleSchema: () => {
                    if (masterGateNode) {
                        const lockBtn = findSchemaToggleWidget(masterGateNode);
                        if (lockBtn && typeof lockBtn.callback === "function") lockBtn.callback();
                    }
                }
            });
        }
    }

    for (const n of allGraphNodes) {
        if (!n || n.type !== "SSGSmartVault") continue;

        const chanId = n.properties?.channel_id || n.properties?.vault_id || "SSG_Vault";
        const flushW = n.widgets?.find(w => w.name === "flush_switch");
        const cacheW = n.widgets?.find(w => w.name === "cache_switch");

        const isPlayback = cacheW ? cacheW.value === true : false;
        const isFlush = flushW ? flushW.value === true : true;
        const isHigh = isChannelHighlighted(chanId);

        let badgeText = "BUFFER 🟣";
        let badgeClass = "ssg-hud-badge-buffer";

        if (isPlayback) {
            badgeText = "PLAYBACK ⚡";
            badgeClass = "ssg-hud-badge-playback";
        } else if (!isFlush) {
            badgeText = "FROZEN ❄";
            badgeClass = "ssg-hud-badge-frozen";
        }

        const tierClass = getNodeDiagnosticTier(n);

        vaults.push({
            id: chanId,
            catKey: "vaults",
            display: resolveCustomDisplay(n, chanId),
            node: n,
            masterFocusLabel: "Focus Vault",
            extraFocus: [],
            isEditing: false,
            badgeText: badgeText,
            badgeClass: badgeClass,
            tierClass: tierClass,
            isHighlighted: isHigh,
            bypassMode: resolveStandardNodeBypassMode(n),
            canSpawnRx: false,
            onToggleState: () => {
                if (cacheW && flushW) {
                    if (isPlayback) {
                        cacheW.value = false;
                        flushW.value = true;
                    } else if (isFlush) {
                        cacheW.value = false;
                        flushW.value = false;
                    } else {
                        cacheW.value = true;
                        flushW.value = false;
                    }
                    if (typeof cacheW.callback === "function") cacheW.callback(cacheW.value);
                    if (typeof flushW.callback === "function") flushW.callback(flushW.value);
                    forceNetworkUpdate(app);
                }
            },
            onToggleSchema: () => {
                const lockBtn = findSchemaToggleWidget(n);
                if (lockBtn && typeof lockBtn.callback === "function") lockBtn.callback();
            }
        });
    }

    for (const [socketChanId, record] of Object.entries(socketRegistry)) {
        if (!record || !record.node) continue;
        const sNode = record.node;
        const modId = record.module_id || sNode.properties?.module_id;
        const schema = modId && window.SSG_ModuleRegistry ? window.SSG_ModuleRegistry[modId] : null;

        const attachedModNode = findAttachedModuleNode(socketChanId, modId, allGraphNodes);
        const hasModuleActive = Boolean(attachedModNode) || checkSocketHasModule(socketChanId, modId, allGraphNodes);

        let displayTitle = socketChanId;
        const customTitle = attachedModNode?.properties?.hud_custom_title || sNode.properties?.hud_custom_title;

        if (customTitle) {
            displayTitle = sanitizeAndTruncateText(customTitle, 16);
        } else if (schema?.display_name) {
            displayTitle = sanitizeAndTruncateText(schema.display_name, 16);
        } else if (modId && modId !== "Select Module..." && modId !== "No Modules Found") {
            displayTitle = sanitizeAndTruncateText(modId.replace(/^ssg_module_/, ""), 16);
        }

        const isHigh = isChannelHighlighted(socketChanId);

        let tierClass = (sNode._isEditMode || sNode.properties?.is_editing) ? "tier-yellow" : "tier-nominal";
        let alertText = null;

        if (!modId || modId === "Select Module..." || modId === "No Modules Found") {
            tierClass = "tier-yellow";
        } else if (!hasModuleActive) {
            tierClass = "tier-orange";
            alertText = "✖ Vacant Bay (Companion Module Missing)";
        } else if (sNode._isEditMode || sNode.properties?.is_editing) {
            tierClass = "tier-yellow";
            alertText = "⚠ Schema Unlocked";
        }

        const isTransceiver = isTransceiverModule(modId);

        const busLane = sNode.properties?.bus_lane ?? record.bus_lane ?? 1;
        const busRole = sNode.properties?.bus_role ?? record.bus_role ?? "ACTIVE";
        const partnerId = sNode.properties?.router_partner_id ?? record.router_partner_id ?? null;

        let hasBusCollision = false;

        const cleanModKey = (modId || "").toLowerCase().replace(/^ssg_module_/, "").replace(/^ssg_/, "").replace(/_/g, "");
        const isCollisionExempt = cleanModKey.includes("moneyshot") || cleanModKey.includes("mugshot");

        if (hasModuleActive && busLane !== 0 && !isCollisionExempt) {
            for (const [otherChanId, otherRec] of Object.entries(socketRegistry)) {
                if (otherChanId === socketChanId || !otherRec?.node) continue;
                const otherNode = otherRec.node;
                const otherModId = otherRec.module_id || otherNode.properties?.module_id;
                if (!otherModId) continue;

                const sameModule = isSameModuleType(modId, otherModId);
                const otherLane = otherNode.properties?.bus_lane ?? otherRec.bus_lane ?? 1;
                const otherRole = otherNode.properties?.bus_role ?? otherRec.bus_role ?? "ACTIVE";

                if (otherLane === 0) continue;

                if (sameModule && otherLane === busLane) {
                    const isCoupledPair = (partnerId === otherChanId) || (otherNode.properties?.router_partner_id === socketChanId);
                    const isArbitrated = isCoupledPair && (
                        (busRole === "ACTIVE" && otherRole === "SHADOW") ||
                        (busRole === "SHADOW" && otherRole === "ACTIVE")
                    );

                    if (!isArbitrated) {
                        hasBusCollision = true;
                        break;
                    }
                }
            }
        }

        if (hasBusCollision) {
            tierClass = "tier-orange";
            alertText = `⚠ Bus Collision: Duplicate ${displayTitle} on Lane ${busLane}`;
        }

        const activeModNode = attachedModNode || allGraphNodes.find(n =>
            n && (n.properties?.target_socket === socketChanId || n.widgets?.find(w => w.name === "target_socket")?.value === socketChanId)
        );
        const socketState = inspectSocketBypassAndBadges(sNode, activeModNode);
        if (typeof window.SSG_applyHardBypassVisualState === "function") {
            window.SSG_applyHardBypassVisualState(sNode, socketState.isHardBypassed);
            if (activeModNode) {
                window.SSG_applyHardBypassVisualState(activeModNode, socketState.isHardBypassed);
            }
        }

        sockets.push({
            id: socketChanId,
            catKey: "sockets",
            display: displayTitle,
            moduleId: modId,
            node: sNode,
            attachedNode: activeModNode || attachedModNode,
            masterFocusLabel: "Focus Socket",
            extraFocus: (activeModNode || attachedModNode) ? [{ label: "Focus Module", node: activeModNode || attachedModNode }] : [],
            isEditing: false,
            badgeText: null,
            tierClass: tierClass,
            isHighlighted: isHigh,
            affiliateAlert: alertText,
            isSocket: true,
            isBypassed: Boolean(socketState.bypassMode),
            bypassMode: socketState.bypassMode,
            visibleModeBadges: socketState.visibleBadges,
            softBypassToggle: socketState.softBypassToggle,
            isTransceiver: isTransceiver,
            busLane: busLane,
            busRole: busRole,
            partnerId: partnerId,
            hasBusCollision: hasBusCollision,
            canSpawnRx: false,
            canSpawnModule: !hasModuleActive && !!modId && modId !== "Select Module..." && modId !== "No Modules Found",
            isModuleSpawned: hasModuleActive,
            onSpawnModule: (e) => spawnBoundModule(socketChanId, modId, app, e),
            onCycleBus: () => {
                const nextLane = busLane === 0 ? 1 : (busLane % 5) + 1;
                if (typeof sNode.setBusLane === "function") {
                    sNode.setBusLane(nextLane, true);
                } else {
                    sNode.properties.bus_lane = nextLane;
                }
                forceNetworkUpdate(app);
            }
        });
    }

    for (const n of allGraphNodes) {
        if (!n || (n.type !== "SSGSmartTag" && n.comfyClass !== "SSGSmartTag")) continue;

        const tagW = n.widgets?.find(w => w.name === "tag_name" || w.name === "tag");
        const typeW = n.widgets?.find(w => w.name === "type_override");

        const rawText = tagW ? tagW.value : (n.properties?.tag_name || n.title || "Tag");
        const tagTitle = sanitizeAndTruncateText(rawText || "Tag", 16);
        const tagId = `SSG_Tag_${n.id}`;

        const isHigh = isChannelHighlighted(tagId);
        const typeVal = typeW?.value || "*";
        const tier = getTagDiagnosticTier(n, app);

        tags.push({
            id: tagId,
            catKey: "tags",
            display: tagTitle,
            node: n,
            isTag: true,
            badgeText: typeVal !== "AUTO" && typeVal !== "*" ? typeVal : null,
            badgeClass: "ssg-hud-badge-active",
            tierClass: tier,
            isHighlighted: isHigh,
            bypassMode: resolveStandardNodeBypassMode(n),
            canSpawnRx: false
        });
    }

    const pipelineRankMap = computePipelineOrderMap(allGraphNodes, app);
    const orderedPipes = orderCategoryItems(pipes, pipelineRankMap, customRowOrder.pipes);
    const orderedRouters = orderCategoryItems(routers, pipelineRankMap, customRowOrder.routers);
    const orderedGates = orderCategoryItems(gates, pipelineRankMap, customRowOrder.gates);
    const orderedVaults = orderCategoryItems(vaults, pipelineRankMap, customRowOrder.vaults);
    const orderedSockets = orderCategoryItems(sockets, pipelineRankMap, customRowOrder.sockets);
    const orderedTags = orderCategoryItems(tags, pipelineRankMap, customRowOrder.tags);

    const hudDragState = { catKey: null, draggedId: null };

    function buildCategory(title, items, catKey) {
        if (!items || items.length === 0) return;

        const isCollapsed = collapsedCategories.has(catKey);

        const catDiv = document.createElement("div");
        catDiv.className = "ssg-hud-category";

        const catTitle = document.createElement("div");
        catTitle.className = "ssg-hud-cat-title";
        catTitle.innerHTML = `<span>${title} (${items.length})</span><span class="ssg-hud-cat-arrow ${isCollapsed ? "" : "open"}">▶</span>`;

        const catContent = document.createElement("div");
        catContent.className = "ssg-hud-cat-content";
        catContent.style.display = isCollapsed ? "none" : "flex";

        catTitle.onclick = () => {
            if (collapsedCategories.has(catKey)) {
                collapsedCategories.delete(catKey);
            } else {
                collapsedCategories.add(catKey);
            }
            saveCollapsedCategories(app);
            renderHUDContent(app);
        };

        catDiv.appendChild(catTitle);

        const categoryItemIds = items.map(it => String(it.id));

        items.forEach(item => {
            const bypassMode = item.bypassMode || null;
            const isRowBypassed = Boolean(bypassMode);
            const rowClasses = [
                "ssg-hud-channel-row",
                item.tierClass || "tier-nominal",
                item.isHighlighted ? "highlighted" : "",
                isRowBypassed ? "is-bypassed" : "",
                bypassMode === "hard" ? "is-hard-bypassed" : "",
                bypassMode === "soft" ? "is-soft-bypassed" : ""
            ].filter(Boolean).join(" ");

            const row = document.createElement("div");
            row.className = rowClasses;

            const header = document.createElement("div");
            header.className = "ssg-hud-channel-header";

            const leftSec = document.createElement("div");
            leftSec.className = "ssg-hud-header-left";

            const dragHandle = createRowDragHandle();
            leftSec.appendChild(dragHandle);

            const nameSpan = document.createElement("span");
            nameSpan.className = "ssg-hud-row-title";
            nameSpan.textContent = formatNodeLabel(item.display, item.node);
            nameSpan.title = `ID: ${item.id}`;
            leftSec.appendChild(nameSpan);

            const rightSec = document.createElement("div");
            rightSec.className = "ssg-hud-header-right";

            if (item.badgeText) {
                const badge = document.createElement("span");
                badge.className = `ssg-hud-status-badge ${item.badgeClass}`;
                badge.textContent = item.badgeText;
                if (typeof item.onToggleState === "function") {
                    badge.title = "Click to toggle state";
                    badge.onclick = (e) => {
                        e.stopPropagation();
                        item.onToggleState();
                        renderHUDContent(app);
                    };
                }
                rightSec.appendChild(badge);
            }

            if (item.canSpawnRx && typeof item.onSpawnRx === "function") {
                const spawnBtn = document.createElement("span");
                spawnBtn.className = "ssg-hud-spawn-btn";
                spawnBtn.textContent = "RX";
                spawnBtn.title = "Spawn receiver node bound to this channel under cursor";
                spawnBtn.onclick = (e) => {
                    e.stopPropagation();
                    item.onSpawnRx(e);
                };
                rightSec.appendChild(spawnBtn);
            } else if (item.isPairSpawned) {
                const lockedBtn = document.createElement("span");
                lockedBtn.className = "ssg-hud-spawn-btn disabled";
                lockedBtn.textContent = "RX";
                lockedBtn.title = "Relay & Return pair already active on canvas (Limit 1 pair per Gate)";
                rightSec.appendChild(lockedBtn);
            } else if (item.isSocket) {
                if (item.canSpawnModule && item.moduleId && typeof item.onSpawnModule === "function") {
                    const spawnModBtn = document.createElement("span");
                    spawnModBtn.className = "ssg-hud-spawn-btn";
                    spawnModBtn.textContent = "MOD";
                    spawnModBtn.title = "Spawn companion module appliance under cursor";
                    spawnModBtn.onclick = (e) => {
                        e.stopPropagation();
                        item.onSpawnModule(e);
                    };
                    rightSec.appendChild(spawnModBtn);
                } else if (item.isModuleSpawned) {
                    const badgeList = Array.isArray(item.visibleModeBadges)
                        ? item.visibleModeBadges
                        : [];

                    if (badgeList.length > 0) {
                        const clusterWrap = document.createElement("div");
                        clusterWrap.className = "ssg-hud-badge-cluster";

                        badgeList.forEach(modeBadgeData => {
                            if (!modeBadgeData || !modeBadgeData.text) return;

                            const mBadge = document.createElement("span");
                            mBadge.className = "ssg-hud-bus-btn";
                            mBadge.textContent = String(modeBadgeData.text || "");
                            if (modeBadgeData.color) {
                                mBadge.style.color = modeBadgeData.color;
                            }
                            if (modeBadgeData.bgColor) {
                                mBadge.style.backgroundColor = modeBadgeData.bgColor;
                            }
                            if (modeBadgeData.title) {
                                mBadge.title = modeBadgeData.title;
                            }

                            mBadge.onclick = (e) => {
                                e.stopPropagation();
                                if (modeBadgeData.type === "toggle" && typeof modeBadgeData.onToggle === "function") {
                                    modeBadgeData.onToggle();
                                } else if (modeBadgeData.type === "cycle" && typeof modeBadgeData.onCycle === "function") {
                                    modeBadgeData.onCycle();
                                } else if (typeof modeBadgeData.onClick === "function") {
                                    modeBadgeData.onClick();
                                }
                                if (window.SSG_updateHUDState) {
                                    window.SSG_updateHUDState(app);
                                }
                            };
                            clusterWrap.appendChild(mBadge);
                        });

                        rightSec.appendChild(clusterWrap);
                    }

                    if (item.busLane !== undefined && item.isModuleSpawned) {
                        const busBtn = buildBusPillButton(item, app, () => renderHUDContent(app));
                        rightSec.appendChild(busBtn);
                    }
                }
            }

            let arrow = null;
            if (!item.isSocket && !item.isTag && !title.includes("Vault")) {
                arrow = document.createElement("span");
                arrow.className = "ssg-hud-channel-arrow" + (expandedChannels.has(item.id) ? " open" : "");
                arrow.textContent = "▶";
                rightSec.appendChild(arrow);
            } else if (item.isSocket && item.affiliateAlert) {
                arrow = document.createElement("span");
                arrow.className = "ssg-hud-channel-arrow" + (expandedChannels.has(item.id) ? " open" : "");
                arrow.textContent = "▶";
                rightSec.appendChild(arrow);
            }

            header.appendChild(leftSec);
            header.appendChild(rightSec);

            if (bypassMode === "hard" || bypassMode === "soft") {
                const bypassOverlay = document.createElement("span");
                bypassOverlay.className = `ssg-hud-bypass-overlay ${bypassMode === "hard" ? "bypass-hard" : "bypass-soft"}`;
                bypassOverlay.textContent = bypassMode === "hard" ? "HARD BYPASSED" : "SOFT BYPASSED";
                bypassOverlay.setAttribute("aria-hidden", "true");
                header.appendChild(bypassOverlay);
            }

            wireCategoryRowDrag({
                row,
                handle: dragHandle,
                catKey,
                itemId: item.id,
                dragState: hudDragState,
                getCategoryItemIds: () => categoryItemIds,
                onReorder: (nextOrder) => {
                    saveCustomRowOrder(catKey, nextOrder, app);
                    renderHUDContent(app);
                }
            });

            nameSpan.onclick = (e) => {
                e.stopPropagation();

                if (e.ctrlKey && e.altKey) {
                    e.preventDefault();
                    toggleHardBypass(item, app);
                    return;
                }

                if (e.ctrlKey && !e.altKey) {
                    e.preventDefault();
                    toggleSoftBypass(item, app);
                    return;
                }

                toggleChannelHighlight(item.id);
                renderHUDContent(app);
                syncHaloPulseLoop(app);
                if (app.graph) {
                    app.graph._version = (app.graph._version || 0) + 1;
                    if (typeof app.graph.setDirtyCanvas === "function") app.graph.setDirtyCanvas(true, true);
                }
                if (app.canvas) {
                    app.canvas.setDirty(true, true);
                    if (typeof app.canvas.draw === "function") app.canvas.draw(true, true);
                }
            };

            header.oncontextmenu = (e) => {
                showContextMenu(e, item, app);
            };

            row.appendChild(header);

            if ((!item.isSocket && !item.isTag && !title.includes("Vault")) || (item.isSocket && item.affiliateAlert)) {
                const trackList = document.createElement("div");
                trackList.className = "ssg-hud-track-list";
                trackList.style.display = expandedChannels.has(item.id) ? "flex" : "none";

                if (item.affiliateAlert) {
                    const alertItem = document.createElement("div");
                    alertItem.className = `ssg-hud-track-item ${item.affiliateAlert.startsWith("✖") ? "status-fault" : "status-warning"}`;
                    alertItem.textContent = item.affiliateAlert;
                    trackList.appendChild(alertItem);
                }

                if (item.satelliteAlert) {
                    const satAlertItem = document.createElement("div");
                    satAlertItem.className = "ssg-hud-track-item status-warning";
                    satAlertItem.textContent = item.satelliteAlert;
                    trackList.appendChild(satAlertItem);
                }

                if (item.isEditing) {
                    const warningItem = document.createElement("div");
                    warningItem.className = "ssg-hud-track-item status-warning";
                    warningItem.textContent = "⚠ Schema Unlocked";
                    trackList.appendChild(warningItem);
                } else if (item.tracks && item.tracks.length > 0) {
                    item.tracks.forEach(t => {
                        const trackItem = document.createElement("div");
                        trackItem.className = "ssg-hud-track-item";
                        const cleanName = (t.name || "◦").trim();
                        trackItem.textContent = cleanName.length > 24 ? cleanName.substring(0, 24) : cleanName;
                        trackList.appendChild(trackItem);
                    });
                } else if (!item.isSocket) {
                    const emptyItem = document.createElement("div");
                    emptyItem.className = "ssg-hud-track-item";
                    emptyItem.style.color = "#6b7280";
                    emptyItem.textContent = "No pins assigned";
                    trackList.appendChild(emptyItem);
                }

                if (arrow) {
                    arrow.onclick = (e) => {
                        e.stopPropagation();
                        if (expandedChannels.has(item.id)) {
                            expandedChannels.delete(item.id);
                            arrow.classList.remove("open");
                            trackList.style.display = "none";
                        } else {
                            expandedChannels.add(item.id);
                            arrow.classList.add("open");
                            trackList.style.display = "flex";
                        }
                        reclampHudAfterResize(hudContainer);
                    };
                }

                row.appendChild(trackList);
            }

            catContent.appendChild(row);
        });

        catDiv.appendChild(catContent);
        body.appendChild(catDiv);
    }

    buildCategory("Pipes", orderedPipes, "pipes");
    buildCategory("Routers", orderedRouters, "routers");
    buildCategory("Gates", orderedGates, "gates");
    buildCategory("Vaults", orderedVaults, "vaults");
    buildCategory("Sockets", orderedSockets, "sockets");
    buildCategory("Tags", orderedTags, "tags");

    if (body.children.length === 0) {
        const emptyMsg = document.createElement("div");
        emptyMsg.className = "ssg-hud-empty-msg";
        emptyMsg.textContent = "No active broadcasts";
        body.appendChild(emptyMsg);
    }

    if (isHudVisible) {
        reclampHudAfterResize(hudContainer);
    }
}

function isPack2SmartAssistantAvailable() {
    if (window.SSG_MODULES_INSTALLED === true) return true;
    const regTypes = window.LiteGraph?.registered_node_types;
    return Boolean(regTypes && regTypes["SSGSmartAssistant"]);
}

function isSmartAssistantNodeActive(app) {
    if (typeof window.SSG_isSmartAssistantActive === "function") {
        try {
            return Boolean(window.SSG_isSmartAssistantActive(app));
        } catch (e) {}
    }
    const allNodes = app?.graph ? getAllGraphNodes(app.graph) : [];
    return allNodes.some(n => n && (n.type === "SSGSmartAssistant" || n.comfyClass === "SSGSmartAssistant"));
}

function syncAssistantToggleButton(app) {
    if (!hudContainer) return;
    const headerActions = hudContainer.querySelector(".ssg-hud-header-actions");
    if (!headerActions) return;

    if (!isPack2SmartAssistantAvailable()) {
        if (assistantToggleBtnEl) {
            assistantToggleBtnEl.remove();
            assistantToggleBtnEl = null;
        }
        return;
    }

    if (!assistantToggleBtnEl) {
        const assistantBtn = document.createElement("button");
        assistantBtn.type = "button";
        assistantBtn.className = "ssg-hud-icon-btn";
        assistantBtn.textContent = "A";
        assistantBtn.title = "Toggle SSG Smart Assistant (Zero-VRAM Supervisor)";
        assistantBtn.onclick = (e) => {
            e.stopPropagation();
            if (typeof window.SSG_toggleSmartAssistant === "function") {
                window.SSG_toggleSmartAssistant(app, hudContainer);
            } else if (window.LiteGraph?.registered_node_types?.["SSGSmartAssistant"] && app?.graph) {
                const existing = getAllGraphNodes(app.graph).filter(
                    n => n && (n.type === "SSGSmartAssistant" || n.comfyClass === "SSGSmartAssistant")
                );
                if (existing.length > 0) {
                    existing.forEach(n => app.graph.remove(n));
                    fetch("/ssg/assistant/state", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ active: false })
                    }).catch(() => {});
                } else {
                    const node = window.LiteGraph.createNode("SSGSmartAssistant");
                    if (node) {
                        app.graph.add(node);
                        fetch("/ssg/assistant/state", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ active: true })
                        }).catch(() => {});
                    }
                }
                app.graph.setDirtyCanvas(true, true);
            }
            syncAssistantToggleButton(app);
        };
        assistantToggleBtnEl = assistantBtn;
        if (metersToggleBtnEl && metersToggleBtnEl.parentNode === headerActions) {
            headerActions.insertBefore(assistantToggleBtnEl, metersToggleBtnEl.nextSibling);
        } else {
            headerActions.appendChild(assistantToggleBtnEl);
        }
    }

    const active = isSmartAssistantNodeActive(app);
    assistantToggleBtnEl.classList.toggle("active", active);
    assistantToggleBtnEl.classList.toggle("assistant-active", active);
    assistantToggleBtnEl.setAttribute("aria-pressed", String(active));
}

function normalizeHudShortcut(raw) {
    const cleaned = String(raw || "").trim();
    return cleaned || DEFAULT_HUD_SHORTCUT;
}

function parseHudShortcut(shortcutStr) {
    const raw = normalizeHudShortcut(shortcutStr);
    const tokens = raw.split("+").map(t => t.trim()).filter(Boolean);
    const parsed = { alt: false, ctrl: false, shift: false, meta: false, key: "" };
    for (const tok of tokens) {
        const low = tok.toLowerCase();
        if (low === "alt" || low === "option") parsed.alt = true;
        else if (low === "ctrl" || low === "control") parsed.ctrl = true;
        else if (low === "shift") parsed.shift = true;
        else if (low === "meta" || low === "cmd" || low === "command" || low === "super") parsed.meta = true;
        else parsed.key = low;
    }
    if (!parsed.key) {
        parsed.alt = true;
        parsed.key = "s";
    }
    return parsed;
}

function matchesHudShortcut(e, shortcutStr) {
    const target = e.target;
    const isEditable = Boolean(target && (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
    ));
    const parsed = parseHudShortcut(shortcutStr);
    if (isEditable && !parsed.alt && !parsed.ctrl && !parsed.meta) return false;
    if (Boolean(e.altKey) !== parsed.alt) return false;
    if (Boolean(e.ctrlKey) !== parsed.ctrl) return false;
    if (Boolean(e.shiftKey) !== parsed.shift) return false;
    if (Boolean(e.metaKey) !== parsed.meta) return false;

    const evKey = String(e.key || "").toLowerCase();
    const evCode = String(e.code || "").toLowerCase();
    if (evKey === parsed.key) return true;
    if (parsed.key.length === 1 && evCode === `key${parsed.key}`) return true;
    if (parsed.key.length === 1 && evCode === `digit${parsed.key}`) return true;
    if (parsed.key === "space" && (evKey === " " || evCode === "space")) return true;
    return false;
}

function getAlwaysShowHud(app) {
    const getter = app?.ui?.settings?.getSettingValue;
    if (typeof getter === "function") {
        try {
            const val = getter.call(app.ui.settings, SETTING_ID_ALWAYS_SHOW_HUD);
            if (typeof val === "boolean") return val;
        } catch (_) {}
    }
    return Boolean(alwaysShowHudPref);
}

function getHudShortcut(app) {
    const getter = app?.ui?.settings?.getSettingValue;
    if (typeof getter === "function") {
        try {
            const val = getter.call(app.ui.settings, SETTING_ID_HUD_SHORTCUT);
            if (typeof val === "string" && val.trim()) return normalizeHudShortcut(val);
        } catch (_) {}
    }
    return normalizeHudShortcut(hudShortcutPref);
}

function getEnableFeed(app) {
    const getter = app?.ui?.settings?.getSettingValue;
    if (typeof getter === "function") {
        try {
            const val = getter.call(app.ui.settings, SETTING_ID_ENABLE_FEED);
            if (typeof val === "boolean") return val;
        } catch (_) {}
    }
    return Boolean(enableFeedPref);
}

function syncFeedButtonUI(app = activeHudApp) {
    const enabled = getEnableFeed(app);
    const active = enabled && isMediaFeedOpen();
    setFeedButtonState({
        enabled,
        active,
        tooltip: enabled
            ? (active ? "Hide SSG Media Feed" : "Show SSG Media Feed (Images & Videos)")
            : "SSG Media Feed is disabled. Enable 'Enable SSG Media Feed' in ComfyUI Settings -> SSG Suite -> Smart HUD before using it."
    });
}

function syncHudToggleTooltip(app) {
    if (!hudToggleBtn) return;
    const shortcutLabel = getHudShortcut(app);
    hudToggleBtn.title = `Drag to move · Click to toggle SSG Command Deck (${shortcutLabel}) · Double-click to reset position`;
}

function registerHudComfySettings(app) {
    if (hudSettingsRegistered) return;
    const settingsApi = app?.ui?.settings;
    if (!settingsApi || typeof settingsApi.addSetting !== "function") return;
    hudSettingsRegistered = true;

    try {
        settingsApi.addSetting({
            id: SETTING_ID_ALWAYS_SHOW_HUD,
            name: "Always Show SSG HUD Floating Badge on Canvas",
            category: ["SSG Suite", "Smart HUD", "Always Show SSG HUD Floating Badge on Canvas"],
            type: "boolean",
            defaultValue: false,
            tooltip: "Renders the draggable floating SSG HUD badge on every canvas—including blank canvases and non-SSG workflows—for instant access to the Dispensary, VRAM cleanup, telemetry meters, and docs.",
            onChange(newVal) {
                writeGlobalAlwaysShowHudPref(newVal);
                updateHUDState(app);
            }
        });
    } catch (err) {
        console.warn("[SSG Smart HUD] Failed registering AlwaysShowHud setting:", err);
    }

    try {
        settingsApi.addSetting({
            id: SETTING_ID_HUD_SHORTCUT,
            name: "SSG HUD Toggle Shortcut Key",
            category: ["SSG Suite", "Smart HUD", "SSG HUD Toggle Shortcut Key"],
            type: "text",
            defaultValue: DEFAULT_HUD_SHORTCUT,
            tooltip: "Editable keyboard shortcut to open or close the SSG Command Deck HUD (e.g., Alt+S, Ctrl+Shift+H).",
            onChange(newVal) {
                writeGlobalHudShortcutPref(newVal);
                syncHudToggleTooltip(app);
            }
        });
    } catch (err) {
        console.warn("[SSG Smart HUD] Failed registering HudShortcut setting:", err);
    }

    try {
        settingsApi.addSetting({
            id: SETTING_ID_ENABLE_FEED,
            name: "Enable SSG Media Feed",
            category: ["SSG Suite", "Smart HUD", "Enable SSG Media Feed"],
            type: "boolean",
            defaultValue: false,
            tooltip: "Replaces the need for an external feed with Pack 1's redesigned image + video feed featuring dock edges (bottom/top/left/right), smooth single-axis scrolling, hover video playback with audio control, lightbox previews, and Windows Desktop wallpaper actions. Enabling this confirms you want to use it without accidentally covering another feed.",
            onChange(newVal) {
                writeGlobalEnableFeedPref(newVal);
                setMediaFeedEnabled(Boolean(newVal));
                syncFeedButtonUI(app);
            }
        });
    } catch (err) {
        console.warn("[SSG Smart HUD] Failed registering EnableFeed setting:", err);
    }

    alwaysShowHudPref = getAlwaysShowHud(app);
    hudShortcutPref = getHudShortcut(app);
    enableFeedPref = getEnableFeed(app);
}

function applyHudVisibilityState(app, nextOpen, { persist = true, skipRender = false } = {}) {
    if (app) activeHudApp = app;
    const shouldOpen = Boolean(nextOpen);
    if (persist) {
        writeStoredHudOpen(shouldOpen, app);
    }

    isHudVisible = shouldOpen;

    if (hudToggleBtn) {
        hudToggleBtn.classList.toggle("is-open", isHudVisible);
        hudToggleBtn.setAttribute("aria-pressed", String(isHudVisible));
    }

    if (!hudContainer) {
        syncMetricsPolling(getMetersPollCtx());
        return;
    }

    hudContainer.style.display = isHudVisible ? "flex" : "none";

    if (isHudVisible) {
        if (dispensaryDockEl) {
            refreshDispensaryDock(dispensaryDockEl, app);
        }
        if (!skipRender) {
            renderHUDContent(app);
        }
        applySavedHudPosition(hudContainer);
        reclampHudAfterResize(hudContainer);
    } else {
        closeContextMenu();
    }
    syncMetricsPolling(getMetersPollCtx());
}

function syncScopedHudStateIfNeeded(app, { forceReload = false, skipRender = false } = {}) {
    if (app) activeHudApp = app;
    const targetApp = app || activeHudApp;

    if (!forceReload && !hasWorkflowHudSourceChanged(targetApp)) {
        return false;
    }

    const wasVisible = isHudVisible;
    const { isOpen } = loadScopedHudStateForWorkflow(targetApp);
    initialHudReopenScheduled = false;

    if (hudToggleBtn) {
        applySavedToggleBadgePosition(hudToggleBtn);
    }

    if (hudContainer) {
        hasAppliedInitialHudOpen = true;
        applySavedHudPosition(hudContainer);
        const isContainerDomOpen = Boolean(
            hudContainer.style && hudContainer.style.display && hudContainer.style.display !== "none"
        );
        if (isOpen !== wasVisible || (!isOpen && isContainerDomOpen) || (isOpen && !isContainerDomOpen)) {
            applyHudVisibilityState(targetApp, isOpen, { persist: false, skipRender });
        } else if (isOpen) {
            reclampHudAfterResize(hudContainer);
        }
    } else {
        hasAppliedInitialHudOpen = false;
        isHudVisible = false;
    }

    syncMetricsPolling(getMetersPollCtx());
    return true;
}

function isHudEligible(app) {
    const allNodes = app?.graph ? getAllGraphNodes(app.graph) : [];
    const hasSSGNodes = allNodes.some(n => n && n.type && (n.type.startsWith("SSGSmart") || n.type.startsWith("SSG")));
    return hasSSGNodes || getAlwaysShowHud(app);
}

function scheduleInitialHudReopen(app) {
    if (app) activeHudApp = app;
    const targetApp = app || activeHudApp;
    const targetRoot = resolveWorkflowRootGraph(targetApp);
    if (!targetRoot) return;
    const hydrationEngine = (typeof window !== "undefined" && window.SSG_HydrationEngine) || SSG_HydrationEngine;
    if (hydrationEngine?.isHydratingCanvas(targetRoot, targetApp)) return;

    if (hasWorkflowHudSourceChanged(targetApp)) {
        syncScopedHudStateIfNeeded(targetApp);
    }
    if (hasAppliedInitialHudOpen || initialHudReopenScheduled || readStoredHudOpen(targetApp) !== true) return;
    initialHudReopenScheduled = true;

    const run = () => {
        initialHudReopenScheduled = false;
        if (hasAppliedInitialHudOpen) return;
        const runApp = app || activeHudApp;
        const runRoot = resolveWorkflowRootGraph(runApp);
        if (!runRoot) return;
        const runHydrationEngine = (typeof window !== "undefined" && window.SSG_HydrationEngine) || SSG_HydrationEngine;
        if (runHydrationEngine?.isHydratingCanvas(runRoot, runApp)) return;

        if (runRoot !== targetRoot || hasWorkflowHudSourceChanged(runApp)) {
            syncScopedHudStateIfNeeded(runApp);
        }
        if (readStoredHudOpen(runApp) !== true) {
            hasAppliedInitialHudOpen = true;
            return;
        }
        if (!hudContainer) {
            if (!isHudEligible(runApp)) return;
            hasAppliedInitialHudOpen = true;
            updateHUDState(runApp);
            if (!hudContainer) {
                hasAppliedInitialHudOpen = false;
                return;
            }
        }
        hasAppliedInitialHudOpen = true;
        if (!isHudVisible) {
            applyHudVisibilityState(runApp, true, { persist: false });
        }
    };

    if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(run);
    } else {
        queueMicrotask(run);
    }
}

export function toggleHUD(app, forceState = null) {
    if (app) activeHudApp = app;
    if (!hudContainer) return;

    if (hasWorkflowHudSourceChanged(app)) {
        syncScopedHudStateIfNeeded(app);
    }

    const nextOpen = forceState !== null ? Boolean(forceState) : !isHudVisible;
    applyHudVisibilityState(app, nextOpen, { persist: true });
}

export function updateHUDState(app) {
    if (app) activeHudApp = app;
    const hydrationEngine = (typeof window !== "undefined" && window.SSG_HydrationEngine) || SSG_HydrationEngine;
    if (app?.graph && hydrationEngine?.isHydratingCanvas(app.graph, app)) {
        hydrationEngine.requestCoalescedRefresh(
            app.graph,
            { network: false, hud: true, dropdowns: false },
            app
        );
        return;
    }

    createHUDStyles();
    syncActiveCanvasGlobals(app);
    syncScopedHudStateIfNeeded(app);

    const shouldShowHud = isHudEligible(app);

    if (!shouldShowHud) {
        stopMetricsPolling(metersState);
        if (hudToggleBtn) {
            hudToggleBtn.remove();
            hudToggleBtn = null;
        }
        if (hudContainer) {
            hudContainer.remove();
            hudContainer = null;
        }
        dispensaryDockEl = null;
        dispensaryToggleBtnEl = null;
        metersBarEl = null;
        metersToggleBtnEl = null;
        showIdsToggleBtnEl = null;
        assistantToggleBtnEl = null;
        metersState.meterCells = null;
        closeContextMenu();
        isHudVisible = false;
        hasAppliedInitialHudOpen = false;
        return;
    }

    if (!hudToggleBtn) {
        hudToggleBtn = document.createElement("button");
        hudToggleBtn.type = "button";
        hudToggleBtn.className = `ssg-hud-toggle-btn${isHudVisible ? " is-open" : ""}`;
        hudToggleBtn.setAttribute("aria-pressed", String(isHudVisible));
        syncHudToggleTooltip(app);
        hudToggleBtn.innerHTML = `
            <span class="ssg-hud-toggle-led" aria-hidden="true"></span>
            <svg class="ssg-hud-toggle-emblem" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="8" cy="8" r="4.5"></circle>
                <line x1="8" y1="1.2" x2="8" y2="3.4"></line>
                <line x1="8" y1="12.6" x2="8" y2="14.8"></line>
                <line x1="1.2" y1="8" x2="3.4" y2="8"></line>
                <line x1="12.6" y1="8" x2="14.8" y2="8"></line>
                <circle cx="8" cy="8" r="1" fill="currentColor" stroke="none"></circle>
            </svg>
            <span class="ssg-hud-toggle-label">SSG HUD</span>
            <span class="ssg-hud-toggle-grip" aria-hidden="true">⋮⋮</span>
        `;
        document.body.appendChild(hudToggleBtn);
        makeToggleBadgeDraggable(hudToggleBtn, app);
        applySavedToggleBadgePosition(hudToggleBtn);
        fetchGlobalTogglePositionOnce();
    }

    if (!hudContainer) {
        hudContainer = document.createElement("div");
        hudContainer.className = "ssg-hud-container";
        hudContainer.style.display = "none";

        const header = document.createElement("div");
        header.className = "ssg-hud-header";
        header.ondblclick = (e) => {
            if (e.target.closest("input, button")) return;
            hudContainer.style.left = "";
            hudContainer.style.right = "";
            hudContainer.style.top = "";
            if (hudContainer.dataset) {
                delete hudContainer.dataset.ssgAutoClamped;
            }
            resetHudPosition(app);
            reclampHudAfterResize(hudContainer);
        };

        const title = document.createElement("span");
        title.className = "ssg-hud-title";
        const v = getCachedSuiteVersion();
        title.textContent = v ? `SSG COMMAND DECK v${v}` : "SSG COMMAND DECK";

        const headerActions = document.createElement("div");
        headerActions.className = "ssg-hud-header-actions";

        const dispensaryToggleBtn = document.createElement("button");
        dispensaryToggleBtn.type = "button";
        dispensaryToggleBtn.className = `ssg-hud-icon-btn${isDispensaryVisible ? " active" : ""}`;
        dispensaryToggleBtn.textContent = "D";
        dispensaryToggleBtn.title = "Toggle Node Dispensary Dock";
        dispensaryToggleBtn.setAttribute("aria-pressed", String(isDispensaryVisible));
        dispensaryToggleBtn.onclick = (e) => {
            e.stopPropagation();
            saveDispensaryVisible(!isDispensaryVisible, app);
            syncScopedHudToggleDom();
            reclampHudAfterResize(hudContainer);
        };
        dispensaryToggleBtnEl = dispensaryToggleBtn;

        const metersToggleBtn = document.createElement("button");
        metersToggleBtn.type = "button";
        metersToggleBtn.className = `ssg-hud-icon-btn${isMetersVisible ? " active" : ""}`;
        metersToggleBtn.textContent = "%";
        metersToggleBtn.title = "Toggle System Telemetry Meters";
        metersToggleBtn.setAttribute("aria-pressed", String(isMetersVisible));
        metersToggleBtn.onclick = (e) => {
            e.stopPropagation();
            saveMetersVisible(!isMetersVisible, app);
            syncScopedHudToggleDom();
            syncMetricsPolling(getMetersPollCtx());
            reclampHudAfterResize(hudContainer);
        };
        metersToggleBtnEl = metersToggleBtn;

        const showIdsBtn = document.createElement("button");
        showIdsBtn.type = "button";
        showIdsBtn.className = `ssg-hud-icon-btn${isShowNodeIdsEnabled ? " active" : ""}`;
        showIdsBtn.innerHTML = "#";
        showIdsBtn.title = "Toggle Native Node IDs (#ID): Displays IDs across channels, receivers, and telemetry";
        showIdsBtn.setAttribute("aria-pressed", String(isShowNodeIdsEnabled));
        showIdsBtn.onclick = (e) => {
            e.stopPropagation();
            saveShowNodeIds(!isShowNodeIdsEnabled, app);
            syncScopedHudToggleDom();
            renderHUDContent(app);
        };
        showIdsToggleBtnEl = showIdsBtn;

        const helpBtn = document.createElement("button");
        helpBtn.type = "button";
        helpBtn.className = "ssg-hud-help-btn";
        helpBtn.innerHTML = "?";
        helpBtn.title = "Open Documentation & Manual Deck";
        helpBtn.onclick = (e) => {
            e.stopPropagation();
            openDocsModal(updateHUDTitleDisplay);
        };

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "ssg-hud-close-btn";
        closeBtn.innerHTML = "&times;";
        closeBtn.title = "Close HUD";
        closeBtn.onclick = () => toggleHUD(app, false);

        headerActions.appendChild(dispensaryToggleBtn);
        headerActions.appendChild(metersToggleBtn);
        headerActions.appendChild(showIdsBtn);
        headerActions.appendChild(helpBtn);
        headerActions.appendChild(closeBtn);

        header.appendChild(title);
        header.appendChild(headerActions);

        metersBarEl = buildMetersBar({ state: metersState, isMetersVisible });

        const body = document.createElement("div");
        body.className = "ssg-hud-body";

        const crtTimer = buildCrtTimerBezel(
            (freshMetrics) => {
                if (freshMetrics && typeof freshMetrics === "object") {
                    metersState.latestMetrics = freshMetrics;
                    updateHudMetersDisplay(metersState.latestMetrics, metersState);
                } else {
                    fetchHudMetricsNow(metersState);
                }
            },
            {
                onToggleFeed: () => toggleMediaFeed(),
                onOpenFeedSettings: () => openFeedSettingsModal()
            }
        );
        const dispensary = buildDispensaryDock(app);
        dispensary.classList.toggle("hidden", !isDispensaryVisible);
        dispensaryDockEl = dispensary;

        hudContainer.appendChild(header);
        hudContainer.appendChild(metersBarEl);
        hudContainer.appendChild(body);
        hudContainer.appendChild(crtTimer);
        hudContainer.appendChild(dispensary);

        document.body.appendChild(hudContainer);
        makeDraggable(hudContainer, header);
        applySavedHudPosition(hudContainer);

        if (!getCachedSuiteVersion()) {
            fetchSuiteMetadata().then(data => {
                if (data?.version) updateHUDTitleDisplay();
            });
        }
    }

    if (dispensaryDockEl) {
        refreshDispensaryDock(dispensaryDockEl, app);
    }
    if (isHudVisible) {
        renderHUDContent(app);
    }
    syncAssistantToggleButton(app);
    syncMasterResetCluster(getMasterResetCtx());
    syncFeedButtonUI(app);
    syncMetricsPolling(getMetersPollCtx());
    scheduleInitialHudReopen(app);
}

window.SSG_updateHUDState = updateHUDState;

export function initSmartHUD(app) {
    activeHudApp = app;
    if (typeof window !== "undefined") {
        window.SSG_HydrationEngine = SSG_HydrationEngine;
    }
    registerHudComfySettings(app);
    syncScopedHudStateIfNeeded(app, { forceReload: true });

    window.addEventListener("keydown", (e) => {
        if (isPack2ModulesInstalled() && !masterResetState.masterResetConfirmOverlayEl) {
            if (isMasterResetChordHeld(e)) {
                syncMasterResetCluster(getMasterResetCtx());
                setMasterResetArmed(true, getMasterResetCtx());
            } else if (masterResetState.isMasterResetArmed) {
                setMasterResetArmed(false, getMasterResetCtx());
            }
        }
        if (matchesHudShortcut(e, getHudShortcut(app))) {
            const allNodes = app?.graph ? getAllGraphNodes(app.graph) : [];
            const hasSSGNodes = allNodes.some(n => n && n.type && (n.type.startsWith("SSGSmart") || n.type.startsWith("SSG")));
            if (hasSSGNodes || getAlwaysShowHud(app)) {
                e.preventDefault();
                if (!hudContainer) {
                    updateHUDState(app);
                }
                toggleHUD(app);
            }
        }
    });

    window.addEventListener("keyup", (e) => {
        if (!isMasterResetChordHeld(e) || !isPack2ModulesInstalled()) {
            setMasterResetArmed(false, getMasterResetCtx());
        }
    });

    window.addEventListener("blur", () => {
        setMasterResetArmed(false, getMasterResetCtx());
    });

    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            setMasterResetArmed(false, getMasterResetCtx());
        }
        syncMetricsPolling(getMetersPollCtx());
    });

    window.addEventListener("ssg:modules_ready", () => {
        syncAssistantToggleButton(app);
        syncMasterResetCluster(getMasterResetCtx());
        if (dispensaryDockEl) {
            refreshDispensaryDock(dispensaryDockEl, app);
        }
    });

    window.addEventListener("ssg:brb_unlocked", () => {
        if (dispensaryDockEl) {
            refreshDispensaryDock(dispensaryDockEl, app);
        }
    });

    window.addEventListener("ssg:assistant_state_changed", () => {
        syncAssistantToggleButton(app);
    });

    window.addEventListener("ssg:canvas_switched", () => {
        syncScopedHudStateIfNeeded(app, { forceReload: true });
        updateHUDState(app);
        installCanvasHaloRenderer(app);
        syncHaloPulseLoop(app);
    });

    window.addEventListener("resize", () => {
        if (hudToggleBtn && cachedTogglePosition) {
            applySavedToggleBadgePosition(hudToggleBtn);
        }
        if (hudContainer && isHudVisible) {
            applySavedHudPosition(hudContainer);
            reclampHudAfterResize(hudContainer);
        }
    });

    installCanvasHaloRenderer(app);
    initCrtExecutionTelemetry(app, api);
    initMediaFeed(app, api, {
        enabled: getEnableFeed(app),
        onStateChange: () => syncFeedButtonUI(app)
    });
    fetchGlobalTogglePositionOnce();
    fetchSuiteMetadata();
    if (getAlwaysShowHud(app)) {
        updateHUDState(app);
    }
    scheduleInitialHudReopen(app);
}