/**
 * SSG Media Feed — Native zero-dependency image + video feed for SSG Smart HUD.
 * Listens to ComfyUI `executed` events and renders via relative `/view` URLs.
 */
import { ensureFeedStyles } from "./ssg_hud_feed_styles.js";

const STORAGE_KEY_SETTINGS = "ssg_hud_feed_settings";
const STORAGE_KEY_OPEN = "ssg_hud_feed_open";
const IDLE_SNAP_MS = 15000;
const HOVER_PLAY_DELAY_MS = 500;
const MAX_ITEMS_CAP = 500;
const LB_ZOOM_MIN = 1;
const LB_ZOOM_MAX = 8;
const VIDEO_EXTS = new Set([".mp4", ".webm", ".mov", ".mkv", ".avi", ".m4v", ".ogv"]);
const VALID_DOCKS = new Set(["bottom", "top", "left", "right"]);
const VALID_FILTERS = new Set(["all", "images", "videos"]);
const VALID_SOURCE_FILTERS = new Set(["all", "saved"]);
const VALID_DISPLAY_MODES = new Set(["overlay", "push"]);

const DEFAULT_SETTINGS = {
    size: 132,
    maxItems: 60,
    dock: "bottom",
    displayMode: "overlay",
    filter: "all",
    sourceFilter: "all",
    videoAudioDefault: false,
    completionChime: false,
    autoFollow: false,
    showReport: false
};

const ICON_VIDEO = `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><polygon points="4,2.5 13.5,8 4,13.5"></polygon></svg>`;
const ICON_MUTED = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6h2.8L9 3v10L5.3 10H2.5z"></path><path d="M11.5 6l3 4M14.5 6l-3 4"></path></svg>`;
const ICON_UNMUTED = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6h2.8L9 3v10L5.3 10H2.5z"></path><path d="M11.5 5.5a3.5 3.5 0 0 1 0 5"></path><path d="M13.5 3.8a6 6 0 0 1 0 8.4"></path></svg>`;
const ICON_DESKTOP = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2.8" width="12" height="8" rx="1"></rect><path d="M6 13.2h4M8 10.8v2.4"></path></svg>`;
const ICON_GEAR = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="2.2"></circle><path d="M8 1.6v1.5M8 12.9v1.5M1.6 8h1.5M12.9 8h1.5M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M12.5 3.5l-1.1 1.1M4.6 11.4l-1.1 1.1"></path></svg>`;
const ICON_AUTO_FOLLOW = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 5.5h8.5a2.5 2.5 0 0 1 0 5H7"></path><path d="M9 3.5l2 2-2 2"></path><circle cx="4" cy="10.5" r="1.1"></circle></svg>`;
const ICON_REPORT = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2.2h5.2L12.5 5.5v8.3H4z"></path><path d="M9 2.2v3.5h3.5M6 8.3h4.5M6 10.8h4.5"></path></svg>`;
const ICON_ZOOM = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7" cy="7" r="4.2"></circle><path d="M10.2 10.2l3.3 3.3"></path></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"></path></svg>`;

const state = {
    initialized: false,
    enabled: false,
    isOpen: false,
    settings: loadSettings(),
    items: [],
    seenIds: new Set(),
    mutedOverrides: new Map(),
    dockEl: null,
    trackEl: null,
    countEl: null,
    settingsOverlayEl: null,
    settingsKeyHandler: null,
    lightboxEl: null,
    lightboxKeyHandler: null,
    lightboxZoomCleanup: null,
    lightboxZoomReset: null,
    lightboxMetaEl: null,
    lightboxResEl: null,
    lightboxReportSeq: 0,
    lightboxReportAvailable: false,
    lightboxReportFilename: "",
    lightboxReportText: "",
    lightboxReportBtnEl: null,
    lightboxReportPaneEl: null,
    lightboxReportTitleEl: null,
    lightboxReportBodyEl: null,
    lightboxItemId: null,
    lightboxIndex: -1,
    toastEl: null,
    toastTimer: null,
    isHovering: false,
    idleTimer: null,
    resizeTimer: null,
    lastLayoutSig: "",
    onStateChange: null
};

function clampInt(val, min, max, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.round(Math.min(max, Math.max(min, num)));
}

function loadSettings() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY_SETTINGS);
        if (!raw) return { ...DEFAULT_SETTINGS };
        const p = JSON.parse(raw);
        if (!p || typeof p !== "object") return { ...DEFAULT_SETTINGS };
        return {
            size: clampInt(p.size, 88, 240, DEFAULT_SETTINGS.size),
            maxItems: clampInt(p.maxItems, 10, MAX_ITEMS_CAP, DEFAULT_SETTINGS.maxItems),
            dock: VALID_DOCKS.has(p.dock) ? p.dock : DEFAULT_SETTINGS.dock,
            displayMode: VALID_DISPLAY_MODES.has(p.displayMode) ? p.displayMode : DEFAULT_SETTINGS.displayMode,
            filter: VALID_FILTERS.has(p.filter) ? p.filter : DEFAULT_SETTINGS.filter,
            sourceFilter: VALID_SOURCE_FILTERS.has(p.sourceFilter) ? p.sourceFilter : DEFAULT_SETTINGS.sourceFilter,
            videoAudioDefault: Boolean(p.videoAudioDefault),
            completionChime: Boolean(p.completionChime),
            autoFollow: Boolean(p.autoFollow),
            showReport: Boolean(p.showReport)
        };
    } catch (_) {
        return { ...DEFAULT_SETTINGS };
    }
}

function saveSettings() {
    try { localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(state.settings)); } catch (_) {}
}

function loadOpenPref() {
    try { return localStorage.getItem(STORAGE_KEY_OPEN) === "true"; } catch (_) { return false; }
}

function saveOpenPref(val) {
    try { localStorage.setItem(STORAGE_KEY_OPEN, val ? "true" : "false"); } catch (_) {}
}

function isHorizontalDock() {
    return state.settings.dock === "bottom" || state.settings.dock === "top";
}

function getFileExt(name) {
    const clean = String(name || "").split("?")[0].split("#")[0];
    const dot = clean.lastIndexOf(".");
    return dot >= 0 ? clean.slice(dot).toLowerCase() : "";
}

export function extractMediaFromOutput(output, nodeId = null) {
    if (!output || typeof output !== "object") return [];
    const found = [];
    for (const list of [output.images, output.gifs, output.videos]) {
        if (!Array.isArray(list)) continue;
        for (const entry of list) {
            if (!entry || typeof entry !== "object") continue;
            const filename = typeof entry.filename === "string" ? entry.filename.trim() : "";
            if (!filename) continue;
            const subfolder = typeof entry.subfolder === "string" ? entry.subfolder.trim() : "";
            const type = typeof entry.type === "string" && entry.type.trim() ? entry.type.trim() : "output";
            const mediaType = VIDEO_EXTS.has(getFileExt(filename)) ? "video" : "image";
            const params = new URLSearchParams({ filename, type });
            if (subfolder) params.set("subfolder", subfolder);
            found.push({
                id: `${type}::${subfolder}::${filename}`,
                filename,
                subfolder,
                type,
                mediaType,
                url: `/view?${params.toString()}`,
                nodeId,
                timestamp: Date.now()
            });
        }
    }
    return found;
}

const COMPLETION_CHIME_DATA_URL = "data:audio/wav;base64,UklGRsQKAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YaAKAACAgIGBgYGAf359fX6AgoSFhYOBfnt5enx/g4aIiIaCfXl2dnl+g4iLi4iDfXdzc3Z8g4qOj4uFfXZxcHN6g4uQkY6HfnVvbXF4gouSlJGJf3Vta252gYuTlpOLgHVsaWtzf4uUmJaOgnVrZ2lxfYqVmpmQhHZrZWZue4mVm5qShnhsZmdueYeTmZmTh3puaGdteIWRmJmTiXxwaWhtd4OPlpiTin5ya2hsdoGNlZeUi390bGlsdYCLk5aUjIF2bmpsdH6JkpWUjYJ4b2ttc32HkJSTjYR5cWxtcnyGjpOTjoV7cm1tcnqEjZKTjoZ8dG5ucnmDi5GSjod+dXBucXmCipCSj4h/d3FvcXiAiY+Rj4mAeHJvcXd/h46Qj4mBeXNwcXd+hoyPjoqCe3RxcnZ9hYuPjoqDfHVycnZ8hIqOjoqEfXZzcnV7g4mNjouFfnhzc3V7goiMjYuGf3l0c3V6gYeLjYuGgHp1c3V6gIaKjIuHgXt2dHV5f4WKjIuHgnx3dHV5foSJi4uHgnx4dXV4fYOIi4uIg315dnZ4fYKHioqIg355dnZ4fIGGiYqIhH96d3Z4fIGFiYqIhIB7eHZ4e4CFiImIhYB8eHd4e3+Eh4mIhYF8eXd4e3+Dh4mIhYF9enh4en6DhoiIhoJ+enh4en6ChoiIhoJ+e3l4en2BhYeIhoN/e3l5en2BhIeHhoOAfHp5en2AhIaHhoSAfXp5enyAg4aHhoSAfXp5enx/g4WHhoSBfnt6enx/goWGhoSBfnt6enx+goSGhoSCf3x6enx+gYSGhoSCf3x7enx+gYOFhoWCf317e3t+gIOFhYWDgH17e3t9gIOEhYWDgH58e3t9gIKEhYWDgX58e3t9f4KEhYSDgX58e3x9f4GDhISDgX99fHx9f4GDhISDgX99fHx9foGDhISDgn99fHx9foCChISDgoB+fHx9foCCg4SDgoB+fXx9foCCg4SDgoB+fXx9foCBg4SDgoF/fXx9fn+Bg4ODgoF/fn19fn+BgoODgoF/fn19fn+BgoODgoGAfn19fX+AgoODg4GAfn19fX+AgoSDgoB+fX1/gYKCgH5+foGDhYSBfHh4e4GHi4uGfnZzdXyEjI6KgnlzdHqDio2JgXhzdHyGjY+Jf3RucHqHkpWPgnRqa3SDkZeThndsanKBj5aShndsanODkZiUhnRoZnCClJ2ZinZmYmp9kZ2cj3ppYml7jpycj3tqY2p8j5ybjnppYmh6j52ekn5qYWV2ipqelIJvZGZ0h5abk4JwZmh1iJabk4JwZWZ0h5edloVyZWVwg5Scl4h2aWZwgJCZlYh3amhxgZGZlYh3amdvgJCamIt5a2ZsfI2YmI19bmhteoqVlo19b2lue4uVlo19b2hseoqWmI+AcGhrd4eTl5GDdGtrdoSRlZCDdWxtdoWRlZCDdGtrdYSRlpKFdmxqc4GOlZOIeW5scn+Mk5GHenBtc3+Mk5GHem9scn6Mk5KJfHFscXyJkpKKfnJtcXuIkZKLf3NtcHqHkJKMgHRucHmGj5KMgXVvcHiEjpKNgndvcHiDjZGNg3hwcHeCjZGOhHlxcHaBjJGOhXpxcHWAi5COhntycHV/iZCPh3xzcHR+iI+PiH10cHR9h46PiH51cXR8ho6PiX92cXN7hY2PiYB3cnN7hYyOioF4cnN6hIyOioJ4c3N5g4uOi4N5c3N5goqOi4N6dHN4gYmNi4R7dHN4gIiNi4V8dXN3f4iMjIV9dnN3foeMjIZ+dnR2foaLjId+d3R2fYWLjId/eHR2fISKjIiAeXR2fISKjIiBeXV2e4OJi4iBenV2e4KJi4mCe3Z2eoGIi4mDe3Z2eoGHi4mDfHd2eYCHiomEfXd2eX+GiomEfXh2eX+FiomFfnh2eH6FiYmFf3l2eH6EiYmGf3l3eH2DiImGgHp3eH2DiImGgXt3eHyCh4mHgXt3eHyCh4mHgnx4eHuBhomHgnx4eHuBhoiHg315eHuAhYiHg315eHp/hYiHg355eHp/hIiHhH96eHp/hIeHhH96eHp+g4eHhYB7eHp+g4eHhYB7eXl9goaHhYB8eXl9goaHhYF8eXl9gYWHhYF9eXl8gYWHhoJ9enl8gIWHhoJ+enl8gISHhoJ+enl7gISGhoN+e3p7f4OGhoN/e3p7f4OGhoN/e3p7foOGhoSAfHp7foKFhoSAfHp7foKFhoSAfXp7foGFhoSBfXt7fYGEhoSBfXt7fYGEhoSBfnt7fYCEhYWCfnt7fYCDhYWCfnx7fICDhYWCf3x7fH+DhYWCf3x7fH+ChYWDf3x7fH+ChIWDgH17fH+ChIWDgH17fH6BhIWDgH17fH6BhIWDgX58fH6Bg4WDgX58fH6Bg4SEgX58fH2Ag4SEgX58fH2Ag4SEgn98fH2AgoSEgn99fH1/goSEgn99fH1/goSEgoB9fH1/goSEgoB9fH1/gYOEgoB+fH1/gYOEg4B+fH1+gYOEg4B+fX1+gYOEg4F+fX1+gIOEg4F/fX1+gIKDg4F/fX1+gIKDg4F/fX1+gIKDg4F/fX1+gIKDg4J/fn1+f4KDg4KAfn19f4GDg4KAfn19f4GDg4KAfn19f4GDg4KAfn19f4GCg4KAfn19f4GCg4KBf319foCCg4KBf319foCCg4KBf359foCCg4KBf359foCCg4KBf359foCBgoKBgH59foCBgoKBgH59fn+BgoKBgH5+fn+BgoKCgH5+fn+BgoKCgH9+fn+BgoKCgH9+fn+AgoKCgH9+fn+AgoKCgX9+fn+AgoKCgX9+fn+AgYKCgX9+fn+AgYKCgX9+fn6AgYKCgYB+fn6AgYKCgYB/fn5/gYKCgYB/fn5/gYKCgYB/fn5/gYKCgYB/fn5/gIKCgYB/fn5/gIGCgYB/fn5/gIGCgYB/fn5/gIGCgYF/fn5/gIGCgoF/f35/gIGCgoGAf35/gIGCgoGAf35/gIGCgoGAf35/gIGBgoGAf35/gIGBgoGAf35/f4CBgoGAf39/f4CBgYGAf39/f4CBgYGAf39/f4CBgYGAf39/f4CBgYGAf39/f4CBgYGBgH9/f4CBgYGBgH9/f4CBgYGBgH9/f4CBgYGBgH9/f4CBgYGBgH9/f4CAgYGBgH9/f4CAgYGBgH9/f3+AgYGBgH9/f3+AgYGBgH9/f3+AgYGBgIB/f3+AgYGBgIB/f3+AgYGBgIB/f3+AgYGBgIB/f3+AgYGBgYB/f3+AgYGBgYB/f3+AgIGBgYB/f3+AgIGBgYB/f3+AgIGBgYB/f3+AgIGBgYB/f3+AgIGBgYCAf3+AgIGBgYCAf39/gIGBgYCAf39/gIGBgYCAf39/gIGBgYCAf39/gICBgYCAf39/gICBgYCAf39/gICBgYCAf39/gICBgYGAf39/gICBgYGAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";

function playCompletionChime() {
    try {
        const audio = new Audio(COMPLETION_CHIME_DATA_URL);
        audio.volume = 0.5;
        const p = audio.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
    } catch (_) {}
}

function showFeedToast(msg, isError = false) {
    if (state.toastTimer) clearTimeout(state.toastTimer);
    if (state.toastEl) state.toastEl.remove();
    const el = document.createElement("div");
    el.className = `ssg-feed-toast${isError ? " is-error" : ""}`;
    el.textContent = msg;
    document.body.appendChild(el);
    state.toastEl = el;
    state.toastTimer = setTimeout(() => {
        if (state.toastEl) {
            state.toastEl.remove();
            state.toastEl = null;
        }
        state.toastTimer = null;
    }, 2600);
}

async function runWindowsAction(endpoint, item, successMsg) {
    try {
        const resp = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                filename: item.filename,
                subfolder: item.subfolder,
                type: item.type
            })
        });
        let data = null;
        try { data = await resp.json(); } catch (_) {}
        if (!resp.ok || !data?.ok) {
            showFeedToast(data?.error || "Action failed.", true);
            return;
        }
        showFeedToast(successMsg);
    } catch (_) {
        showFeedToast("Could not reach ComfyUI server.", true);
    }
}

export function formatMediaResolution(width, height) {
    const w = Number(width);
    const h = Number(height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return "";
    return `${Math.round(w)} × ${Math.round(h)}`;
}

function itemMatchesFilters(item) {
    if (!item) return false;
    if (state.settings.sourceFilter === "saved" && item.type === "temp") return false;
    if (state.settings.filter === "images") return item.mediaType === "image";
    if (state.settings.filter === "videos") return item.mediaType === "video";
    return true;
}

function getFilteredItems() {
    return state.items.filter(itemMatchesFilters);
}

function isItemMuted(item) {
    if (state.mutedOverrides.has(item.id)) {
        return Boolean(state.mutedOverrides.get(item.id));
    }
    return !state.settings.videoAudioDefault;
}

function clearIdleSnapTimer() {
    if (state.idleTimer) {
        clearTimeout(state.idleTimer);
        state.idleTimer = null;
    }
}

function scheduleIdleSnapBack() {
    clearIdleSnapTimer();
    if (!state.trackEl) return;
    state.idleTimer = setTimeout(() => {
        state.idleTimer = null;
        if (state.isHovering || !state.trackEl) return;
        const pos = isHorizontalDock() ? state.trackEl.scrollLeft : state.trackEl.scrollTop;
        if (pos > 2) {
            state.trackEl.scrollTo(isHorizontalDock() ? { left: 0, behavior: "smooth" } : { top: 0, behavior: "smooth" });
        }
    }, IDLE_SNAP_MS);
}

function scheduleViewportResize() {
    if (state.resizeTimer) clearTimeout(state.resizeTimer);
    state.resizeTimer = setTimeout(() => {
        state.resizeTimer = null;
        requestAnimationFrame(() => {
            try { window.dispatchEvent(new Event("resize")); } catch (_) {}
        });
    }, 50);
}

function getPushSlotElement(dock) {
    const el = document.getElementById(`comfyui-body-${dock}`) || document.querySelector(`.comfyui-body-${dock}`);
    return (el && el.isConnected) ? el : null;
}

function clearPushSlotArtifacts() {
    document.querySelectorAll(".ssg-feed-slot-active").forEach(el => {
        el.classList.remove("ssg-feed-slot-active");
    });
    const root = document.documentElement;
    const body = document.body;
    const pushClasses = [
        "ssg-feed-push-active",
        "ssg-feed-push-fallback",
        "ssg-feed-push-top",
        "ssg-feed-push-bottom",
        "ssg-feed-push-left",
        "ssg-feed-push-right"
    ];
    for (const cls of pushClasses) {
        if (root) root.classList.remove(cls);
        if (body) body.classList.remove(cls);
    }
    if (root && root.style) {
        for (const edge of VALID_DOCKS) {
            root.style.removeProperty(`--ssg-feed-push-${edge}`);
        }
    }
}

function applyDockGeometry() {
    const dock = state.settings.dock;
    const size = state.settings.size;
    const displayMode = state.settings.displayMode;
    const isVisible = Boolean(state.enabled && state.isOpen);
    const isPush = isVisible && displayMode === "push";
    const horiz = isHorizontalDock();
    const thickness = horiz ? size + 46 : size + 24;
    const layoutSig = `${isVisible}|${displayMode}|${dock}|${size}`;
    const shouldResize = (state.lastLayoutSig !== "" && state.lastLayoutSig !== layoutSig)
        || (state.lastLayoutSig === "" && isPush);
    state.lastLayoutSig = layoutSig;

    clearPushSlotArtifacts();

    if (state.dockEl) {
        if (isPush) {
            const slotEl = getPushSlotElement(dock);
            const root = document.documentElement;
            const body = document.body;
            if (root && root.style) {
                for (const edge of VALID_DOCKS) {
                    root.style.setProperty(`--ssg-feed-push-${edge}`, edge === dock ? `${thickness}px` : "0px");
                }
            }
            if (root) root.classList.add("ssg-feed-push-active", `ssg-feed-push-${dock}`);
            if (body) body.classList.add("ssg-feed-push-active", `ssg-feed-push-${dock}`);

            if (slotEl) {
                slotEl.classList.add("ssg-feed-slot-active");
                if (state.dockEl.parentElement !== slotEl) slotEl.appendChild(state.dockEl);
                state.dockEl.className = `ssg-feed-dock is-push dock-${dock}`;
            } else {
                if (state.dockEl.parentElement !== document.body) document.body.appendChild(state.dockEl);
                if (root) root.classList.add("ssg-feed-push-fallback");
                if (body) body.classList.add("ssg-feed-push-fallback");
                state.dockEl.className = `ssg-feed-dock dock-${dock}`;
            }
        } else {
            if (state.dockEl.parentElement !== document.body) document.body.appendChild(state.dockEl);
            state.dockEl.className = `ssg-feed-dock dock-${dock}${isVisible ? "" : " hidden"}`;
        }

        if (horiz) {
            state.dockEl.style.height = `${thickness}px`;
            state.dockEl.style.width = "";
        } else {
            state.dockEl.style.width = `${thickness}px`;
            state.dockEl.style.height = "";
        }
    }

    if (shouldResize) {
        scheduleViewportResize();
    }
}

function updateCountLabel() {
    if (!state.countEl) return;
    const filtered = getFilteredItems().length;
    const total = state.items.length;
    const cap = state.settings.maxItems;
    const hasActiveFilter = state.settings.filter !== "all" || state.settings.sourceFilter !== "all";
    state.countEl.textContent = hasActiveFilter ? `${filtered}/${total}` : `${total}`;
    state.countEl.title = hasActiveFilter
        ? `${filtered} shown · ${total} / ${cap} items`
        : `${total} / ${cap} items`;
}

function buildCardElement(item) {
    const size = state.settings.size;
    const card = document.createElement("div");
    card.className = `ssg-feed-card ${item.mediaType === "video" ? "is-video" : "is-image"}`;
    card.dataset.feedId = item.id;
    card.style.width = `${size}px`;
    card.style.height = `${size}px`;
    card.title = item.subfolder ? `${item.subfolder}/${item.filename}` : item.filename;

    let videoEl = null;
    let hoverTimer = null;

    if (item.mediaType === "video") {
        videoEl = document.createElement("video");
        videoEl.className = "ssg-feed-card-media";
        videoEl.src = `${item.url}#t=0.001`;
        videoEl.preload = "metadata";
        videoEl.loop = true;
        videoEl.playsInline = true;
        videoEl.muted = isItemMuted(item);
        card.appendChild(videoEl);

        const badge = document.createElement("div");
        badge.className = "ssg-feed-badge-video";
        badge.title = "Video";
        badge.innerHTML = ICON_VIDEO;
        card.appendChild(badge);

        const muteBtn = document.createElement("button");
        muteBtn.type = "button";
        muteBtn.className = `ssg-feed-card-mute${videoEl.muted ? "" : " unmuted"}`;
        muteBtn.innerHTML = videoEl.muted ? ICON_MUTED : ICON_UNMUTED;
        muteBtn.title = videoEl.muted ? "Unmute video" : "Mute video";
        muteBtn.onclick = (e) => {
            e.stopPropagation();
            const nextMuted = !videoEl.muted;
            videoEl.muted = nextMuted;
            state.mutedOverrides.set(item.id, nextMuted);
            muteBtn.classList.toggle("unmuted", !nextMuted);
            muteBtn.innerHTML = nextMuted ? ICON_MUTED : ICON_UNMUTED;
            muteBtn.title = nextMuted ? "Unmute video" : "Mute video";
        };
        card.appendChild(muteBtn);

        card.addEventListener("pointerenter", () => {
            if (hoverTimer) clearTimeout(hoverTimer);
            hoverTimer = setTimeout(() => {
                hoverTimer = null;
                if (!videoEl || !card.isConnected) return;
                const p = videoEl.play();
                card.classList.add("is-playing");
                if (p && typeof p.catch === "function") {
                    p.catch(() => card.classList.remove("is-playing"));
                }
            }, HOVER_PLAY_DELAY_MS);
        });

        card.addEventListener("pointerleave", () => {
            if (hoverTimer) {
                clearTimeout(hoverTimer);
                hoverTimer = null;
            }
            if (videoEl) {
                videoEl.pause();
            }
            card.classList.remove("is-playing");
        });
    } else {
        const img = document.createElement("img");
        img.className = "ssg-feed-card-media";
        img.src = item.url;
        img.loading = "lazy";
        img.decoding = "async";
        img.alt = item.filename;
        card.appendChild(img);
    }

    if (item.mediaType === "image") {
        const actions = document.createElement("div");
        actions.className = "ssg-feed-card-actions";

        const deskBtn = document.createElement("button");
        deskBtn.type = "button";
        deskBtn.className = "ssg-feed-card-act";
        deskBtn.title = "Set as Desktop Wallpaper";
        deskBtn.innerHTML = ICON_DESKTOP;
        deskBtn.onclick = (e) => {
            e.stopPropagation();
            runWindowsAction("/ssg/feed/set_desktop", item, "Desktop wallpaper updated");
        };
        actions.appendChild(deskBtn);

        card.appendChild(actions);
    }

    card.addEventListener("click", (e) => {
        e.stopPropagation();
        if (videoEl) {
            videoEl.pause();
            card.classList.remove("is-playing");
        }
        const filtered = getFilteredItems();
        const idx = filtered.findIndex(it => it.id === item.id);
        if (idx >= 0) openLightbox(idx);
    });

    return card;
}

function renderTrackFull() {
    if (!state.trackEl) return;
    const filtered = getFilteredItems();
    const prevScroll = isHorizontalDock() ? state.trackEl.scrollLeft : state.trackEl.scrollTop;
    state.trackEl.innerHTML = "";
    if (filtered.length === 0) {
        const empty = document.createElement("div");
        empty.className = "ssg-feed-empty";
        empty.textContent = state.items.length === 0
            ? "Waiting for generated images or videos..."
            : "No items match the active feed filter.";
        state.trackEl.appendChild(empty);
    } else {
        const frag = document.createDocumentFragment();
        filtered.forEach(item => frag.appendChild(buildCardElement(item)));
        state.trackEl.appendChild(frag);
    }
    if (isHorizontalDock()) state.trackEl.scrollLeft = prevScroll;
    else state.trackEl.scrollTop = prevScroll;
    updateCountLabel();
}

function syncCardSizesOnly() {
    if (!state.trackEl) return;
    const size = `${state.settings.size}px`;
    state.trackEl.querySelectorAll(".ssg-feed-card").forEach(card => {
        card.style.width = size;
        card.style.height = size;
    });
}

function ensureDockMounted() {
    if (state.dockEl && state.dockEl.isConnected) return state.dockEl;
    ensureFeedStyles();

    const dock = document.createElement("div");
    dock.className = "ssg-feed-dock hidden";
    dock.addEventListener("pointerdown", (e) => e.stopPropagation());
    dock.addEventListener("mousedown", (e) => e.stopPropagation());

    const bar = document.createElement("div");
    bar.className = "ssg-feed-bar";

    const barLeft = document.createElement("div");
    barLeft.className = "ssg-feed-bar-left";
    const count = document.createElement("span");
    count.className = "ssg-feed-count-badge";
    count.textContent = "0";
    count.title = `0 / ${state.settings.maxItems} items`;
    barLeft.appendChild(count);

    const barRight = document.createElement("div");
    barRight.className = "ssg-feed-bar-right";

    const gearBtn = document.createElement("button");
    gearBtn.type = "button";
    gearBtn.className = "ssg-feed-bar-btn";
    gearBtn.title = "Feed Settings";
    gearBtn.innerHTML = ICON_GEAR;
    gearBtn.onclick = (e) => { e.stopPropagation(); openFeedSettingsModal(); };

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "ssg-feed-bar-btn danger";
    clearBtn.textContent = "CLR";
    clearBtn.title = "Clear Feed";
    clearBtn.onclick = (e) => { e.stopPropagation(); clearMediaFeed(); };

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ssg-feed-bar-btn";
    closeBtn.innerHTML = "&times;";
    closeBtn.title = "Hide Feed";
    closeBtn.onclick = (e) => { e.stopPropagation(); setMediaFeedOpen(false); };

    barRight.appendChild(gearBtn);
    barRight.appendChild(clearBtn);
    barRight.appendChild(closeBtn);
    bar.appendChild(barLeft);
    bar.appendChild(barRight);

    const track = document.createElement("div");
    track.className = "ssg-feed-track";

    track.addEventListener("wheel", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (isHorizontalDock()) {
            track.scrollLeft += delta;
        } else {
            track.scrollTop += delta;
        }
        scheduleIdleSnapBack();
    }, { passive: false });

    track.addEventListener("scroll", () => {
        scheduleIdleSnapBack();
    }, { passive: true });

    dock.addEventListener("pointerenter", () => {
        state.isHovering = true;
        clearIdleSnapTimer();
    });
    dock.addEventListener("pointermove", () => {
        if (state.isHovering) clearIdleSnapTimer();
    });
    dock.addEventListener("pointerleave", () => {
        state.isHovering = false;
        scheduleIdleSnapBack();
    });

    dock.appendChild(bar);
    dock.appendChild(track);
    document.body.appendChild(dock);

    state.dockEl = dock;
    state.trackEl = track;
    state.countEl = count;
    applyDockGeometry();
    renderTrackFull();
    return dock;
}

function trimItemsToCap() {
    while (state.items.length > state.settings.maxItems) {
        const removed = state.items.pop();
        if (removed) {
            state.seenIds.delete(removed.id);
            state.mutedOverrides.delete(removed.id);
            if (state.trackEl) {
                const el = state.trackEl.querySelector(`[data-feed-id="${CSS.escape(removed.id)}"]`);
                if (el) el.remove();
            }
        }
    }
}

export function addMediaItems(entries) {
    if (!Array.isArray(entries) || entries.length === 0) return 0;
    let addedCount = 0;
    let newestMatchingId = null;
    const horiz = isHorizontalDock();
    const track = state.trackEl;
    const prevScroll = track ? (horiz ? track.scrollLeft : track.scrollTop) : 0;
    const shouldPreserve = Boolean(track && (state.isHovering || prevScroll > 4));
    const cardStride = state.settings.size + 8;

    for (const item of entries) {
        if (!item || !item.id || state.seenIds.has(item.id)) continue;
        state.seenIds.add(item.id);
        state.items.unshift(item);
        addedCount += 1;

        const matchesFilter = itemMatchesFilters(item);

        if (matchesFilter) {
            newestMatchingId = item.id;
        }

        if (track && matchesFilter) {
            const emptyEl = track.querySelector(".ssg-feed-empty");
            if (emptyEl) emptyEl.remove();
            const card = buildCardElement(item);
            track.insertBefore(card, track.firstChild);
            if (shouldPreserve) {
                if (horiz) track.scrollLeft += cardStride;
                else track.scrollTop += cardStride;
            }
        }
    }

    if (addedCount > 0) {
        trimItemsToCap();
        updateCountLabel();
        if (!shouldPreserve && track) {
            if (horiz) track.scrollLeft = 0;
            else track.scrollTop = 0;
        } else {
            scheduleIdleSnapBack();
        }
        if (state.lightboxEl) {
            const filtered = getFilteredItems();
            if (state.settings.autoFollow && newestMatchingId) {
                const nextIdx = filtered.findIndex(it => it.id === newestMatchingId);
                state.lightboxIndex = nextIdx >= 0 ? nextIdx : 0;
                renderLightboxContent();
            } else if (state.lightboxItemId) {
                const keptIdx = filtered.findIndex(it => it.id === state.lightboxItemId);
                if (keptIdx >= 0) {
                    state.lightboxIndex = keptIdx;
                    if (state.lightboxMetaEl) {
                        const keptItem = filtered[keptIdx];
                        state.lightboxMetaEl.textContent = keptItem.filename;
                    }
                } else {
                    renderLightboxContent();
                }
            }
        }
        if (state.settings.completionChime) {
            playCompletionChime();
        }
    }
    return addedCount;
}

function cleanupLightboxZoom() {
    if (typeof state.lightboxZoomCleanup === "function") {
        try { state.lightboxZoomCleanup(); } catch (_) {}
        state.lightboxZoomCleanup = null;
    }
}

function closeLightbox() {
    cleanupLightboxZoom();
    state.lightboxReportSeq += 1;
    state.lightboxZoomReset = null;
    if (state.lightboxKeyHandler) {
        window.removeEventListener("keydown", state.lightboxKeyHandler, true);
        state.lightboxKeyHandler = null;
    }
    if (state.lightboxEl) {
        state.lightboxEl.remove();
        state.lightboxEl = null;
    }
    state.lightboxMetaEl = null;
    state.lightboxResEl = null;
    state.lightboxReportAvailable = false;
    state.lightboxReportFilename = "";
    state.lightboxReportText = "";
    state.lightboxReportBtnEl = null;
    state.lightboxReportPaneEl = null;
    state.lightboxReportTitleEl = null;
    state.lightboxReportBodyEl = null;
    state.lightboxItemId = null;
    state.lightboxIndex = -1;
}

function applyLightboxReportState() {
    if (!state.lightboxEl) return;
    const available = Boolean(state.lightboxReportAvailable);
    const shouldSplit = available && Boolean(state.settings.showReport);
    const wasSplit = state.lightboxEl.classList.contains("split-active");

    if (state.lightboxReportBtnEl) {
        state.lightboxReportBtnEl.classList.toggle("is-unavailable", !available);
        state.lightboxReportBtnEl.disabled = !available;
        state.lightboxReportBtnEl.classList.toggle("is-active", shouldSplit);
        state.lightboxReportBtnEl.setAttribute("aria-pressed", shouldSplit ? "true" : "false");
        const lbl = state.lightboxReportBtnEl.querySelector(".ssg-feed-lb-report-val");
        if (lbl) lbl.textContent = shouldSplit ? "Report: ON" : "Report: OFF";
    }

    if (state.lightboxReportTitleEl) {
        state.lightboxReportTitleEl.textContent = state.lightboxReportFilename || "Sidecar Report";
        state.lightboxReportTitleEl.title = state.lightboxReportFilename || "";
    }
    if (state.lightboxReportBodyEl) {
        state.lightboxReportBodyEl.textContent = shouldSplit ? state.lightboxReportText : "";
        if (shouldSplit) state.lightboxReportBodyEl.scrollTop = 0;
    }

    state.lightboxEl.classList.toggle("split-active", shouldSplit);
    if (wasSplit !== shouldSplit && typeof state.lightboxZoomReset === "function") {
        state.lightboxZoomReset();
    }
}

async function fetchLightboxReport(item) {
    const seq = ++state.lightboxReportSeq;
    state.lightboxReportAvailable = false;
    state.lightboxReportFilename = "";
    state.lightboxReportText = "";
    applyLightboxReportState();

    if (!item || !item.filename) return;
    try {
        const params = new URLSearchParams({
            filename: item.filename,
            type: item.type || "output"
        });
        if (item.subfolder) params.set("subfolder", item.subfolder);
        const resp = await fetch(`/ssg/feed/report?${params.toString()}`);
        if (!resp.ok) return;
        const data = await resp.json();
        if (seq !== state.lightboxReportSeq || !state.lightboxEl || state.lightboxItemId !== item.id) return;
        if (data && data.ok && data.has_report && typeof data.text === "string") {
            state.lightboxReportAvailable = true;
            state.lightboxReportFilename = typeof data.filename === "string" && data.filename ? data.filename : `${item.filename}.txt`;
            state.lightboxReportText = data.text;
        } else {
            state.lightboxReportAvailable = false;
            state.lightboxReportFilename = "";
            state.lightboxReportText = "";
        }
        applyLightboxReportState();
    } catch (_) {
        if (seq !== state.lightboxReportSeq || !state.lightboxEl || state.lightboxItemId !== item.id) return;
        state.lightboxReportAvailable = false;
        state.lightboxReportFilename = "";
        state.lightboxReportText = "";
        applyLightboxReportState();
    }
}

function attachLightboxZoomPan(stage, mediaEl, isVideo, zoomBtn) {
    let scale = 1;
    let tx = 0;
    let ty = 0;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startTx = 0;
    let startTy = 0;
    let activePointerId = null;
    let dragMoved = false;

    const clampPan = (nextTx, nextTy, nextScale) => {
        if (nextScale <= 1.001) return { x: 0, y: 0 };
        const sRect = stage.getBoundingClientRect();
        const baseW = mediaEl.offsetWidth || sRect.width;
        const baseH = mediaEl.offsetHeight || sRect.height;
        const maxX = Math.max(0, (baseW * nextScale - sRect.width) / 2);
        const maxY = Math.max(0, (baseH * nextScale - sRect.height) / 2);
        return {
            x: Math.max(-maxX, Math.min(maxX, nextTx)),
            y: Math.max(-maxY, Math.min(maxY, nextTy))
        };
    };

    const applyTransform = () => {
        const isZoomed = scale > 1.001;
        mediaEl.style.transform = isZoomed
            ? `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${scale.toFixed(4)})`
            : "";
        mediaEl.classList.toggle("is-zoomed", isZoomed);
        mediaEl.classList.toggle("is-panning", dragging);
        if (zoomBtn) {
            const valEl = zoomBtn.querySelector(".ssg-feed-lb-zoom-val");
            if (valEl) valEl.textContent = `${Math.round(scale * 100)}%`;
            else zoomBtn.textContent = `${Math.round(scale * 100)}%`;
            zoomBtn.title = isZoomed ? "Reset zoom to fit (Double-click)" : "Zoom: Mouse wheel (1x-8x)";
        }
    };

    const resetZoom = () => {
        scale = 1;
        tx = 0;
        ty = 0;
        dragging = false;
        activePointerId = null;
        applyTransform();
    };

    const onWheel = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const sRect = stage.getBoundingClientRect();
        const px = e.clientX - (sRect.left + sRect.width / 2);
        const py = e.clientY - (sRect.top + sRect.height / 2);
        const ux = (px - tx) / scale;
        const uy = (py - ty) / scale;
        const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
        const nextScale = Math.max(LB_ZOOM_MIN, Math.min(LB_ZOOM_MAX, scale * factor));
        if (nextScale <= 1.01) {
            resetZoom();
            return;
        }
        scale = nextScale;
        const clamped = clampPan(px - ux * scale, py - uy * scale, scale);
        tx = clamped.x;
        ty = clamped.y;
        applyTransform();
    };

    const onPointerDown = (e) => {
        if (e.button !== 0 || scale <= 1.001) return;
        if (isVideo) {
            const mRect = mediaEl.getBoundingClientRect();
            if (e.clientY >= mRect.bottom - 48) return;
        }
        e.preventDefault();
        e.stopPropagation();
        dragging = true;
        dragMoved = false;
        activePointerId = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        startTx = tx;
        startTy = ty;
        applyTransform();
    };

    const onPointerMove = (e) => {
        if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragMoved = true;
        const clamped = clampPan(startTx + dx, startTy + dy, scale);
        tx = clamped.x;
        ty = clamped.y;
        applyTransform();
    };

    const onPointerUp = (e) => {
        if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
        dragging = false;
        activePointerId = null;
        applyTransform();
        if (dragMoved) {
            requestAnimationFrame(() => { dragMoved = false; });
        }
    };

    const onDblClick = (e) => {
        e.stopPropagation();
        if (scale > 1.001 || !isVideo) resetZoom();
    };

    const onStageDblClick = (e) => {
        if (e.target === stage) resetZoom();
    };

    stage.addEventListener("wheel", onWheel, { passive: false });
    mediaEl.addEventListener("pointerdown", onPointerDown);
    mediaEl.addEventListener("dblclick", onDblClick);
    stage.addEventListener("dblclick", onStageDblClick);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    applyTransform();

    return {
        reset: resetZoom,
        wasDragged: () => dragMoved,
        clearDragged: () => { dragMoved = false; },
        destroy: () => {
            stage.removeEventListener("wheel", onWheel);
            mediaEl.removeEventListener("pointerdown", onPointerDown);
            mediaEl.removeEventListener("dblclick", onDblClick);
            stage.removeEventListener("dblclick", onStageDblClick);
            window.removeEventListener("pointermove", onPointerMove);
            window.removeEventListener("pointerup", onPointerUp);
            window.removeEventListener("pointercancel", onPointerUp);
        }
    };
}

function renderLightboxContent() {
    if (!state.lightboxEl) return;
    cleanupLightboxZoom();
    const filtered = getFilteredItems();
    if (filtered.length === 0) {
        closeLightbox();
        return;
    }
    const idx = ((state.lightboxIndex % filtered.length) + filtered.length) % filtered.length;
    state.lightboxIndex = idx;
    const item = filtered[idx];
    state.lightboxItemId = item.id;

    state.lightboxEl.innerHTML = "";

    const stage = document.createElement("div");
    stage.className = "ssg-feed-lb-stage";

    if (filtered.length > 1) {
        const prevBtn = document.createElement("button");
        prevBtn.type = "button";
        prevBtn.className = "ssg-feed-lb-nav ssg-feed-lb-prev";
        prevBtn.innerHTML = "&lsaquo;";
        prevBtn.title = "Previous (Left Arrow)";
        prevBtn.onclick = (e) => { e.stopPropagation(); state.lightboxIndex -= 1; renderLightboxContent(); };
        stage.appendChild(prevBtn);
    }

    let mediaEl;
    const isVideo = item.mediaType === "video";
    if (isVideo) {
        mediaEl = document.createElement("video");
        mediaEl.className = "ssg-feed-lb-media";
        mediaEl.src = item.url;
        mediaEl.controls = true;
        mediaEl.loop = true;
        mediaEl.autoplay = true;
        mediaEl.playsInline = true;
        mediaEl.muted = isItemMuted(item);
        mediaEl.addEventListener("click", (e) => e.stopPropagation());
    } else {
        mediaEl = document.createElement("img");
        mediaEl.className = "ssg-feed-lb-media";
        mediaEl.src = item.url;
        mediaEl.alt = item.filename;
        mediaEl.draggable = false;
        mediaEl.title = "Wheel to zoom (1x-8x) · Drag to pan · Double-click to reset";
        mediaEl.addEventListener("click", (e) => e.stopPropagation());
    }
    stage.appendChild(mediaEl);

    if (filtered.length > 1) {
        const nextBtn = document.createElement("button");
        nextBtn.type = "button";
        nextBtn.className = "ssg-feed-lb-nav ssg-feed-lb-next";
        nextBtn.innerHTML = "&rsaquo;";
        nextBtn.title = "Next (Right Arrow)";
        nextBtn.onclick = (e) => { e.stopPropagation(); state.lightboxIndex += 1; renderLightboxContent(); };
        stage.appendChild(nextBtn);
    }

    const bar = document.createElement("div");
    bar.className = "ssg-feed-lb-bar";
    bar.addEventListener("click", (e) => e.stopPropagation());

    const infoRow = document.createElement("div");
    infoRow.className = "ssg-feed-lb-info";

    const meta = document.createElement("span");
    meta.className = "ssg-feed-lb-filename";
    meta.textContent = item.filename;
    meta.title = item.subfolder ? `${item.subfolder}/${item.filename}` : item.filename;
    state.lightboxMetaEl = meta;
    infoRow.appendChild(meta);

    const resEl = document.createElement("span");
    resEl.className = "ssg-feed-lb-res";
    resEl.textContent = "—";
    resEl.title = "Media resolution";
    state.lightboxResEl = resEl;
    infoRow.appendChild(resEl);

    const applyResolution = (w, h) => {
        if (state.lightboxResEl !== resEl || state.lightboxItemId !== item.id) return;
        const formatted = formatMediaResolution(w, h);
        resEl.textContent = formatted || "—";
    };

    if (isVideo) {
        mediaEl.addEventListener("loadedmetadata", () => applyResolution(mediaEl.videoWidth, mediaEl.videoHeight));
        if (mediaEl.readyState >= 1 && mediaEl.videoWidth > 0 && mediaEl.videoHeight > 0) {
            applyResolution(mediaEl.videoWidth, mediaEl.videoHeight);
        }
    } else {
        mediaEl.addEventListener("load", () => applyResolution(mediaEl.naturalWidth, mediaEl.naturalHeight));
        if (mediaEl.complete && mediaEl.naturalWidth > 0 && mediaEl.naturalHeight > 0) {
            applyResolution(mediaEl.naturalWidth, mediaEl.naturalHeight);
        }
    }

    const actionsRow = document.createElement("div");
    actionsRow.className = "ssg-feed-lb-actions";

    const autoFollowBtn = document.createElement("button");
    autoFollowBtn.type = "button";
    const isAutoFollow = Boolean(state.settings.autoFollow);
    autoFollowBtn.className = `ssg-feed-lb-btn${isAutoFollow ? " is-active" : ""}`;
    autoFollowBtn.setAttribute("aria-pressed", isAutoFollow ? "true" : "false");
    autoFollowBtn.title = "Automatically switch to newly generated images or videos";
    autoFollowBtn.innerHTML = `${ICON_AUTO_FOLLOW}<span>Auto-follow</span>`;
    autoFollowBtn.onclick = () => {
        const nextVal = !state.settings.autoFollow;
        state.settings.autoFollow = nextVal;
        saveSettings();
        autoFollowBtn.classList.toggle("is-active", nextVal);
        autoFollowBtn.setAttribute("aria-pressed", nextVal ? "true" : "false");
    };
    actionsRow.appendChild(autoFollowBtn);

    const zoomBtn = document.createElement("button");
    zoomBtn.type = "button";
    zoomBtn.className = "ssg-feed-lb-btn zoom-reset";
    zoomBtn.innerHTML = `${ICON_ZOOM}<span class="ssg-feed-lb-zoom-val">100%</span>`;
    actionsRow.appendChild(zoomBtn);

    const zoomCtrl = attachLightboxZoomPan(stage, mediaEl, isVideo, zoomBtn);
    zoomBtn.onclick = () => zoomCtrl.reset();
    state.lightboxZoomReset = zoomCtrl.reset;
    state.lightboxZoomCleanup = zoomCtrl.destroy;
    stage.addEventListener("click", (e) => {
        if (zoomCtrl.wasDragged()) {
            zoomCtrl.clearDragged();
            return;
        }
        if (e.target === stage) closeLightbox();
    });

    const reportBtn = document.createElement("button");
    reportBtn.type = "button";
    reportBtn.className = "ssg-feed-lb-btn is-unavailable";
    reportBtn.disabled = true;
    reportBtn.setAttribute("aria-pressed", "false");
    reportBtn.title = "Toggle sidecar .txt report split-pane";
    reportBtn.innerHTML = `${ICON_REPORT}<span class="ssg-feed-lb-report-val">Report: OFF</span>`;
    reportBtn.onclick = () => {
        if (!state.lightboxReportAvailable) return;
        state.settings.showReport = !state.settings.showReport;
        saveSettings();
        applyLightboxReportState();
    };
    state.lightboxReportBtnEl = reportBtn;
    actionsRow.appendChild(reportBtn);

    const sep = document.createElement("span");
    sep.className = "ssg-feed-lb-sep";
    sep.setAttribute("aria-hidden", "true");
    actionsRow.appendChild(sep);

    if (item.mediaType === "image") {
        const deskBtn = document.createElement("button");
        deskBtn.type = "button";
        deskBtn.className = "ssg-feed-lb-btn";
        deskBtn.title = "Set as Desktop Wallpaper";
        deskBtn.innerHTML = `${ICON_DESKTOP}<span>Desktop</span>`;
        deskBtn.onclick = () => runWindowsAction("/ssg/feed/set_desktop", item, "Desktop wallpaper updated");
        actionsRow.appendChild(deskBtn);
    }

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ssg-feed-lb-btn close";
    closeBtn.title = "Close (Esc)";
    closeBtn.innerHTML = `${ICON_CLOSE}<span>Close</span>`;
    closeBtn.onclick = () => closeLightbox();
    actionsRow.appendChild(closeBtn);

    bar.appendChild(infoRow);
    bar.appendChild(actionsRow);

    const mainCol = document.createElement("div");
    mainCol.className = "ssg-feed-lb-main";
    mainCol.appendChild(stage);
    mainCol.appendChild(bar);

    const reportPane = document.createElement("aside");
    reportPane.className = "ssg-feed-lb-report";
    reportPane.setAttribute("aria-label", "Sidecar Report");
    reportPane.addEventListener("click", (e) => e.stopPropagation());
    reportPane.addEventListener("pointerdown", (e) => e.stopPropagation());
    reportPane.addEventListener("mousedown", (e) => e.stopPropagation());
    reportPane.addEventListener("wheel", (e) => e.stopPropagation());

    const reportHead = document.createElement("div");
    reportHead.className = "ssg-feed-lb-report-head";
    const reportTitle = document.createElement("span");
    reportTitle.className = "ssg-feed-lb-report-title";
    reportTitle.textContent = "Sidecar Report";
    const reportCloseBtn = document.createElement("button");
    reportCloseBtn.type = "button";
    reportCloseBtn.className = "ssg-feed-lb-report-close";
    reportCloseBtn.title = "Hide report pane";
    reportCloseBtn.setAttribute("aria-label", "Hide report pane");
    reportCloseBtn.innerHTML = "&times;";
    reportCloseBtn.onclick = () => {
        state.settings.showReport = false;
        saveSettings();
        applyLightboxReportState();
    };
    reportHead.appendChild(reportTitle);
    reportHead.appendChild(reportCloseBtn);

    const reportBody = document.createElement("pre");
    reportBody.className = "ssg-feed-lb-report-body";
    reportPane.appendChild(reportHead);
    reportPane.appendChild(reportBody);

    state.lightboxReportPaneEl = reportPane;
    state.lightboxReportTitleEl = reportTitle;
    state.lightboxReportBodyEl = reportBody;

    state.lightboxEl.appendChild(mainCol);
    state.lightboxEl.appendChild(reportPane);

    fetchLightboxReport(item);
}

export function openLightbox(index = 0) {
    const filtered = getFilteredItems();
    if (filtered.length === 0) return;
    ensureFeedStyles();
    closeLightbox();

    const overlay = document.createElement("div");
    overlay.className = "ssg-feed-lightbox";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.addEventListener("pointerdown", (e) => e.stopPropagation());
    overlay.addEventListener("mousedown", (e) => e.stopPropagation());
    overlay.addEventListener("wheel", (e) => e.stopPropagation());
    overlay.addEventListener("click", (e) => { if (e.target === overlay) closeLightbox(); });

    state.lightboxEl = overlay;
    state.lightboxIndex = index;
    state.lightboxKeyHandler = (e) => {
        if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            closeLightbox();
        } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            e.stopPropagation();
            state.lightboxIndex -= 1;
            renderLightboxContent();
        } else if (e.key === "ArrowRight") {
            e.preventDefault();
            e.stopPropagation();
            state.lightboxIndex += 1;
            renderLightboxContent();
        }
    };
    window.addEventListener("keydown", state.lightboxKeyHandler, true);
    document.body.appendChild(overlay);
    renderLightboxContent();
}

function closeFeedSettingsModal() {
    if (state.settingsKeyHandler) {
        window.removeEventListener("keydown", state.settingsKeyHandler, true);
        state.settingsKeyHandler = null;
    }
    if (state.settingsOverlayEl) {
        state.settingsOverlayEl.remove();
        state.settingsOverlayEl = null;
    }
}

export function openFeedSettingsModal() {
    ensureFeedStyles();
    closeFeedSettingsModal();

    const overlay = document.createElement("div");
    overlay.className = "ssg-feed-modal-overlay";
    overlay.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        if (e.target === overlay) closeFeedSettingsModal();
    });
    overlay.addEventListener("mousedown", (e) => e.stopPropagation());
    overlay.addEventListener("wheel", (e) => e.stopPropagation());

    const modal = document.createElement("div");
    modal.className = "ssg-feed-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");

    const head = document.createElement("div");
    head.className = "ssg-feed-modal-head";
    const title = document.createElement("span");
    title.className = "ssg-feed-modal-title";
    title.textContent = "SSG MEDIA FEED SETTINGS";
    const xBtn = document.createElement("button");
    xBtn.type = "button";
    xBtn.className = "ssg-feed-modal-close";
    xBtn.innerHTML = "&times;";
    xBtn.onclick = () => closeFeedSettingsModal();
    head.appendChild(title);
    head.appendChild(xBtn);

    const body = document.createElement("div");
    body.className = "ssg-feed-modal-body";

    if (!state.enabled) {
        const notice = document.createElement("div");
        notice.className = "ssg-feed-notice";
        notice.textContent = "Feed is currently disabled. Enable 'Enable SSG Media Feed' in ComfyUI Settings -> SSG Suite -> Smart HUD to activate it.";
        body.appendChild(notice);
    }

    // Feed Size
    const sizeField = document.createElement("div");
    sizeField.className = "ssg-feed-field";
    const sizeRow = document.createElement("div");
    sizeRow.className = "ssg-feed-field-row";
    const sizeLbl = document.createElement("span");
    sizeLbl.className = "ssg-feed-label";
    sizeLbl.textContent = "Feed Size";
    const sizeVal = document.createElement("span");
    sizeVal.className = "ssg-feed-val";
    sizeVal.textContent = `${state.settings.size}px`;
    sizeRow.appendChild(sizeLbl);
    sizeRow.appendChild(sizeVal);
    const sizeInput = document.createElement("input");
    sizeInput.type = "range";
    sizeInput.className = "ssg-feed-range";
    sizeInput.min = "88";
    sizeInput.max = "240";
    sizeInput.step = "4";
    sizeInput.value = String(state.settings.size);
    sizeInput.oninput = () => {
        state.settings.size = clampInt(sizeInput.value, 88, 240, DEFAULT_SETTINGS.size);
        sizeVal.textContent = `${state.settings.size}px`;
        saveSettings();
        applyDockGeometry();
        syncCardSizesOnly();
    };
    sizeField.appendChild(sizeRow);
    sizeField.appendChild(sizeInput);
    body.appendChild(sizeField);

    // Display Mode (Overlay / Push)
    const modeField = document.createElement("div");
    modeField.className = "ssg-feed-field";
    const modeLbl = document.createElement("span");
    modeLbl.className = "ssg-feed-label";
    modeLbl.textContent = "Display Mode";
    const modeSeg = document.createElement("div");
    modeSeg.className = "ssg-feed-seg cols-2";
    const modeButtons = [];
    [
        { val: "overlay", label: "Overlay (Float)" },
        { val: "push", label: "Push (Resize)" }
    ].forEach(({ val, label }) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `ssg-feed-seg-btn${state.settings.displayMode === val ? " active" : ""}`;
        b.textContent = label;
        b.onclick = () => {
            state.settings.displayMode = val;
            saveSettings();
            modeButtons.forEach(x => x.btn.classList.toggle("active", x.val === val));
            applyDockGeometry();
        };
        modeButtons.push({ val, btn: b });
        modeSeg.appendChild(b);
    });
    modeField.appendChild(modeLbl);
    modeField.appendChild(modeSeg);
    body.appendChild(modeField);

    // Item Count Cap
    const capField = document.createElement("div");
    capField.className = "ssg-feed-field";
    const capRow = document.createElement("div");
    capRow.className = "ssg-feed-field-row";
    const capLbl = document.createElement("span");
    capLbl.className = "ssg-feed-label";
    capLbl.textContent = "Item Count Cap";
    const capVal = document.createElement("span");
    capVal.className = "ssg-feed-val";
    capVal.textContent = `${state.settings.maxItems}`;
    capRow.appendChild(capLbl);
    capRow.appendChild(capVal);
    const capInput = document.createElement("input");
    capInput.type = "range";
    capInput.className = "ssg-feed-range";
    capInput.min = "10";
    capInput.max = String(MAX_ITEMS_CAP);
    capInput.step = "5";
    capInput.value = String(state.settings.maxItems);
    capInput.oninput = () => {
        state.settings.maxItems = clampInt(capInput.value, 10, MAX_ITEMS_CAP, DEFAULT_SETTINGS.maxItems);
        capVal.textContent = `${state.settings.maxItems}`;
        saveSettings();
        trimItemsToCap();
        updateCountLabel();
    };
    capField.appendChild(capRow);
    capField.appendChild(capInput);
    body.appendChild(capField);

    // Dock Edge
    const dockField = document.createElement("div");
    dockField.className = "ssg-feed-field";
    const dockLbl = document.createElement("span");
    dockLbl.className = "ssg-feed-label";
    dockLbl.textContent = "Dock Edge";
    const dockSeg = document.createElement("div");
    dockSeg.className = "ssg-feed-seg cols-4";
    const dockButtons = [];
    ["bottom", "top", "left", "right"].forEach(edge => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `ssg-feed-seg-btn${state.settings.dock === edge ? " active" : ""}`;
        b.textContent = edge.charAt(0).toUpperCase() + edge.slice(1);
        b.onclick = () => {
            state.settings.dock = edge;
            saveSettings();
            dockButtons.forEach(x => x.btn.classList.toggle("active", x.val === edge));
            applyDockGeometry();
            if (state.trackEl) {
                state.trackEl.scrollLeft = 0;
                state.trackEl.scrollTop = 0;
            }
        };
        dockButtons.push({ val: edge, btn: b });
        dockSeg.appendChild(b);
    });
    dockField.appendChild(dockLbl);
    dockField.appendChild(dockSeg);
    body.appendChild(dockField);

    // Media Filter
    const filterField = document.createElement("div");
    filterField.className = "ssg-feed-field";
    const filterLbl = document.createElement("span");
    filterLbl.className = "ssg-feed-label";
    filterLbl.textContent = "Media Filter";
    const filterSeg = document.createElement("div");
    filterSeg.className = "ssg-feed-seg cols-3";
    const filterButtons = [];
    [{ val: "all", label: "All" }, { val: "images", label: "Images Only" }, { val: "videos", label: "Videos Only" }].forEach(({ val, label }) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `ssg-feed-seg-btn${state.settings.filter === val ? " active" : ""}`;
        b.textContent = label;
        b.onclick = () => {
            state.settings.filter = val;
            saveSettings();
            filterButtons.forEach(x => x.btn.classList.toggle("active", x.val === val));
            renderTrackFull();
        };
        filterButtons.push({ val, btn: b });
        filterSeg.appendChild(b);
    });
    filterField.appendChild(filterLbl);
    filterField.appendChild(filterSeg);
    body.appendChild(filterField);

    // Feed Source (All incl. Previews vs Saved Only)
    const sourceField = document.createElement("div");
    sourceField.className = "ssg-feed-field";
    const sourceLbl = document.createElement("span");
    sourceLbl.className = "ssg-feed-label";
    sourceLbl.textContent = "Feed Source";
    const sourceSeg = document.createElement("div");
    sourceSeg.className = "ssg-feed-seg cols-2";
    const sourceButtons = [];
    [
        { val: "all", label: "All", title: "Include previews and saved outputs" },
        { val: "saved", label: "Saved Only", title: "Exclude temporary preview outputs" }
    ].forEach(({ val, label, title }) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `ssg-feed-seg-btn${state.settings.sourceFilter === val ? " active" : ""}`;
        b.textContent = label;
        b.title = title;
        b.onclick = () => {
            state.settings.sourceFilter = val;
            saveSettings();
            sourceButtons.forEach(x => x.btn.classList.toggle("active", x.val === val));
            renderTrackFull();
            if (state.lightboxEl) renderLightboxContent();
        };
        sourceButtons.push({ val, btn: b });
        sourceSeg.appendChild(b);
    });
    sourceField.appendChild(sourceLbl);
    sourceField.appendChild(sourceSeg);
    body.appendChild(sourceField);

    // Video Audio Default (OFF / muted by default)
    const audioRow = document.createElement("div");
    audioRow.className = "ssg-feed-field-row";
    const audioLbl = document.createElement("label");
    audioLbl.className = "ssg-feed-label";
    audioLbl.htmlFor = "ssg-feed-audio-default";
    audioLbl.textContent = "Video Audio Default (Unmuted)";
    const audioToggle = document.createElement("input");
    audioToggle.id = "ssg-feed-audio-default";
    audioToggle.type = "checkbox";
    audioToggle.className = "ssg-feed-toggle";
    audioToggle.checked = Boolean(state.settings.videoAudioDefault);
    audioToggle.onchange = () => {
        state.settings.videoAudioDefault = Boolean(audioToggle.checked);
        saveSettings();
        renderTrackFull();
    };
    audioRow.appendChild(audioLbl);
    audioRow.appendChild(audioToggle);
    body.appendChild(audioRow);

    // Completion Chime (OFF by default)
    const chimeRow = document.createElement("div");
    chimeRow.className = "ssg-feed-field-row";
    const chimeLbl = document.createElement("label");
    chimeLbl.className = "ssg-feed-label";
    chimeLbl.htmlFor = "ssg-feed-chime-default";
    chimeLbl.textContent = "Completion Chime";
    const chimeToggle = document.createElement("input");
    chimeToggle.id = "ssg-feed-chime-default";
    chimeToggle.type = "checkbox";
    chimeToggle.className = "ssg-feed-toggle";
    chimeToggle.checked = Boolean(state.settings.completionChime);
    chimeToggle.onchange = () => {
        state.settings.completionChime = Boolean(chimeToggle.checked);
        saveSettings();
    };
    chimeRow.appendChild(chimeLbl);
    chimeRow.appendChild(chimeToggle);
    body.appendChild(chimeRow);

    const foot = document.createElement("div");
    foot.className = "ssg-feed-modal-foot";
    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "ssg-feed-clear-btn";
    clearBtn.textContent = "Clear Feed";
    clearBtn.onclick = () => { clearMediaFeed(); showFeedToast("Feed cleared"); };
    const doneBtn = document.createElement("button");
    doneBtn.type = "button";
    doneBtn.className = "ssg-feed-done-btn";
    doneBtn.textContent = "Done";
    doneBtn.onclick = () => closeFeedSettingsModal();
    foot.appendChild(clearBtn);
    foot.appendChild(doneBtn);

    modal.appendChild(head);
    modal.appendChild(body);
    modal.appendChild(foot);
    overlay.appendChild(modal);

    state.settingsKeyHandler = (e) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeFeedSettingsModal(); }
    };
    window.addEventListener("keydown", state.settingsKeyHandler, true);
    document.body.appendChild(overlay);
    state.settingsOverlayEl = overlay;
}

function notifyStateChange() {
    if (typeof state.onStateChange === "function") {
        try { state.onStateChange({ enabled: state.enabled, isOpen: state.isOpen }); } catch (_) {}
    }
}

export function clearMediaFeed() {
    state.items = [];
    state.seenIds.clear();
    state.mutedOverrides.clear();
    closeLightbox();
    renderTrackFull();
}

export function isMediaFeedOpen() {
    return Boolean(state.enabled && state.isOpen);
}

export function setMediaFeedOpen(nextOpen) {
    const target = Boolean(nextOpen) && state.enabled;
    state.isOpen = target;
    saveOpenPref(Boolean(nextOpen));
    if (target) ensureDockMounted();
    applyDockGeometry();
    notifyStateChange();
}

export function toggleMediaFeed() {
    if (!state.enabled) return;
    setMediaFeedOpen(!state.isOpen);
}

export function setMediaFeedEnabled(enabled) {
    const next = Boolean(enabled);
    state.enabled = next;
    if (!next) {
        state.isOpen = false;
        closeLightbox();
        applyDockGeometry();
    } else {
        state.isOpen = loadOpenPref();
        if (state.isOpen) ensureDockMounted();
        applyDockGeometry();
    }
    notifyStateChange();
}

export function initMediaFeed(app, apiHostArg = null, options = {}) {
    if (typeof options.onStateChange === "function") state.onStateChange = options.onStateChange;
    setMediaFeedEnabled(Boolean(options.enabled));
    if (state.initialized) return;
    state.initialized = true;
    const apiHost = apiHostArg || app?.api || null;
    if (apiHost && typeof apiHost.addEventListener === "function") {
        apiHost.addEventListener("executed", (e) => {
            if (!state.enabled) return;
            const detail = e?.detail;
            const entries = extractMediaFromOutput(detail?.output, detail?.node ?? null);
            if (entries.length > 0) addMediaItems(entries);
        });
    }
}
