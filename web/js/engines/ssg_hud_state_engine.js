// ==========================================================================
// SSG COMMAND DECK — PER-WORKFLOW HUD STATE STORE (graph.extra.ssg_hud)
// File: /web/js/engines/ssg_hud_state_engine.js
// ==========================================================================

export const GRAPH_EXTRA_HUD_KEY = "ssg_hud";

export const DEFAULT_WORKFLOW_HUD_STATE = Object.freeze({
    isOpen: false,
    position: null,
    collapsedCategories: Object.freeze([]),
    customRowOrder: Object.freeze({}),
    showNodeIds: false,
    showMeters: true,
    showDispensary: true
});

export function resolveWorkflowRootGraph(targetOrApp = null) {
    let graph = null;
    if (targetOrApp && typeof targetOrApp === "object") {
        if (targetOrApp.graph && typeof targetOrApp.graph === "object") {
            graph = targetOrApp.graph;
        } else if (
            Array.isArray(targetOrApp._nodes) ||
            Array.isArray(targetOrApp.nodes) ||
            targetOrApp.links !== undefined ||
            targetOrApp.extra !== undefined ||
            typeof targetOrApp.configure === "function" ||
            typeof targetOrApp.serialize === "function"
        ) {
            graph = targetOrApp;
        }
    }
    if (!graph) return null;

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

export function normalizeHudPosition(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    if (
        typeof raw.left === "number" &&
        Number.isFinite(raw.left) &&
        typeof raw.top === "number" &&
        Number.isFinite(raw.top)
    ) {
        return { left: raw.left, top: raw.top };
    }
    return null;
}

export function normalizeCollapsedCategories(raw) {
    const source = raw instanceof Set ? Array.from(raw) : (Array.isArray(raw) ? raw : []);
    const seen = new Set();
    const out = [];
    for (const item of source) {
        if (typeof item !== "string") continue;
        const clean = item.trim();
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean);
    }
    return out;
}

export function normalizeCustomRowOrder(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const clean = {};
    for (const [catKey, ids] of Object.entries(raw)) {
        if (typeof catKey !== "string" || !catKey.trim() || !Array.isArray(ids) || ids.length === 0) {
            continue;
        }
        const seen = new Set();
        const normalizedIds = [];
        for (const id of ids) {
            if (id === null || id === undefined) continue;
            const strId = String(id);
            if (!strId || seen.has(strId)) continue;
            seen.add(strId);
            normalizedIds.push(strId);
        }
        if (normalizedIds.length > 0) {
            clean[catKey.trim()] = normalizedIds;
        }
    }
    return clean;
}

export function normalizeWorkflowHudState(raw) {
    const src = (raw && typeof raw === "object" && !Array.isArray(raw)) ? raw : {};
    return {
        isOpen: typeof src.isOpen === "boolean" ? src.isOpen : DEFAULT_WORKFLOW_HUD_STATE.isOpen,
        position: normalizeHudPosition(src.position),
        collapsedCategories: normalizeCollapsedCategories(src.collapsedCategories),
        customRowOrder: normalizeCustomRowOrder(src.customRowOrder),
        showNodeIds: typeof src.showNodeIds === "boolean" ? src.showNodeIds : DEFAULT_WORKFLOW_HUD_STATE.showNodeIds,
        showMeters: typeof src.showMeters === "boolean" ? src.showMeters : DEFAULT_WORKFLOW_HUD_STATE.showMeters,
        showDispensary: typeof src.showDispensary === "boolean" ? src.showDispensary : DEFAULT_WORKFLOW_HUD_STATE.showDispensary
    };
}

export function readWorkflowHudState(targetOrApp = null) {
    const rootGraph = resolveWorkflowRootGraph(targetOrApp);
    const raw = (rootGraph && rootGraph.extra && typeof rootGraph.extra === "object" && !Array.isArray(rootGraph.extra))
        ? rootGraph.extra[GRAPH_EXTRA_HUD_KEY]
        : null;
    return normalizeWorkflowHudState(raw);
}

export function markGraphHudStateChanged(rootGraph) {
    if (!rootGraph || typeof rootGraph !== "object") return;
    if (typeof rootGraph._version === "number" && Number.isFinite(rootGraph._version)) {
        rootGraph._version += 1;
    } else {
        rootGraph._version = 1;
    }
}

export function writeWorkflowHudState(targetOrApp, patch = {}, { markDirty = true } = {}) {
    const rootGraph = resolveWorkflowRootGraph(targetOrApp);
    const current = readWorkflowHudState(rootGraph);
    const merged = normalizeWorkflowHudState({
        ...current,
        ...(patch && typeof patch === "object" ? patch : {})
    });

    if (!rootGraph) {
        return merged;
    }

    if (!rootGraph.extra || typeof rootGraph.extra !== "object" || Array.isArray(rootGraph.extra)) {
        rootGraph.extra = {};
    }

    rootGraph.extra[GRAPH_EXTRA_HUD_KEY] = merged;

    // Never allow stale legacy canvas_id keys to remain baked into saved workflow JSON
    if ("ssg_canvas_id" in rootGraph.extra) {
        delete rootGraph.extra.ssg_canvas_id;
    }

    if (markDirty) {
        markGraphHudStateChanged(rootGraph);
    }

    return merged;
}

export function updateWorkflowCustomRowOrder(targetOrApp, catKey, orderedIds, options = {}) {
    const cleanCatKey = typeof catKey === "string" ? catKey.trim() : "";
    const current = readWorkflowHudState(targetOrApp);
    if (!cleanCatKey) return current;

    const nextOrder = { ...current.customRowOrder };
    if (Array.isArray(orderedIds) && orderedIds.length > 0) {
        nextOrder[cleanCatKey] = orderedIds.map(String);
    } else {
        delete nextOrder[cleanCatKey];
    }

    return writeWorkflowHudState(targetOrApp, { customRowOrder: nextOrder }, options);
}

export function getWorkflowHudStateFingerprint(targetOrApp = null) {
    const rootGraph = resolveWorkflowRootGraph(targetOrApp);
    const extraRef = (rootGraph && rootGraph.extra && typeof rootGraph.extra === "object")
        ? rootGraph.extra
        : null;
    const hudRef = (extraRef && typeof extraRef[GRAPH_EXTRA_HUD_KEY] === "object")
        ? extraRef[GRAPH_EXTRA_HUD_KEY]
        : null;
    const configureSeq = (rootGraph && typeof rootGraph._ssgConfigureSeq === "number")
        ? rootGraph._ssgConfigureSeq
        : 0;
    return {
        rootGraph,
        extraRef,
        hudRef,
        configureSeq
    };
}
