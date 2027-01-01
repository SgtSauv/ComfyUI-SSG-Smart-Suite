export function ensureFeedStyles() {
    if (document.getElementById("ssg-hud-feed-styles")) return;
    const style = document.createElement("style");
    style.id = "ssg-hud-feed-styles";
    style.textContent = `
.ssg-feed-dock{position:fixed;z-index:990;background:rgba(9,12,17,.94);backdrop-filter:blur(8px);border:1px solid rgba(0,229,255,.3);box-shadow:0 8px 30px rgba(0,0,0,.65);display:flex;box-sizing:border-box;color:#e2e8f0;user-select:none;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,monospace}
.ssg-feed-dock.hidden{display:none!important}
.ssg-feed-dock.dock-bottom{left:0;right:0;bottom:0;flex-direction:column;border-left:0;border-right:0;border-bottom:0}
.ssg-feed-dock.dock-top{left:0;right:0;top:0;flex-direction:column-reverse;border-left:0;border-right:0;border-top:0}
.ssg-feed-dock.dock-left{top:0;bottom:0;left:0;flex-direction:column;border-top:0;border-bottom:0;border-left:0}
.ssg-feed-dock.dock-right{top:0;bottom:0;right:0;flex-direction:column;border-top:0;border-bottom:0;border-right:0}
.ssg-feed-dock.is-push{position:relative;inset:auto;flex:0 0 auto;box-shadow:none}
.ssg-feed-dock.is-push.dock-top,.ssg-feed-dock.is-push.dock-bottom{width:100%;min-width:0;max-width:100%;overflow:hidden}
.ssg-feed-dock.is-push.dock-left,.ssg-feed-dock.is-push.dock-right{height:100%;min-height:0;max-height:100%;overflow:hidden}
.comfyui-body-top.ssg-feed-slot-active,.comfyui-body-bottom.ssg-feed-slot-active{min-width:0;max-width:100%;overflow:hidden}
.comfyui-body-left.ssg-feed-slot-active,.comfyui-body-right.ssg-feed-slot-active{display:flex;flex-direction:row;min-height:0;max-height:100%;overflow:hidden}
body.ssg-feed-push-fallback{box-sizing:border-box!important;padding-top:var(--ssg-feed-push-top,0px)!important;padding-right:var(--ssg-feed-push-right,0px)!important;padding-bottom:var(--ssg-feed-push-bottom,0px)!important;padding-left:var(--ssg-feed-push-left,0px)!important}
.ssg-feed-bar{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:3px 6px;background:rgba(6,9,13,.96);border-bottom:1px solid rgba(0,229,255,.16);flex-shrink:0;min-height:22px;box-sizing:border-box}
.ssg-feed-dock.dock-left .ssg-feed-bar,.ssg-feed-dock.dock-right .ssg-feed-bar{padding:3px 5px;gap:3px}
.ssg-feed-dock.dock-top .ssg-feed-bar{border-bottom:0;border-top:1px solid rgba(0,229,255,.16)}
.ssg-feed-bar-left,.ssg-feed-bar-right{display:inline-flex;align-items:center;gap:3px;min-width:0;flex-shrink:0}
.ssg-feed-count-badge{font-family:'Courier New',monospace;font-size:9px;font-weight:700;line-height:1.25;color:#00e5ff;background:rgba(0,229,255,.1);border:1px solid rgba(0,229,255,.35);border-radius:3px;padding:1px 4px;white-space:nowrap;font-variant-numeric:tabular-nums}
.ssg-feed-bar-btn{background:transparent;border:1px solid rgba(148,163,184,.25);border-radius:3px;color:#94a3b8;font-family:'Courier New',monospace;font-size:8.5px;font-weight:700;padding:1px 4px;line-height:1.3;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.ssg-feed-bar-btn svg{width:10px;height:10px;display:block;pointer-events:none}
.ssg-feed-bar-btn:hover{border-color:#00e5ff;color:#00e5ff;background:rgba(0,229,255,.1)}
.ssg-feed-bar-btn.danger:hover{border-color:#ff4d4d;color:#ff6b6b;background:rgba(255,51,51,.12)}
.ssg-feed-track{display:flex;gap:8px;padding:8px;flex:1;min-width:0;min-height:0;box-sizing:border-box}
.ssg-feed-dock.dock-bottom .ssg-feed-track,.ssg-feed-dock.dock-top .ssg-feed-track{flex-direction:row;align-items:center;overflow-x:auto;overflow-y:hidden}
.ssg-feed-dock.dock-left .ssg-feed-track,.ssg-feed-dock.dock-right .ssg-feed-track{flex-direction:column;align-items:center;overflow-y:auto;overflow-x:hidden}
.ssg-feed-track::-webkit-scrollbar{width:6px;height:6px}
.ssg-feed-track::-webkit-scrollbar-track{background:rgba(0,0,0,.25)}
.ssg-feed-track::-webkit-scrollbar-thumb{background:rgba(0,229,255,.35);border-radius:3px}
.ssg-feed-track::-webkit-scrollbar-thumb:hover{background:rgba(0,229,255,.65)}
.ssg-feed-empty{width:100%;height:100%;display:flex;align-items:center;justify-content:center;text-align:center;font-family:'Courier New',monospace;font-size:10px;color:#64748b;padding:8px;box-sizing:border-box}
.ssg-feed-card{position:relative;flex:0 0 auto;border-radius:5px;overflow:hidden;background:#0d1117;border:1px solid rgba(0,229,255,.22);cursor:pointer;box-sizing:border-box;transition:border-color .16s ease,box-shadow .16s ease}
.ssg-feed-card:hover,.ssg-feed-card.is-playing{border-color:#00e5ff;box-shadow:0 0 12px rgba(0,229,255,.42)}
.ssg-feed-card-media{width:100%;height:100%;object-fit:cover;display:block;background:#05070a;pointer-events:none}
.ssg-feed-badge-video{position:absolute;top:4px;left:4px;width:20px;height:20px;border-radius:4px;background:rgba(5,8,13,.84);border:1px solid rgba(0,229,255,.6);color:#00e5ff;display:inline-flex;align-items:center;justify-content:center;pointer-events:none}
.ssg-feed-badge-video svg{width:11px;height:11px}
.ssg-feed-card-mute{position:absolute;bottom:4px;right:4px;width:22px;height:22px;border-radius:4px;background:rgba(5,8,13,.84);border:1px solid rgba(148,163,184,.45);color:#cbd5e1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
.ssg-feed-card-mute.unmuted{border-color:#00e5ff;color:#00e5ff;background:rgba(0,229,255,.18)}
.ssg-feed-card-mute svg{width:12px;height:12px;pointer-events:none}
.ssg-feed-card-actions{position:absolute;top:4px;right:4px;display:inline-flex;gap:3px;opacity:0;transition:opacity .15s ease}
.ssg-feed-card:hover .ssg-feed-card-actions{opacity:1}
.ssg-feed-card-act{width:20px;height:20px;border-radius:4px;border:1px solid rgba(0,229,255,.45);background:rgba(5,8,13,.86);color:#e2e8f0;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer}
.ssg-feed-card-act:hover{background:rgba(0,229,255,.25);border-color:#00e5ff;color:#00e5ff}
.ssg-feed-card-act svg{width:11px;height:11px;pointer-events:none}
.ssg-feed-lightbox{position:fixed;inset:0;z-index:100120;background:rgba(4,7,12,.9);backdrop-filter:blur(6px);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;gap:12px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,monospace}
.ssg-feed-lb-main{display:flex;flex-direction:column;align-items:center;justify-content:center;flex:1;width:100%;min-width:0;min-height:0;gap:12px}
.ssg-feed-lightbox.split-active{flex-direction:row;align-items:stretch;gap:14px}
.ssg-feed-lightbox.split-active .ssg-feed-lb-main{flex:1 1 58%;width:auto;min-width:0;min-height:0}
.ssg-feed-lightbox.split-active .ssg-feed-lb-media{max-width:100%;max-height:100%}
.ssg-feed-lightbox.split-active .ssg-feed-lb-bar{max-width:100%}
.ssg-feed-lb-report{display:none;flex-direction:column;min-height:0;box-sizing:border-box;background:rgba(8,12,18,.94);border:1px solid rgba(0,229,255,.28);border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.7);overflow:hidden}
.ssg-feed-lightbox.split-active .ssg-feed-lb-report{display:flex;flex:0 0 42%;min-width:280px;max-width:560px;height:100%}
.ssg-feed-lb-report-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;border-bottom:1px solid rgba(0,229,255,.2);background:rgba(6,9,13,.96);flex-shrink:0}
.ssg-feed-lb-report-title{font-family:'Courier New',monospace;font-size:11px;font-weight:700;color:#7dd3fc;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ssg-feed-lb-report-close{background:transparent;border:1px solid rgba(148,163,184,.28);border-radius:4px;color:#cbd5e1;font-size:14px;line-height:1;width:22px;height:22px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;padding:0}
.ssg-feed-lb-report-close:hover{border-color:#00e5ff;color:#00e5ff;background:rgba(0,229,255,.12)}
.ssg-feed-lb-report-body{margin:0;padding:12px 14px;flex:1;min-height:0;overflow-y:auto;overflow-x:auto;font-family:'Courier New',Consolas,monospace;font-size:11.5px;line-height:1.52;color:#e2e8f0;white-space:pre-wrap;word-break:break-word;user-select:text;-webkit-user-select:text}
.ssg-feed-lb-report-body::-webkit-scrollbar{width:7px;height:7px}
.ssg-feed-lb-report-body::-webkit-scrollbar-track{background:rgba(0,0,0,.25)}
.ssg-feed-lb-report-body::-webkit-scrollbar-thumb{background:rgba(0,229,255,.35);border-radius:4px}
.ssg-feed-lb-report-body::-webkit-scrollbar-thumb:hover{background:rgba(0,229,255,.65)}
@media (max-width:768px){.ssg-feed-lightbox.split-active{flex-direction:column;align-items:stretch;padding:12px;gap:10px}.ssg-feed-lightbox.split-active .ssg-feed-lb-main{flex:1 1 54%;width:100%}.ssg-feed-lightbox.split-active .ssg-feed-lb-report{flex:0 0 42%;width:100%;min-width:0;max-width:none;height:auto;max-height:46vh}}
.ssg-feed-lb-btn.is-unavailable{display:none}
.ssg-feed-lb-stage{position:relative;flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none}
.ssg-feed-lb-media{max-width:90vw;max-height:78vh;object-fit:contain;border-radius:6px;border:1px solid rgba(0,229,255,.45);box-shadow:0 12px 48px rgba(0,0,0,.85),0 0 24px rgba(0,229,255,.14);background:#000;transform-origin:center center;will-change:transform;user-select:none;-webkit-user-drag:none}
img.ssg-feed-lb-media{cursor:zoom-in}
.ssg-feed-lb-media.is-zoomed{cursor:grab}
.ssg-feed-lb-media.is-panning{cursor:grabbing}
.ssg-feed-lb-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:2;width:40px;height:60px;border-radius:6px;background:rgba(10,15,22,.82);border:1px solid rgba(0,229,255,.4);color:#00e5ff;font-size:26px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.ssg-feed-lb-nav:hover{background:rgba(0,229,255,.18);border-color:#00e5ff}
.ssg-feed-lb-prev{left:8px}.ssg-feed-lb-next{right:8px}
.ssg-feed-lb-bar{display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 14px 7px;border-radius:10px;background:rgba(8,12,18,.86);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.09);box-shadow:0 10px 30px rgba(0,0,0,.55);max-width:min(94vw,980px);min-width:min(320px,90vw);box-sizing:border-box;z-index:2}
.ssg-feed-lb-info{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:center;gap:4px 10px;width:100%;max-width:min(90vw,940px);text-align:center}
.ssg-feed-lb-filename{font-family:'Courier New',monospace;font-size:11.5px;font-weight:600;color:#e2e8f0;overflow-wrap:anywhere;word-break:break-word;line-height:1.35}
.ssg-feed-lb-res{font-family:'Courier New',monospace;font-size:10.5px;font-weight:700;color:#7dd3fc;letter-spacing:.2px;white-space:nowrap;font-variant-numeric:tabular-nums;opacity:.92}
.ssg-feed-lb-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px}
.ssg-feed-lb-sep{width:1px;height:15px;background:rgba(255,255,255,.12);margin:0 5px;flex-shrink:0}
.ssg-feed-lb-btn{display:inline-flex;align-items:center;gap:5px;background:transparent;border:1px solid transparent;border-radius:6px;color:#cbd5e1;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,monospace;font-size:11px;font-weight:500;padding:4px 8px;cursor:pointer;line-height:1.2;transition:background .14s ease,color .14s ease,border-color .14s ease;white-space:nowrap}
.ssg-feed-lb-btn svg{width:13px;height:13px;flex-shrink:0;pointer-events:none;opacity:.88}
.ssg-feed-lb-btn:hover{background:rgba(255,255,255,.08);color:#f8fafc}
.ssg-feed-lb-btn:hover svg{opacity:1}
.ssg-feed-lb-btn.zoom-reset{color:#e2e8f0;font-variant-numeric:tabular-nums}
.ssg-feed-lb-btn.zoom-reset .ssg-feed-lb-zoom-val{min-width:34px;text-align:right;font-family:'Courier New',monospace;font-size:10.5px;font-weight:700}
.ssg-feed-lb-btn.zoom-reset:hover{color:#7dd3fc;background:rgba(0,229,255,.1)}
.ssg-feed-lb-btn.is-active{background:rgba(0,229,255,.14);border-color:rgba(0,229,255,.32);color:#7dd3fc}
.ssg-feed-lb-btn.is-active:hover{background:rgba(0,229,255,.22);color:#cffafe}
.ssg-feed-lb-btn.close{color:#cbd5e1}
.ssg-feed-lb-btn.close:hover{background:rgba(239,68,68,.18);border-color:rgba(248,113,113,.38);color:#fca5a5}
.ssg-feed-modal-overlay{position:fixed;inset:0;z-index:100130;background:rgba(4,7,12,.78);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
.ssg-feed-modal{width:min(360px,94vw);background:linear-gradient(180deg,#0d131c 0%,#080b10 100%);border:1px solid rgba(0,229,255,.55);border-radius:8px;box-shadow:0 0 28px rgba(0,229,255,.18),0 18px 46px rgba(0,0,0,.8);color:#e2e8f0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,monospace;overflow:hidden}
.ssg-feed-modal-head{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid rgba(0,229,255,.22);background:rgba(6,9,13,.92)}
.ssg-feed-modal-title{font-family:'Courier New',monospace;font-size:12px;font-weight:800;letter-spacing:.7px;color:#00e5ff}
.ssg-feed-modal-close{background:transparent;border:0;color:#94a3b8;font-size:18px;line-height:1;cursor:pointer;padding:0 2px}
.ssg-feed-modal-close:hover{color:#fff}
.ssg-feed-modal-body{padding:12px 14px;display:flex;flex-direction:column;gap:11px}
.ssg-feed-notice{padding:7px 9px;border-radius:4px;background:rgba(255,204,0,.1);border:1px solid rgba(255,204,0,.45);color:#fde68a;font-size:10.5px;line-height:1.4}
.ssg-feed-field{display:flex;flex-direction:column;gap:5px}
.ssg-feed-field-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ssg-feed-label{font-family:'Courier New',monospace;font-size:10.5px;font-weight:700;color:#cbd5e1;letter-spacing:.3px}
.ssg-feed-val{font-family:'Courier New',monospace;font-size:10.5px;font-weight:700;color:#00e5ff}
.ssg-feed-range{width:100%;accent-color:#00e5ff;cursor:pointer}
.ssg-feed-seg{display:grid;gap:4px}
.ssg-feed-seg.cols-4{grid-template-columns:repeat(4,1fr)}
.ssg-feed-seg.cols-3{grid-template-columns:repeat(3,1fr)}
.ssg-feed-seg.cols-2{grid-template-columns:repeat(2,1fr)}
.ssg-feed-seg-btn{background:rgba(17,24,34,.9);border:1px solid rgba(148,163,184,.28);border-radius:4px;color:#cbd5e1;font-family:'Courier New',monospace;font-size:10px;font-weight:700;padding:5px 4px;cursor:pointer}
.ssg-feed-seg-btn:hover{border-color:rgba(0,229,255,.65);color:#fff}
.ssg-feed-seg-btn.active{background:rgba(0,229,255,.16);border-color:#00e5ff;color:#00e5ff;box-shadow:0 0 8px rgba(0,229,255,.25)}
.ssg-feed-toggle{appearance:none;width:34px;height:18px;border-radius:999px;background:rgba(51,65,85,.9);border:1px solid rgba(148,163,184,.4);position:relative;cursor:pointer;flex-shrink:0}
.ssg-feed-toggle::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:#cbd5e1;transition:transform .16s ease,background .16s ease}
.ssg-feed-toggle:checked{background:rgba(0,229,255,.28);border-color:#00e5ff}
.ssg-feed-toggle:checked::after{transform:translateX(16px);background:#00e5ff}
.ssg-feed-modal-foot{display:flex;align-items:center;justify-content:space-between;padding:9px 14px;border-top:1px solid rgba(255,255,255,.08);background:rgba(6,9,13,.85)}
.ssg-feed-clear-btn{background:rgba(127,29,29,.35);border:1px solid rgba(248,113,113,.55);border-radius:4px;color:#fca5a5;font-family:'Courier New',monospace;font-size:10px;font-weight:700;padding:5px 10px;cursor:pointer}
.ssg-feed-clear-btn:hover{background:rgba(220,38,38,.45);border-color:#ff4d4d;color:#fff}
.ssg-feed-done-btn{background:rgba(0,229,255,.15);border:1px solid #00e5ff;border-radius:4px;color:#00e5ff;font-family:'Courier New',monospace;font-size:10px;font-weight:700;padding:5px 12px;cursor:pointer}
.ssg-feed-done-btn:hover{background:rgba(0,229,255,.28);color:#e0fbff}
.ssg-feed-toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:100150;padding:7px 14px;border-radius:5px;font-family:'Courier New',monospace;font-size:11px;font-weight:700;color:#e2e8f0;background:rgba(10,15,22,.96);border:1px solid rgba(0,229,255,.55);box-shadow:0 6px 20px rgba(0,0,0,.7);pointer-events:none}
.ssg-feed-toast.is-error{border-color:#ff4d4d;color:#fecaca}
    `;
    document.head.appendChild(style);
}
