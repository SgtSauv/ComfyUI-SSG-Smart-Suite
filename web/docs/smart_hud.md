# SSG Command Deck & Smart HUD Manual

The **SSG Command Deck & Smart HUD** is the centralized operations terminal for the SSG Custom Node Ecosystem. It provides real-time canvas telemetry, wireless channel inspection, dynamic diagnostics, instant node dispensaries, and viewport navigation across both the root canvas and nested subgraphs.

> For execution models, topological loop quarantine, or PyTorch tensor buffer details, consult the **[SSG Smart Suite README](../../README.md)** and the **[SSG Master System Architecture Manual](manual.md)**.

---

## 1. Access, Deck Activation & Viewport Clamping

* **Hot-Key Toggle:** Press **Alt + S** (or your custom shortcut configured under ComfyUI **Settings → SSG Suite → SSG HUD Toggle Shortcut Key**) anywhere on the canvas to open or close the Command Deck HUD.
* **Draggable Floating Canvas Button:** Click the floating **SSG HUD** badge to toggle the HUD, drag it anywhere on screen (persisted across restarts), or double-click it to reset its default position.
* **Smart Visibility Guard:** By default, the HUD interface and floating badge mount automatically whenever at least one active `SSG*` node exists on the canvas and quietly unmount when all SSG nodes are removed. Enable **Settings → SSG Suite → Always Show SSG HUD Floating Badge on Canvas** to keep the badge accessible on blank or non-SSG canvases as well.
* **Draggable Frame & Row Trim:** Click and drag the header title bar (**SSG COMMAND DECK**) to relocate the compact **`310px`**-wide HUD anywhere on your workspace (double-click the header to reset its position). Condensed row and category spacing keeps the deck compact within `max-height: 84vh`.
* **Automatic Viewport Clamping:** Whenever categories, track drawers, telemetry meters, or the Node Dispensary expand, the HUD automatically adjusts upward so it stays inside the visible viewport without clipping past the bottom edge.
* **Per-Workflow & Global Persistence:**
  * **Saved per workflow:** Open state, panel position, collapsed categories, custom row order, node ID visibility, meters toggle, and dispensary toggle persist right inside each workflow across refreshes, cold starts, and multi-tab switches.
  * **Saved globally (browser storage):** Floating toggle badge position, media feed settings, and meter display units persist across all workflows.

---

## 2. Header Controls, Telemetry Meters & Execution Bezel

The top control tray exposes global deck utilities (left to right):

* **`D` (Dispensary Dock Toggle):** Toggles visibility of the bottom **Node Dispensary** dock (replaces the legacy filter/search bar). Saved per workflow and triggers automatic bottom-up viewport clamping when expanded or collapsed.
* **`%` (System Telemetry Meters Toggle):** Shows or hides the 5-cell live hardware telemetry bar (**CPU**, **RAM**, **GPU**, **VRAM**, **TEMP**); visibility is saved per workflow. Click any meter cell to cycle its display unit (`%` / `GB`, `%` / `W`, `°C` / `°F`), with cyan/orange/red load thresholds and global unit preferences saved in browser storage. *(Optional: install **`nvidia-ml-py`** via `pip install nvidia-ml-py` — replacing deprecated `pynvml` — for full NVIDIA **GPU %**, **temperature**, and **watts** readouts. VRAM telemetry works via `torch.cuda` regardless.)*
* **`A` (Smart Assistant Toggle — Pack 2 Only):** Mounts or dismounts the wireless zero-VRAM **SSG Smart Assistant** supervisor node (lights up Mint Green while active). **Pack 2 Visibility Note:** The **`A` button** only appears when **`ComfyUI-SSG-Smart-Modules` (Pack 2)** is installed; Pack 1 standalone hides it automatically.
* **`#` (Toggle Native Node IDs):** Toggles ComfyUI native graph node IDs across all HUD titles, receiver drawers, and context teleport menus using compact `#nodeId` format without `[ ]` brackets (supports scoped subgraph syntax like `#89:12`). Saved per workflow.
* **`?` (Documentation Deck):** Opens the offline Hub Document Viewer containing this HUD guide, the complete suite README, the master architecture manual, and any installed Smart Module manuals, NetHub Matrix, and Saved Overrides viewer.
* **`×` (Close Deck):** Collapses the HUD frame.
* **SSG Execution Timer, Feed & Purge Bezel:** Sits above the Dispensary dock in a symmetric 3-column layout:
  * **Left (`FEED` + Gear Icon):** Toggles the opt-in native **SSG Media Feed** (images + videos). Enable **Settings → SSG Suite → Smart HUD → Enable SSG Media Feed** (default **`OFF`**) to activate it; while disabled, the `FEED` button remains visible but dimmed with a tooltip pointing to Settings.
  * **Gear Icon (Feed Settings Modal):** Opens a compact modal persisting all preferences in browser storage:
    * **Layout & Cap:** **Display Mode** (`Overlay (Float)` / `Push (Resize)`), **Feed Size**, **Dock Edge** (`bottom` / `top` / `left` / `right`), and **Item Count Cap** (up to **`500`**).
    * **Filters & Audio:** **Media Filter** (`All` / `Images Only` / `Videos Only`), **Feed Source** (`All` / `Saved Only` to exclude temporary previews), **Video Audio Default** (muted/OFF), **Completion Chime** (OFF), and **Clear Feed**.
  * **Center (Cyan Execution Timer):** Strictly centered live run duration readout (`00:00.00`). Legacy model-family readout and HUD model sniffing have been removed.
  * **Right (`PURGE` + `[ V | + | R ]`):** Gray **`PURGE`** label beside the slimmed **VRAM (`V`)**, **Linked (`+`)**, and **RAM (`R`)** memory purge capsule.
  * **`Ctrl + Alt + Shift` → `MASTER RESET` (Pack 2 Only):** When **`ComfyUI-SSG-Smart-Modules` (Pack 2)** is installed, holding **`Ctrl + Alt + Shift`** transforms the `PURGE` cluster into a pulsing red **`MASTER RESET`** button. Clicking it opens a confirmation dialog before wiping saved telemetry (`model_pairings.json`, `module_defaults.json`) and resetting active Pack 2 modules back to fresh Model Matrix / drop-in defaults. Hidden and inactive on Pack 1 standalone.

### 2.1 Native SSG Media Feed Controls & Actions
* **Overlay vs. Push Display Modes:** Defaults to **`Overlay (Float)`** (floats over the canvas). Switching to **`Push (Resize)`** reserves space along the active dock edge—shrinking the ComfyUI canvas cleanly in both Vue Nodes 2.0 and Classic mode so nothing is covered—and restores the full viewport automatically when hidden or disabled.
* **Compact Count-Only Title Bar:** Displays a live item count badge (omitting the redundant `"SSG FEED"` label) alongside **Gear**, **CLR**, and **Close** so narrow vertical docks never cramp or wrap.
* **Single-Axis Smooth Scroller (Cap `500`):** Docks to `bottom` or `top` (horizontal scroll, newest on left) or `left` or `right` (vertical scroll, newest on top), holding up to **`500`** items. Mouse wheel smoothly scrolls along the active axis without zooming the canvas.
* **Smart Idle Snap-Back (~15s):** Hovering or scrolling pauses auto-scroll so new generations never yank your position; after ~15 seconds of inactivity the strip smoothly returns to the newest item.
* **Video Cards:** Render alongside images with a corner play icon and mute/unmute button honoring your audio default. Hovering **~0.5s** plays inline; leaving pauses in place without resetting playback position.
* **Lightbox Zoom/Pan & Auto-Follow:** Click any thumbnail to open the lightbox preview (**`Left`/`Right`** arrows step through items, **`Esc`** closes). Use **mouse wheel zoom (`1x`–`8x`)**, **click-and-drag pan** while zoomed, and **double-click** (or the **`100%`** reset button) to snap back to fit; zoom resets cleanly when switching items. The minimal icon-forward bottom bar wraps the **full filename** alongside the exact **resolution** readout (e.g., `1024 × 1024`, shown once loaded), and exposes **`Auto-follow`** (persisted toggle), **`100%`**, **`Desktop`** (images only), and **`Close`**.
* **Windows Actions:** Available from image card hover icons and the lightbox toolbar—**Set as Desktop** (images only), restricted strictly to ComfyUI's `output` and `temp` directories. *(The legacy **Open Location** / Explorer action was removed in V4.5.2.)*

---

## 2.5 Multi-Tab Isolation & Clean Refreshes

Each open workflow tab is tracked independently so switching tabs or loading large graphs stays fast and flicker-free:

* **Per-Tab Isolation:** Every open workflow tab keeps its own separate Pipe, Socket, and HUD state. Background tabs update in isolation without bleeding nodes, channels, or badges into the active tab.
* **Batched Cold-Start & Tab-Switch Updates:** While a workflow is loading or switching tabs, redundant per-node refreshes are grouped into a single clean update pass (with a brief safety fallback) so everything renders smoothly without flicker or stale state.

---

## 3. Node Roster & Functional Reference

The HUD continuously tracks and dispenses these 9 foundational suite nodes:

| Node Designation | Functional Summary | Primary HUD Interaction |
| :--- | :--- | :--- |
| **SSG Smart Pipe** (`SSGSmartPipe`) | Master broadcaster multiplexing up to 24 arbitrary lanes (`MODEL`, `LATENT`, `VAE`, etc.) into a named wireless bus. | Rename channel, lock/unlock schema, monitor receiver health, spawn bound Satellites. |
| **SSG Smart Satellite** (`SSGSmartSatellite`) | Downstream receiver extracting signal subsets from Pipes, Routers, or Gates with unlinked slot pruning. | Teleport camera to receiver; setup and schema warnings bubble up to parent rows. |
| **SSG Smart Router** (`SSGSmartRouter`) | A/B crossbar switcher comparing models or conditioning stacks across paired inputs (`A0/B0` to `A11/B11`). | Instant state toggle (`BANK A` ↔ `BANK B`), schema locking, spawn bound Satellites. |
| **SSG Smart Gate** (`SSGSmartGate`) | Inline valve managing loop injection (`_TX`/`_RX`) with pre-pass execution quarantine. | Instant state toggle (`INJECT` ↔ `BYPASS`), schema locking, spawn Relay/Return pair. |
| **SSG Smart Gate Relay** (`SSGSmartGateRelay`) | Dedicated loop entry receiver capturing `{Channel}_TX` signals directly from the master gate. | Teleport focus, slot-mismatch alerts, single-pair spawn enforcement. |
| **SSG Smart Gate Return** (`SSGSmartGateReturn`) | Dedicated loop terminal capturing `{Channel}_RX` signals and piping them back to the master pipeline. | Teleport focus, broken return wire alerts, single-pair spawn enforcement. |
| **SSG Smart Vault** (`SSGSmartVault`) | Inline tensor buffer and execution severer eliminating redundant upstream re-computation. | Tri-state operational cycling (`BUFFER` ➔ `FROZEN` ➔ `PLAYBACK`), schema locking. |
| **SSG Smart Socket** (`SSGSmartSocket`) | Universal inline transceiver morphing its I/O layout to host zero-wire Smart Module appliances. | Vacant bay escalation, active tenant eviction, spawn companion module appliance. |
| **SSG Smart Tag** (`SSGSmartTag`) | Single-slot passthrough anchor establishing hard naming boundaries and explicit type overrides. | Label editing, datatype override configuration, collision warning telemetry. |

---

## 4. Interaction Contracts & Operating Procedures

### Name-Only Click & Modifier-Key Controls
Row click actions trigger strictly on the **module name** (clicking empty row space between the name and right-hand pills does nothing; there is no double-click soft bypass or `Shift+Click` rename):
* **`Click` (on module name):** Toggles an active, pulsating cyan canvas halo around the transmitter, receiver, and companion module assigned to that channel. Renders instantly on the upper **`overlayCtx`** layer under Vue Nodes 2.0 and on the base canvas in Classic mode, including container highlights and subgraph link badges (`⚡ [SUBGRAPH LINK]`) for collapsed subgraphs. Click the name again to extinguish the halo.
* **`Ctrl+Click` (on module name):** Toggles **Bypass Module** (soft bypass — bypasses the module itself without bypassing the socket).
* **`Ctrl+Alt+Click` (on module name):** Toggles **Bypass Socket** (hard bypass — bypasses the socket wiring and its paired module together).

### Bypass Overlays & Dimming
Bypassed rows render a centered, full-row transparent overlay displaying:
* **`HARD BYPASSED`** (red) — when the socket and paired module are hard-bypassed.
* **`SOFT BYPASSED`** (orange) — when only the module is soft-bypassed.
Both states apply **color-preserving dimming** so underlying pills and bus lane hues remain clearly legible.

### Per-Lane Bus Colors (`B0`–`B5`) & Row Trim
* **Borderless Dim-Translucent Pills:** Bus lanes **`B0`–`B5`** render as matching borderless dim-translucent pills across the Command Deck and companion modals (**Slate**, **Cyan**, **Mint**, **Lavender**, **Pale Rose**, **Muted Yellow**).
* **Collision Warning:** Conflicting bus assignments surface a prominent orange collision warning.
* **Compact Row Trim:** `310px` HUD width with `#nodeId` labels without `[ ]` brackets.

### Pipeline Ordering & Drag-and-Drop Reorder
* **Topological Pipeline Order:** Rows are ordered upstream → downstream across links, Pipe/Router→Satellite hops, Gate loops, and subgraphs.
* **Manual Reorder (`6px` Grip Handle):** Drag any row by its minimal **`6px` grip handle** to reorder within its category (persisted per workflow in `app.graph.extra.ssg_hud`).
* **Reset Order:** Use the right-click context menu option to reset custom ordering back to automatic pipeline order.

### Right-Click: Context Command Deck
Right-clicking any channel row opens the streamlined context menu:
* **`Rename Module`** *(rename lives in the context menu only)*
* *Divider*
* **`Bypass Module`** *(hint: `Ctrl+Click`)*
* **`Bypass Socket`** *(hint: `Ctrl+Alt+Click`)*
* *Divider*
* **`Focus Socket`**
* **`Focus Module`**
* Additional context actions (such as reset to pipeline order when customized, schema lock/edit, spawners, or Tag datatype overrides) appear as applicable to the node type.

### Drawer Expansion (▶ Chevron)
Clicking the chevron arrow on the right side of a row expands the track manifest drawer:
* Lists every active pin name registered to the bus (truncated to 24 characters).
* Displays live warnings (such as `⚠ Schema Unlocked`, `⚠ Affiliates Desync`, or `✖ Return Loop Missing Wire`).

---

## 5. Visual Diagnostics & Multi-Tier Telemetry

The Command Deck acts as an onboard flight recorder. Channel rows continuously audit downstream receivers, unlinked wires, and missing pair components, bubbling alerts up to the HUD using standardized diagnostic tiers:

| Visual State | Hex Code | Meaning & Underlying Trigger Condition | Recommended Resolution |
| :--- | :--- | :--- | :--- |
| **Tier 0: Nominal** | `#00e5ff` | **Nominal.** Channel is locked, synchronized, and active. | No action required. Workflow ready for queue. |
| **Tier 1: Advisory** | `#ffcc00` | **Setup / Edit State.** Node has an unlocked schema, an unpruned Satellite, or generation drift (`v_sat < v_master`). | Prune unused slots on Satellite, or click `[Lock Schema]` on transmitter. |
| **Tier 2: Fault** | `#ff7700` | **Signal Failure.** Active injection loop wire missing, vacant socket bay, unlinked router input, or tag type mismatch. | Check drawer warning; wire missing inputs, attach missing companion module, or fix datatype collision. |
| **Tier 3: Blocker** | `#ff3333` | **Critical Error.** Transmitter has no channel assigned or an invalid channel identifier. | Assign a valid channel string in Slot 2. |
| **Mint Green** | `#00ff88` | **Playback Mode.** `SSGSmartVault` is outputting cached tensors from memory with upstream execution completely severed. | Normal cache state. Set `cache_switch = False` to return to live passthrough. |
| **Deep Ice Blue** | `#38bdf8` | **Frozen Buffer.** `SSGSmartVault` buffer memory is locked against upstream overwrites. | Normal cache state. Set `flush_switch = True` to resume live buffer recording. |
| **Neon Purple** | `#b026ff` | **Buffer Active.** `SSGSmartVault` is actively passing live signals while updating in-memory tensor cache. | Normal caching state. |
| **Muted Charcoal** | `#555b66` | **Bypass Mode.** `SSGSmartGate` is bypassing loop signals internally. Downstream loop nodes are quarantined from execution. | Click state badge to toggle back to `INJECT` when loop processing is desired. |

---

## 6. Zero-Plumbing Quick-Palette Dispensary (`D` Toggle)

Anchored at the bottom of the HUD (and toggled on or off anytime via the **`D`** header button), the **Node Dispensary** allows instant node creation without searching context menus:

* **Pack 1 Core Grid (3×3 — 9 Slots):** Always exposes the 9 foundational Pack 1 nodes (**Pipe, Satellite, Router, Vault, Gate, Relay, Return, Tag, Socket**). Note that **SSG Smart Socket** (`Socket`) is part of Pack 1 and is always present.
* **Pack 2 Expansion Grid (4×3 — 12 Slots, Pack 2 Only):** When **`ComfyUI-SSG-Smart-Modules` (Pack 2)** is installed, the dock automatically expands to a 4×3 grid adding the Smart Modules-specific dispensary items: **`Model Aud.`** (`SSGModelAudition`), **`LoRA Aud.`** (`SSGLoraAudition`), and the **12th encrypted slot**. None of these Pack 2 items (nor the **`A`** Smart Assistant header button) appear when running Pack 1 standalone.
* **Locked 12th Dispensary Slot (`🔒 ???`):** Renders as a locked crimson chip labeled **`🔒 ???`** that is currently corrupted and locked—you will need to find a way to unlock it.
* **Cursor-Attached Drop:** Click any active chip to instantiate an unassigned node attached directly to your mouse cursor, then move anywhere on the canvas and click once to place it.

---

## 7. Contextual Zero-Friction Spawners (`[RX]` & `[MOD]`)

Located on individual channel rows, contextual action buttons eliminate manual configuration:

* **`[RX]` (Pipes & Routers):** Spawns an unpruned `SSGSmartSatellite` directly under your cursor, pre-bound to that exact channel name and generation manifest. Move and click to place.
* **`[RX]` (Gates - Single Pair Guard):** Spawns a pre-bound, synchronized `SSGSmartGateRelay` and `SSGSmartGateReturn` pair side-by-side attached to your cursor. Once a Relay/Return pair exists on the canvas for a Gate, the `[RX]` button disables to prevent broken multi-point injection loops.
* **`[MOD]` (Sockets - 1:1 Tenant Guard):** Spawns the exact companion appliance module configured in the socket's schema selector, pre-bound to that socket's bay. If a companion module is already active on the canvas, the button disables to prevent duplicate tenant collisions.

---

## 8. Summary of Key Operational Tips

* **Clearing Ghost Links:** Swapping a module schema on an active `SSGSmartSocket` automatically purges and evicts previous companion appliances, setting their target to `"Available"`.
* **Dynamic Pin Naming Latency:** If connecting a final input wire leaves the slot label blank (`"◦"`), click the slot once or lock the schema to force the engine to refresh the label.
* **Quarantine Verification:** Setting an `SSGSmartGate` to `BYPASS` automatically excises all downstream companion appliances and loop nodes from prompt compilation, saving compute and VRAM.