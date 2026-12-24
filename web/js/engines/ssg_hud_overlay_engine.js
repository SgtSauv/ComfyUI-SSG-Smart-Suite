import { isChannelHighlighted } from "../ssg_core_utils.js";

export const HUD_COLOR_CYAN = "#00e5ff";

const STORAGE_KEY_PURGE_LINKED = "ssg_hud_purge_linked";

let executionStartTime = null;
let crtTimerElement = null;
let crtTimerInterval = null;
let haloPulseRafId = null;
let haloPulseApp = null;
let isPurgeLinked = false;
try {
    isPurgeLinked = localStorage.getItem(STORAGE_KEY_PURGE_LINKED) === "true";
} catch (e) {
    isPurgeLinked = false;
}

function checkNodeMatchesHighlight(node) {
    if (!node) return false;

    if (node.type === "SSGSmartTag" || node.comfyClass === "SSGSmartTag") {
        return isChannelHighlighted(`SSG_Tag_${node.id}`);
    }

    const chProp = node.properties?.channel_id || node.properties?.vault_id;
    if (chProp && isChannelHighlighted(chProp)) {
        return true;
    }

    if (node.type === "SSGSmartGate") {
        const gChan = node.properties?.channel_id || node.widgets?.find(w => w.name === "channel_name")?.value?.trim();
        if (gChan) {
            const cleanBase = gChan.replace(/_(TX|RX)$/, "");
            if (isChannelHighlighted(cleanBase) || isChannelHighlighted(`${cleanBase}_TX`) || isChannelHighlighted(`${cleanBase}_RX`)) {
                return true;
            }
        }
    }

    if (node.type === "SSGSmartGateRelay" || node.type === "SSGSmartGateReturn") {
        const bChan = node.properties?.bound_channel || node.widgets?.find(w => w.name === "channel")?.value;
        if (bChan) {
            const cleanBase = bChan.replace(/_(TX|RX)$/, "");
            if (isChannelHighlighted(cleanBase) || isChannelHighlighted(`${cleanBase}_TX`) || isChannelHighlighted(`${cleanBase}_RX`)) {
                return true;
            }
        }
    }

    if (node.type === "SSGSmartSatellite") {
        const bChan = node.properties?.bound_channel || node.widgets?.find(w => w.name === "channel")?.value;
        if (bChan && isChannelHighlighted(bChan)) {
            return true;
        }
    }

    const targetSockProp = node.properties?.target_socket || (node.type === "SSGSmartSocket" ? node.properties?.channel_id : null);
    if (targetSockProp && isChannelHighlighted(targetSockProp)) {
        return true;
    }

    return false;
}

function drawHalosOnContext(ctx, matchedNodes) {
    ctx.save();
    const time = performance.now() * 0.003;
    const pulseAlpha = 0.55 + (Math.sin(time) * 0.25);

    ctx.strokeStyle = HUD_COLOR_CYAN;
    ctx.shadowColor = HUD_COLOR_CYAN;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 3;

    matchedNodes.forEach(({ node, isSubgraphContainer }) => {
        let x, y, w, h;

        if (typeof node.getBounding === "function") {
            const b = node.getBounding();
            x = b[0];
            y = b[1];
            w = b[2];
            h = b[3];
        } else {
            const titleHeight = (node.flags?.collapsed || !node.title_mode || node.title_mode === (typeof LiteGraph !== "undefined" ? LiteGraph.NORMAL_TITLE : 1))
                ? ((typeof LiteGraph !== "undefined" && LiteGraph.NODE_TITLE_HEIGHT) ? LiteGraph.NODE_TITLE_HEIGHT : 30)
                : 0;
            x = node.pos[0];
            y = node.pos[1] - titleHeight;
            w = node.size[0];
            h = node.flags?.collapsed ? titleHeight : (node.size[1] + titleHeight);
        }

        ctx.globalAlpha = pulseAlpha;

        if (isSubgraphContainer) {
            ctx.setLineDash([6, 4]);
        } else {
            ctx.setLineDash([]);
        }

        ctx.beginPath();
        ctx.roundRect(x - 4, y - 4, w + 8, h + 8, [8]);
        ctx.stroke();

        ctx.setLineDash([]);

        ctx.globalAlpha = 0.95;
        const cornerLen = Math.min(18, w * 0.2);

        // Top-Left
        ctx.beginPath();
        ctx.moveTo(x - 4, y - 4 + cornerLen);
        ctx.lineTo(x - 4, y - 4);
        ctx.lineTo(x - 4 + cornerLen, y - 4);
        ctx.stroke();

        // Top-Right
        ctx.beginPath();
        ctx.moveTo(x + w + 4 - cornerLen, y - 4);
        ctx.lineTo(x + w + 4, y - 4);
        ctx.lineTo(x + w + 4, y - 4 + cornerLen);
        ctx.stroke();

        // Bottom-Left
        ctx.beginPath();
        ctx.moveTo(x - 4, y + h + 4 - cornerLen);
        ctx.lineTo(x - 4, y + h + 4);
        ctx.lineTo(x - 4 + cornerLen, y + h + 4);
        ctx.stroke();

        // Bottom-Right
        ctx.beginPath();
        ctx.moveTo(x + w + 4 - cornerLen, y + h + 4);
        ctx.lineTo(x + w + 4, y + h + 4);
        ctx.lineTo(x + w + 4, y + h + 4 - cornerLen);
        ctx.stroke();

        if (isSubgraphContainer) {
            ctx.font = "bold 9px monospace";
            ctx.fillStyle = HUD_COLOR_CYAN;
            ctx.textAlign = "right";
            ctx.textBaseline = "bottom";
            ctx.fillText("⚡ [SUBGRAPH LINK]", x + w - 2, y - 8);
        }
    });

    ctx.restore();
}

export function renderNetworkHalos(ctx, app) {
    const canvas = app?.canvas;
    if (!canvas) return;

    const activeGraph = canvas.subgraph || canvas.graph || app?.graph;
    if (!activeGraph) return;

    const allNodes = activeGraph._nodes || [];
    if (allNodes.length === 0) return;

    const matchedNodes = [];

    for (const node of allNodes) {
        if (!node) continue;

        try {
            if (checkNodeMatchesHighlight(node)) {
                matchedNodes.push({ node, isSubgraphContainer: false });
                continue;
            }

            const sub = node.subgraph || node.inner_graph;
            if (node.isSubgraph || sub) {
                const innerNodes = sub ? (sub._nodes || sub.nodes || []) : [];
                const hasInternalMatch = innerNodes.some(inNode => inNode && checkNodeMatchesHighlight(inNode));
                if (hasInternalMatch) {
                    matchedNodes.push({ node, isSubgraphContainer: true });
                }
            }
        } catch (err) {
            continue;
        }
    }

    if (matchedNodes.length === 0) return;

    const isVueNodesMode = (typeof LiteGraph !== "undefined" && Boolean(LiteGraph.vueNodesMode))
        || Boolean(canvas.overlayCtx);
    const overlayCanvas = canvas.overlayCanvas || null;
    const overlayCtx = canvas.overlayCtx || null;

    if (isVueNodesMode && overlayCtx && overlayCanvas && canvas.ds) {
        overlayCtx.save();
        try {
            const scaleX = overlayCanvas.clientWidth > 0 ? (overlayCanvas.width / overlayCanvas.clientWidth) : 1;
            const scaleY = overlayCanvas.clientHeight > 0 ? (overlayCanvas.height / overlayCanvas.clientHeight) : 1;
            overlayCtx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
            if (typeof canvas.ds.toCanvasContext === "function") {
                canvas.ds.toCanvasContext(overlayCtx);
            } else {
                const zoom = canvas.ds.scale || 1;
                const offset = canvas.ds.offset || [0, 0];
                overlayCtx.scale(zoom, zoom);
                overlayCtx.translate(offset[0], offset[1]);
            }
            drawHalosOnContext(overlayCtx, matchedNodes);
        } finally {
            overlayCtx.restore();
        }
        return;
    }

    if (!ctx) return;
    drawHalosOnContext(ctx, matchedNodes);
}

function hasActiveHighlights() {
    return typeof window !== "undefined"
        && Boolean(window.SSG_ActiveHighlights && window.SSG_ActiveHighlights.size > 0);
}

function stopHaloPulseLoop() {
    if (haloPulseRafId !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(haloPulseRafId);
    }
    haloPulseRafId = null;
}

export function syncHaloPulseLoop(app = null) {
    if (app) {
        haloPulseApp = app;
    }
    if (haloPulseApp) {
        installCanvasHaloRenderer(haloPulseApp);
    }

    if (!hasActiveHighlights()) {
        stopHaloPulseLoop();
        return;
    }

    if (haloPulseRafId !== null || typeof requestAnimationFrame !== "function") {
        return;
    }

    const tick = () => {
        haloPulseRafId = null;
        if (!hasActiveHighlights()) {
            return;
        }
        const targetApp = haloPulseApp;
        if (targetApp?.canvas) {
            installCanvasHaloRenderer(targetApp);
            targetApp.canvas.setDirty(true, false);
            if (typeof targetApp.canvas.draw === "function") {
                targetApp.canvas.draw(true, false);
            }
        }
        haloPulseRafId = requestAnimationFrame(tick);
    };

    haloPulseRafId = requestAnimationFrame(tick);
}

export function installCanvasHaloRenderer(app) {
    if (app) {
        haloPulseApp = app;
    }

    const proto = (typeof LiteGraph !== "undefined" && LiteGraph.LGraphCanvas?.prototype)
        ? LiteGraph.LGraphCanvas.prototype
        : null;

    const invokeWithSingleHalo = function (origFn, ctx, args) {
        const depth = this._ssgHaloDrawDepth || 0;
        this._ssgHaloDrawDepth = depth + 1;
        if (depth === 0) {
            this._ssgHaloRendered = false;
        }
        try {
            if (origFn) origFn.apply(this, args);
            if (!this._ssgHaloRendered) {
                this._ssgHaloRendered = true;
                renderNetworkHalos(ctx, app);
            }
        } finally {
            this._ssgHaloDrawDepth = depth;
            if (depth === 0) {
                this._ssgHaloRendered = false;
            }
        }
    };

    if (proto && !proto._ssgHaloRendererWrapped) {
        proto._ssgHaloRendererWrapped = true;
        const origProtoDraw = proto.onDrawForeground;
        proto.onDrawForeground = function (ctx, visibleNodes) {
            return invokeWithSingleHalo.call(this, origProtoDraw, ctx, arguments);
        };
    }

    // In comfyui_frontend_package 1.62+, LGraphCanvas declares `onDrawForeground`
    // as an own class field on every instance, shadowing prototype wrappers.
    // Check own property only so prototype flags never mask unwrapped instances.
    const canvas = app?.canvas;
    if (canvas && !Object.prototype.hasOwnProperty.call(canvas, "_ssgHaloRendererWrapped")) {
        canvas._ssgHaloRendererWrapped = true;
        const origCanvasDraw = canvas.onDrawForeground;
        canvas.onDrawForeground = function (ctx, visibleNodes) {
            return invokeWithSingleHalo.call(this, origCanvasDraw, ctx, arguments);
        };
    }
}

function formatCrtTime(ms) {
    const totalHundredths = Math.floor(ms / 10);
    const hundredths = totalHundredths % 100;
    const totalSecs = Math.floor(totalHundredths / 100);
    const secs = totalSecs % 60;
    const mins = Math.floor(totalSecs / 60);

    const pad = (n, width = 2) => String(n).padStart(width, "0");
    return `${pad(mins)}:${pad(secs)}.${pad(hundredths)}`;
}

function waitMinFrameDuration(startTs, minMs) {
    return new Promise((resolve) => {
        function checkFrame() {
            if (performance.now() - startTs >= minMs) {
                resolve();
            } else {
                requestAnimationFrame(checkFrame);
            }
        }
        if (performance.now() - startTs >= minMs) {
            resolve();
        } else {
            requestAnimationFrame(checkFrame);
        }
    });
}

export function setFeedButtonState({ enabled = false, active = false, tooltip = "" } = {}) {
    if (!crtTimerElement?.feedBtn) return;
    const btn = crtTimerElement.feedBtn;
    const isEnabled = Boolean(enabled);
    const isActive = isEnabled && Boolean(active);
    btn.classList.toggle("is-disabled", !isEnabled);
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-disabled", String(!isEnabled));
    btn.setAttribute("aria-pressed", String(isActive));
    btn.dataset.feedEnabled = String(isEnabled);
    if (tooltip) {
        btn.title = tooltip;
    } else if (!isEnabled) {
        btn.title = "SSG Media Feed is disabled. Enable 'Enable SSG Media Feed' in ComfyUI Settings -> SSG Suite -> Smart HUD before using it.";
    } else {
        btn.title = isActive ? "Hide SSG Media Feed" : "Show SSG Media Feed (Images & Videos)";
    }
}

export function buildCrtTimerBezel(onPurgeCallback = null, feedCallbacks = null) {
    try {
        isPurgeLinked = localStorage.getItem(STORAGE_KEY_PURGE_LINKED) === "true";
    } catch (e) {
        isPurgeLinked = false;
    }

    const bezel = document.createElement("div");
    bezel.className = "ssg-hud-crt-bezel";

    const displayWrap = document.createElement("div");
    displayWrap.className = "ssg-hud-crt-display";

    // LEFT: Feed button + Gear icon button
    const feedCluster = document.createElement("div");
    feedCluster.className = "ssg-hud-feed-cluster";

    const feedBtn = document.createElement("button");
    feedBtn.type = "button";
    feedBtn.className = "ssg-hud-feed-btn is-disabled";
    feedBtn.textContent = "FEED";
    feedBtn.setAttribute("aria-disabled", "true");
    feedBtn.setAttribute("aria-pressed", "false");
    feedBtn.title = "SSG Media Feed is disabled. Enable 'Enable SSG Media Feed' in ComfyUI Settings -> SSG Suite -> Smart HUD before using it.";
    feedBtn.onclick = (e) => {
        e.stopPropagation();
        if (feedBtn.getAttribute("aria-disabled") === "true") return;
        if (typeof feedCallbacks?.onToggleFeed === "function") {
            feedCallbacks.onToggleFeed(e);
        }
    };

    const gearBtn = document.createElement("button");
    gearBtn.type = "button";
    gearBtn.className = "ssg-hud-feed-gear-btn";
    gearBtn.title = "SSG Media Feed Settings";
    gearBtn.setAttribute("aria-label", "SSG Media Feed Settings");
    gearBtn.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="2.2"></circle><path d="M8 1.6v1.5M8 12.9v1.5M1.6 8h1.5M12.9 8h1.5M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M12.5 3.5l-1.1 1.1M4.6 11.4l-1.1 1.1"></path></svg>`;
    gearBtn.onclick = (e) => {
        e.stopPropagation();
        if (typeof feedCallbacks?.onOpenFeedSettings === "function") {
            feedCallbacks.onOpenFeedSettings(e);
        }
    };

    feedCluster.appendChild(feedBtn);
    feedCluster.appendChild(gearBtn);

    // CENTER: Strictly centered cyan timer
    const timeReadout = document.createElement("span");
    timeReadout.className = "ssg-hud-crt-readout";
    timeReadout.textContent = "00:00.00";

    // RIGHT: Purge assembly (gray PURGE label between timer and slimmed capsule)
    const purgeCluster = document.createElement("div");
    purgeCluster.className = "ssg-hud-purge-cluster";

    const purgeLabel = document.createElement("span");
    purgeLabel.className = "ssg-hud-purge-label";
    purgeLabel.textContent = "PURGE";

    const purgeBtns = document.createElement("div");
    purgeBtns.className = "ssg-hud-purge-btns";

    const vramBtn = document.createElement("button");
    vramBtn.type = "button";
    vramBtn.className = "ssg-hud-purge-btn ssg-hud-purge-vram";
    vramBtn.textContent = "V";

    const linkBtn = document.createElement("button");
    linkBtn.type = "button";
    linkBtn.className = "ssg-hud-purge-btn ssg-hud-purge-link";
    linkBtn.textContent = "+";

    const ramBtn = document.createElement("button");
    ramBtn.type = "button";
    ramBtn.className = "ssg-hud-purge-btn ssg-hud-purge-ram";
    ramBtn.textContent = "R";

    let isPurging = false;

    function syncPurgeLinkedUI() {
        linkBtn.classList.toggle("linked", isPurgeLinked);
        purgeBtns.classList.toggle("is-linked", isPurgeLinked);
        linkBtn.setAttribute("aria-pressed", String(isPurgeLinked));
        purgeBtns.dataset.linked = String(isPurgeLinked);

        if (isPurgeLinked) {
            vramBtn.title = "Purge Linked GPU VRAM + System RAM Together";
            ramBtn.title = "Purge Linked GPU VRAM + System RAM Together";
            purgeBtns.title = "Purge Linked GPU VRAM + System RAM Together";
            linkBtn.title = "Unlink VRAM + RAM Purge";
        } else {
            vramBtn.title = "Purge GPU VRAM (Unload Models + Empty Cache)";
            ramBtn.title = "Purge System RAM (GC + Working Set Trim)";
            purgeBtns.title = "";
            linkBtn.title = "Link VRAM + RAM Purge Together";
        }
    }

    syncPurgeLinkedUI();

    linkBtn.onclick = (e) => {
        e.stopPropagation();
        isPurgeLinked = !isPurgeLinked;
        try {
            localStorage.setItem(STORAGE_KEY_PURGE_LINKED, String(isPurgeLinked));
        } catch (err) {}
        syncPurgeLinkedUI();
    };

    async function executePurge(mode) {
        if (isPurging) return;
        isPurging = true;

        const purgeRam = isPurgeLinked || mode === "ram" || mode === "both";
        const purgeVram = isPurgeLinked || mode === "vram" || mode === "both";
        const startTs = performance.now();

        if (purgeRam) ramBtn.classList.add("is-pressing");
        if (purgeVram) vramBtn.classList.add("is-pressing");
        if (isPurgeLinked) purgeBtns.classList.add("is-pressing");

        let result = null;
        try {
            const resp = await fetch("/ssg/hud/purge", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ram: purgeRam, vram: purgeVram })
            });
            if (resp.ok) {
                result = await resp.json();
            }
        } catch (err) {
            console.warn("[SSG Overlay Engine] Purge request failed:", err);
        }

        if (typeof onPurgeCallback === "function") {
            try {
                onPurgeCallback(result?.metrics || null);
            } catch (cbErr) {}
        }

        await waitMinFrameDuration(startTs, 240);
        ramBtn.classList.remove("is-pressing");
        vramBtn.classList.remove("is-pressing");
        purgeBtns.classList.remove("is-pressing");
        isPurging = false;
    }

    vramBtn.onclick = (e) => {
        e.stopPropagation();
        executePurge("vram");
    };

    ramBtn.onclick = (e) => {
        e.stopPropagation();
        executePurge("ram");
    };

    purgeBtns.onclick = (e) => {
        if (!isPurgeLinked) return;
        e.stopPropagation();
        executePurge("both");
    };

    purgeBtns.appendChild(vramBtn);
    purgeBtns.appendChild(linkBtn);
    purgeBtns.appendChild(ramBtn);

    purgeCluster.appendChild(purgeLabel);
    purgeCluster.appendChild(purgeBtns);

    displayWrap.appendChild(feedCluster);
    displayWrap.appendChild(timeReadout);
    displayWrap.appendChild(purgeCluster);
    bezel.appendChild(displayWrap);

    crtTimerElement = {
        bezel,
        feedCluster,
        feedBtn,
        gearBtn,
        purgeCluster,
        purgeLabel,
        purgeBtns,
        vramBtn,
        linkBtn,
        ramBtn,
        timeReadout
    };

    return bezel;
}

export function initCrtExecutionTelemetry(app, apiHostArg = null) {
    const apiHost = apiHostArg || app?.api || (typeof api !== "undefined" ? api : null);
    if (!apiHost || typeof apiHost.addEventListener !== "function") return;

    apiHost.addEventListener("execution_start", () => {
        executionStartTime = performance.now();

        if (crtTimerElement) {
            crtTimerElement.bezel.classList.remove("exec-error");
            crtTimerElement.bezel.classList.add("executing");

            if (crtTimerInterval) clearInterval(crtTimerInterval);
            crtTimerInterval = setInterval(() => {
                if (executionStartTime && crtTimerElement) {
                    const elapsed = performance.now() - executionStartTime;
                    crtTimerElement.timeReadout.textContent = formatCrtTime(elapsed);
                }
            }, 30);
        }
    });

    apiHost.addEventListener("executing", (e) => {
        if (e.detail === null && executionStartTime !== null) {
            const totalElapsedMs = performance.now() - executionStartTime;

            if (crtTimerInterval) {
                clearInterval(crtTimerInterval);
                crtTimerInterval = null;
            }

            if (crtTimerElement) {
                crtTimerElement.timeReadout.textContent = formatCrtTime(totalElapsedMs);
                crtTimerElement.bezel.classList.remove("executing");
            }

            executionStartTime = null;
        }
    });

    apiHost.addEventListener("execution_error", () => {
        if (crtTimerInterval) {
            clearInterval(crtTimerInterval);
            crtTimerInterval = null;
        }
        if (crtTimerElement) {
            crtTimerElement.bezel.classList.remove("executing");
            crtTimerElement.bezel.classList.add("exec-error");
        }
        executionStartTime = null;
    });
}