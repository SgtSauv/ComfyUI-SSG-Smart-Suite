# SSG Smart Suite V4.5.5 for ComfyUI

[![GitHub](https://img.shields.io/badge/GitHub-Repository-181717?logo=github)](https://github.com/SgtSauv/ComfyUI-SSG-Smart-Suite)
[![Civitai](https://img.shields.io/badge/Civitai-Model_Page-0080FF?logo=civitai)](https://civitai.com/models/2889469/comfyui-ssg-smart-suite)
[![Civitai Red](https://img.shields.io/badge/Civitai_Red-Model_Page-E53935?logo=civitai)](https://civitai.red/models/2889469/comfyui-ssg-smart-suite)
[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-Donate-orange?style=flat-square&logo=buy-me-a-coffee)](https://www.buymeacoffee.com/sgtsauv)

> *"We build tools that tune the engine. We don't just repaint the chassis."*

---

## 🔧 What's New in V4.5.5

* **Media Feed Split-Pane Report Viewer:** Added a persisted **`Report: ON/OFF`** split-pane toggle to the Media Feed lightbox to inspect matching `.txt` sidecar reports alongside generated outputs (automatically hidden when no sidecar file exists).
* **Dispensary Companion State Sync Fix:** Corrected the backend status endpoint path used when checking optional Pack 2 dispensary slot state, eliminating spurious 404 console errors.

---

## 🧭 Overview & Command Deck Architecture

The **SSG Smart Suite** is a 9-node, industrial-grade, signal routing, state sequencing, and wireless execution architecture designed for complex ComfyUI workflows. It eliminates visual wiring clutter across complex graphs through reliable zero-latency wireless bus topologies, dynamic slot scaling, and centralized real-time telemetry.

---

![SSG Smart Suite Hero Banner](web/assets/ssg_smart_suite_hero.png)

---

Every SSG node operates as an intelligent terminal:
* **Dynamic Footprint:** Nodes feature flexible, content-responsive bounds. Legacy static constraints have been updated to allow wide labels and custom track nomenclature to breathe without visual clipping.
* **Integrated Micro-Status Banner:** Anchored at the top of each node, the Slot 0 banner serves as an onboard flight recorder, displaying active state telemetry, channel modes, and schema locks at a glance.
* **Headless Background Bus:** Signals are serialized and resolved across subgraphs without performance degradation, execution loops, or serialization overhead.
* **Pre-Pass Topological Loop Quarantine:** Bypassed injection loops now excise downstream companion modules (e.g., Face Detailers, LoRA Decks) and nested SSG nodes during prompt compilation, ensuring unengaged loops consume zero compute and zero VRAM.

---

## ⚡ Installation

> **Tested ComfyUI Version Requirement:** Pack 1 (`v4.5.0`) has been tested and verified against **ComfyUI Core `0.50.0` (0.5x)** and **`comfyui_frontend_package` `1.62.3`**. If you are running older ComfyUI backend or frontend builds and encounter UI/HUD issues (such as halos, overlays, or persistence), please update to the current ComfyUI core and frontend package.

> **Optional NVIDIA GPU Telemetry (`nvidia-ml-py`):** For full NVIDIA GPU telemetry readouts (**GPU %**, **temperature**, and **watts**) on the Smart HUD, install **`nvidia-ml-py`** (`pip install nvidia-ml-py`, replacing the deprecated `pynvml` package) in your ComfyUI Python environment. Without it, those three readouts gracefully stay blank/`None` while VRAM telemetry continues to work normally via `torch.cuda`.

### Option 1: ComfyUI-Manager (Recommended)
1. Open **ComfyUI-Manager** inside ComfyUI.
2. Search for `SSG Smart Suite`.
3. Click **Install** and restart ComfyUI.

### Option 2: Git Clone
Open a terminal in your `ComfyUI/custom_nodes` directory and run:

git clone https://github.com/SgtSauv/ComfyUI-SSG-Smart-Suite.git

### Option 3: Comfy Registry
Run the following from the terminal window in your active ComfyUI environment:

comfy node registry-install comfyui-ssg-smart-suite

### Option 4: Civitai Download
Download the zip file and extract the ComfyUI-SSG-Smart-Suite folder and its contents to your custom_nodes folder. Make sure to not use the initial unzip folder path if present.

ComfyUI/custom_nodes/ComfyUI-SSG-Smart-Suite/README.md is correct, ComfyUI/custom_nodes/name-of-zip-file/ComfyUI-SSG-Smart-Suite/README.md is wrong. 


Restart ComfyUI.

---

## 🎮 SSG Smart HUD Command Deck (`Alt + S`)

![SSG Smart HUD Command Deck](web/assets/ssg_smart_hud.png)

Press **`Alt + S`** (customizable via **Settings → SSG Suite**) or click the draggable floating **SSG HUD** badge to open the Command Deck:
* **`D` Dispensary Dock:** Toggles the bottom quick-spawn dock—a 3×3 core grid (9 Pack 1 nodes incl. **Smart Socket**) that expands to 4×3 when **Pack 2** is installed (`Model Aud.`, `LoRA Aud.`, and the locked **`🔒 ???`** 12th slot—currently corrupted and locked, find a way to unlock it).
* **`%` Telemetry, Feed & Purge Bezel:** Toggleable 5-cell **CPU / RAM / GPU / VRAM / TEMP** hardware meters (click cells to cycle units) plus the redesigned 3-column bezel: **`FEED` + Gear** (opt-in native image/video feed) on the left, strictly centered cyan execution timer, and gray **`PURGE`** + **`[ V | + | R ]`** memory purge capsule on the right.
* **`A` Smart Assistant Toggle (Pack 2 Only):** Shows the **`A`** wireless Smart Assistant toggle only when **`ComfyUI-SSG-Smart-Modules`** (Pack 2) is installed.
* **`Ctrl + Alt + Shift` `MASTER RESET` (Pack 2 Only):** Swaps `PURGE` into a pulsing red **`MASTER RESET`** button while holding **`Ctrl + Alt + Shift`** (with confirmation dialog) only when **`ComfyUI-SSG-Smart-Modules`** (Pack 2) is installed.
* **Name-Only Controls & Right-Click Context Menu:** On the `310px`-wide deck, clicking empty row space does nothing. Click a **module name** to toggle its pulsing cyan halo (visible over nodes in both Vue Nodes 2.0 and Classic mode, including subgraph link badges), **`Ctrl+Click`** to toggle **Bypass Module** (soft bypass), or **`Ctrl+Alt+Click`** to toggle **Bypass Socket** (hard bypass). Bypassed rows display centered **`HARD BYPASSED`** (red) or **`SOFT BYPASSED`** (orange) full-row overlays with color-preserving dimming. Right-click offers **`Rename Module`**, **`Bypass Module`** (`Ctrl+Click`), **`Bypass Socket`** (`Ctrl+Alt+Click`), **`Focus Socket`**, and **`Focus Module`**.
* **Bus Lanes, Ordering, Spawners & Persistence:** Borderless dim-translucent **`B0`–`B5`** lane pills (**Slate, Cyan, Mint, Lavender, Pale Rose, Muted Yellow**) with orange collision warnings, **`#nodeId`** labels, upstream → downstream **pipeline ordering** with **`6px` grip** per-category drag-and-drop reorder (right-click to reset), one-click **`[RX]`** / **`[MOD]`** cursor spawners, and **`?`** offline Docs Viewer. Workflow-scoped HUD state saves inside each workflow; global preferences remain in browser storage.

> Full HUD reference: **[SSG Command Deck & Smart HUD Manual](web/docs/smart_hud.md)**.

---

## 🧩 The Core Node Roster

### 1. SSG Smart Pipe (`SSGSmartPipe`)

![SSG Smart Pipe](web/assets/node_pipe.png)

Master signal broadcaster bundling up to 24 arbitrary lanes (`MODEL`, `CLIP`, `VAE`, `LATENT`, Prompts, etc.) into a named wireless bus. Spawns in Edit Mode with wildcard parking dots (`"◦"`); click `[ Lock Schema ]` to serialize and broadcast.

### 2. SSG Smart Satellite (`SSGSmartSatellite`)

![SSG Smart Satellite](web/assets/node_satellite.png)

Multi-track bus receiver consuming signal subsets from active Pipe or Router channels across the root canvas or within subgraphs. Select a channel, click `[ Spawn Tracks ]`, connect needed outputs, and click `[ Prune Unused ]` to collapse unlinked slots while preserving track indexing.

### 3. SSG Smart Router (`SSGSmartRouter`)

![SSG Smart Router](web/assets/node_router.png)

A/B crossbar selector for comparing models, conditioning stacks, or pipelines. Connect paired inputs (`A0`/`B0` through `A11`/`B11`). Toggling Bank A / Bank B switches downstream receivers instantly without severing wires. All inputs on both banks are tagged with native ComfyUI lazy evaluation, so the graph compiler treats the inactive bank as completely detached for that run. This results in zero VRAM usage and zero compute time on the dormant branch.

### 4. SSG Smart Gate Trio (`SSGSmartGate`, `SSGSmartGateRelay`, `SSGSmartGateReturn`)

![SSG Smart Gate Trio](web/assets/node_gate_trio.png)

* **Master Gate:** Inline valve managing `{Channel}_TX` and `{Channel}_RX` streams.
* **Gate Relay:** Placed at loop entry to receive live `{Channel}_TX` data.
* **Gate Return:** Placed at loop exit (`OUTPUT_NODE = True`) to return `{Channel}_RX` signals back to the main pipeline.
* **Bypass / Inject:** When bypassed, signals pass through internally, and loop nodes are quarantined from execution to eliminate compute and VRAM overhead.

### 5. SSG Smart Vault (`SSGSmartVault`)

![SSG Smart Vault](web/assets/node_vault.png)

Inline tensor buffer and execution severer for prompt iteration and caching utilizing native ComfyUI lazy evaluation, meaning zero compute time and zero VRAM usage for all cached upstream tensors while in Playback mode:
* ⚡ **`[ PLAYBACK ]` (Mint Green):** Severs upstream dependencies during prompt compilation; outputs cached tensors from memory with zero upstream computation.
* 🔴 **`[ BUFFER ]` (Neon Purple):** Passes signals through live while continuously caching in-memory tensor buffers.
* ❄ **`[ FROZEN ]` (Deep Ice Blue):** Passes signals live while locking buffer contents against upstream overwrites.

### 6. SSG Smart Socket (`SSGSmartSocket`)
---
![SSG Smart Socket](web/assets/node_socket.png)
---
Universal in-line transceiver that dynamically morphs its physical inputs and outputs to host zero-wire companion modules from the SSG Smart Modules pack. Enforces strict 1:1 tenant pairing and escalates to Tier 2 Fire Opal Orange if vacant.

### 7. SSG Smart Tag (`SSGSmartTag`)

![SSG Smart Tag](web/assets/node_tag.png)

Single-slot passthrough node acting as an explicit naming boundary and datatype override for upstream anchor sniffing. The SSG TX nodes utilize a recursive drill engine to auto-name slot inputs upon connection. The tag can be used prior to those nodes to override what the drill decided on. *CUSTOM NAMED NODES* are also used to name incoming slot connections.

---

## 🔍 Recursive Autonaming Drill Engine

Connecting a wire to an SSG dynamic slot crawls upstream topology across reroutes, subgraphs, and bridges to resolve track names automatically:
1. 🏷 **SSG Smart Tag (Hard Stop):** Halts immediately upon encountering a Tag, capturing its custom label and datatype override.
2. ✏ **Custom Renamed Node:** Captures user-defined custom named node titles (`node.title !== node.type`) as definitive track names.
3. 📦 **Multi-Output Slot Mapping:** Resolves known multi-output slot signatures automatically (e.g., `CheckpointLoaderSimple` slot 0 = `MODEL`, slot 1 = `CLIP`, slot 2 = `VAE`).
4. 🌉 **Subgraph Bridge Proxies:** Traverses `GraphInput` / `SubgraphInput` proxies to find origin labels across nested subgraphs.
5. ⚙ **Fallback Output Definitions:** Uses upstream slot labels or output datatypes (`LATENT`, `IMAGE`, `CONDITIONING`, etc.).

---

## 🚦 Visual Diagnostics & Telemetry

Status indicators render across the Slot 0 banner and Command Deck:

| Diagnostic Tier | Hex Code | Visual State | Trigger Condition |
| :--- | :--- | :--- | :--- |
| **Tier 0: Nominal** | `#00e5ff` | Electric Cyan | Channel locked, registry synchronized, all links verified active. |
| **Tier 1: Advisory / Setup** | `#ffcc00` | Amber Yellow | Node in `[Edit Mode]`, Satellite unpruned, Socket unassigned, or generation desync. |
| **Tier 2: Critical Fault** | `#ff7700` | Fire Opal Orange | Severed loop wire, unlinked input on locked node, vacant module bay, or datatype collision. |
| **Tier 3: Execution Fault** | `#ff3333` | Crimson Red | Channel unassigned, invalid ID, or target channel `[Unavailable]`. |
| **Live Recording / Buffer** | `#b026ff` | Neon Purple | `SSGSmartVault` live caching pass active (`[flush_switch = True]`, `[cache_switch = False]`). |
| **Frozen Buffer / Locked** | `#38bdf8` | Deep Ice Blue | `SSGSmartVault` cache retention locked against overwrites (`[flush_switch = False]`, `[cache_switch = False]`). |
| **Active Cache / Playback** | `#00ff88` | Mint Green | `SSGSmartVault` in-memory playback mode with upstream severed (`[cache_switch = True]`). |
| **Loop Bypassed** | `#555b66` | Muted Charcoal | `SSGSmartGate` injection disabled or path deactivated (`[injection_loop = False]`). |

---

## 📚 Documentation & Architecture Manual

For complete technical specifications, schema generation tracking, and PyTorch runtime memory management, refer to the full manual:

👉 **[SSG Smart Suite V4.5.2 System Architecture Manual](web/docs/manual.md)**

---

**[Example Workflow](examples/SSG_Smart_Suite.json)**

---

## 🤝 Community & Links

* **GitHub Issues:** [Report a Bug / Feature Request](https://github.com/SgtSauv/ComfyUI-SSG-Smart-Suite/issues)
* **Civitai:** [SSG Smart Suite on Civitai](https://civitai.com/models/2889469/comfyui-ssg-smart-suite)
* **Civitai Red:** [SSG Smart Suite on Civitai Red](https://civitai.red/models/2889469/comfyui-ssg-smart-suite)

Created by **SgtSauv**

### Support

If you find these nodes helpful and want to support continued development:

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-Donate-orange?style=for-the-badge&logo=buy-me-a-coffee)](https://www.buymeacoffee.com/sgtsauv)

---

## 📜 Version History

### v4.5.5
* **Media Feed Split-Pane Report Viewer (`__init__.py`, `web/js/engines/ssg_hud_feed_engine.js`, `web/js/engines/ssg_hud_feed_styles.js`):** Added a path-clamped `GET /ssg/feed/report` endpoint (strictly scoped to ComfyUI's `output`, `temp`, and `input` directories for `.txt` sidecar files with a 512 KB read cap) and a persisted **`Report: ON/OFF`** split-pane toggle inside the Media Feed lightbox. Renders sidecar report text safely via `textContent` in a responsive side-by-side desktop / stacked mobile layout, resets zoom cleanly on layout toggle, and automatically hides the button when an output has no matching `.txt` sidecar.
* **Dispensary Companion State Sync Fix (`web/js/engines/ssg_hud_bus_helper.js`):** Fixed the backend API path prefix used when probing optional Pack 2 dispensary slot unlock status, preventing 404 console errors.

### v4.5.4 (2026-12-28)
* **Smart Gate full-ID subgraph fix (`web/js/ssg_extension_entry.js`):** Removed the 5 bare short-ID (`String(graphNode.id)` / `String(candNode.id)` / `String(candGraphNode.id)`) insertions into `quarantinedNodeIds` across bypassed relay/return marking, downstream/upstream contagion walks, and socket quarantine, and simplified the primary flattening loop check to `quarantinedNodeIds.has(nodeId)`. This prevents colliding top-level nodes from being mistakenly quarantined when subgraph nodes share the same numeric ID.
* **Subgraph map collision fix (`web/js/ssg_extension_entry.js`, line 350):** Removed `graphNodeByExecutionId.set(localId, n)` inside `collectNodes()` so subgraph nodes can no longer overwrite top-level node entries in `graphNodeByExecutionId` during `graphToPrompt` flattening.

### v4.5.3
* **XSS Hardening (`web/js/engines/ssg_docs_engine.js`):** Added strict URL scheme allowlists, attribute quote escaping, and safe escaping for API responses and error messages in the offline Docs Viewer Markdown renderer.
* **Smart HUD DOM Escaping (`web/js/ssg_smart_hud.js`):** Replaced unsafe HTML interpolation with `textContent` and `createTextNode` DOM updates for safer rendering.

### v4.5.2
* **Optional `nvidia-ml-py` GPU Telemetry:** Replaced `nvidia-smi` subprocess polling with optional `nvidia-ml-py` (`pynvml`) telemetry for Smart HUD GPU %, temperature, and wattage readouts. VRAM telemetry via `torch.cuda` continues to work even if `nvidia-ml-py` is not installed.
* **Removed "Open in Explorer" Action:** Removed the feed's "Open in Explorer" button and `POST /ssg/feed/open_in_explorer` backend route (keeping **Set as Desktop** for images).
* **Inline Base64 Completion Chime:** Replaced the Web Audio `AudioContext` chime generator with a lightweight inline base64-encoded WAV played via `Audio`.
* **Registry Hygiene:** All three changes clear ComfyUI Registry `yara_scan` false-positive flags while keeping Pack 1 zero-dependency.

### v4.5.1
* **Quick Patch:** Fixed a cache-key collision bug in **SSG Smart Vault** when running multiple vaults in the same workflow (each vault now keeps its own isolated `vault_id`), and added a couple minor tweaks to the **Smart HUD Docs Viewer** (collapsible NetHub Matrix card support, centered/responsive image handling, and wider desktop modal sizing).

### v4.5.0

> **Ready for Pack 2:** **Version 4.5.0** brings **`ComfyUI-SSG-Smart-Suite` (Pack 1)** fully in line for the upcoming **`ComfyUI-SSG-Smart-Modules` (Pack 2)** release—adding multi-tab isolation, live hardware telemetry, upgraded HUD controls, and unified bypass handling while remaining clean and standalone on Pack 1.

#### Command Deck & Smart HUD Upgrades
* **Redesigned Execution Timer Bezel (Feed + Centered Timer + Purge):** Rebuilt the HUD timer bar into a symmetric 3-column grid: **Left** holds the **`FEED`** button + adjacent **Gear** settings icon, **Center** keeps the cyan execution timer strictly centered, and **Right** moves the gray **`PURGE`** label and slimmed **`[ V | + | R ]`** memory purge capsule (still releasing cached Pack 2 segmenter models when installed). Removed the legacy model-family readout and HUD model taxonomy completely.
* **Opt-In Native SSG Media Feed:** Added a new ComfyUI setting (**Settings → SSG Suite → Smart HUD → Enable SSG Media Feed**, default **`OFF`**) so Pack 1 never covers another feed by accident. When disabled, the **`FEED`** button remains visible on the HUD in a dimmed state with a clear tooltip pointing to Settings.
  * **Images + Videos & Smart Scrolling:** Captures newly generated outputs automatically along a single-axis smooth scroller (horizontal on `bottom`/`top` docks with newest on left; vertical on `left`/`right` docks with newest on top) plus **~15s smart idle snap-back** that never yanks scroll while hovering or browsing.
  * **Inline Hover Video Playback:** Video cards sit alongside images with a corner play badge and mute/unmute toggle (muted by default). Hovering **~0.5s** plays inline; leaving pauses in place without resetting playback position.
  * **Lightbox, Zoom & Pan:** Clicking any card opens a clean cyan-accented lightbox (`Left`/`Right` arrows step items, `Esc` closes) with **mouse-wheel zoom (`1x`–`8x`)**, **click-and-drag pan**, **double-click / `100%` reset**, and a persisted **`Auto-follow`** checkbox that cycles newly generated outputs live while open.
  * **Windows Quick Actions:** Each image offers **Set as Desktop**, safely restricted to ComfyUI's `output` and `temp` folders. *(The legacy **Open Location** / Explorer action was removed in V4.5.2.)*
  * **Feed Settings Modal (Gear Icon):** Compact modal persisting all preferences in browser storage:
    * **Display & Layout:** **Display Mode** (**`Overlay (Float)`** or **`Push (Resize)`**, default Overlay—Push docks into the active edge so ComfyUI shrinks to fit cleanly without covering the canvas), **Feed Size**, **Dock Edge** (`bottom` / `top` / `left` / `right`), and **Item Count Cap** (up to **`500`**).
    * **Filtering & Audio:** **Media Filter** (`All` / `Images Only` / `Videos Only`), **Video Audio Default** (muted/OFF), **Completion Chime** (OFF), and **Clear Feed**.
    * **Compact Title Bar:** Shows a live item count badge only (no redundant `"SSG FEED"` label) alongside **Gear**, **CLR**, and **Close**.
* **`D` Dispensary Dock Toggle, Condensed Layout & Viewport Clamping:** Replaced the legacy header search popover with a **`D`** toggle (saved per workflow), tightened vertical row/category spacing (`max-height: 84vh`), and added automatic bottom-up viewport clamping so expanding docks never clip off-screen.
* **3×3 / 4×3 Dispensary Expansion & Locked 12th Slot:** Pack 1 always exposes the 3×3 core grid (9 foundational nodes, including **SSG Smart Socket**). Installing **Pack 2** expands the dock to 4×3, adding **`Model Aud.`**, **`LoRA Aud.`**, and the locked **`🔒 ???`** 12th slot (currently corrupted and locked—find a way to unlock it).
* **`%` Live Hardware Telemetry Meters:** Toggleable 5-cell **CPU / RAM / GPU / VRAM / TEMP** bar with click-to-cycle units (`%`/`GB`, `%`/`W`, `°C`/`°F`) and calibrated cyan/orange/red load thresholds (cyan ≤ 89%, orange 90–96%, red 97%+).
* **`A` Smart Assistant Toggle (Pack 2 Only):** Shows the **`A`** wireless Smart Assistant toggle only when Pack 2 (`ComfyUI-SSG-Smart-Modules`) is installed; hidden and inactive on Pack 1 standalone.
* **`Ctrl + Alt + Shift` `MASTER RESET` (Pack 2 Only):** While holding **`Ctrl + Alt + Shift`**, swaps the `PURGE` cluster into a pulsing red **`MASTER RESET`** button (with styled confirmation dialog) only when Pack 2 (`ComfyUI-SSG-Smart-Modules`) is installed; hidden and inactive on Pack 1 standalone.
* **Name-Only Controls, Bypass Overlays & Context Menu:** Row actions trigger strictly on the module name (clicking empty row space does nothing): **`Click`** toggles the pulsing cyan halo (visible over nodes in both Vue Nodes 2.0 and Classic mode, including subgraph link badges), **`Ctrl+Click`** toggles **Bypass Module** (soft bypass), and **`Ctrl+Alt+Click`** toggles **Bypass Socket** (hard bypass). Bypassed rows show a centered full-row red **`HARD BYPASSED`** or orange **`SOFT BYPASSED`** overlay with color-preserving dimming so pills and bus lane hues remain legible. Right-click menus provide **`Rename Module`**, **`Bypass Module`** (`Ctrl+Click`), **`Bypass Socket`** (`Ctrl+Alt+Click`), **`Focus Socket`**, and **`Focus Module`**.
* **Per-Lane Bus Colors (`B0`–`B5`), Row Trim & Pipeline Ordering:** Compact **`310px`** HUD width with **`#nodeId`** labels, borderless dim-translucent bus lane pills (**Slate, Cyan, Mint, Lavender, Pale Rose, Muted Yellow**) matching companion modals with a prominent orange collision warning, upstream → downstream topological **pipeline ordering** (across links, Pipe/Router→Satellite hops, Gate loops, and subgraphs), and a minimal **`6px` grip handle** for per-category drag-and-drop reordering (with a right-click option to reset to pipeline order).
* **Draggable Floating Badge & Suite Settings:** Upgraded the floating **`SSG HUD`** toggle into a draggable, viewport-clamped tactical badge with persistent coordinates and double-click reset. Added **Always Show HUD** and a customizable **HUD Shortcut** under **Settings → SSG Suite**.
* **Modular HUD Architecture:** Split `web/js/ssg_smart_hud.js` into dedicated engine modules for styles, Master Reset, and hardware meters.

#### Canvas Isolation, Stability & Bug Fixes (Since v4.0.0)
* **Tab-Isolated Refreshes:** Each open workflow tab keeps its own separate Pipe, Socket, and HUD state and batches cold-start / tab-switch updates into a single clean pass to eliminate cross-tab bleed and redraw flicker.
* **Per-Workflow HUD State Persistence:** Workflow-scoped HUD settings (open state, panel position, collapsed categories, custom row order, node IDs, meters, and dispensary visibility) save right inside each workflow—surviving refreshes, cold starts, and multi-tab switches—while global preferences (floating toggle pill position, media feed settings, etc.) remain in browser storage.
* **Spawn/Clone Pin & Slot Reset Fixes:** Fixed missing `SSG_0` parking-dot (`◦`) pin rendering on spawn, clone, and configure, cleared stale slots/button labels on clone, and fixed an output-count typo across **Smart Gate**, **Smart Vault**, **Smart Pipe**, and **Smart Router**.
* **Nodes 2.0 Compatibility & Load Guards:** Updated **Smart Pipe** and **Smart Socket** to use null-safe link lookups, silencing deprecation warnings and fixing workflow-load crashes on newer ComfyUI builds.
* **Deterministic Smart Router Bank Switching:** Switching between Bank A and Bank B now parks inactive-bank sockets before waking active-bank sockets and updates bus state consistently across every transition.
* **Windows Detached-Console Guard:** Added a startup stdio guard to prevent crashes when ComfyUI runs detached without an attached console window.
* **Docs Viewer & Portable Path Fixes:** Improved the offline Docs Viewer Markdown renderer for fenced code blocks, inline code, and nested lists; synced portable `user/ssg_suite` path resolution with lazy directory creation and persistent floating badge coordinates.
