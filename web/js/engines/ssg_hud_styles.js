import { SSG_DEFAULT_WIDTH } from "../ssg_core_utils.js";
import {
    HUD_COLOR_CYAN,
    HUD_COLOR_YELLOW,
    HUD_COLOR_ORANGE,
    HUD_COLOR_RED,
    HUD_COLOR_PLAYBACK,
    HUD_COLOR_FROZEN,
    HUD_COLOR_PURPLE,
    HUD_COLOR_MUTED,
    HUD_BUS_LANE_COLORS
} from "./ssg_hud_bus_helper.js";

export function createHUDStyles() {
    if (document.getElementById("ssg-smart-hud-styles")) return;

    const style = document.createElement("style");
    style.id = "ssg-smart-hud-styles";
    style.textContent = `
        .ssg-hud-container {
            position: fixed;
            top: 60px;
            right: 20px;
            width: ${SSG_DEFAULT_WIDTH + 60}px;
            max-height: 84vh;
            background: rgba(15, 18, 22, 0.95);
            border: 1px solid rgba(0, 229, 255, 0.35);
            border-radius: 6px;
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
            z-index: 1000;
            display: flex;
            flex-direction: column;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace;
            font-size: 11px;
            color: #d1d5db;
            user-select: none;
            overflow: hidden;
            box-sizing: border-box;
        }

        .ssg-hud-header {
            background: rgba(10, 12, 16, 0.98);
            padding: 8px 10px;
            border-bottom: 1px solid rgba(0, 229, 255, 0.2);
            display: flex;
            justify-content: space-between;
            align-items: center;
            cursor: move;
        }

        .ssg-hud-title {
            color: ${HUD_COLOR_CYAN};
            font-weight: bold;
            letter-spacing: 0.5px;
            font-family: 'Courier New', monospace;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .ssg-hud-header-actions {
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }

        .ssg-hud-icon-btn, .ssg-hud-help-btn, .ssg-hud-close-btn {
            background: transparent;
            border: none;
            color: #64748b;
            cursor: pointer;
            font-size: 13px;
            font-family: 'Courier New', monospace;
            font-weight: bold;
            padding: 2px 3px;
            line-height: 1;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            transition: all 0.15s ease;
        }

        .ssg-hud-icon-btn svg {
            width: 12px;
            height: 12px;
            display: block;
            pointer-events: none;
        }

        .ssg-hud-icon-btn:hover { color: #ffffff; }
        .ssg-hud-icon-btn.active {
            color: ${HUD_COLOR_CYAN};
            text-shadow: 0 0 6px ${HUD_COLOR_CYAN};
            filter: drop-shadow(0 0 4px rgba(0, 229, 255, 0.75));
        }
        .ssg-hud-icon-btn.assistant-active {
            color: ${HUD_COLOR_PLAYBACK};
            text-shadow: 0 0 6px ${HUD_COLOR_PLAYBACK};
            filter: drop-shadow(0 0 4px rgba(0, 255, 136, 0.75));
        }
        .ssg-hud-help-btn:hover { color: ${HUD_COLOR_CYAN}; }
        .ssg-hud-close-btn:hover { color: #ffffff; }

        .ssg-hud-meters-bar {
            padding: 5px 8px;
            background: rgba(10, 13, 18, 0.94);
            border-bottom: 1px solid rgba(0, 229, 255, 0.18);
            display: grid;
            grid-template-columns: repeat(5, 1fr);
            gap: 4px;
            box-sizing: border-box;
        }

        .ssg-hud-meters-bar.hidden {
            display: none;
        }

        .ssg-hud-meter-cell {
            position: relative;
            height: 29px;
            background: rgba(16, 20, 27, 0.92);
            border: 1px solid rgba(0, 229, 255, 0.22);
            border-radius: 3px;
            overflow: hidden;
            cursor: pointer;
            box-sizing: border-box;
            transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .ssg-hud-meter-cell:hover {
            border-color: rgba(0, 229, 255, 0.6);
            box-shadow: 0 0 5px rgba(0, 229, 255, 0.2);
        }

        .ssg-hud-meter-fill {
            position: absolute;
            left: 0;
            right: 0;
            bottom: 0;
            height: 0%;
            pointer-events: none;
            transition: height 0.35s ease, background 0.25s ease, border-color 0.25s ease;
            background: rgba(0, 229, 255, 0.24);
            border-top: 1.5px solid ${HUD_COLOR_CYAN};
        }
        .ssg-hud-meter-fill.level-cyan {
            background: rgba(0, 229, 255, 0.24);
            border-top-color: ${HUD_COLOR_CYAN};
        }
        .ssg-hud-meter-fill.level-orange {
            background: rgba(255, 119, 0, 0.30);
            border-top-color: ${HUD_COLOR_ORANGE};
        }
        .ssg-hud-meter-fill.level-red {
            background: rgba(255, 51, 51, 0.34);
            border-top-color: ${HUD_COLOR_RED};
        }

        .ssg-hud-meter-tag {
            position: absolute;
            top: 2px;
            left: 3px;
            font-size: 8.5px;
            font-weight: bold;
            font-family: 'Courier New', monospace;
            color: #e2e8f0;
            line-height: 1;
            letter-spacing: 0.2px;
            z-index: 2;
            pointer-events: none;
            text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
        }

        .ssg-hud-meter-val {
            position: absolute;
            bottom: 2px;
            right: 3px;
            font-size: 10px;
            font-weight: bold;
            font-family: 'Courier New', monospace;
            color: #f1f5f9;
            line-height: 1;
            z-index: 2;
            pointer-events: none;
            text-shadow: 0 1px 2px rgba(0, 0, 0, 0.95);
        }

        .ssg-hud-body {
            overflow-y: auto;
            overflow-x: hidden;
            padding: 4px 6px;
            flex: 1;
            box-sizing: border-box;
        }

        .ssg-hud-body::-webkit-scrollbar { width: 4px; }
        .ssg-hud-body::-webkit-scrollbar-thumb { background: rgba(0, 229, 255, 0.25); border-radius: 2px; }

        .ssg-hud-empty-msg {
            padding: 5px 0;
            font-size: 10px;
            line-height: 1.2;
            text-align: center;
            color: #6b7280;
        }

        .ssg-hud-category { margin-bottom: 4px; }
        .ssg-hud-category:last-child { margin-bottom: 0; }
        .ssg-hud-cat-title {
            font-size: 10px;
            font-weight: bold;
            color: #9ca3af;
            text-transform: uppercase;
            letter-spacing: 0.8px;
            padding: 2px 3px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            margin-bottom: 2px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            cursor: pointer;
            transition: color 0.15s ease;
        }
        .ssg-hud-cat-title:hover { color: #ffffff; }

        .ssg-hud-cat-arrow {
            font-size: 8px;
            color: #64748b;
            transition: transform 0.2s ease;
        }
        .ssg-hud-cat-arrow.open {
            transform: rotate(90deg);
            color: ${HUD_COLOR_CYAN};
        }

        .ssg-hud-cat-content {
            display: flex;
            flex-direction: column;
            gap: 2px;
        }

        .ssg-hud-channel-row {
            background: rgba(22, 27, 34, 0.7);
            border: 1px solid rgba(255, 255, 255, 0.05);
            border-left: 3px solid rgba(0, 229, 255, 0.3);
            border-radius: 4px;
            overflow: hidden;
            transition: all 0.15s ease;
            position: relative;
        }
        .ssg-hud-channel-row.tier-nominal { border-left-color: ${HUD_COLOR_CYAN}; }
        .ssg-hud-channel-row.tier-yellow { border-left-color: ${HUD_COLOR_YELLOW}; }
        .ssg-hud-channel-row.tier-orange { border-left-color: ${HUD_COLOR_ORANGE}; }
        .ssg-hud-channel-row.tier-red { border-left-color: ${HUD_COLOR_RED}; }
        .ssg-hud-channel-row.highlighted {
            box-shadow: inset 0 0 6px rgba(0, 229, 255, 0.4), 0 0 4px rgba(0, 229, 255, 0.3);
            border-color: rgba(0, 229, 255, 0.6);
        }

        .ssg-hud-channel-row.is-bypassed {
            border-left-color: ${HUD_COLOR_MUTED} !important;
            border-color: rgba(85, 91, 102, 0.38);
        }
        .ssg-hud-channel-row.is-hard-bypassed {
            border-left-color: rgba(255, 68, 68, 0.72) !important;
            border-color: rgba(255, 68, 68, 0.28);
            background: rgba(26, 17, 20, 0.78);
        }
        .ssg-hud-channel-row.is-soft-bypassed {
            border-left-color: rgba(255, 145, 0, 0.72) !important;
            border-color: rgba(255, 145, 0, 0.28);
            background: rgba(26, 21, 16, 0.78);
        }
        .ssg-hud-channel-row.is-bypassed .ssg-hud-header-left,
        .ssg-hud-channel-row.is-bypassed .ssg-hud-header-right,
        .ssg-hud-channel-row.is-bypassed .ssg-hud-track-list {
            opacity: 0.48;
            filter: saturate(0.82);
            transition: opacity 0.15s ease, filter 0.15s ease;
        }
        .ssg-hud-channel-row.is-bypassed:hover .ssg-hud-header-left,
        .ssg-hud-channel-row.is-bypassed:hover .ssg-hud-header-right {
            opacity: 0.64;
        }
        .ssg-hud-channel-row.is-dragging-row {
            opacity: 0.35;
        }
        .ssg-hud-channel-row.drag-over-top {
            box-shadow: inset 0 2px 0 0 ${HUD_COLOR_CYAN};
        }
        .ssg-hud-channel-row.drag-over-bottom {
            box-shadow: inset 0 -2px 0 0 ${HUD_COLOR_CYAN};
        }

        .ssg-hud-channel-header {
            padding: 3px 5px 3px 3px;
            cursor: default;
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-family: 'Courier New', monospace;
            font-weight: bold;
            color: ${HUD_COLOR_CYAN};
            transition: background 0.15s ease;
            gap: 3px;
            position: relative;
            overflow: hidden;
        }
        .ssg-hud-channel-header:hover { background: rgba(0, 229, 255, 0.1); }

        .ssg-hud-bypass-overlay {
            position: absolute;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            pointer-events: none;
            user-select: none;
            overflow: hidden;
            font-family: 'Courier New', monospace;
            font-size: 16px;
            font-weight: 900;
            line-height: 1;
            letter-spacing: 2.2px;
            text-transform: uppercase;
            white-space: nowrap;
            z-index: 2;
        }
        .ssg-hud-bypass-overlay.bypass-hard {
            color: rgba(255, 68, 68, 0.34);
            background: rgba(255, 42, 42, 0.06);
            text-shadow: 0 0 8px rgba(255, 51, 51, 0.16);
        }
        .ssg-hud-bypass-overlay.bypass-soft {
            color: rgba(255, 149, 0, 0.34);
            background: rgba(255, 136, 0, 0.06);
            text-shadow: 0 0 8px rgba(255, 136, 0, 0.16);
        }

        .ssg-hud-header-left {
            display: flex;
            align-items: center;
            gap: 3px;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            flex: 1;
        }

        .ssg-hud-drag-handle {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 6px;
            height: 12px;
            flex-shrink: 0;
            cursor: grab;
            color: rgba(148, 163, 184, 0.34);
            fill: currentColor;
            transition: color 0.15s ease;
        }
        .ssg-hud-drag-handle svg {
            width: 6px;
            height: 10px;
            display: block;
            pointer-events: none;
            fill: currentColor;
        }
        .ssg-hud-channel-header:hover .ssg-hud-drag-handle {
            color: rgba(148, 163, 184, 0.68);
        }
        .ssg-hud-drag-handle:hover {
            color: ${HUD_COLOR_CYAN} !important;
        }
        .ssg-hud-drag-handle:active {
            cursor: grabbing;
        }

        .ssg-hud-row-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; user-select: none; }

        .ssg-hud-header-right {
            display: flex;
            align-items: center;
            gap: 2px;
            flex-shrink: 0;
        }

        .ssg-hud-badge-cluster { display: inline-flex; align-items: center; gap: 2px; }
        .ssg-hud-status-badge {
            font-size: 8px;
            padding: 1px 4px;
            border-radius: 3px;
            font-weight: bold;
            cursor: pointer;
            user-select: none;
            letter-spacing: 0.3px;
        }

        .ssg-hud-badge-active { background: rgba(0, 229, 255, 0.15); color: ${HUD_COLOR_CYAN}; border: 1px solid rgba(0, 229, 255, 0.4); }
        .ssg-hud-badge-bank-b { background: rgba(56, 189, 248, 0.15); color: ${HUD_COLOR_FROZEN}; border: 1px solid rgba(56, 189, 248, 0.4); }
        .ssg-hud-badge-bypass { background: rgba(85, 91, 102, 0.2); color: #9ca3af; border: 1px solid ${HUD_COLOR_MUTED}; }
        .ssg-hud-badge-playback { background: rgba(0, 255, 136, 0.15); color: ${HUD_COLOR_PLAYBACK}; border: 1px solid rgba(0, 255, 136, 0.4); }
        .ssg-hud-badge-buffer { background: rgba(176, 38, 255, 0.15); color: ${HUD_COLOR_PURPLE}; border: 1px solid rgba(176, 38, 255, 0.4); }
        .ssg-hud-badge-frozen { background: rgba(56, 189, 248, 0.15); color: ${HUD_COLOR_FROZEN}; border: 1px solid rgba(56, 189, 248, 0.4); }

        .ssg-hud-spawn-btn {
            font-size: 8px;
            padding: 1px 3px;
            border-radius: 3px;
            font-weight: bold;
            cursor: pointer;
            user-select: none;
            letter-spacing: 0.3px;
            background: rgba(0, 229, 255, 0.1);
            color: ${HUD_COLOR_CYAN};
            border: 1px solid rgba(0, 229, 255, 0.3);
            transition: all 0.15s ease;
        }
        .ssg-hud-spawn-btn:hover {
            background: rgba(0, 229, 255, 0.25);
            border-color: ${HUD_COLOR_CYAN};
            box-shadow: 0 0 4px rgba(0, 229, 255, 0.4);
        }
        .ssg-hud-spawn-btn.disabled {
            opacity: 0.35;
            cursor: not-allowed;
            border-color: #4b5563;
            color: #6b7280;
            background: transparent;
            box-shadow: none;
        }

        .ssg-hud-bus-btn {
            font-size: 8.5px;
            padding: 1px 3px;
            border: none;
            border-radius: 3px;
            font-weight: bold;
            font-family: 'Courier New', monospace;
            cursor: pointer;
            user-select: none;
            letter-spacing: 0.3px;
            line-height: normal;
            transition: all 0.15s ease;
        }
        .ssg-hud-bus-btn.bus-lane-0,
        .ssg-hud-bus-btn.bus-parked { background: ${HUD_BUS_LANE_COLORS[0].bg}; color: ${HUD_BUS_LANE_COLORS[0].text}; border: none; }
        .ssg-hud-bus-btn.bus-lane-0:hover,
        .ssg-hud-bus-btn.bus-parked:hover { background: ${HUD_BUS_LANE_COLORS[0].hoverBg}; box-shadow: 0 0 5px ${HUD_BUS_LANE_COLORS[0].glow}; }
        .ssg-hud-bus-btn.bus-lane-1 { background: ${HUD_BUS_LANE_COLORS[1].bg}; color: ${HUD_BUS_LANE_COLORS[1].text}; border: none; }
        .ssg-hud-bus-btn.bus-lane-1:hover { background: ${HUD_BUS_LANE_COLORS[1].hoverBg}; box-shadow: 0 0 5px ${HUD_BUS_LANE_COLORS[1].glow}; }
        .ssg-hud-bus-btn.bus-lane-2 { background: ${HUD_BUS_LANE_COLORS[2].bg}; color: ${HUD_BUS_LANE_COLORS[2].text}; border: none; }
        .ssg-hud-bus-btn.bus-lane-2:hover { background: ${HUD_BUS_LANE_COLORS[2].hoverBg}; box-shadow: 0 0 5px ${HUD_BUS_LANE_COLORS[2].glow}; }
        .ssg-hud-bus-btn.bus-lane-3 { background: ${HUD_BUS_LANE_COLORS[3].bg}; color: ${HUD_BUS_LANE_COLORS[3].text}; border: none; }
        .ssg-hud-bus-btn.bus-lane-3:hover { background: ${HUD_BUS_LANE_COLORS[3].hoverBg}; box-shadow: 0 0 5px ${HUD_BUS_LANE_COLORS[3].glow}; }
        .ssg-hud-bus-btn.bus-lane-4 { background: ${HUD_BUS_LANE_COLORS[4].bg}; color: ${HUD_BUS_LANE_COLORS[4].text}; border: none; }
        .ssg-hud-bus-btn.bus-lane-4:hover { background: ${HUD_BUS_LANE_COLORS[4].hoverBg}; box-shadow: 0 0 5px ${HUD_BUS_LANE_COLORS[4].glow}; }
        .ssg-hud-bus-btn.bus-lane-5 { background: ${HUD_BUS_LANE_COLORS[5].bg}; color: ${HUD_BUS_LANE_COLORS[5].text}; border: none; }
        .ssg-hud-bus-btn.bus-lane-5:hover { background: ${HUD_BUS_LANE_COLORS[5].hoverBg}; box-shadow: 0 0 5px ${HUD_BUS_LANE_COLORS[5].glow}; }
        .ssg-hud-bus-btn.bus-shadow { opacity: 0.82; }
        .ssg-hud-bus-btn.bus-collision { background: rgba(255, 119, 0, 0.22); color: ${HUD_COLOR_ORANGE}; border: none; box-shadow: inset 0 0 0 1px ${HUD_COLOR_ORANGE}, 0 0 5px rgba(255, 119, 0, 0.45); }
        .ssg-hud-bus-btn.bus-collision:hover { background: rgba(255, 119, 0, 0.35); box-shadow: inset 0 0 0 1px ${HUD_COLOR_ORANGE}, 0 0 7px rgba(255, 119, 0, 0.65); }

        .ssg-hud-channel-arrow {
            font-size: 8px;
            color: #6b7280;
            padding: 2px 4px;
            cursor: pointer;
            transition: transform 0.2s ease, color 0.15s ease;
        }
        .ssg-hud-channel-arrow:hover { color: #ffffff; }
        .ssg-hud-channel-arrow.open { transform: rotate(90deg); color: ${HUD_COLOR_CYAN}; }

        .ssg-hud-track-list {
            padding: 4px 8px 6px 12px;
            background: rgba(10, 12, 15, 0.5);
            border-top: 1px solid rgba(255, 255, 255, 0.03);
            display: flex;
            flex-direction: column;
            gap: 3px;
        }
        .ssg-hud-track-item { color: #e5e7eb; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 1px 0; }
        .ssg-hud-track-item.status-warning { color: ${HUD_COLOR_YELLOW}; font-style: italic; }
        .ssg-hud-track-item.status-fault { color: ${HUD_COLOR_ORANGE}; font-style: italic; }

        .ssg-hud-crt-bezel {
            height: 36px;
            background: #090b0e;
            border-top: 1px solid rgba(0, 229, 255, 0.25);
            border-bottom: 1px solid rgba(0, 229, 255, 0.15);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 4px 8px;
            box-sizing: border-box;
            position: relative;
            box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.9);
        }
        .ssg-hud-crt-bezel.executing {
            border-color: rgba(0, 229, 255, 0.6);
            box-shadow: inset 0 0 10px rgba(0, 229, 255, 0.2), 0 0 6px rgba(0, 229, 255, 0.15);
        }
        .ssg-hud-crt-bezel.exec-error {
            border-color: rgba(255, 51, 51, 0.65);
            box-shadow: inset 0 0 10px rgba(255, 51, 51, 0.2);
        }
        .ssg-hud-crt-display {
            width: 100%;
            display: grid;
            grid-template-columns: 1fr auto 1fr;
            align-items: center;
            gap: 4px;
            font-family: 'Courier New', monospace;
        }
        .ssg-hud-feed-cluster {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            justify-self: start;
            flex-shrink: 0;
        }
        .ssg-hud-feed-btn {
            background: rgba(12, 18, 24, 0.94);
            border: 1px solid rgba(0, 229, 255, 0.42);
            border-radius: 4px;
            color: ${HUD_COLOR_CYAN};
            font-family: 'Courier New', monospace;
            font-size: 9px;
            font-weight: 800;
            letter-spacing: 0.45px;
            padding: 2px 6px;
            line-height: 1.2;
            cursor: pointer;
            user-select: none;
            transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease, color 0.15s ease, opacity 0.15s ease;
        }
        .ssg-hud-feed-btn:hover:not(.is-disabled) {
            background: rgba(0, 229, 255, 0.15);
            border-color: ${HUD_COLOR_CYAN};
            box-shadow: 0 0 8px rgba(0, 229, 255, 0.4);
            color: #e0fbff;
        }
        .ssg-hud-feed-btn.is-active {
            background: rgba(0, 229, 255, 0.22);
            border-color: ${HUD_COLOR_CYAN};
            color: #e0fbff;
            box-shadow: 0 0 8px rgba(0, 229, 255, 0.55), inset 0 0 4px rgba(0, 229, 255, 0.2);
        }
        .ssg-hud-feed-btn.is-disabled {
            opacity: 0.36;
            border-color: rgba(100, 116, 139, 0.45);
            color: #64748b;
            background: rgba(15, 19, 24, 0.72);
            cursor: not-allowed;
            box-shadow: none;
        }
        .ssg-hud-feed-gear-btn {
            background: rgba(12, 18, 24, 0.9);
            border: 1px solid rgba(100, 116, 139, 0.4);
            border-radius: 4px;
            color: #94a3b8;
            width: 20px;
            height: 19px;
            padding: 0;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
        }
        .ssg-hud-feed-gear-btn svg {
            width: 11px;
            height: 11px;
            display: block;
            pointer-events: none;
        }
        .ssg-hud-feed-gear-btn:hover {
            border-color: ${HUD_COLOR_CYAN};
            color: ${HUD_COLOR_CYAN};
            background: rgba(0, 229, 255, 0.12);
        }
        .ssg-hud-purge-cluster {
            display: inline-flex;
            flex-direction: row;
            align-items: center;
            gap: 4px;
            justify-self: end;
            flex-shrink: 0;
        }
        .ssg-hud-purge-label {
            font-size: 8.5px;
            font-weight: bold;
            letter-spacing: 0.35px;
            color: #94a3b8;
            line-height: 1;
            white-space: nowrap;
            user-select: none;
        }
        .ssg-hud-purge-btns {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            padding: 2px 5px;
            background: rgba(12, 18, 22, 0.94);
            border: 1px solid rgba(0, 255, 136, 0.35);
            border-radius: 4px;
            box-sizing: border-box;
            transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease, transform 0.08s ease;
        }
        .ssg-hud-purge-btns.is-linked {
            border-color: ${HUD_COLOR_CYAN};
            background: rgba(0, 229, 255, 0.08);
            box-shadow: 0 0 6px rgba(0, 229, 255, 0.45), inset 0 0 4px rgba(0, 229, 255, 0.14);
            cursor: pointer;
        }
        .ssg-hud-purge-btns.is-linked:hover {
            background: rgba(0, 229, 255, 0.15);
            box-shadow: 0 0 9px rgba(0, 229, 255, 0.65), inset 0 0 6px rgba(0, 229, 255, 0.22);
        }
        .ssg-hud-purge-btns.is-pressing {
            transform: translateY(1px);
            background: rgba(0, 229, 255, 0.24);
            box-shadow: 0 0 10px rgba(0, 229, 255, 0.7), inset 0 0 6px rgba(0, 229, 255, 0.45);
        }
        .ssg-hud-purge-btn {
            background: transparent;
            border: none;
            border-radius: 2px;
            color: ${HUD_COLOR_PLAYBACK};
            font-family: 'Courier New', monospace;
            font-size: 9px;
            font-weight: bold;
            padding: 0 1px;
            line-height: 1.1;
            cursor: pointer;
            user-select: none;
            transition: transform 0.08s ease, color 0.15s ease, background 0.15s ease, text-shadow 0.15s ease;
        }
        .ssg-hud-purge-btn:hover {
            color: #a7f3d0;
            text-shadow: 0 0 6px rgba(0, 255, 136, 0.65);
        }
        .ssg-hud-purge-btn.is-pressing {
            transform: translateY(1px);
            color: #ffffff;
            text-shadow: 0 0 6px ${HUD_COLOR_PLAYBACK};
        }
        .ssg-hud-purge-link {
            padding: 0 1px;
            color: #64748b;
            background: transparent;
            border: none;
        }
        .ssg-hud-purge-link:hover {
            color: ${HUD_COLOR_CYAN};
            text-shadow: 0 0 5px rgba(0, 229, 255, 0.55);
        }
        .ssg-hud-purge-btns.is-linked .ssg-hud-purge-btn {
            color: ${HUD_COLOR_CYAN};
            text-shadow: 0 0 5px rgba(0, 229, 255, 0.45);
        }
        .ssg-hud-purge-btns.is-linked .ssg-hud-purge-btn:hover {
            color: #e0fbff;
            text-shadow: 0 0 7px ${HUD_COLOR_CYAN};
        }
        .ssg-hud-purge-btns.is-linked .ssg-hud-purge-btn.is-pressing {
            transform: translateY(1px);
            color: #ffffff;
            text-shadow: 0 0 8px ${HUD_COLOR_CYAN};
        }
        .ssg-hud-purge-link.linked {
            color: ${HUD_COLOR_CYAN};
            text-shadow: 0 0 6px rgba(0, 229, 255, 0.65);
        }
        @keyframes ssg-master-reset-pulse {
            0%, 100% {
                box-shadow: 0 0 6px rgba(255, 23, 68, 0.65), 0 0 12px rgba(255, 59, 92, 0.38), inset 0 0 6px rgba(255, 255, 255, 0.14);
                border-color: #FF3B5C;
            }
            50% {
                box-shadow: 0 0 12px rgba(255, 23, 68, 0.98), 0 0 22px rgba(255, 59, 92, 0.72), inset 0 0 10px rgba(255, 255, 255, 0.28);
                border-color: #FF1744;
            }
        }
        .ssg-hud-master-reset-btn {
            display: none;
            align-items: center;
            justify-content: center;
            padding: 3px 6px;
            border-radius: 4px;
            border: 1px solid #FF3B5C;
            background: linear-gradient(180deg, rgba(255, 59, 92, 0.95) 0%, rgba(255, 23, 68, 0.96) 100%);
            color: #ffffff;
            font-family: 'Courier New', monospace;
            font-size: 9px;
            font-weight: 900;
            letter-spacing: 0.45px;
            line-height: 1.1;
            text-transform: uppercase;
            white-space: nowrap;
            text-shadow: 0 0 6px rgba(0, 0, 0, 0.65);
            cursor: pointer;
            user-select: none;
            box-sizing: border-box;
            flex-shrink: 0;
        }
        .ssg-hud-master-reset-btn:hover {
            background: linear-gradient(180deg, #FF3B5C 0%, #FF1744 100%);
            filter: brightness(1.08);
        }
        .ssg-hud-master-reset-btn:active {
            transform: translateY(1px);
        }
        .ssg-hud-purge-cluster.is-master-reset-armed .ssg-hud-purge-label,
        .ssg-hud-purge-cluster.is-master-reset-armed .ssg-hud-purge-btns {
            display: none;
        }
        .ssg-hud-purge-cluster.is-master-reset-armed .ssg-hud-master-reset-btn {
            display: inline-flex;
            animation: ssg-master-reset-pulse 1.05s ease-in-out infinite;
        }
        .ssg-master-reset-overlay {
            position: fixed;
            inset: 0;
            z-index: 100090;
            background: rgba(5, 6, 10, 0.86);
            backdrop-filter: blur(4px);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 16px;
            box-sizing: border-box;
        }
        .ssg-master-reset-card {
            width: min(460px, 92vw);
            background: linear-gradient(180deg, #110b10 0%, #090b12 100%);
            border: 1.5px solid #FF3B5C;
            border-radius: 8px;
            padding: 20px 22px;
            box-shadow: 0 0 28px rgba(255, 23, 68, 0.35), 0 18px 48px rgba(0, 0, 0, 0.78);
            display: flex;
            flex-direction: column;
            gap: 12px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace;
            color: #e2e8f0;
            box-sizing: border-box;
        }
        .ssg-master-reset-title {
            font-family: 'Courier New', monospace;
            font-size: 14px;
            font-weight: 900;
            letter-spacing: 0.7px;
            text-transform: uppercase;
            color: #FF3B5C;
            text-shadow: 0 0 8px rgba(255, 23, 68, 0.55);
        }
        .ssg-master-reset-msg {
            margin: 0;
            font-size: 12.5px;
            line-height: 1.5;
            color: #e2e8f0;
        }
        .ssg-master-reset-msg code {
            font-family: 'Courier New', monospace;
            font-size: 11.5px;
            color: #fda4af;
            background: rgba(255, 23, 68, 0.14);
            border: 1px solid rgba(255, 59, 92, 0.35);
            border-radius: 3px;
            padding: 0 4px;
        }
        .ssg-master-reset-actions {
            display: flex;
            justify-content: flex-end;
            gap: 10px;
            margin-top: 4px;
        }
        .ssg-master-reset-cancel {
            background: rgba(30, 41, 59, 0.85);
            border: 1px solid rgba(148, 163, 184, 0.45);
            border-radius: 5px;
            color: #e2e8f0;
            font-family: 'Courier New', monospace;
            font-size: 11.5px;
            font-weight: 700;
            padding: 7px 14px;
            cursor: pointer;
            transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ssg-master-reset-cancel:hover {
            background: rgba(51, 65, 85, 0.95);
            border-color: rgba(203, 213, 225, 0.7);
        }
        .ssg-master-reset-confirm {
            background: linear-gradient(180deg, #FF3B5C 0%, #FF1744 100%);
            border: 1px solid #FF3B5C;
            border-radius: 5px;
            color: #ffffff;
            font-family: 'Courier New', monospace;
            font-size: 11.5px;
            font-weight: 900;
            letter-spacing: 0.4px;
            padding: 7px 14px;
            cursor: pointer;
            box-shadow: 0 0 12px rgba(255, 23, 68, 0.45);
            transition: filter 0.15s ease, box-shadow 0.15s ease, transform 0.08s ease;
        }
        .ssg-master-reset-confirm:hover {
            filter: brightness(1.08);
            box-shadow: 0 0 18px rgba(255, 23, 68, 0.75);
        }
        .ssg-master-reset-confirm:active {
            transform: translateY(1px);
        }
        .ssg-hud-crt-readout {
            font-size: 14px;
            font-weight: bold;
            color: ${HUD_COLOR_CYAN};
            letter-spacing: 0.8px;
            text-shadow: 0 0 8px rgba(0, 229, 255, 0.5);
            justify-self: center;
            text-align: center;
            flex-shrink: 0;
        }

        .ssg-hud-dock-wrapper {
            background: rgba(10, 12, 16, 0.98);
            border-top: 1px solid rgba(0, 229, 255, 0.2);
            display: flex;
            flex-direction: column;
        }
        .ssg-hud-dock-wrapper.hidden {
            display: none;
        }
        .ssg-hud-dock-header {
            font-size: 9px;
            font-weight: bold;
            color: #9ca3af;
            text-transform: uppercase;
            letter-spacing: 0.6px;
            padding: 4px 8px 2px 8px;
            font-family: 'Courier New', monospace;
            text-align: center;
            border-bottom: 1px solid rgba(255, 255, 255, 0.04);
        }
        .ssg-hud-palette {
            padding: 5px 6px 6px 6px;
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 3px;
            box-sizing: border-box;
        }
        .ssg-hud-palette.ssg-hud-palette-3col {
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 4px;
        }
        .ssg-hud-palette-chip {
            background: rgba(22, 27, 34, 0.85);
            border: 1px solid rgba(0, 229, 255, 0.25);
            border-radius: 3px;
            color: #d1d5db;
            font-family: 'Courier New', monospace;
            font-size: 8.5px;
            font-weight: bold;
            padding: 4px 2px;
            text-align: center;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: pointer;
            user-select: none;
            transition: all 0.15s ease;
        }
        .ssg-hud-palette-chip:hover {
            background: rgba(0, 229, 255, 0.2);
            border-color: ${HUD_COLOR_CYAN};
            color: ${HUD_COLOR_CYAN};
            box-shadow: 0 0 5px rgba(0, 229, 255, 0.3);
        }
        .ssg-hud-palette-chip:active { transform: scale(0.96); }
        .ssg-hud-palette-chip.ssg-chip-brb-locked {
            background: rgba(65, 16, 22, 0.52);
            border-color: rgba(239, 68, 68, 0.35);
            color: rgba(248, 113, 113, 0.62);
            cursor: not-allowed;
            opacity: 0.72;
        }
        .ssg-hud-palette-chip.ssg-chip-brb-locked:hover {
            background: rgba(85, 20, 28, 0.62);
            border-color: rgba(239, 68, 68, 0.55);
            color: rgba(252, 165, 165, 0.82);
            box-shadow: none;
        }
        .ssg-hud-palette-chip.ssg-chip-brb-locked:active {
            transform: none;
        }
        .ssg-hud-palette-chip.ssg-chip-brb-unlocked {
            background: rgba(153, 27, 27, 0.38);
            border-color: rgba(248, 113, 113, 0.8);
            color: #fca5a5;
            text-shadow: 0 0 6px rgba(239, 68, 68, 0.55);
            box-shadow: 0 0 6px rgba(239, 68, 68, 0.25);
        }
        .ssg-hud-palette-chip.ssg-chip-brb-unlocked:hover {
            background: rgba(220, 38, 38, 0.45);
            border-color: #ff4d4d;
            color: #ffffff;
            box-shadow: 0 0 10px rgba(239, 68, 68, 0.6);
        }

        .ssg-hud-toggle-btn {
            position: fixed;
            top: 25px;
            right: 40px;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 5px 10px;
            border-radius: 6px;
            background: linear-gradient(180deg, rgba(18, 24, 33, 0.96) 0%, rgba(10, 13, 18, 0.96) 100%);
            border: 1px solid rgba(0, 229, 255, 0.42);
            color: ${HUD_COLOR_CYAN};
            font-family: 'Courier New', monospace;
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.75px;
            line-height: 1;
            cursor: grab;
            user-select: none;
            touch-action: none;
            z-index: 999;
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 4px 14px rgba(0, 0, 0, 0.65), 0 0 10px rgba(0, 229, 255, 0.12);
            transition: border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease, color 0.18s ease;
        }
        .ssg-hud-toggle-btn:hover {
            background: linear-gradient(180deg, rgba(22, 34, 46, 0.98) 0%, rgba(12, 18, 26, 0.98) 100%);
            border-color: rgba(0, 229, 255, 0.85);
            box-shadow: inset 0 1px 0 rgba(0, 229, 255, 0.2), 0 4px 16px rgba(0, 0, 0, 0.72), 0 0 14px rgba(0, 229, 255, 0.26);
        }
        .ssg-hud-toggle-btn.is-open {
            background: linear-gradient(180deg, rgba(16, 36, 48, 0.98) 0%, rgba(10, 20, 28, 0.98) 100%);
            border-color: ${HUD_COLOR_CYAN};
            color: #e0fbff;
            box-shadow: inset 0 1px 0 rgba(0, 229, 255, 0.28), 0 4px 16px rgba(0, 0, 0, 0.72), 0 0 16px rgba(0, 229, 255, 0.36);
        }
        .ssg-hud-toggle-btn.is-dragging {
            cursor: grabbing;
            border-color: ${HUD_COLOR_CYAN};
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 8px 22px rgba(0, 0, 0, 0.78), 0 0 16px rgba(0, 229, 255, 0.38);
        }
        .ssg-hud-toggle-led {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            flex-shrink: 0;
            background: rgba(0, 229, 255, 0.45);
            box-shadow: 0 0 4px rgba(0, 229, 255, 0.35);
            transition: background 0.18s ease, box-shadow 0.18s ease;
        }
        .ssg-hud-toggle-btn.is-open .ssg-hud-toggle-led {
            background: ${HUD_COLOR_CYAN};
            box-shadow: 0 0 6px ${HUD_COLOR_CYAN}, 0 0 12px rgba(0, 229, 255, 0.85);
        }
        .ssg-hud-toggle-emblem {
            width: 13px;
            height: 13px;
            flex-shrink: 0;
            display: block;
            color: ${HUD_COLOR_CYAN};
            filter: drop-shadow(0 0 3px rgba(0, 229, 255, 0.45));
            pointer-events: none;
        }
        .ssg-hud-toggle-label {
            white-space: nowrap;
            text-shadow: 0 0 6px rgba(0, 229, 255, 0.35);
            pointer-events: none;
        }
        .ssg-hud-toggle-grip {
            display: inline-flex;
            align-items: center;
            margin-left: 1px;
            padding-left: 5px;
            border-left: 1px solid rgba(0, 229, 255, 0.22);
            color: rgba(148, 163, 184, 0.65);
            font-size: 11px;
            letter-spacing: -2px;
            line-height: 1;
            pointer-events: none;
            transition: color 0.18s ease;
        }
        .ssg-hud-toggle-btn:hover .ssg-hud-toggle-grip,
        .ssg-hud-toggle-btn.is-dragging .ssg-hud-toggle-grip {
            color: ${HUD_COLOR_CYAN};
        }

        .ssg-hud-context-menu {
            position: fixed;
            background: rgba(15, 18, 22, 0.98);
            border: 1px solid rgba(0, 229, 255, 0.35);
            border-radius: 5px;
            box-shadow: 0 8px 24px rgba(0,0,0,0.8);
            padding: 4px 0;
            z-index: 2000;
            font-family: 'Courier New', monospace;
            font-size: 11px;
            color: #d1d5db;
            min-width: 180px;
        }
        .ssg-hud-context-item {
            padding: 6px 12px;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            transition: background 0.15s ease;
            position: relative;
        }
        .ssg-hud-context-item:hover {
            background: rgba(0, 229, 255, 0.15);
            color: ${HUD_COLOR_CYAN};
        }
        .ssg-hud-context-hint {
            color: #6b7280;
            font-size: 9.5px;
            margin-left: 16px;
            white-space: nowrap;
            flex-shrink: 0;
        }
        .ssg-hud-context-separator {
            height: 1px;
            background: rgba(255, 255, 255, 0.08);
            margin: 4px 0;
        }
        .ssg-hud-submenu {
            position: absolute;
            left: 100%;
            top: 0;
            background: rgba(15, 18, 22, 0.98);
            border: 1px solid rgba(0, 229, 255, 0.35);
            border-radius: 5px;
            box-shadow: 0 8px 24px rgba(0,0,0,0.8);
            padding: 4px 0;
            display: none;
            min-width: 140px;
            z-index: 2001;
        }
        .ssg-hud-context-item:hover > .ssg-hud-submenu { display: block; }
    `;
    document.head.appendChild(style);
}
