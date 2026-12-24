// ==========================================================================
// SSG COMMAND DECK — PIPELINE TOPOLOGY ORDERING & DRAG-AND-DROP ENGINE
// File: /web/js/engines/ssg_hud_order_engine.js
// ==========================================================================

import { getGraphLink } from "../ssg_core_utils.js";

function getFiniteCoord(val) {
    const num = Number(val);
    return Number.isFinite(num) ? num : Number.POSITIVE_INFINITY;
}

function getNumericNodeId(node) {
    if (!node || node.id === null || node.id === undefined) return Number.POSITIVE_INFINITY;
    const num = Number(node.id);
    return Number.isFinite(num) ? num : Number.POSITIVE_INFINITY;
}

function getEffectivePosition(node, rootGraph) {
    if (!node) return { x: Number.POSITIVE_INFINITY, y: Number.POSITIVE_INFINITY };
    const x = getFiniteCoord(node.pos?.[0]);
    const y = getFiniteCoord(node.pos?.[1]);

    let g = node.graph;
    const visited = new Set();
    let container = null;
    while (g && g !== rootGraph && !visited.has(g)) {
        visited.add(g);
        const parentNode = g._subgraph_node || g.parent_node || null;
        if (!parentNode) break;
        container = parentNode;
        g = parentNode.graph;
    }

    if (container && container.pos) {
        const cx = getFiniteCoord(container.pos[0]);
        const cy = getFiniteCoord(container.pos[1]);
        if (Number.isFinite(cx) && Number.isFinite(cy)) {
            const innerX = Number.isFinite(x) ? x : 0;
            const innerY = Number.isFinite(y) ? y : 0;
            return { x: cx + (innerX * 0.0001), y: cy + (innerY * 0.0001) };
        }
    }
    return { x, y };
}

function compareNodeMeta(a, b) {
    if (a.x !== b.x) return a.x - b.x;
    if (a.y !== b.y) return a.y - b.y;
    if (a.numId !== b.numId) return a.numId - b.numId;
    return a.strId.localeCompare(b.strId, undefined, { numeric: true, sensitivity: "base" });
}

export function computePipelineOrderMap(allGraphNodes, app) {
    const rankMap = new Map();
    if (!Array.isArray(allGraphNodes) || allGraphNodes.length === 0) return rankMap;

    const rootGraph = app?.graph || null;
    const uniqueNodes = [];
    const nodeToIdx = new Map();
    const graphNodeIdMap = new Map();

    for (const node of allGraphNodes) {
        if (!node || nodeToIdx.has(node)) continue;
        const idx = uniqueNodes.length;
        uniqueNodes.push(node);
        nodeToIdx.set(node, idx);

        const g = node.graph || rootGraph || "__root__";
        let idMap = graphNodeIdMap.get(g);
        if (!idMap) {
            idMap = new Map();
            graphNodeIdMap.set(g, idMap);
        }
        if (node.id !== null && node.id !== undefined) {
            idMap.set(String(node.id), idx);
        }
    }

    const count = uniqueNodes.length;
    const outgoing = Array.from({ length: count }, () => new Set());
    const incoming = Array.from({ length: count }, () => new Set());

    const addEdge = (fromIdx, toIdx) => {
        if (fromIdx === undefined || toIdx === undefined || fromIdx === toIdx) return;
        if (!outgoing[fromIdx].has(toIdx)) {
            outgoing[fromIdx].add(toIdx);
            incoming[toIdx].add(fromIdx);
        }
    };

    const resolveNodeIdxInGraph = (graph, nodeId) => {
        if (nodeId === null || nodeId === undefined) return undefined;
        const strId = String(nodeId);
        const gKey = graph || rootGraph || "__root__";
        const localMap = graphNodeIdMap.get(gKey);
        if (localMap && localMap.has(strId)) return localMap.get(strId);
        if (rootGraph) {
            const rootMap = graphNodeIdMap.get(rootGraph);
            if (rootMap && rootMap.has(strId)) return rootMap.get(strId);
        }
        return undefined;
    };

    // 1. Direct wire links (inputs + outputs for Classic & Nodes 2.0)
    for (let idx = 0; idx < count; idx++) {
        const node = uniqueNodes[idx];
        const hostGraph = node.graph || rootGraph;

        if (Array.isArray(node.inputs)) {
            for (const inp of node.inputs) {
                if (!inp || inp.link === null || inp.link === undefined) continue;
                const link = getGraphLink(hostGraph, inp.link, rootGraph);
                if (link && link.origin_id !== undefined && link.origin_id !== null) {
                    addEdge(resolveNodeIdxInGraph(hostGraph, link.origin_id), idx);
                }
            }
        }
        if (Array.isArray(node.outputs)) {
            for (const out of node.outputs) {
                if (!out || !Array.isArray(out.links)) continue;
                for (const linkId of out.links) {
                    if (linkId === null || linkId === undefined) continue;
                    const link = getGraphLink(hostGraph, linkId, rootGraph);
                    if (link && link.target_id !== undefined && link.target_id !== null) {
                        addEdge(idx, resolveNodeIdxInGraph(hostGraph, link.target_id));
                    }
                }
            }
        }
    }
    // 2. Subgraph Input / Output bridges
    for (let idx = 0; idx < count; idx++) {
        const node = uniqueNodes[idx];
        const sub = node.subgraph || node.inner_graph || node.innerGraph;
        if (!sub) continue;
        const innerIdMap = graphNodeIdMap.get(sub);
        if (!innerIdMap) continue;

        const containerInputs = Array.from(incoming[idx]);
        const containerOutputs = Array.from(outgoing[idx]);
        for (const innerIdx of innerIdMap.values()) {
            const innerNode = uniqueNodes[innerIdx];
            if (!innerNode) continue;
            const t = innerNode.type || "";
            if (t === "GraphInput" || t === "SubgraphInput") {
                for (const predIdx of containerInputs) addEdge(predIdx, innerIdx);
            } else if (t === "GraphOutput" || t === "SubgraphOutput") {
                for (const succIdx of containerOutputs) addEdge(innerIdx, succIdx);
            }
        }
    }

    // 3. SSG wireless Pipe/Router -> Satellite & Gate -> Relay / Return -> Gate-downstream hops
    const broadcastersByChannel = new Map();
    const gatesByBase = new Map();
    const relaysByBase = new Map();
    const returnsByBase = new Map();
    const pushBucket = (map, key, val) => {
        if (!key) return;
        let arr = map.get(key);
        if (!arr) {
            arr = [];
            map.set(key, arr);
        }
        arr.push(val);
    };

    for (let idx = 0; idx < count; idx++) {
        const node = uniqueNodes[idx];
        const t = node.type || node.comfyClass || "";
        if (t === "SSGSmartPipe" || t === "SSGSmartRouter") {
            const ch = node.properties?.channel_id;
            if (ch) pushBucket(broadcastersByChannel, String(ch).trim(), idx);
        } else if (t === "SSGSmartGate") {
            const raw = node.properties?.channel_id || node.widgets?.find(w => w.name === "channel_name")?.value;
            if (raw) pushBucket(gatesByBase, String(raw).trim().replace(/_(TX|RX)$/, ""), idx);
        } else if (t === "SSGSmartGateRelay") {
            const raw = node.properties?.bound_channel || node.properties?.channel_id || node.widgets?.find(w => w.name === "channel")?.value;
            if (raw) pushBucket(relaysByBase, String(raw).trim().replace(/_(TX|RX)$/, ""), idx);
        } else if (t === "SSGSmartGateReturn") {
            const raw = node.properties?.bound_channel || node.properties?.channel_id || node.widgets?.find(w => w.name === "channel")?.value;
            if (raw) pushBucket(returnsByBase, String(raw).trim().replace(/_(TX|RX)$/, ""), idx);
        }
    }

    for (let idx = 0; idx < count; idx++) {
        const node = uniqueNodes[idx];
        const t = node.type || node.comfyClass || "";
        if (t === "SSGSmartSatellite") {
            const bChan = node.properties?.bound_channel || node.widgets?.find(w => w.name === "channel")?.value;
            const txList = bChan ? broadcastersByChannel.get(String(bChan).trim()) : null;
            if (txList) {
                for (const txIdx of txList) addEdge(txIdx, idx);
            }
        }
    }

    for (const [base, gateIdxList] of gatesByBase.entries()) {
        const relayIdxList = relaysByBase.get(base) || [];
        const returnIdxList = returnsByBase.get(base) || [];
        for (const gateIdx of gateIdxList) {
            for (const relayIdx of relayIdxList) addEdge(gateIdx, relayIdx);
            const gateDownstream = Array.from(outgoing[gateIdx]);
            for (const returnIdx of returnIdxList) {
                for (const dsIdx of gateDownstream) {
                    if (dsIdx !== returnIdx && !relayIdxList.includes(dsIdx)) {
                        addEdge(returnIdx, dsIdx);
                    }
                }
            }
        }
    }

    // 4. Deterministic Kahn's topological sort with (X, Y, ID) tie-breaking
    const meta = uniqueNodes.map((node) => {
        const pos = getEffectivePosition(node, rootGraph);
        return { x: pos.x, y: pos.y, numId: getNumericNodeId(node), strId: String(node?.id ?? "") };
    });

    const inDegree = new Int32Array(count);
    const ready = [];
    for (let i = 0; i < count; i++) {
        inDegree[i] = incoming[i].size;
        if (inDegree[i] === 0) ready.push(i);
    }

    const placed = new Uint8Array(count);
    let placedCount = 0;
    let rank = 0;

    while (placedCount < count) {
        let nextIdx = -1;
        if (ready.length > 0) {
            let bestPos = 0;
            for (let i = 1; i < ready.length; i++) {
                if (compareNodeMeta(meta[ready[i]], meta[ready[bestPos]]) < 0) bestPos = i;
            }
            nextIdx = ready[bestPos];
            ready.splice(bestPos, 1);
        } else {
            let bestInDeg = Number.POSITIVE_INFINITY;
            for (let i = 0; i < count; i++) {
                if (placed[i]) continue;
                if (
                    inDegree[i] < bestInDeg ||
                    (inDegree[i] === bestInDeg && (nextIdx === -1 || compareNodeMeta(meta[i], meta[nextIdx]) < 0))
                ) {
                    bestInDeg = inDegree[i];
                    nextIdx = i;
                }
            }
        }
        if (nextIdx === -1) break;
        placed[nextIdx] = 1;
        placedCount++;
        rankMap.set(uniqueNodes[nextIdx], rank++);

        for (const succ of outgoing[nextIdx]) {
            if (placed[succ]) continue;
            inDegree[succ]--;
            if (inDegree[succ] <= 0 && !ready.includes(succ)) {
                ready.push(succ);
            }
        }
    }

    return rankMap;
}

export function orderCategoryItems(items, pipelineRankMap, customOrderIds = null) {
    if (!Array.isArray(items) || items.length <= 1) {
        return Array.isArray(items) ? [...items] : [];
    }

    const pipelineSorted = [...items].sort((a, b) => {
        const rankA = (a.node && pipelineRankMap?.has(a.node)) ? pipelineRankMap.get(a.node) : Number.POSITIVE_INFINITY;
        const rankB = (b.node && pipelineRankMap?.has(b.node)) ? pipelineRankMap.get(b.node) : Number.POSITIVE_INFINITY;
        if (rankA !== rankB) return rankA - rankB;

        const ax = getFiniteCoord(a.node?.pos?.[0]);
        const bx = getFiniteCoord(b.node?.pos?.[0]);
        if (ax !== bx) return ax - bx;

        const ay = getFiniteCoord(a.node?.pos?.[1]);
        const by = getFiniteCoord(b.node?.pos?.[1]);
        if (ay !== by) return ay - by;

        const aId = getNumericNodeId(a.node);
        const bId = getNumericNodeId(b.node);
        if (aId !== bId) return aId - bId;

        return String(a.id || "").localeCompare(String(b.id || ""), undefined, { numeric: true, sensitivity: "base" });
    });

    if (!Array.isArray(customOrderIds) || customOrderIds.length === 0) {
        return pipelineSorted;
    }

    const itemById = new Map();
    for (const item of pipelineSorted) {
        if (item && item.id !== undefined && item.id !== null) {
            itemById.set(String(item.id), item);
        }
    }

    const result = [];
    const placedIds = new Set();
    for (const rawId of customOrderIds) {
        const id = String(rawId);
        if (itemById.has(id) && !placedIds.has(id)) {
            result.push(itemById.get(id));
            placedIds.add(id);
        }
    }

    if (placedIds.size === 0) {
        return pipelineSorted;
    }

    for (let i = 0; i < pipelineSorted.length; i++) {
        const item = pipelineSorted[i];
        const id = String(item.id);
        if (placedIds.has(id)) continue;

        let insertAt = -1;
        for (let p = i - 1; p >= 0; p--) {
            const predId = String(pipelineSorted[p].id);
            const pos = result.findIndex(r => String(r.id) === predId);
            if (pos !== -1) {
                insertAt = pos + 1;
                break;
            }
        }
        if (insertAt === -1) {
            for (let s = i + 1; s < pipelineSorted.length; s++) {
                const succId = String(pipelineSorted[s].id);
                const pos = result.findIndex(r => String(r.id) === succId);
                if (pos !== -1) {
                    insertAt = pos;
                    break;
                }
            }
        }

        if (insertAt === -1) {
            result.push(item);
        } else {
            result.splice(insertAt, 0, item);
        }
        placedIds.add(id);
    }

    return result;
}

export function computeReorderedIds(currentIds, draggedId, targetId, placeAfter) {
    if (!Array.isArray(currentIds) || !draggedId || !targetId || String(draggedId) === String(targetId)) {
        return null;
    }
    const list = currentIds.map(String);
    const fromIdx = list.indexOf(String(draggedId));
    const origTargetIdx = list.indexOf(String(targetId));
    if (fromIdx === -1 || origTargetIdx === -1) return null;

    list.splice(fromIdx, 1);
    const newTargetIdx = list.indexOf(String(targetId));
    if (newTargetIdx === -1) return null;

    const insertIdx = placeAfter ? newTargetIdx + 1 : newTargetIdx;
    list.splice(insertIdx, 0, String(draggedId));

    const unchanged = list.length === currentIds.length && list.every((id, i) => id === String(currentIds[i]));
    return unchanged ? null : list;
}

export function createRowDragHandle() {
    const handle = document.createElement("span");
    handle.className = "ssg-hud-drag-handle";
    handle.title = "Drag to reorder";
    handle.setAttribute("aria-label", "Drag to reorder row");
    handle.innerHTML = `<svg viewBox="0 0 6 10" width="6" height="10" aria-hidden="true"><circle cx="1.5" cy="1.8" r="0.95"/><circle cx="4.5" cy="1.8" r="0.95"/><circle cx="1.5" cy="5" r="0.95"/><circle cx="4.5" cy="5" r="0.95"/><circle cx="1.5" cy="8.2" r="0.95"/><circle cx="4.5" cy="8.2" r="0.95"/></svg>`;
    handle.onclick = (e) => {
        e.stopPropagation();
    };
    return handle;
}

export function wireCategoryRowDrag({ row, handle, catKey, itemId, dragState, getCategoryItemIds, onReorder }) {
    if (!row || !handle) return;

    row.draggable = false;
    row.dataset.ssgCatKey = catKey;
    row.dataset.ssgItemId = String(itemId);

    const clearDropMarkers = () => row.classList.remove("drag-over-top", "drag-over-bottom");
    const enableDrag = () => { row.draggable = true; };
    const disableDrag = () => {
        if (dragState.draggedId !== String(itemId)) row.draggable = false;
    };

    handle.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        enableDrag();
    });
    handle.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        enableDrag();
    });
    handle.addEventListener("pointerup", disableDrag);
    handle.addEventListener("mouseup", disableDrag);
    handle.addEventListener("mouseleave", disableDrag);

    row.addEventListener("dragstart", (e) => {
        if (!row.draggable) {
            e.preventDefault();
            return;
        }
        dragState.catKey = catKey;
        dragState.draggedId = String(itemId);
        row.classList.add("is-dragging-row");
        if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = "move";
            try { e.dataTransfer.setData("text/plain", `${catKey}::${itemId}`); } catch (_) {}
        }
    });

    row.addEventListener("dragend", () => {
        row.draggable = false;
        row.classList.remove("is-dragging-row");
        clearDropMarkers();
        dragState.catKey = null;
        dragState.draggedId = null;
        row.parentElement?.querySelectorAll(".drag-over-top, .drag-over-bottom").forEach((el) => {
            el.classList.remove("drag-over-top", "drag-over-bottom");
        });
    });

    row.addEventListener("dragover", (e) => {
        if (dragState.catKey !== catKey || !dragState.draggedId || dragState.draggedId === String(itemId)) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        const rect = row.getBoundingClientRect();
        const isAfter = (e.clientY - rect.top) >= (rect.height / 2);
        row.classList.toggle("drag-over-bottom", isAfter);
        row.classList.toggle("drag-over-top", !isAfter);
    });

    row.addEventListener("dragleave", (e) => {
        if (!row.contains(e.relatedTarget)) clearDropMarkers();
    });

    row.addEventListener("drop", (e) => {
        if (dragState.catKey !== catKey || !dragState.draggedId || dragState.draggedId === String(itemId)) return;
        e.preventDefault();
        e.stopPropagation();
        const rect = row.getBoundingClientRect();
        const placeAfter = (e.clientY - rect.top) >= (rect.height / 2);
        clearDropMarkers();

        const currentIds = typeof getCategoryItemIds === "function" ? getCategoryItemIds() : [];
        const nextOrder = computeReorderedIds(currentIds, dragState.draggedId, String(itemId), placeAfter);
        dragState.catKey = null;
        dragState.draggedId = null;

        if (nextOrder && typeof onReorder === "function") onReorder(nextOrder);
    });
}
