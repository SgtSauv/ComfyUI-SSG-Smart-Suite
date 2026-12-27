export const HUD_COLOR_CYAN = "#00e5ff";

let activeDocsModal = null;
let cachedSuiteVersion = null;
let cachedHudGuide = null;
let isFetchingSuiteMetadata = false;

const collapsedDocsCategories = new Set();

let _docsStylesInjected = false;
function ensureDocsModalStyles() {
    if (_docsStylesInjected || document.getElementById("ssg-docs-engine-styles")) return;
    _docsStylesInjected = true;

    const style = document.createElement("style");
    style.id = "ssg-docs-engine-styles";
    style.textContent = `
        .ssg-docs-backdrop {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            width: 100vw !important;
            height: 100vh !important;
            background: rgba(4, 6, 9, 0.82) !important;
            backdrop-filter: blur(5px) !important;
            z-index: 100050 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            user-select: text !important;
            box-sizing: border-box !important;
        }

        .ssg-docs-window {
            width: 92vw !important;
            max-width: min(1920px, 95vw) !important;
            height: 88vh !important;
            background: #090c10 !important;
            border: 1px solid rgba(0, 229, 255, 0.4) !important;
            border-radius: 6px !important;
            box-shadow: 0 16px 48px rgba(0, 0, 0, 0.95), 0 0 16px rgba(0, 229, 255, 0.15) !important;
            display: flex !important;
            flex-direction: column !important;
            overflow: hidden !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace !important;
            box-sizing: border-box !important;
        }

        .ssg-docs-header {
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            height: 38px !important;
            min-height: 38px !important;
            background: #0d1117 !important;
            border-bottom: 1px solid #1e242c !important;
            padding: 0 14px !important;
            user-select: none !important;
            box-sizing: border-box !important;
        }

        .ssg-docs-title {
            font-family: monospace !important;
            font-size: 12px !important;
            font-weight: 700 !important;
            color: ${HUD_COLOR_CYAN} !important;
            letter-spacing: 0.05em !important;
            display: flex !important;
            align-items: center !important;
        }

        .ssg-docs-close-btn {
            background: transparent !important;
            border: none !important;
            color: #64748b !important;
            font-size: 20px !important;
            cursor: pointer !important;
            line-height: 1 !important;
            padding: 0 4px !important;
            transition: color 0.15s ease !important;
        }

        .ssg-docs-close-btn:hover {
            color: #ff3366 !important;
        }

        .ssg-docs-body {
            display: grid !important;
            grid-template-columns: 280px 1fr !important;
            flex: 1 1 auto !important;
            min-height: 0 !important;
            overflow: hidden !important;
            box-sizing: border-box !important;
        }

        .ssg-docs-sidebar {
            background: #0a0e14 !important;
            border-right: 1px solid #1a222d !important;
            overflow-y: auto !important;
            padding: 10px 8px !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 6px !important;
            box-sizing: border-box !important;
        }

        .ssg-docs-sidebar::-webkit-scrollbar { width: 4px; }
        .ssg-docs-sidebar::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 2px; }

        .ssg-docs-content {
            background: #07090d !important;
            overflow-y: auto !important;
            padding: 24px 28px !important;
            flex: 1 !important;
            box-sizing: border-box !important;
            color: #d1d5db !important;
            line-height: 1.55 !important;
            font-size: 13px !important;
        }

        .ssg-docs-content::-webkit-scrollbar { width: 6px; }
        .ssg-docs-content::-webkit-scrollbar-thumb { background: rgba(0, 229, 255, 0.3); border-radius: 3px; }

        .ssg-docs-sec-header {
            font-size: 10.5px !important;
            text-transform: uppercase !important;
            background: #111620 !important;
            border: 1px solid #1a2332 !important;
            border-radius: 4px !important;
            box-sizing: border-box !important;
            margin-top: 4px !important;
        }

        .ssg-docs-tab-btn {
            background: transparent !important;
            border: 1px solid transparent !important;
            border-radius: 4px !important;
            color: #94a3b8 !important;
            font-size: 11.5px !important;
            font-family: monospace !important;
            text-align: left !important;
            padding: 6px 10px !important;
            cursor: pointer !important;
            transition: all 0.12s ease !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
        }

        .ssg-docs-tab-btn:hover {
            color: #ffffff !important;
            background: rgba(0, 229, 255, 0.08) !important;
            border-color: rgba(0, 229, 255, 0.25) !important;
        }

        .ssg-docs-tab-btn.active {
            color: ${HUD_COLOR_CYAN} !important;
            background: rgba(0, 229, 255, 0.15) !important;
            border-color: ${HUD_COLOR_CYAN} !important;
            font-weight: 700 !important;
        }

        .ssg-docs-card {
            display: flex !important;
            flex-direction: column !important;
            gap: 12px !important;
            max-width: min(1560px, 100%) !important;
            margin: 0 auto !important;
        }

        .ssg-docs-img {
            max-width: 100% !important;
            height: auto !important;
            display: block !important;
            margin: 0 auto !important;
            border-radius: 6px !important;
        }

        .ssg-docs-img-badge {
            display: inline-block !important;
            vertical-align: middle !important;
            height: auto !important;
            max-height: 32px !important;
            margin: 2px 4px !important;
            border-radius: 4px !important;
        }

        .ssg-docs-img-center {
            text-align: center !important;
            margin: 10px 0 !important;
        }

        .ssg-docs-details {
            border: 1px solid #1e293b !important;
            border-radius: 6px !important;
            background: #0a0e14 !important;
            margin: 3px 0 !important;
            overflow: hidden !important;
        }

        .ssg-docs-details + hr,
        .ssg-docs-details + .ssg-docs-hr {
            display: none !important;
        }

        .ssg-docs-details > summary {
            cursor: pointer !important;
            padding: 6px 12px !important;
            font-family: monospace !important;
            font-size: 12px !important;
            font-weight: 700 !important;
            color: ${HUD_COLOR_CYAN} !important;
            background: #0f1520 !important;
            user-select: none !important;
            list-style: none !important;
            display: flex !important;
            align-items: center !important;
            gap: 8px !important;
        }

        .ssg-docs-details > summary::-webkit-details-marker {
            display: none !important;
        }

        .ssg-docs-details > summary::before {
            content: "▸" !important;
            font-size: 11px !important;
            color: ${HUD_COLOR_CYAN} !important;
            transition: transform 0.15s ease !important;
        }

        .ssg-docs-details[open] > summary::before {
            transform: rotate(90deg) !important;
        }

        .ssg-docs-details[open] > summary {
            border-bottom: 1px solid #1e293b !important;
        }

        .ssg-docs-details > ul,
        .ssg-docs-details > ol {
            margin: 0 !important;
            padding: 10px 18px 12px 30px !important;
        }

        .ssg-docs-details > ul > li,
        .ssg-docs-details > ol > li {
            margin: 6px 0 !important;
            line-height: 1.55 !important;
        }

        .ssg-docs-details > p,
        .ssg-docs-details > .ssg-docs-p {
            margin: 8px 16px !important;
            line-height: 1.55 !important;
        }

        .ssg-docs-details > ul > li,
        .ssg-docs-details > ol > li,
        .ssg-docs-details > p,
        .ssg-docs-details > .ssg-docs-p {
            color: #a8b5c6 !important;
        }

        .ssg-docs-details strong {
            color: #f1f5f9 !important;
            font-weight: 700 !important;
        }

        .ssg-docs-sep {
            display: inline-block !important;
            padding: 0 12px !important;
            color: #475569 !important;
            font-weight: 700 !important;
            user-select: none !important;
        }

        .ssg-docs-details-body {
            padding: 12px 14px !important;
        }

        .ssg-docs-h1 {
            font-size: 18px !important;
            font-weight: 700 !important;
            color: #ffffff !important;
            border-bottom: 1px solid rgba(0, 229, 255, 0.3) !important;
            padding-bottom: 8px !important;
            margin: 12px 0 8px 0 !important;
            font-family: monospace !important;
            letter-spacing: 0.02em !important;
        }

        .ssg-docs-h2 {
            font-size: 15px !important;
            font-weight: 700 !important;
            color: ${HUD_COLOR_CYAN} !important;
            margin: 14px 0 6px 0 !important;
            font-family: monospace !important;
        }

        .ssg-docs-h3 {
            font-size: 13px !important;
            font-weight: 600 !important;
            color: #38bdf8 !important;
            margin: 10px 0 4px 0 !important;
            font-family: monospace !important;
        }

        .ssg-docs-h4 {
            font-size: 12px !important;
            font-weight: 600 !important;
            color: #94a3b8 !important;
            margin: 8px 0 4px 0 !important;
        }

        .ssg-docs-code {
            font-family: 'Courier New', Courier, monospace !important;
            font-size: 11.5px !important;
            background: #131922 !important;
            border: 1px solid #1e2634 !important;
            border-radius: 3px !important;
            padding: 2px 5px !important;
            color: #38bdf8 !important;
        }

        .ssg-docs-pre {
            background: #0a0d12 !important;
            border: 1px solid #1c2430 !important;
            border-radius: 5px !important;
            padding: 12px 14px !important;
            overflow-x: auto !important;
            font-family: 'Courier New', Courier, monospace !important;
            font-size: 11.5px !important;
            line-height: 1.45 !important;
            color: #e2e8f0 !important;
            margin: 8px 0 !important;
        }

        .ssg-docs-pre code {
            background: transparent !important;
            border: none !important;
            padding: 0 !important;
        }

        .ssg-docs-quote {
            border-left: 3px solid ${HUD_COLOR_CYAN} !important;
            padding-left: 12px !important;
            margin: 10px 0 !important;
            color: #94a3b8 !important;
            font-style: italic !important;
        }

        .ssg-docs-hr {
            border: none !important;
            border-top: 1px solid #1a2332 !important;
            margin: 16px 0 !important;
        }

        .ssg-docs-link {
            color: ${HUD_COLOR_CYAN} !important;
            text-decoration: underline !important;
        }

        .ssg-docs-table-wrap {
            overflow-x: auto !important;
            margin: 10px 0 !important;
            border: 1px solid #1e293b !important;
            border-radius: 4px !important;
        }

        .ssg-docs-table {
            width: 100% !important;
            border-collapse: collapse !important;
            font-size: 11.5px !important;
            font-family: monospace !important;
        }

        .ssg-docs-table th {
            background: #111722 !important;
            color: ${HUD_COLOR_CYAN} !important;
            padding: 8px 10px !important;
            border-bottom: 1px solid #1e293b !important;
            text-align: left !important;
        }

        .ssg-docs-table td {
            background: #090c10 !important;
            color: #d1d5db !important;
            padding: 7px 10px !important;
            border-bottom: 1px solid #141b24 !important;
        }

        .ssg-docs-table tr:hover td {
            background: #101620 !important;
        }

        .ssg-docs-list, .ssg-docs-num-list {
            padding-left: 20px !important;
            margin: 6px 0 !important;
        }

        .ssg-docs-list li, .ssg-docs-num-list li {
            margin: 3px 0 !important;
        }

        .ssg-docs-list li > strong:first-child,
        .ssg-docs-num-list li > strong:first-child {
            color: #ffffff !important;
            font-weight: 700 !important;
        }

        .ssg-docs-list ul,
        .ssg-docs-list ol,
        .ssg-docs-num-list ul,
        .ssg-docs-num-list ol {
            padding-left: 20px !important;
            margin: 4px 0 4px 0 !important;
        }

        .ssg-docs-list ul {
            list-style-type: circle !important;
        }

        .ssg-docs-list ul ul {
            list-style-type: square !important;
        }

        .ssg-docs-sub-bar {
            display: flex !important;
            gap: 6px !important;
            border-bottom: 1px solid #1a222d !important;
            padding-bottom: 8px !important;
            margin-bottom: 14px !important;
        }

        .ssg-docs-sub-btn {
            background: #111620 !important;
            border: 1px solid #1e293b !important;
            color: #94a3b8 !important;
            font-family: monospace !important;
            font-size: 11px !important;
            font-weight: 600 !important;
            padding: 4px 10px !important;
            border-radius: 4px !important;
            cursor: pointer !important;
        }

        .ssg-docs-sub-btn.active {
            background: rgba(0, 229, 255, 0.15) !important;
            border-color: ${HUD_COLOR_CYAN} !important;
            color: ${HUD_COLOR_CYAN} !important;
        }

        .ssg-docs-log-nav-bar {
            position: sticky !important;
            top: -24px !important;
            z-index: 10 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            gap: 12px !important;
            background: rgba(7, 9, 13, 0.96) !important;
            backdrop-filter: blur(4px) !important;
            border-bottom: 1px solid rgba(0, 229, 255, 0.28) !important;
            padding: 10px 0 !important;
            margin: -6px 0 12px 0 !important;
        }

        .ssg-docs-back-btn {
            background: rgba(0, 229, 255, 0.12) !important;
            border: 1px solid ${HUD_COLOR_CYAN} !important;
            color: ${HUD_COLOR_CYAN} !important;
            font-family: monospace !important;
            font-size: 11.5px !important;
            font-weight: 700 !important;
            padding: 5px 12px !important;
            border-radius: 4px !important;
            cursor: pointer !important;
            transition: background 0.15s ease, color 0.15s ease !important;
        }

        .ssg-docs-back-btn:hover {
            background: rgba(0, 229, 255, 0.24) !important;
            color: #ffffff !important;
        }

        .ssg-docs-log-badge {
            font-family: monospace !important;
            font-size: 11px !important;
            color: #94a3b8 !important;
            background: #111620 !important;
            border: 1px solid #1e293b !important;
            border-radius: 4px !important;
            padding: 3px 8px !important;
        }

        .ssg-docs-tab-btn.is-corrupt {
            color: #f87171 !important;
            letter-spacing: 0.04em !important;
            border-color: rgba(239, 68, 68, 0.25) !important;
            background: rgba(239, 68, 68, 0.06) !important;
        }

        .ssg-docs-tab-btn.is-corrupt.active {
            color: #fca5a5 !important;
            border-color: #ef4444 !important;
            background: rgba(239, 68, 68, 0.16) !important;
        }

        .ssg-docs-corrupt-banner {
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            flex-wrap: wrap !important;
            gap: 10px !important;
            padding: 10px 14px !important;
            border-radius: 5px !important;
            border: 1px solid rgba(239, 68, 68, 0.55) !important;
            background: rgba(239, 68, 68, 0.1) !important;
            font-family: monospace !important;
        }

        .ssg-docs-corrupt-title {
            color: #fca5a5 !important;
            font-size: 13px !important;
            font-weight: 700 !important;
            letter-spacing: 0.05em !important;
        }

        .ssg-docs-corrupt-badge {
            color: #f87171 !important;
            font-size: 10.5px !important;
            font-weight: 700 !important;
            letter-spacing: 0.08em !important;
            padding: 2px 8px !important;
            border-radius: 3px !important;
            border: 1px solid rgba(239, 68, 68, 0.45) !important;
            background: rgba(15, 6, 8, 0.7) !important;
        }

        .ssg-docs-overrides-bar {
            position: sticky !important;
            top: -24px !important;
            z-index: 10 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            flex-wrap: wrap !important;
            gap: 10px !important;
            background: rgba(7, 9, 13, 0.96) !important;
            backdrop-filter: blur(4px) !important;
            border-bottom: 1px solid rgba(0, 229, 255, 0.28) !important;
            padding: 10px 0 !important;
            margin: -6px 0 14px 0 !important;
        }

        .ssg-docs-overrides-meta {
            display: flex !important;
            align-items: center !important;
            gap: 8px !important;
            flex-wrap: wrap !important;
        }

        .ssg-docs-reset-btn {
            background: rgba(239, 68, 68, 0.16) !important;
            border: 1px solid #ef4444 !important;
            color: #fca5a5 !important;
            font-family: monospace !important;
            font-size: 11.5px !important;
            font-weight: 700 !important;
            padding: 6px 14px !important;
            border-radius: 4px !important;
            cursor: pointer !important;
            transition: background 0.15s ease, color 0.15s ease !important;
        }

        .ssg-docs-reset-btn:hover:not(:disabled) {
            background: #ef4444 !important;
            color: #ffffff !important;
        }

        .ssg-docs-reset-btn:disabled {
            opacity: 0.5 !important;
            cursor: not-allowed !important;
        }

        .ssg-docs-confirm-overlay {
            position: fixed !important;
            inset: 0 !important;
            z-index: 100080 !important;
            background: rgba(3, 6, 12, 0.84) !important;
            backdrop-filter: blur(4px) !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            padding: 18px !important;
            box-sizing: border-box !important;
        }

        .ssg-docs-confirm-card {
            width: min(440px, 92vw) !important;
            background: #0b0f17 !important;
            border: 1.5px solid #ef4444 !important;
            border-radius: 8px !important;
            padding: 20px 22px !important;
            box-shadow: 0 0 28px rgba(239, 68, 68, 0.25), 0 18px 48px rgba(0, 0, 0, 0.9) !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 14px !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace !important;
        }

        .ssg-docs-confirm-title {
            font-family: monospace !important;
            font-size: 14px !important;
            font-weight: 700 !important;
            color: #fca5a5 !important;
        }

        .ssg-docs-confirm-msg {
            font-size: 13px !important;
            line-height: 1.5 !important;
            color: #e2e8f0 !important;
            margin: 0 !important;
        }

        .ssg-docs-confirm-actions {
            display: flex !important;
            justify-content: flex-end !important;
            gap: 10px !important;
            margin-top: 4px !important;
        }

        .ssg-docs-confirm-cancel {
            background: #141b26 !important;
            border: 1px solid #334155 !important;
            color: #cbd5e1 !important;
            font-family: monospace !important;
            font-size: 12px !important;
            font-weight: 600 !important;
            padding: 7px 14px !important;
            border-radius: 4px !important;
            cursor: pointer !important;
        }

        .ssg-docs-confirm-danger {
            background: #dc2626 !important;
            border: 1px solid #f87171 !important;
            color: #ffffff !important;
            font-family: monospace !important;
            font-size: 12px !important;
            font-weight: 700 !important;
            padding: 7px 14px !important;
            border-radius: 4px !important;
            cursor: pointer !important;
        }

        .ssg-docs-override-notice {
            padding: 9px 12px !important;
            border-radius: 4px !important;
            font-family: monospace !important;
            font-size: 11.5px !important;
            border: 1px solid rgba(0, 229, 255, 0.35) !important;
            background: rgba(0, 229, 255, 0.08) !important;
            color: ${HUD_COLOR_CYAN} !important;
        }

        .ssg-docs-override-notice.is-error {
            border-color: rgba(239, 68, 68, 0.5) !important;
            background: rgba(239, 68, 68, 0.12) !important;
            color: #fca5a5 !important;
        }

        @keyframes ssg-docs-unlock-shake {
            0%, 100% { transform: translateX(0); }
            18% { transform: translateX(-8px); }
            36% { transform: translateX(8px); }
            54% { transform: translateX(-6px); }
            72% { transform: translateX(6px); }
            90% { transform: translateX(-3px); }
        }

        .ssg-docs-unlock-panel {
            margin: 12px 0 18px 0 !important;
            padding: 24px 20px !important;
            border-radius: 8px !important;
            border: 1.5px solid #dc2626 !important;
            background: linear-gradient(180deg, rgba(24, 6, 10, 0.96) 0%, rgba(12, 5, 8, 0.98) 100%) !important;
            box-shadow: 0 0 28px rgba(220, 38, 38, 0.28), inset 0 0 18px rgba(220, 38, 38, 0.1) !important;
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
            gap: 14px !important;
            text-align: center !important;
            font-family: monospace !important;
            box-sizing: border-box !important;
        }

        .ssg-docs-unlock-panel.is-shake {
            animation: ssg-docs-unlock-shake 0.42s ease !important;
            border-color: #f87171 !important;
            box-shadow: 0 0 34px rgba(239, 68, 68, 0.55), inset 0 0 18px rgba(220, 38, 38, 0.2) !important;
        }

        .ssg-docs-unlock-title {
            font-size: 13px !important;
            font-weight: 700 !important;
            letter-spacing: 0.12em !important;
            text-transform: uppercase !important;
            color: #fca5a5 !important;
        }

        .ssg-docs-unlock-sub {
            font-size: 11.5px !important;
            color: #94a3b8 !important;
            margin: 0 !important;
            max-width: 520px !important;
            line-height: 1.45 !important;
        }

        .ssg-docs-unlock-groups {
            display: flex !important;
            flex-wrap: wrap !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 16px !important;
            margin: 4px 0 !important;
        }

        .ssg-docs-unlock-group {
            display: flex !important;
            align-items: center !important;
            gap: 5px !important;
        }

        .ssg-docs-unlock-box {
            width: 30px !important;
            height: 38px !important;
            padding: 0 !important;
            border-radius: 5px !important;
            border: 1.5px solid rgba(220, 38, 38, 0.65) !important;
            background: #090406 !important;
            color: #fecaca !important;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
            font-size: 18px !important;
            font-weight: 700 !important;
            text-align: center !important;
            text-transform: uppercase !important;
            outline: none !important;
            box-sizing: border-box !important;
            transition: border-color 0.14s ease, box-shadow 0.14s ease, background 0.14s ease !important;
        }

        .ssg-docs-unlock-box:focus {
            border-color: #f87171 !important;
            background: #14060a !important;
            box-shadow: 0 0 12px rgba(220, 38, 38, 0.65) !important;
            color: #ffffff !important;
        }

        .ssg-docs-unlock-box:disabled {
            opacity: 0.6 !important;
        }

        .ssg-docs-unlock-actions {
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 10px !important;
        }

        .ssg-docs-unlock-btn {
            padding: 8px 22px !important;
            border-radius: 5px !important;
            border: 1.5px solid #dc2626 !important;
            background: #dc2626 !important;
            color: #ffffff !important;
            font-family: monospace !important;
            font-size: 12px !important;
            font-weight: 700 !important;
            letter-spacing: 0.1em !important;
            text-transform: uppercase !important;
            cursor: pointer !important;
            transition: background 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease !important;
        }

        .ssg-docs-unlock-btn:hover:not(:disabled) {
            background: #ef4444 !important;
            box-shadow: 0 0 16px rgba(220, 38, 38, 0.65) !important;
        }

        .ssg-docs-unlock-btn:disabled {
            opacity: 0.55 !important;
            cursor: wait !important;
        }

        .ssg-docs-unlock-error {
            min-height: 16px !important;
            font-size: 11.5px !important;
            font-weight: 700 !important;
            letter-spacing: 0.04em !important;
            color: #f87171 !important;
        }
    `;
    document.head.appendChild(style);
}

export async function fetchSuiteMetadata() {
    if (cachedSuiteVersion && cachedHudGuide) {
        return { version: cachedSuiteVersion, hud_guide: cachedHudGuide };
    }
    if (isFetchingSuiteMetadata) return null;

    isFetchingSuiteMetadata = true;
    try {
        const resp = await fetch("/ssg/suite/docs");
        if (resp.ok) {
            const data = await resp.json();
            if (data.version) cachedSuiteVersion = data.version;
            if (data.hud_guide) cachedHudGuide = data.hud_guide;
            return data;
        }
    } catch (err) {
        console.warn("[SSG Docs Engine] Failed to hydrate suite metadata:", err);
    } finally {
        isFetchingSuiteMetadata = false;
    }
    return null;
}

export function getCachedSuiteVersion() {
    return cachedSuiteVersion;
}

export function closeDocsModal() {
    if (activeDocsModal && activeDocsModal.parentNode) {
        activeDocsModal.parentNode.removeChild(activeDocsModal);
    }
    activeDocsModal = null;
}

if (typeof window !== "undefined") {
    window.addEventListener("ssg:brb_close_docs_modal", () => {
        closeDocsModal();
    });
}

export function resolveSuiteDocTarget(rawHref, folder = "ComfyUI-SSG-Smart-Suite") {
    if (!rawHref || typeof rawHref !== "string") return null;
    const trimmed = rawHref.trim();
    if (!trimmed || trimmed.startsWith("#")) return null;
    if (/^(?:https?:|mailto:|data:)/i.test(trimmed)) return null;

    const cleanPath = trimmed
        .split("#")[0]
        .split("?")[0]
        .replace(/\\/g, "/")
        .replace(/^(?:\.\/|\.\.\/)+/, "")
        .replace(/^\/+/, "")
        .toLowerCase();

    if (!cleanPath.endsWith(".md")) return null;

    const isSuiteFolder = !folder || folder === "ComfyUI-SSG-Smart-Suite";
    if (cleanPath === "smart_hud.md" || cleanPath === "web/docs/smart_hud.md" || cleanPath === "docs/smart_hud.md") {
        return { tabId: "hud_guide", subTab: null };
    }
    if (!isSuiteFolder) return null;

    if (cleanPath === "readme.md" || cleanPath === "docs/readme.md") {
        return { tabId: "suite_docs", subTab: "readme" };
    }
    if (cleanPath === "manual.md" || cleanPath === "web/docs/manual.md" || cleanPath === "docs/manual.md") {
        return { tabId: "suite_docs", subTab: "manual" };
    }
    return null;
}

function escapeDocsAttr(val) {
    return String(val ?? "")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function sanitizeDocHref(rawUrl) {
    const clean = String(rawUrl || "").trim();
    if (!clean) return "#";
    if (clean.startsWith("#")) return clean;
    if (/^[a-z][a-z0-9+.-]*:/i.test(clean)) {
        if (/^(?:https?:|mailto:)/i.test(clean)) return clean;
        return "#";
    }
    return clean;
}

function sanitizeDocImgSrc(rawSrc) {
    const clean = String(rawSrc || "").trim();
    if (!clean) return "";
    if (/^data:/i.test(clean)) {
        return /^data:image\/(?:png|jpeg|gif|webp);/i.test(clean) ? clean : "";
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(clean)) {
        return /^https?:/i.test(clean) ? clean : "";
    }
    return clean;
}

function resolveDocAssetUrl(rawSrc, extensionFolder = "ComfyUI-SSG-Smart-Suite") {
    let cleanSrc = String(rawSrc || "").trim();
    if (!cleanSrc) return "";
    if (/^(?:https?:|data:)/i.test(cleanSrc)) return sanitizeDocImgSrc(cleanSrc);
    if (/^[a-z][a-z0-9+.-]*:/i.test(cleanSrc)) return "";
    cleanSrc = cleanSrc
        .replace(/\\/g, "/")
        .replace(/^(?:\.\/|\.\.\/)+/, "")
        .replace(/^\/+/, "")
        .replace(/^web\//, "");
    const safeFolder = encodeURIComponent(String(extensionFolder || "ComfyUI-SSG-Smart-Suite"));
    return `/extensions/${safeFolder}/${cleanSrc}`;
}

function isReadmeBadgeImage(alt, imgSrc, targetUrl) {
    const hay = `${alt || ""} ${imgSrc || ""} ${targetUrl || ""}`.toLowerCase();
    return (
        hay.includes("img.shields.io") ||
        hay.includes("shields.io") ||
        hay.includes("badge") ||
        hay.includes("buymeacoffee") ||
        hay.includes("buy me a coffee") ||
        hay.includes("civitai") ||
        hay.includes("github.com")
    );
}

export function renderSimpleMarkdown(mdText, extensionFolder = "ComfyUI-SSG-Smart-Suite") {
    if (!mdText) return "<p>No documentation found.</p>";

    let text = mdText.replace(/\r\n/g, "\n");

    text = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    // Preserve native <details> / <summary> blocks so NetHub Matrix cards render collapsed by default
    text = text.replace(/&lt;details([^&]*?)&gt;/gi, (_, attrs) => `<details class="ssg-docs-details"${/\bopen\b/i.test(attrs) ? " open" : ""}>`);
    text = text.replace(/&lt;\/details&gt;/gi, "</details>");
    text = text.replace(/&lt;summary&gt;([\s\S]*?)&lt;\/summary&gt;/gi, (_, title) => {
        const safeTitle = title
            .replace(/&lt;(\/?)(strong|code)&gt;/gi, "<$1$2>")
            .trim();
        return `<summary>${safeTitle}</summary>`;
    });

    const codeBlocks = [];
    text = text.replace(/```([a-zA-Z0-9_-]*)[ \t]*\n([\s\S]*?)```/g, (_, _lang, code) => {
        const idx = codeBlocks.length;
        codeBlocks.push(`<pre class="ssg-docs-pre"><code>${code}</code></pre>`);
        return `\x00CODEBLOCK_${idx}\x00`;
    });

    const inlineCodes = [];
    text = text.replace(/`([^`\n]+)`/g, (_, code) => {
        const idx = inlineCodes.length;
        inlineCodes.push(`<span class="ssg-docs-code">${code}</span>`);
        return `\x00INLINECODE_${idx}\x00`;
    });

    text = text.replace(/ \u00b7 /g, '<span class="ssg-docs-sep">\u00b7</span>');

    text = text.replace(/\$\\rightarrow\$/g, "→").replace(/\\rightarrow/g, "→");

    // Allow safe HTML image alignment/sizing tags (<p align="center"><img ... width="..."></p>)
    text = text.replace(
        /&lt;p\s+align=["']?(center|left|right)["']?\s*&gt;([\s\S]*?)&lt;\/p&gt;/gi,
        (_, align, inner) => {
            const safeAlign = align.toLowerCase();
            const restoredInner = inner.replace(/&lt;img\s+([^&]*?)\/?&gt;/gi, (__, attrs) => {
                const srcMatch = attrs.match(/\bsrc=["']([^"']+)["']/i);
                const altMatch = attrs.match(/\balt=["']([^"']*)["']/i);
                const widthMatch = attrs.match(/\bwidth=["']?(\d+%?)["']?/i);
                if (!srcMatch) return "";
                const resolved = escapeDocsAttr(sanitizeDocImgSrc(resolveDocAssetUrl(srcMatch[1], extensionFolder)));
                const alt = escapeDocsAttr(altMatch ? altMatch[1] : "");
                const widthStyle = widthMatch ? `width:${/^\d+$/.test(widthMatch[1]) ? `${widthMatch[1]}px` : widthMatch[1]};` : "";
                return `<img src="${resolved}" alt="${alt}" class="ssg-docs-img" style="${widthStyle}" />`;
            });
            return `<div class="ssg-docs-img-center" style="text-align:${safeAlign};">${restoredInner}</div>`;
        }
    );

    text = text.replace(/\[!\[(.*?)\]\((.*?)\)\]\((.*?)\)/g, (match, alt, imgSrc, targetUrl) => {
        const cleanImgSrc = escapeDocsAttr(sanitizeDocImgSrc(resolveDocAssetUrl(imgSrc, extensionFolder)));
        const safeHref = escapeDocsAttr(sanitizeDocHref(targetUrl));
        const safeAlt = escapeDocsAttr(alt);
        const imgClass = isReadmeBadgeImage(alt, imgSrc, targetUrl) ? "ssg-docs-img-badge" : "ssg-docs-img";
        return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer"><img src="${cleanImgSrc}" alt="${safeAlt}" class="${imgClass}" /></a>`;
    });

    text = text.replace(/!\[(.*?)\]\((.*?)\)/g, (match, alt, src) => {
        const cleanSrc = escapeDocsAttr(sanitizeDocImgSrc(resolveDocAssetUrl(src, extensionFolder)));
        const safeAlt = escapeDocsAttr(alt);
        return `<img src="${cleanSrc}" alt="${safeAlt}" class="ssg-docs-img" />`;
    });

    text = text.replace(/\[(.*?)\]\((.*?)\)/g, (match, label, url) => {
        const safeHref = escapeDocsAttr(sanitizeDocHref(url));
        return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="ssg-docs-link">${label}</a>`;
    });

    text = text.replace(/((?:^(?:&gt;|>)[ \t]?[^\n]*(?:\n|$))+)/gm, (bqMatch) => {
        const lines = bqMatch.trim().split("\n").map(l => l.replace(/^(?:&gt;|>)[ \t]?/, "").trim()).filter(Boolean);
        return `<blockquote class="ssg-docs-quote">${lines.map(l => `<p>${l}</p>`).join("")}</blockquote>\n`;
    });

    text = text.replace(/^(?:---|\*\*\*|___)[ \t]*$/gm, '<hr class="ssg-docs-hr" />');

    text = text.replace(/((?:^|\n)\|[^\n]+\|\n\|[-:| ]+\|\n(?:\|[^\n]+\|\n?)+)/g, (tableMatch) => {
        const lines = tableMatch.trim().split("\n").map(l => l.trim()).filter(Boolean);
        if (lines.length < 2) return tableMatch;

        const parseCells = (row) => row.replace(/^\||\|$/g, "").split("|").map(c => c.trim());
        const headerCells = parseCells(lines[0]);

        let ths = headerCells.map(c => `<th>${c}</th>`).join("");
        let trs = "";

        for (let i = 2; i < lines.length; i++) {
            const rowCells = parseCells(lines[i]);
            const tds = rowCells.map(c => `<td>${c}</td>`).join("");
            trs += `<tr>${tds}</tr>`;
        }

        return `<div class="ssg-docs-table-wrap"><table class="ssg-docs-table"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`;
    });

    text = text.replace(/^#### (.*$)/gim, '<div class="ssg-docs-h4">$1</div>');
    text = text.replace(/^### (.*$)/gim, '<div class="ssg-docs-h3">$1</div>');
    text = text.replace(/^## (.*$)/gim, '<div class="ssg-docs-h2">$1</div>');
    text = text.replace(/^# (.*$)/gim, '<div class="ssg-docs-h1">$1</div>');

    text = text.replace(/\*\*\*(.*?)\*\*\*/g, '<strong><em>$1</em></strong>');
    text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/\*(?!\s)([^*\n]+?)(?<!\s)\*/g, '<em>$1</em>');

    text = text.replace(/^[ \t]*(?:[-*]|\d+\.)[ \t]+.*(?:\n[ \t]*(?:[-*]|\d+\.)[ \t]+.*)*/gm, (listBlock) => {
        const lines = listBlock.split("\n");
        const stack = [];
        let output = "";

        const openListTag = (tag, isTopLevel) => {
            if (!isTopLevel) return `<${tag}>`;
            return tag === "ol" ? '<ol class="ssg-docs-num-list">' : '<ul class="ssg-docs-list">';
        };

        const popFrame = () => {
            const frame = stack.pop();
            if (!frame) return;
            if (frame.hasOpenLi) {
                frame.html += "</li>";
                frame.hasOpenLi = false;
            }
            frame.html += `</${frame.tag}>`;
            if (stack.length > 0) {
                stack[stack.length - 1].html += frame.html;
            } else {
                output += frame.html;
            }
        };

        for (const line of lines) {
            const match = line.match(/^([ \t]*)([-*]|\d+\.)[ \t]+(.*)$/);
            if (!match) continue;

            const spaces = match[1].replace(/\t/g, "  ");
            const depth = Math.floor(spaces.length / 2);
            const tag = /^\d+\.$/.test(match[2]) ? "ol" : "ul";
            const content = match[3];

            while (stack.length > 0 && stack[stack.length - 1].depth > depth) {
                popFrame();
            }

            if (stack.length > 0 && stack[stack.length - 1].depth === depth && stack[stack.length - 1].tag !== tag) {
                popFrame();
            }

            if (stack.length === 0 || stack[stack.length - 1].depth < depth) {
                const isTopLevel = stack.length === 0;
                stack.push({
                    tag,
                    depth,
                    html: `${openListTag(tag, isTopLevel)}<li>${content}`,
                    hasOpenLi: true,
                });
            } else {
                const top = stack[stack.length - 1];
                if (top.hasOpenLi) {
                    top.html += "</li>";
                }
                top.html += `<li>${content}`;
                top.hasOpenLi = true;
            }
        }

        while (stack.length > 0) {
            popFrame();
        }

        return output;
    });

    text = text.replace(
        /^&lt;p align="center"&gt;&lt;span style="color:#DC2626"&gt;([^\n]*?)&lt;\/span&gt;&lt;\/p&gt;[ \t]*$/gm,
        '<p style="text-align:center;color:#DC2626;font-family:monospace;opacity:0.85;margin:14px 0 4px 0;">$1</p>'
    );

    const blocks = text.split(/\n{2,}/);
    text = blocks.map(block => {
        const trimmed = block.trim();
        if (!trimmed) return "";
        if (
            trimmed.startsWith("<div") ||
            trimmed.startsWith("<details") ||
            trimmed.startsWith("</details") ||
            trimmed.startsWith("<summary") ||
            trimmed.startsWith("<blockquote") ||
            trimmed.startsWith("<pre") ||
            trimmed.startsWith("<ul") ||
            trimmed.startsWith("<ol") ||
            trimmed.startsWith("<hr") ||
            trimmed.startsWith("<table") ||
            trimmed.startsWith('<p style="text-align:center;color:#DC2626;') ||
            trimmed.startsWith("\x00CODEBLOCK_")
        ) {
            return trimmed;
        }
        return `<p>${trimmed.replace(/\n/g, "<br/>")}</p>`;
    }).join("\n");

    text = text.replace(/\x00INLINECODE_(\d+)\x00/g, (_, idx) => inlineCodes[Number(idx)]);
    text = text.replace(/\x00CODEBLOCK_(\d+)\x00/g, (_, idx) => codeBlocks[Number(idx)]);

    return text;
}

function renderTelemetryBenchmarksCard(benchmarks) {
    const card = document.createElement("div");
    card.className = "ssg-docs-card";

    const title = document.createElement("div");
    title.className = "ssg-docs-h1";
    title.textContent = "Telemetry & Hardware Benchmarks";
    card.appendChild(title);

    const desc = document.createElement("p");
    desc.style.color = "#94a3b8";
    desc.style.marginBottom = "14px";
    desc.textContent = "Persistent generation counts and rolling average execution runtimes partitioned by Model Family.";
    card.appendChild(desc);

    const families = Object.keys(benchmarks || {});
    if (families.length === 0) {
        const emptyMsg = document.createElement("p");
        emptyMsg.style.color = "#64748b";
        emptyMsg.style.fontStyle = "italic";
        emptyMsg.textContent = "No generation telemetry recorded yet. Complete workflow runs with SSG nodes active to populate.";
        card.appendChild(emptyMsg);
        return card;
    }

    const tableWrap = document.createElement("div");
    tableWrap.className = "ssg-docs-table-wrap";

    let rowsHtml = "";
    families.sort().forEach(family => {
        const item = benchmarks[family];
        const runs = item.runs || 0;
        const total = item.total_time ? item.total_time.toFixed(2) : "0.00";
        const avg = item.avg_time ? item.avg_time.toFixed(2) : "0.00";

        rowsHtml += `
            <tr>
                <td style="color: ${HUD_COLOR_CYAN}; font-weight: bold; font-family: monospace;">${escapeDocsHtml(family)}</td>
                <td style="font-family: monospace; text-align: center;">${escapeDocsHtml(runs)}</td>
                <td style="font-family: monospace; text-align: right;">${escapeDocsHtml(total)}s</td>
                <td style="font-family: monospace; text-align: right; color: #00ff88; font-weight: bold;">${escapeDocsHtml(avg)}s</td>
            </tr>
        `;
    });

    tableWrap.innerHTML = `
        <table class="ssg-docs-table">
            <thead>
                <tr>
                    <th>Model Family</th>
                    <th style="text-align: center;">Generations</th>
                    <th style="text-align: right;">Total Compute Time</th>
                    <th style="text-align: right;">Average Runtime</th>
                </tr>
            </thead>
            <tbody>
                ${rowsHtml}
            </tbody>
        </table>
    `;

    card.appendChild(tableWrap);
    return card;
}

function escapeDocsHtml(val) {
    return String(val ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatOverrideValue(val) {
    if (val === null || val === undefined) return "—";
    if (typeof val === "boolean") return val ? "ON (true)" : "OFF (false)";
    if (typeof val === "object") {
        try { return JSON.stringify(val); } catch (_) { return String(val); }
    }
    return String(val);
}

function openCompleteResetConfirmDialog(onConfirm) {
    const existing = document.getElementById("ssg-docs-reset-confirm");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "ssg-docs-reset-confirm";
    overlay.className = "ssg-docs-confirm-overlay";
    overlay.addEventListener("pointerdown", e => e.stopPropagation());

    const card = document.createElement("div");
    card.className = "ssg-docs-confirm-card";

    const heading = document.createElement("div");
    heading.className = "ssg-docs-confirm-title";
    heading.textContent = "Confirm Complete Reset";

    const msg = document.createElement("p");
    msg.className = "ssg-docs-confirm-msg";
    msg.textContent = "Are you sure? This will wipe all saved default overrides and restore factory Matrix defaults.";

    const actions = document.createElement("div");
    actions.className = "ssg-docs-confirm-actions";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "ssg-docs-confirm-cancel";
    cancelBtn.textContent = "Cancel";
    cancelBtn.onclick = () => overlay.remove();

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "ssg-docs-confirm-danger";
    confirmBtn.textContent = "Complete Reset";
    confirmBtn.onclick = async () => {
        confirmBtn.disabled = true;
        cancelBtn.disabled = true;
        confirmBtn.textContent = "Resetting...";
        try { await onConfirm(); } finally { overlay.remove(); }
    };

    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);
    card.appendChild(heading);
    card.appendChild(msg);
    card.appendChild(actions);
    overlay.appendChild(card);

    overlay.addEventListener("click", e => {
        if (e.target === overlay && !confirmBtn.disabled) overlay.remove();
    });
    document.body.appendChild(overlay);
}

function buildOverridesGroupSection(sectionTitle, subtitle, groupMap) {
    const entries = Object.entries(groupMap || {});
    if (entries.length === 0) return null;

    const wrap = document.createElement("div");
    const h2 = document.createElement("div");
    h2.className = "ssg-docs-h2";
    h2.textContent = `${sectionTitle} (${entries.length})`;
    wrap.appendChild(h2);

    if (subtitle) {
        const sub = document.createElement("p");
        sub.style.color = "#94a3b8";
        sub.style.margin = "0 0 8px 0";
        sub.style.fontSize = "12px";
        sub.textContent = subtitle;
        wrap.appendChild(sub);
    }

    const tableWrap = document.createElement("div");
    tableWrap.className = "ssg-docs-table-wrap";
    let rowsHtml = "";
    entries.forEach(([subjectKey, fieldsObj]) => {
        const fieldPairs = Object.entries(fieldsObj || {})
            .map(([k, v]) => `<div><span class="ssg-docs-code">${escapeDocsHtml(k)}</span> = ${escapeDocsHtml(formatOverrideValue(v))}</div>`)
            .join("");
        rowsHtml += `
            <tr>
                <td style="color: ${HUD_COLOR_CYAN}; font-weight: 700; word-break: break-word; vertical-align: top; width: 34%;">${escapeDocsHtml(subjectKey)}</td>
                <td style="line-height: 1.65; word-break: break-word;">${fieldPairs || "—"}</td>
            </tr>
        `;
    });

    tableWrap.innerHTML = `
        <table class="ssg-docs-table">
            <thead>
                <tr>
                    <th>Model / Module</th>
                    <th>Saved Default Overrides (Read-Only)</th>
                </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
        </table>
    `;
    wrap.appendChild(tableWrap);
    return wrap;
}

function renderSavedOverridesView(containerEl) {
    containerEl.scrollTop = 0;
    containerEl.innerHTML = "";

    const card = document.createElement("div");
    card.className = "ssg-docs-card";

    const topBar = document.createElement("div");
    topBar.className = "ssg-docs-overrides-bar";

    const metaWrap = document.createElement("div");
    metaWrap.className = "ssg-docs-overrides-meta";

    const heading = document.createElement("span");
    heading.style.fontFamily = "monospace";
    heading.style.fontSize = "15px";
    heading.style.fontWeight = "700";
    heading.style.color = "#ffffff";
    heading.textContent = "Saved Overrides";

    const countBadge = document.createElement("span");
    countBadge.className = "ssg-docs-log-badge";
    countBadge.textContent = "Loading...";

    metaWrap.appendChild(heading);
    metaWrap.appendChild(countBadge);

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "ssg-docs-reset-btn";
    resetBtn.textContent = "Complete Reset";
    resetBtn.disabled = true;

    topBar.appendChild(metaWrap);
    topBar.appendChild(resetBtn);
    card.appendChild(topBar);

    const noticeSlot = document.createElement("div");
    card.appendChild(noticeSlot);

    const desc = document.createElement("p");
    desc.style.color = "#94a3b8";
    desc.style.margin = "0 0 6px 0";
    desc.textContent = "Read-only view of your saved default overrides from ComfyUI/user/ssg_suite/ (CLIP/VAE pairings, per-checkpoint sampler memory, and module defaults). LoRA caches, character DNA, saved A–E banks, telemetry logs, and internal state flags are excluded and never touched by Complete Reset.";
    card.appendChild(desc);

    const bodySlot = document.createElement("div");
    bodySlot.innerHTML = `<p style="color:#94a3b8;font-family:monospace;">Fetching saved overrides...</p>`;
    card.appendChild(bodySlot);
    containerEl.appendChild(card);

    const showNotice = (text, isError = false) => {
        noticeSlot.innerHTML = "";
        if (!text) return;
        const el = document.createElement("div");
        el.className = "ssg-docs-override-notice" + (isError ? " is-error" : "");
        el.textContent = text;
        noticeSlot.appendChild(el);
    };

    const loadOverrides = async () => {
        bodySlot.innerHTML = `<p style="color:#94a3b8;font-family:monospace;">Loading saved overrides...</p>`;
        try {
            const resp = await fetch("/ssg/telemetry/saved_overrides", { cache: "no-store" });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const data = await resp.json();
            const total = Number(data?.total_entries || 0);
            countBadge.textContent = `${total} active override${total === 1 ? "" : "s"}`;
            resetBtn.disabled = false;

            bodySlot.innerHTML = "";
            const sections = [
                buildOverridesGroupSection(
                    "Model Omnibus — CLIP / VAE Pairings",
                    "Saved per-model CLIP, VAE, and Audio VAE overrides from model_pairings.json.",
                    data?.model_pairings
                ),
                buildOverridesGroupSection(
                    "Hold My Beer — Per-Checkpoint Sampler Memory",
                    "Saved steps, CFG, sampler, scheduler, and guidance overrides per checkpoint.",
                    data?.sampler_memory
                ),
                buildOverridesGroupSection(
                    "Catfishin' — Per-Checkpoint Detailer Memory",
                    "Saved face detailer steps, CFG, denoise, sampler, and scheduler overrides per checkpoint.",
                    data?.catfishin_memory
                ),
                buildOverridesGroupSection(
                    "Module-Wide Default Overrides",
                    "Saved global default overrides across SSG modules from module_defaults.json.",
                    data?.module_defaults
                ),
            ].filter(Boolean);

            if (sections.length === 0) {
                const empty = document.createElement("p");
                empty.style.color = "#64748b";
                empty.style.fontStyle = "italic";
                empty.textContent = "No saved default overrides found — all modules are currently using factory Model & NetHub Matrix defaults.";
                bodySlot.appendChild(empty);
            } else {
                sections.forEach(sec => bodySlot.appendChild(sec));
            }
        } catch (err) {
            countBadge.textContent = "Unavailable";
            resetBtn.disabled = false;
            bodySlot.innerHTML = `<p style="color:#ff5577;font-family:monospace;">Could not load saved overrides: ${escapeDocsHtml(err?.message || err)}</p>`;
        }
    };

    resetBtn.onclick = () => {
        openCompleteResetConfirmDialog(async () => {
            try {
                const resp = await fetch("/ssg/telemetry/saved_overrides/reset", { method: "POST" });
                const resJson = await resp.json().catch(() => ({}));
                if (!resp.ok || resJson?.success === false) {
                    throw new Error(resJson?.error || `HTTP ${resp.status}`);
                }
                showNotice("All saved default overrides have been cleared. Factory Matrix defaults restored.", false);
                await loadOverrides();
            } catch (err) {
                showNotice(`Complete Reset failed: ${err?.message || err}`, true);
            }
        });
    };

    loadOverrides();
}

export async function openDocsModal(onTitleUpdate = null) {
    ensureDocsModalStyles();
    closeDocsModal();

    const backdrop = document.createElement("div");
    backdrop.className = "ssg-docs-backdrop";

    backdrop.addEventListener("pointerdown", e => {
        if (e.target === backdrop) closeDocsModal();
        e.stopPropagation();
    });

    const win = document.createElement("div");
    win.className = "ssg-docs-window";
    win.addEventListener("pointerdown", e => e.stopPropagation());

    const header = document.createElement("div");
    header.className = "ssg-docs-header";

    const titleEl = document.createElement("div");
    titleEl.className = "ssg-docs-title";
    const initialVer = cachedSuiteVersion ? `v${cachedSuiteVersion}` : "v4.0";
    titleEl.innerHTML = `<span>SSG Smart Suite Manual & Documentation</span><span class="ssg-docs-code" style="margin-left: 8px;">${escapeDocsHtml(initialVer)}</span>`;

    const closeBtn = document.createElement("button");
    closeBtn.className = "ssg-docs-close-btn";
    closeBtn.innerHTML = "&times;";
    closeBtn.onclick = closeDocsModal;

    header.appendChild(titleEl);
    header.appendChild(closeBtn);
    win.appendChild(header);

    const body = document.createElement("div");
    body.className = "ssg-docs-body";

    const sidebar = document.createElement("div");
    sidebar.className = "ssg-docs-sidebar";

    const content = document.createElement("div");
    content.className = "ssg-docs-content";

    body.appendChild(sidebar);
    body.appendChild(content);
    win.appendChild(body);
    backdrop.appendChild(win);
    document.body.appendChild(backdrop);
    activeDocsModal = backdrop;

    let suiteDocs = { version: cachedSuiteVersion, readme: null, manual: null, hud_guide: cachedHudGuide };
    try {
        const suiteResp = await fetch("/ssg/suite/docs");
        if (suiteResp.ok) {
            suiteDocs = await suiteResp.json();
            if (suiteDocs.version) {
                cachedSuiteVersion = suiteDocs.version;
                titleEl.innerHTML = `<span>SSG Smart Suite Manual & Documentation</span><span class="ssg-docs-code" style="margin-left: 8px;">v${escapeDocsHtml(cachedSuiteVersion)}</span>`;
                if (typeof onTitleUpdate === "function") onTitleUpdate();
            }
            if (suiteDocs.hud_guide) {
                cachedHudGuide = suiteDocs.hud_guide;
            }
        }
    } catch (e) {
        console.warn("[SSG Docs Engine] /ssg/suite/docs unreachable:", e);
    }

    let modulesDocs = { modules_readme: null, modules_manual: null, matrix_doc: null, build_log: null, modules: [] };
    try {
        let modResp = await fetch("/ssg/docs/data", { cache: "no-store" });
        if (!modResp.ok) {
            modResp = await fetch("/ssg/docs?format=json", { cache: "no-store" });
        }
        if (modResp.ok) {
            modulesDocs = await modResp.json();
        }
    } catch (e) {}

    let benchmarksData = {};
    try {
        const bmResp = await fetch("/ssg/telemetry/benchmarks");
        if (bmResp.ok) {
            benchmarksData = await bmResp.json();
        }
    } catch (e) {}

    // MAIN DOCUMENTATION
    const mainDocItems = [
        {
            id: "hud_guide",
            title: "HUD Command Guide",
            content: cachedHudGuide || suiteDocs.hud_guide || "No HUD documentation found.",
            folder: "ComfyUI-SSG-Smart-Suite"
        },
        {
            id: "suite_docs",
            title: "Smart Suite",
            isSplitViewer: true,
            readme: suiteDocs.readme,
            manual: suiteDocs.manual,
            folder: "ComfyUI-SSG-Smart-Suite"
        }
    ];

    if (modulesDocs.modules_readme || modulesDocs.modules_manual) {
        mainDocItems.push({
            id: "modules_main_docs",
            title: "Smart Modules",
            isSplitViewer: true,
            readme: modulesDocs.modules_readme,
            manual: modulesDocs.modules_manual,
            folder: "ComfyUI-SSG-Smart-Modules"
        });
    }

    const mobileAppIds = new Set(["mobile", "mobile_companion", "casting_couch"]);
    if (Array.isArray(modulesDocs.modules)) {
        modulesDocs.modules.forEach(m => {
            if (!m) return;
            const lowTitle = (m.title || "").toLowerCase();
            if (mobileAppIds.has(m.id) || lowTitle === "mobile companion" || lowTitle === "casting couch") {
                mainDocItems.push({
                    id: `mod_${m.id}`,
                    manualId: m.id,
                    title: m.title || m.id,
                    manualOnly: true,
                    manual: m.manual,
                    locked: Boolean(m.locked),
                    folder: "ComfyUI-SSG-Smart-Modules"
                });
            }
        });
    }

    const categories = [
        {
            id: "main_docs",
            title: "Main Documentation",
            items: mainDocItems
        }
    ];

    // MODULE DOCUMENTATION (Individual Appliances)
    const moduleApplianceItems = [];
    if (modulesDocs.modules && Array.isArray(modulesDocs.modules)) {
        modulesDocs.modules.forEach(mod => {
            if (!mod) return;
            const lowTitle = (mod.title || "").toLowerCase();
            if (mobileAppIds.has(mod.id) || lowTitle === "mobile companion" || lowTitle === "casting couch") {
                return;
            }
            moduleApplianceItems.push({
                id: `mod_${mod.id}`,
                manualId: mod.id,
                title: mod.title || mod.id,
                manualOnly: true,
                manual: mod.manual,
                locked: Boolean(mod.locked),
                folder: "ComfyUI-SSG-Smart-Modules"
            });
        });
    }
    if (moduleApplianceItems.length > 0) {
        categories.push({
            id: "module_docs",
            title: "Module Documentation",
            items: moduleApplianceItems
        });
    }

    // DIAGNOSTICS & TELEMETRY
    const miscItems = [];
    if (modulesDocs.matrix_doc) {
        miscItems.push({
            id: "nethub_matrix",
            title: "NetHub Matrix",
            content: modulesDocs.matrix_doc,
            folder: "ComfyUI-SSG-Smart-Modules"
        });
    }
    miscItems.push({
        id: "saved_overrides",
        title: "Saved Overrides",
        isSavedOverrides: true
    });
    miscItems.push({
        id: "telemetry_view",
        title: "Telemetry Benchmarks",
        isTelemetry: true,
        benchmarks: benchmarksData
    });
    if (modulesDocs.build_log && typeof modulesDocs.build_log === "string" && modulesDocs.build_log.trim()) {
        miscItems.push({
            id: "complete_build_log",
            title: "Complete Build Log",
            content: modulesDocs.build_log,
            folder: "ComfyUI-SSG-Smart-Modules"
        });
    }

    categories.push({
        id: "misc_docs",
        title: "Diagnostics & Telemetry",
        items: miscItems
    });

    function renderSplitViewer(readmeText, manualText, folder, initialSubTab = "readme") {
        const card = document.createElement("div");
        card.className = "ssg-docs-card";

        const subBar = document.createElement("div");
        subBar.className = "ssg-docs-sub-bar";

        const readmeBtn = document.createElement("button");
        readmeBtn.className = "ssg-docs-sub-btn";
        readmeBtn.textContent = "Overview (README)";

        const manualBtn = document.createElement("button");
        manualBtn.className = "ssg-docs-sub-btn";
        manualBtn.textContent = "Full Manual";

        const docViewer = document.createElement("div");

        const showReadme = () => {
            readmeBtn.classList.add("active");
            manualBtn.classList.remove("active");
            docViewer.innerHTML = renderSimpleMarkdown(readmeText || "No overview provided.", folder);
        };

        const showManual = () => {
            manualBtn.classList.add("active");
            readmeBtn.classList.remove("active");
            docViewer.innerHTML = renderSimpleMarkdown(manualText || "No detailed manual provided.", folder);
        };

        readmeBtn.onclick = showReadme;
        manualBtn.onclick = showManual;

        if (initialSubTab === "manual") {
            showManual();
        } else {
            showReadme();
        }

        subBar.appendChild(readmeBtn);
        subBar.appendChild(manualBtn);
        card.appendChild(subBar);
        card.appendChild(docViewer);
        return card;
    }

    function renderBuildLogViewer(item) {
        const BREAKDOWN_LINK_RE = /(?:logs\/|SSG_Logs\/)([a-z0-9_]+)\.md$/i;
        const MASTER_LINK_RE = /SSG_V4_COMPLETE_BUILD_LOG\.md$/i;

        const bindBuildLogLinks = (containerEl) => {
            containerEl.addEventListener("click", (e) => {
                const anchor = e.target && typeof e.target.closest === "function"
                    ? e.target.closest("a")
                    : null;
                if (!anchor) return;
                const rawHref = (anchor.getAttribute("href") || "").trim().replace(/\\/g, "/");
                if (!rawHref) return;

                if (MASTER_LINK_RE.test(rawHref)) {
                    e.preventDefault();
                    e.stopPropagation();
                    renderMasterIndex();
                    return;
                }

                const match = rawHref.match(BREAKDOWN_LINK_RE);
                if (match && /^[a-z0-9_]+$/.test(match[1])) {
                    e.preventDefault();
                    e.stopPropagation();
                    renderDomainLog(match[1]);
                }
            });
        };

        const renderMasterIndex = () => {
            content.scrollTop = 0;
            content.innerHTML = "";
            const card = document.createElement("div");
            card.className = "ssg-docs-card";
            card.innerHTML = renderSimpleMarkdown(item.content, item.folder);
            bindBuildLogLinks(card);
            content.appendChild(card);
        };

        const renderDomainLog = async (group) => {
            content.scrollTop = 0;
            content.innerHTML = "";

            const card = document.createElement("div");
            card.className = "ssg-docs-card";

            const navBar = document.createElement("div");
            navBar.className = "ssg-docs-log-nav-bar";

            const backBtn = document.createElement("button");
            backBtn.type = "button";
            backBtn.className = "ssg-docs-back-btn";
            backBtn.textContent = "← Back to Master Index";
            backBtn.onclick = () => renderMasterIndex();

            const badge = document.createElement("span");
            badge.className = "ssg-docs-log-badge";
            badge.textContent = `logs/${group}.md`;

            navBar.appendChild(backBtn);
            navBar.appendChild(badge);
            card.appendChild(navBar);

            const bodyWrap = document.createElement("div");
            bodyWrap.innerHTML = `<p style="color:#94a3b8;font-family:monospace;">Loading build log <code>${group}.md</code>...</p>`;
            card.appendChild(bodyWrap);
            content.appendChild(card);

            try {
                const resp = await fetch(`/ssg/build_log/${encodeURIComponent(group)}`);
                if (!resp.ok) {
                    let errText = `HTTP ${resp.status}`;
                    try {
                        const errJson = await resp.json();
                        if (errJson && errJson.error) errText = errJson.error;
                    } catch (_ignored) {}
                    bodyWrap.innerHTML = `<p style="color:#ff5577;font-family:monospace;">Could not load <code>${escapeDocsHtml(group)}.md</code>: ${escapeDocsHtml(errText)}</p>`;
                    return;
                }
                const data = await resp.json();
                const mdText = (data && typeof data.content === "string" && data.content.trim())
                    ? data.content
                    : `No entries found in \`${group}.md\`.`;
                bodyWrap.innerHTML = renderSimpleMarkdown(mdText, item.folder);
                bindBuildLogLinks(bodyWrap);
            } catch (err) {
                bodyWrap.innerHTML = `<p style="color:#ff5577;font-family:monospace;">Failed to fetch build log <code>${escapeDocsHtml(group)}.md</code>: ${escapeDocsHtml(String(err))}</p>`;
            }
        };

        renderMasterIndex();
    }

    const MANUAL_UNLOCK_GROUPS = {
        brb: [3, 3, 6],
        casting_couch: [7, 5],
    };

    function buildManualUnlockPanel(item, tabBtn) {
        const manualId = item.manualId;
        const groupLens = MANUAL_UNLOCK_GROUPS[manualId];
        if (!groupLens) return null;

        const panel = document.createElement("div");
        panel.className = "ssg-docs-unlock-panel";

        const heading = document.createElement("div");
        heading.className = "ssg-docs-unlock-title";
        heading.textContent = "Decryption Key Required";
        panel.appendChild(heading);

        const sub = document.createElement("p");
        sub.className = "ssg-docs-unlock-sub";
        sub.textContent = "Enter the decryption key to unseal this sector.";
        panel.appendChild(sub);

        const groupsWrap = document.createElement("div");
        groupsWrap.className = "ssg-docs-unlock-groups";

        const allBoxes = [];
        let submitting = false;

        const errorEl = document.createElement("div");
        errorEl.className = "ssg-docs-unlock-error";

        const unlockBtn = document.createElement("button");
        unlockBtn.type = "button";
        unlockBtn.className = "ssg-docs-unlock-btn";
        unlockBtn.textContent = "Unlock";

        const setBusy = (busy) => {
            submitting = busy;
            unlockBtn.disabled = busy;
            allBoxes.forEach((b) => { b.disabled = busy; });
        };

        const triggerShake = (msg) => {
            errorEl.textContent = msg || "Invalid decryption key.";
            panel.classList.remove("is-shake");
            void panel.offsetWidth;
            panel.classList.add("is-shake");
        };

        const collectCode = () => allBoxes.map((b) => (b.value || "").trim().toUpperCase()).join("");

        const submitUnlock = async () => {
            if (submitting) return;
            const code = collectCode();
            if (code.length < allBoxes.length) {
                triggerShake("Enter all characters to decrypt.");
                return;
            }
            errorEl.textContent = "";
            setBusy(true);
            try {
                const resp = await fetch("/ssg/manuals/unlock", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ manual_id: manualId, code }),
                });
                const data = await resp.json().catch(() => ({}));
                if (!resp.ok || !data?.ok) {
                    setBusy(false);
                    allBoxes.forEach((b) => { b.value = ""; });
                    if (allBoxes[0]) allBoxes[0].focus();
                    triggerShake(data?.error || "Invalid decryption key.");
                    return;
                }
                item.locked = false;
                if (data.title) item.title = data.title;
                if (data.manual) item.manual = data.manual;
                if (tabBtn) {
                    tabBtn.classList.remove("is-corrupt");
                    tabBtn.textContent = item.title;
                }
                if (manualId === "brb") {
                    try { localStorage.setItem("ssg_brb_unlocked", "true"); } catch (_) {}
                    window.dispatchEvent(new CustomEvent("ssg:brb_unlocked", {
                        detail: { unlocked: true, source: "cipher_unlock" },
                    }));
                } else if (manualId === "casting_couch") {
                    window.dispatchEvent(new Event("ssg:casting_couch_unlocked"));
                }
                loadItem(item, tabBtn);
            } catch (err) {
                setBusy(false);
                triggerShake(err?.message || "Unlock request failed.");
            }
        };

        groupLens.forEach((len) => {
            const grp = document.createElement("div");
            grp.className = "ssg-docs-unlock-group";
            for (let i = 0; i < len; i++) {
                const box = document.createElement("input");
                box.type = "text";
                box.maxLength = 1;
                box.autocomplete = "off";
                box.spellcheck = false;
                box.className = "ssg-docs-unlock-box";
                const idx = allBoxes.length;
                box.setAttribute("aria-label", `Key character ${idx + 1}`);

                box.addEventListener("input", () => {
                    const cleaned = (box.value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
                    box.value = cleaned.slice(-1);
                    errorEl.textContent = "";
                    if (box.value) {
                        if (idx < allBoxes.length - 1) {
                            allBoxes[idx + 1].focus();
                        } else if (collectCode().length === allBoxes.length) {
                            submitUnlock();
                        }
                    }
                });

                box.addEventListener("keydown", (e) => {
                    e.stopPropagation();
                    if (e.key === "Backspace") {
                        if (box.value) {
                            box.value = "";
                        } else if (idx > 0) {
                            e.preventDefault();
                            allBoxes[idx - 1].value = "";
                            allBoxes[idx - 1].focus();
                        }
                    } else if (e.key === "ArrowLeft" && idx > 0) {
                        e.preventDefault();
                        allBoxes[idx - 1].focus();
                    } else if (e.key === "ArrowRight" && idx < allBoxes.length - 1) {
                        e.preventDefault();
                        allBoxes[idx + 1].focus();
                    } else if (e.key === "Enter") {
                        e.preventDefault();
                        submitUnlock();
                    }
                });

                box.addEventListener("paste", (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const raw = (e.clipboardData || window.clipboardData)?.getData("text") || "";
                    const chars = raw.replace(/\s+/g, "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
                    if (!chars) return;
                    const start = chars.length >= allBoxes.length ? 0 : idx;
                    for (let k = 0; k < chars.length && start + k < allBoxes.length; k++) {
                        allBoxes[start + k].value = chars[k];
                    }
                    const nextFocus = Math.min(allBoxes.length - 1, start + chars.length);
                    allBoxes[nextFocus].focus();
                    if (collectCode().length === allBoxes.length) {
                        submitUnlock();
                    }
                });

                allBoxes.push(box);
                grp.appendChild(box);
            }
            groupsWrap.appendChild(grp);
        });

        unlockBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            submitUnlock();
        });

        const actions = document.createElement("div");
        actions.className = "ssg-docs-unlock-actions";
        actions.appendChild(unlockBtn);

        panel.appendChild(groupsWrap);
        panel.appendChild(actions);
        panel.appendChild(errorEl);

        if (allBoxes[0]) {
            queueMicrotask(() => allBoxes[0].focus());
        }
        return panel;
    }

    async function loadItem(item, tabBtn = null, options = {}) {
        content.scrollTop = 0;
        content.innerHTML = "";
        content.dataset.ssgManualId = item.manualId || item.id || "";
        content.dataset.ssgFolder = item.folder || "";

        if (item.isSavedOverrides) {
            renderSavedOverridesView(content);
        } else if (item.isTelemetry) {
            content.appendChild(renderTelemetryBenchmarksCard(item.benchmarks));
        } else if (item.isSplitViewer) {
            const subTab = options && options.subTab === "manual" ? "manual" : "readme";
            content.appendChild(renderSplitViewer(item.readme, item.manual, item.folder, subTab));
        } else if (item.id === "complete_build_log" && item.content) {
            renderBuildLogViewer(item);
        } else if (item.manualOnly) {
            const card = document.createElement("div");
            card.className = "ssg-docs-card";
            if (item.locked) {
                const banner = document.createElement("div");
                banner.className = "ssg-docs-corrupt-banner";
                const bannerTitle = document.createElement("span");
                bannerTitle.className = "ssg-docs-corrupt-title";
                bannerTitle.textContent = item.title;
                const bannerBadge = document.createElement("span");
                bannerBadge.className = "ssg-docs-corrupt-badge";
                bannerBadge.textContent = "0x99 // SECTOR SEALED";
                banner.appendChild(bannerTitle);
                banner.appendChild(bannerBadge);
                card.appendChild(banner);

                const unlockPanel = buildManualUnlockPanel(item, tabBtn);
                if (unlockPanel) {
                    card.appendChild(unlockPanel);
                }
            }
            const mdWrap = document.createElement("div");
            mdWrap.innerHTML = renderSimpleMarkdown(item.manual || "No manual available.", item.folder);
            card.appendChild(mdWrap);
            content.appendChild(card);
        } else if (item.content) {
            const card = document.createElement("div");
            card.className = "ssg-docs-card";
            card.innerHTML = renderSimpleMarkdown(item.content, item.folder);
            content.appendChild(card);
        }
    }

    const allButtons = [];
    const tabEntriesById = new Map();

    content.addEventListener("click", (e) => {
        const anchor = e.target && typeof e.target.closest === "function"
            ? e.target.closest("a")
            : null;
        if (!anchor) return;
        const rawHref = anchor.getAttribute("href") || "";
        const target = resolveSuiteDocTarget(rawHref, content.dataset.ssgFolder || "ComfyUI-SSG-Smart-Suite");
        if (!target) return;
        const entry = tabEntriesById.get(target.tabId);
        if (!entry) return;

        e.preventDefault();
        e.stopPropagation();
        allButtons.forEach(b => b.classList.remove("active"));
        entry.btn.classList.add("active");
        loadItem(entry.item, entry.btn, { subTab: target.subTab });
    });

    categories.forEach(cat => {
        const isCollapsed = collapsedDocsCategories.has(cat.id);

        const catHeader = document.createElement("div");
        catHeader.className = "ssg-docs-sec-header";
        catHeader.style.color = "#f3f4f6";
        catHeader.style.fontWeight = "700";
        catHeader.style.display = "flex";
        catHeader.style.alignItems = "center";
        catHeader.style.justifyContent = "space-between";
        catHeader.style.cursor = "pointer";
        catHeader.style.padding = "6px 8px 4px 8px";
        catHeader.style.letterSpacing = "0.8px";
        catHeader.style.userSelect = "none";

        const titleSpan = document.createElement("span");
        titleSpan.textContent = cat.title;

        const arrowSpan = document.createElement("span");
        arrowSpan.className = "ssg-hud-cat-arrow" + (isCollapsed ? "" : " open");
        arrowSpan.textContent = "▶";
        arrowSpan.style.fontSize = "8px";
        arrowSpan.style.transition = "transform 0.2s ease, color 0.15s ease";
        arrowSpan.style.color = isCollapsed ? "#64748b" : HUD_COLOR_CYAN;
        if (!isCollapsed) arrowSpan.style.transform = "rotate(90deg)";

        catHeader.appendChild(titleSpan);
        catHeader.appendChild(arrowSpan);
        sidebar.appendChild(catHeader);

        const itemsContainer = document.createElement("div");
        itemsContainer.className = "ssg-docs-cat-items";
        itemsContainer.style.display = isCollapsed ? "none" : "flex";
        itemsContainer.style.flexDirection = "column";
        itemsContainer.style.gap = "4px";

        catHeader.onclick = () => {
            if (collapsedDocsCategories.has(cat.id)) {
                collapsedDocsCategories.delete(cat.id);
                itemsContainer.style.display = "flex";
                arrowSpan.classList.add("open");
                arrowSpan.style.transform = "rotate(90deg)";
                arrowSpan.style.color = HUD_COLOR_CYAN;
            } else {
                collapsedDocsCategories.add(cat.id);
                itemsContainer.style.display = "none";
                arrowSpan.classList.remove("open");
                arrowSpan.style.transform = "rotate(0deg)";
                arrowSpan.style.color = "#64748b";
            }
        };

        cat.items.forEach(item => {
            const btn = document.createElement("button");
            btn.className = "ssg-docs-tab-btn" + (item.locked ? " is-corrupt" : "");
            btn.textContent = item.title;
            btn.onclick = () => {
                allButtons.forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                loadItem(item, btn);
            };
            allButtons.push(btn);
            tabEntriesById.set(item.id, { item, btn });
            itemsContainer.appendChild(btn);

            if (allButtons.length === 1) {
                btn.classList.add("active");
                loadItem(item, btn);
            }
        });

        sidebar.appendChild(itemsContainer);
    });
}