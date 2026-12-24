/**
 * SSG Smart HUD — Pack 2 Master Reset helpers (pure, explicit ctx binding).
 * Zero hidden module globals and zero circular imports.
 */

export function createMasterResetState() {
    return {
        purgeClusterEl: null,
        masterResetBtnEl: null,
        masterResetConfirmOverlayEl: null,
        masterResetConfirmKeyHandler: null,
        isMasterResetArmed: false
    };
}

export function isPack2ModulesInstalled() {
    return Boolean(window.SSG_MODULES_INSTALLED);
}

export function isMasterResetChordHeld(e) {
    return Boolean(e && e.ctrlKey && e.altKey && e.shiftKey && !e.metaKey);
}

export function closeMasterResetConfirmDialog(ctx) {
    const state = ctx?.state;
    if (!state) return;
    if (state.masterResetConfirmKeyHandler) {
        window.removeEventListener("keydown", state.masterResetConfirmKeyHandler, true);
        state.masterResetConfirmKeyHandler = null;
    }
    if (state.masterResetConfirmOverlayEl && state.masterResetConfirmOverlayEl.parentNode) {
        state.masterResetConfirmOverlayEl.parentNode.removeChild(state.masterResetConfirmOverlayEl);
    }
    state.masterResetConfirmOverlayEl = null;
}

export function setMasterResetArmed(armed, ctx) {
    const state = ctx?.state;
    if (!state) return;
    const nextArmed = Boolean(armed) && isPack2ModulesInstalled() && !state.masterResetConfirmOverlayEl;
    if (
        state.isMasterResetArmed === nextArmed &&
        (!state.purgeClusterEl || state.purgeClusterEl.classList.contains("is-master-reset-armed") === nextArmed)
    ) {
        return;
    }
    state.isMasterResetArmed = nextArmed;
    if (state.purgeClusterEl) {
        state.purgeClusterEl.classList.toggle("is-master-reset-armed", nextArmed);
    }
}

export function openMasterResetConfirmDialog(ctx) {
    const state = ctx?.state;
    if (!state || !isPack2ModulesInstalled()) return;
    setMasterResetArmed(false, ctx);
    closeMasterResetConfirmDialog(ctx);

    const overlay = document.createElement("div");
    overlay.id = "ssg-master-reset-confirm";
    overlay.className = "ssg-master-reset-overlay";
    overlay.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        if (e.target === overlay) closeMasterResetConfirmDialog(ctx);
    });
    overlay.addEventListener("mousedown", (e) => e.stopPropagation());
    overlay.addEventListener("wheel", (e) => e.stopPropagation());
    overlay.addEventListener("contextmenu", (e) => e.stopPropagation());

    const card = document.createElement("div");
    card.className = "ssg-master-reset-card";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-labelledby", "ssg-master-reset-title");
    card.addEventListener("pointerdown", (e) => e.stopPropagation());

    const title = document.createElement("div");
    title.id = "ssg-master-reset-title";
    title.className = "ssg-master-reset-title";
    title.textContent = "Confirm Master Reset";

    const msg = document.createElement("p");
    msg.className = "ssg-master-reset-msg";
    msg.innerHTML =
        "This will wipe saved telemetry (<code>model_pairings.json</code>, <code>module_defaults.json</code>) " +
        "and reset every SSG Pack 2 module in the active workflow back to fresh Model Matrix / drop-in defaults.";

    const actions = document.createElement("div");
    actions.className = "ssg-master-reset-actions";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "ssg-master-reset-cancel";
    cancelBtn.textContent = "Cancel";
    cancelBtn.onclick = () => closeMasterResetConfirmDialog(ctx);

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "ssg-master-reset-confirm";
    confirmBtn.textContent = "Confirm Master Reset";
    confirmBtn.onclick = () => {
        window.dispatchEvent(new CustomEvent("ssg:master_reset_request", {
            detail: { source: "hud", timestamp: Date.now() }
        }));
        closeMasterResetConfirmDialog(ctx);
    };

    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);
    card.appendChild(title);
    card.appendChild(msg);
    card.appendChild(actions);
    overlay.appendChild(card);

    state.masterResetConfirmKeyHandler = (e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
            e.preventDefault();
            closeMasterResetConfirmDialog(ctx);
        }
    };
    window.addEventListener("keydown", state.masterResetConfirmKeyHandler, true);

    document.body.appendChild(overlay);
    state.masterResetConfirmOverlayEl = overlay;
    cancelBtn.focus();
}

export function syncMasterResetCluster(ctx) {
    const hudContainer = ctx?.hudContainer;
    const state = ctx?.state;
    if (!hudContainer || !state) return;

    if (!state.purgeClusterEl || !state.purgeClusterEl.isConnected) {
        state.purgeClusterEl = hudContainer.querySelector(".ssg-hud-purge-cluster");
    }
    if (!state.purgeClusterEl) return;

    if (!isPack2ModulesInstalled()) {
        setMasterResetArmed(false, ctx);
        return;
    }

    if (!state.masterResetBtnEl || !state.masterResetBtnEl.isConnected) {
        const existing = state.purgeClusterEl.querySelector(".ssg-hud-master-reset-btn");
        if (existing) {
            state.masterResetBtnEl = existing;
        } else {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "ssg-hud-master-reset-btn";
            btn.textContent = "MASTER RESET";
            btn.title = "Master Reset (Pack 2): Wipe saved telemetry and reset active Pack 2 modules";
            btn.addEventListener("pointerdown", (e) => e.stopPropagation());
            btn.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                openMasterResetConfirmDialog(ctx);
            };
            state.purgeClusterEl.appendChild(btn);
            state.masterResetBtnEl = btn;
        }
    }

    state.purgeClusterEl.classList.toggle("is-master-reset-armed", state.isMasterResetArmed && isPack2ModulesInstalled());
}
