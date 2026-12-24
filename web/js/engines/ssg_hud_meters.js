/**
 * SSG Smart HUD — Hardware telemetry meter helpers (pure, explicit ctx binding).
 * Zero hidden module globals and zero circular imports.
 */

export const STORAGE_KEY_METER_UNITS = "ssg_hud_meter_units";

export const DEFAULT_METER_UNITS = {
    cpu: "pct",
    ram: "pct",
    gpu: "pct",
    vram: "pct",
    temp: "c"
};

export function loadMeterUnits() {
    let meterUnits = { ...DEFAULT_METER_UNITS };
    try {
        const rawUnits = localStorage.getItem(STORAGE_KEY_METER_UNITS);
        if (rawUnits) {
            const parsedUnits = JSON.parse(rawUnits);
            if (parsedUnits && typeof parsedUnits === "object") {
                meterUnits = { ...DEFAULT_METER_UNITS, ...parsedUnits };
            }
        }
    } catch (e) {
        meterUnits = { ...DEFAULT_METER_UNITS };
    }
    return meterUnits;
}

export function saveMeterUnits(meterUnits) {
    try {
        localStorage.setItem(STORAGE_KEY_METER_UNITS, JSON.stringify(meterUnits));
    } catch (e) {}
}

export function createMetersState() {
    return {
        meterCells: null,
        latestMetrics: null,
        metricsPollTimer: null,
        metricsFetchInFlight: false,
        meterUnits: loadMeterUnits()
    };
}

export function getMeterThresholdClass(pct) {
    if (typeof pct !== "number" || !Number.isFinite(pct)) return "level-cyan";
    if (pct >= 97) return "level-red";
    if (pct >= 90) return "level-orange";
    return "level-cyan";
}

export function formatGbShort(val) {
    if (typeof val !== "number" || !Number.isFinite(val)) return "--";
    return `${val.toFixed(1)}G`;
}

export function updateHudMetersDisplay(metrics, state) {
    if (!state?.meterCells || !metrics) return;
    const { meterCells, meterUnits } = state;

    const applyCell = (key, fillPct, text, tooltip) => {
        const cell = meterCells[key];
        if (!cell) return;
        const clamped = typeof fillPct === "number" && Number.isFinite(fillPct)
            ? Math.max(0, Math.min(100, fillPct))
            : 0;
        cell.fill.style.height = `${clamped}%`;
        cell.fill.className = `ssg-hud-meter-fill ${getMeterThresholdClass(clamped)}`;
        cell.val.textContent = text;
        cell.root.title = tooltip;
    };

    const cpuPct = typeof metrics.cpu_pct === "number" ? metrics.cpu_pct : null;
    const procRamGb = typeof metrics.proc_ram_gb === "number" ? metrics.proc_ram_gb : null;
    const cpuText = meterUnits.cpu === "gb"
        ? formatGbShort(procRamGb)
        : (cpuPct !== null ? `${Math.round(cpuPct)}%` : "--");
    applyCell(
        "cpu",
        cpuPct ?? 0,
        cpuText,
        `CPU: ${cpuPct !== null ? `${Math.round(cpuPct)}%` : "N/A"} | Process RAM: ${procRamGb !== null ? `${procRamGb.toFixed(1)} GB` : "N/A"} (Click to toggle % / GB)`
    );

    const ramPct = typeof metrics.ram_pct === "number" ? metrics.ram_pct : null;
    const ramUsedGb = typeof metrics.ram_used_gb === "number" ? metrics.ram_used_gb : null;
    const ramTotalGb = typeof metrics.ram_total_gb === "number" ? metrics.ram_total_gb : null;
    const ramText = meterUnits.ram === "gb"
        ? formatGbShort(ramUsedGb)
        : (ramPct !== null ? `${Math.round(ramPct)}%` : "--");
    applyCell(
        "ram",
        ramPct ?? 0,
        ramText,
        `RAM: ${ramPct !== null ? `${Math.round(ramPct)}%` : "N/A"} (${ramUsedGb !== null ? ramUsedGb.toFixed(1) : "?"}/${ramTotalGb !== null ? ramTotalGb.toFixed(1) : "?"} GB) (Click to toggle % / GB)`
    );

    const gpuPct = typeof metrics.gpu_pct === "number" ? metrics.gpu_pct : null;
    const gpuWatts = typeof metrics.gpu_watts === "number" ? metrics.gpu_watts : null;
    let gpuText = "--";
    if (meterUnits.gpu === "w" && gpuWatts !== null) {
        gpuText = `${Math.round(gpuWatts)}W`;
    } else if (gpuPct !== null) {
        gpuText = `${Math.round(gpuPct)}%`;
    }
    applyCell(
        "gpu",
        gpuPct ?? 0,
        gpuText,
        `GPU: ${gpuPct !== null ? `${Math.round(gpuPct)}%` : "N/A"}${gpuWatts !== null ? ` | Power: ${Math.round(gpuWatts)}W` : ""} (Click to toggle % / W)`
    );

    const vramPct = typeof metrics.vram_pct === "number" ? metrics.vram_pct : null;
    const vramUsedGb = typeof metrics.vram_used_gb === "number" ? metrics.vram_used_gb : null;
    const vramTotalGb = typeof metrics.vram_total_gb === "number" ? metrics.vram_total_gb : null;
    const vramText = meterUnits.vram === "gb"
        ? formatGbShort(vramUsedGb)
        : (vramPct !== null ? `${Math.round(vramPct)}%` : "--");
    applyCell(
        "vram",
        vramPct ?? 0,
        vramText,
        `VRAM: ${vramPct !== null ? `${Math.round(vramPct)}%` : "N/A"} (${vramUsedGb !== null ? vramUsedGb.toFixed(1) : "?"}/${vramTotalGb !== null ? vramTotalGb.toFixed(1) : "?"} GB) (Click to toggle % / GB)`
    );

    const tempC = typeof metrics.temp_c === "number" ? metrics.temp_c : null;
    const tempPct = tempC !== null ? (tempC / 90) * 100 : 0;
    const tempF = tempC !== null ? Math.round((tempC * 9) / 5 + 32) : null;
    const tempText = tempC === null
        ? "--"
        : (meterUnits.temp === "f" ? `${tempF}°F` : `${Math.round(tempC)}°C`);
    applyCell(
        "temp",
        tempPct,
        tempText,
        `GPU Temp: ${tempC !== null ? `${Math.round(tempC)}°C / ${tempF}°F` : "N/A"} (Click to toggle °C / °F)`
    );
}

export function buildMetersBar(ctx) {
    const state = ctx.state;
    const bar = document.createElement("div");
    bar.className = `ssg-hud-meters-bar${ctx.isMetersVisible ? "" : " hidden"}`;

    const defs = [
        { key: "cpu", label: "CPU", units: ["pct", "gb"] },
        { key: "ram", label: "RAM", units: ["pct", "gb"] },
        { key: "gpu", label: "GPU", units: ["pct", "w"] },
        { key: "vram", label: "VRAM", units: ["pct", "gb"] },
        { key: "temp", label: "TEMP", units: ["c", "f"] }
    ];

    state.meterCells = {};
    defs.forEach(({ key, label, units }) => {
        const cell = document.createElement("div");
        cell.className = "ssg-hud-meter-cell";

        const fill = document.createElement("div");
        fill.className = "ssg-hud-meter-fill level-cyan";

        const tag = document.createElement("span");
        tag.className = "ssg-hud-meter-tag";
        tag.textContent = label;

        const val = document.createElement("span");
        val.className = "ssg-hud-meter-val";
        val.textContent = "--";

        cell.appendChild(fill);
        cell.appendChild(tag);
        cell.appendChild(val);

        cell.onclick = (e) => {
            e.stopPropagation();
            const curr = state.meterUnits[key];
            state.meterUnits[key] = curr === units[0] ? units[1] : units[0];
            saveMeterUnits(state.meterUnits);
            if (state.latestMetrics) {
                updateHudMetersDisplay(state.latestMetrics, state);
            }
        };

        state.meterCells[key] = { root: cell, fill, tag, val };
        bar.appendChild(cell);
    });

    if (state.latestMetrics) {
        updateHudMetersDisplay(state.latestMetrics, state);
    }
    return bar;
}

export function shouldPollMetrics({ isHudVisible, isMetersVisible, hudContainer }) {
    return Boolean(isHudVisible && isMetersVisible && hudContainer && !document.hidden);
}

export function stopMetricsPolling(state) {
    if (state?.metricsPollTimer) {
        clearInterval(state.metricsPollTimer);
        state.metricsPollTimer = null;
    }
}

export async function fetchHudMetricsNow(state) {
    if (!state || state.metricsFetchInFlight) return;
    state.metricsFetchInFlight = true;
    try {
        const resp = await fetch("/ssg/hud/metrics");
        if (resp.ok) {
            const data = await resp.json();
            if (data && typeof data === "object") {
                state.latestMetrics = data;
                updateHudMetersDisplay(state.latestMetrics, state);
            }
        }
    } catch (e) {
    } finally {
        state.metricsFetchInFlight = false;
    }
}

export function syncMetricsPolling(ctx) {
    const state = ctx?.state;
    const canPoll = ctx?.canPoll;
    if (!state || typeof canPoll !== "function") return;

    if (canPoll()) {
        if (!state.metricsPollTimer) {
            fetchHudMetricsNow(state);
            state.metricsPollTimer = setInterval(() => {
                if (canPoll()) {
                    fetchHudMetricsNow(state);
                } else {
                    stopMetricsPolling(state);
                }
            }, 1500);
        }
    } else {
        stopMetricsPolling(state);
    }
}
