import os
import sys
from .ssg_safe_stdio import install_safe_stdio_guard

install_safe_stdio_guard()

import re
import gc
import json
import math
import time
import ctypes
import asyncio
import tempfile
from aiohttp import web
try:
    import server
except ImportError:
    server = None
try:
    import folder_paths
except ImportError:
    folder_paths = None
from .ssg_smart_suite import NODE_CLASS_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS

try:
    import torch
except Exception:
    torch = None

try:
    import comfy.model_management as model_management
except Exception:
    model_management = None

AW_BLUE = "\033[38;2;0;225;255m"
AW_RESET = "\033[0m"
AW_BOLD = "\033[1m"

current_dir = os.path.dirname(os.path.abspath(__file__))

def read_file_safely(path):
    if os.path.exists(path) and os.path.isfile(path):
        try:
            with open(path, "r", encoding="utf-8", errors="ignore") as f:
                return f.read()
        except Exception as e:
            print(f"{AW_BLUE}[SSG Suite Warning]{AW_RESET} Could not read {path}: {e}")
    return None

def get_package_version():
    pyproject_path = os.path.join(current_dir, "pyproject.toml")
    if not os.path.exists(pyproject_path):
        return "4.0"

    try:
        try:
            import tomllib
            with open(pyproject_path, "rb") as f:
                data = tomllib.load(f)
                return data.get("project", {}).get("version", "4.0")
        except ImportError:
            try:
                import tomli as tomllib
                with open(pyproject_path, "rb") as f:
                    data = tomllib.load(f)
                    return data.get("project", {}).get("version", "4.0")
            except ImportError:
                content = read_file_safely(pyproject_path)
                if content:
                    match = re.search(r'version\s*=\s*["\']([^"\']+)["\']', content)
                    if match:
                        return match.group(1)
    except Exception as e:
        print(f"{AW_BLUE}[SSG Suite Warning]{AW_RESET} Could not resolve version from pyproject.toml: {e}")

    return "4.0"

def _is_comfyui_root(path: str) -> bool:
    if not path:
        return False
    try:
        return (
            os.path.isfile(os.path.join(path, "main.py"))
            and os.path.isdir(os.path.join(path, "comfy"))
        )
    except OSError:
        return False


def _find_comfyui_root_upward(start_path: str, max_levels=None, check_comfy_subdir: bool = False):
    if not start_path:
        return None
    try:
        cur = os.path.abspath(start_path)
        if os.path.isfile(cur):
            cur = os.path.dirname(cur)
    except OSError:
        return None

    levels = 0
    while cur:
        if _is_comfyui_root(cur):
            return cur
        if check_comfy_subdir:
            nested = os.path.join(cur, "ComfyUI")
            if _is_comfyui_root(nested):
                return nested
        if max_levels is not None and levels >= max_levels:
            break
        parent = os.path.dirname(cur)
        if not parent or parent == cur:
            break
        cur = parent
        levels += 1
    return None


def get_user_ssg_dir() -> str:
    """
    Portable resolver for `<ComfyUI_Root>/user/ssg_suite` (mirrors Pack 2's
    `ssg_prompt_core.get_user_ssg_dir`). Pure path getter with zero disk writes.
    """
    user_dir = None

    # Tier 1: ComfyUI folder_paths API (authoritative inside ComfyUI)
    try:
        fp = folder_paths
        if fp is None:
            import folder_paths as fp

        get_user_fn = getattr(fp, "get_user_directory", None)
        if callable(get_user_fn):
            cand = get_user_fn()
            if cand and str(cand).strip():
                user_dir = str(cand).strip()

        if not user_dir:
            attr_user = getattr(fp, "user_directory", None)
            if attr_user and str(attr_user).strip():
                user_dir = str(attr_user).strip()

        if not user_dir:
            base_path = getattr(fp, "base_path", None)
            if base_path and str(base_path).strip() and os.path.isdir(str(base_path).strip()):
                user_dir = os.path.join(str(base_path).strip(), "user")
    except Exception:
        user_dir = None

    # Tier 2: Active Python environment walk (sys.executable & sys.prefix)
    if not user_dir:
        env_starts = []
        for raw_p in (
            getattr(sys, "executable", None),
            getattr(sys, "prefix", None),
        ):
            if not raw_p:
                continue
            for resolved in (os.path.realpath(raw_p), os.path.abspath(raw_p)):
                if resolved and resolved not in env_starts:
                    env_starts.append(resolved)
        for start in env_starts:
            root = _find_comfyui_root_upward(start, max_levels=5, check_comfy_subdir=True)
            if root:
                user_dir = os.path.join(root, "user")
                break

    # Tier 3: Module path walk (__file__)
    if not user_dir:
        file_starts = []
        for resolved in (os.path.abspath(__file__), os.path.realpath(__file__)):
            if resolved and resolved not in file_starts:
                file_starts.append(resolved)
        for start in file_starts:
            root = _find_comfyui_root_upward(start, max_levels=None, check_comfy_subdir=False)
            if root:
                user_dir = os.path.join(root, "user")
                break

    # Tier 4: Current working directory walk (os.getcwd())
    if not user_dir:
        try:
            cwd = os.getcwd()
        except OSError:
            cwd = None
        if cwd:
            root = _find_comfyui_root_upward(cwd, max_levels=None, check_comfy_subdir=False)
            if root:
                user_dir = os.path.join(root, "user")

    # Tier 5: Non-polluting temp fallback for isolated tests outside any ComfyUI tree
    if not user_dir:
        return os.path.join(tempfile.gettempdir(), "ssg_suite_standalone")

    return os.path.join(os.path.abspath(user_dir), "ssg_suite")


ssg_suite_root = get_user_ssg_dir()
telemetry_dir = os.path.join(ssg_suite_root, "telemetry")
telemetry_file = os.path.join(telemetry_dir, "ssg_hud_benchmarks.json")
hud_state_file = os.path.join(telemetry_dir, "ssg_hud_state.json")


class _FILETIME(ctypes.Structure):
    _fields_ = [
        ("dwLowDateTime", ctypes.c_uint32),
        ("dwHighDateTime", ctypes.c_uint32),
    ]


class _MEMORYSTATUSEX(ctypes.Structure):
    _fields_ = [
        ("dwLength", ctypes.c_uint32),
        ("dwMemoryLoad", ctypes.c_uint32),
        ("ullTotalPhys", ctypes.c_uint64),
        ("ullAvailPhys", ctypes.c_uint64),
        ("ullTotalPageFile", ctypes.c_uint64),
        ("ullAvailPageFile", ctypes.c_uint64),
        ("ullTotalVirtual", ctypes.c_uint64),
        ("ullAvailVirtual", ctypes.c_uint64),
        ("ullAvailExtendedVirtual", ctypes.c_uint64),
    ]


class _PROCESS_MEMORY_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("cb", ctypes.c_uint32),
        ("PageFaultCount", ctypes.c_uint32),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
    ]


_prev_cpu_times = None
_nvml_cache = {
    "ts": 0.0,
    "gpu_pct": None,
    "temp_c": None,
    "gpu_watts": None,
}
_nvml_state = {
    "initialized": False,
    "missing": False,
}


def _filetime_to_int(ft):
    return (int(ft.dwHighDateTime) << 32) | int(ft.dwLowDateTime)


def _sample_windows_cpu_times():
    idle = _FILETIME()
    kernel = _FILETIME()
    user = _FILETIME()
    if ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle), ctypes.byref(kernel), ctypes.byref(user)):
        return (_filetime_to_int(idle), _filetime_to_int(kernel), _filetime_to_int(user))
    return None


if os.name == "nt":
    try:
        _prev_cpu_times = _sample_windows_cpu_times()
    except Exception:
        _prev_cpu_times = None


def _get_cpu_percent():
    global _prev_cpu_times
    try:
        if os.name == "nt":
            curr = _sample_windows_cpu_times()
            if curr is None:
                return 0
            prev = _prev_cpu_times
            _prev_cpu_times = curr
            if prev is None:
                return 0
            idle_diff = curr[0] - prev[0]
            kernel_diff = curr[1] - prev[1]
            user_diff = curr[2] - prev[2]
            total_diff = kernel_diff + user_diff
            if total_diff <= 0:
                return 0
            busy = max(0, total_diff - idle_diff)
            return int(round(max(0.0, min(100.0, (busy / total_diff) * 100.0))))
        if hasattr(os, "getloadavg"):
            load1 = os.getloadavg()[0]
            cores = os.cpu_count() or 1
            return int(round(max(0.0, min(100.0, (load1 / cores) * 100.0))))
    except Exception:
        pass
    return 0


def _get_ram_metrics():
    try:
        if os.name == "nt":
            stat = _MEMORYSTATUSEX()
            stat.dwLength = ctypes.sizeof(_MEMORYSTATUSEX)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
                total_bytes = int(stat.ullTotalPhys)
                avail_bytes = int(stat.ullAvailPhys)
                used_bytes = max(0, total_bytes - avail_bytes)
                gb = float(1024 ** 3)
                ram_total_gb = round(total_bytes / gb, 1)
                ram_used_gb = round(used_bytes / gb, 1)
                ram_pct = int(round((used_bytes / total_bytes) * 100.0)) if total_bytes > 0 else 0
                return ram_pct, ram_used_gb, ram_total_gb
        elif os.path.exists("/proc/meminfo"):
            meminfo = {}
            with open("/proc/meminfo", "r", encoding="utf-8", errors="ignore") as f:
                for line in f:
                    parts = line.split(":", 1)
                    if len(parts) == 2:
                        tokens = parts[1].strip().split()
                        if tokens and tokens[0].isdigit():
                            meminfo[parts[0].strip()] = int(tokens[0])
            total_kb = meminfo.get("MemTotal", 0)
            avail_kb = meminfo.get("MemAvailable", meminfo.get("MemFree", 0))
            if total_kb > 0:
                used_kb = max(0, total_kb - avail_kb)
                gb_kb = float(1024 * 1024)
                return (
                    int(round((used_kb / total_kb) * 100.0)),
                    round(used_kb / gb_kb, 1),
                    round(total_kb / gb_kb, 1),
                )
    except Exception:
        pass
    return 0, 0.0, 0.0


def _get_process_ram_gb():
    try:
        if os.name == "nt":
            kernel32 = ctypes.windll.kernel32
            psapi = ctypes.windll.psapi
            kernel32.GetCurrentProcess.restype = ctypes.c_void_p
            psapi.GetProcessMemoryInfo.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_uint32]
            psapi.GetProcessMemoryInfo.restype = ctypes.c_int
            pmc = _PROCESS_MEMORY_COUNTERS()
            pmc.cb = ctypes.sizeof(_PROCESS_MEMORY_COUNTERS)
            if psapi.GetProcessMemoryInfo(kernel32.GetCurrentProcess(), ctypes.byref(pmc), pmc.cb):
                return round(int(pmc.WorkingSetSize) / float(1024 ** 3), 1)
        else:
            import resource
            rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
            if sys.platform == "darwin":
                return round(rss / float(1024 ** 3), 1)
            return round(rss / float(1024 * 1024), 1)
    except Exception:
        pass
    return 0.0


def _get_vram_metrics():
    try:
        if torch is not None and torch.cuda.is_available():
            device = None
            if model_management is not None and hasattr(model_management, "get_torch_device"):
                try:
                    dev = model_management.get_torch_device()
                    if getattr(dev, "type", None) == "cuda":
                        device = dev
                except Exception:
                    device = None
            if device is not None:
                free_bytes, total_bytes = torch.cuda.mem_get_info(device)
            else:
                free_bytes, total_bytes = torch.cuda.mem_get_info()
            used_bytes = max(0, int(total_bytes) - int(free_bytes))
            gb = float(1024 ** 3)
            vram_total_gb = round(total_bytes / gb, 1)
            vram_used_gb = round(used_bytes / gb, 1)
            vram_pct = int(round((used_bytes / total_bytes) * 100.0)) if total_bytes > 0 else 0
            return vram_pct, vram_used_gb, vram_total_gb
    except Exception:
        pass
    return 0, 0.0, 0.0


def _get_nvml_metrics(force_refresh=False):
    now = time.monotonic()
    if not force_refresh and (now - _nvml_cache["ts"]) < 1.0:
        return (
            _nvml_cache["gpu_pct"],
            _nvml_cache["temp_c"],
            _nvml_cache["gpu_watts"],
        )

    gpu_pct = None
    temp_c = None
    gpu_watts = None
    if not _nvml_state["missing"]:
        try:
            import pynvml
        except ImportError:
            _nvml_state["missing"] = True
        except Exception:
            pynvml = None
        else:
            try:
                if not _nvml_state["initialized"]:
                    pynvml.nvmlInit()
                    _nvml_state["initialized"] = True
                idx = 0
                if torch is not None and torch.cuda.is_available():
                    try:
                        idx = int(torch.cuda.current_device())
                    except Exception:
                        idx = 0
                handle = pynvml.nvmlDeviceGetHandleByIndex(idx)
                try:
                    util = pynvml.nvmlDeviceGetUtilizationRates(handle)
                    gpu_pct = int(round(float(util.gpu)))
                except Exception:
                    pass
                try:
                    temp_c = int(round(float(pynvml.nvmlDeviceGetTemperature(handle, pynvml.NVML_TEMPERATURE_GPU))))
                except Exception:
                    pass
                try:
                    power_mw = pynvml.nvmlDeviceGetPowerUsage(handle)
                    gpu_watts = int(round(float(power_mw) / 1000.0))
                except Exception:
                    pass
            except Exception:
                _nvml_state["initialized"] = False

    _nvml_cache["ts"] = now
    _nvml_cache["gpu_pct"] = gpu_pct
    _nvml_cache["temp_c"] = temp_c
    _nvml_cache["gpu_watts"] = gpu_watts
    return gpu_pct, temp_c, gpu_watts


def _collect_hud_metrics(force_refresh=False):
    cpu_pct = _get_cpu_percent()
    proc_ram_gb = _get_process_ram_gb()
    ram_pct, ram_used_gb, ram_total_gb = _get_ram_metrics()
    vram_pct, vram_used_gb, vram_total_gb = _get_vram_metrics()
    gpu_pct, temp_c, gpu_watts = _get_nvml_metrics(force_refresh=force_refresh)

    return {
        "cpu_pct": cpu_pct,
        "proc_ram_gb": proc_ram_gb,
        "ram_pct": ram_pct,
        "ram_used_gb": ram_used_gb,
        "ram_total_gb": ram_total_gb,
        "gpu_pct": gpu_pct,
        "gpu_watts": gpu_watts,
        "vram_pct": vram_pct,
        "vram_used_gb": vram_used_gb,
        "vram_total_gb": vram_total_gb,
        "temp_c": temp_c,
    }


def _clear_pack2_cached_segmenters():
    """
    Releases cached YOLO/SAM/SAM2 segmenter models in Pack 2 (hold_my_beer & mug_shot)
    whenever loaded in the current Python runtime, without forcing Pack 2 imports if absent.
    """
    cleared = []
    seen_funcs = set()
    for mod_name, mod_obj in list(sys.modules.items()):
        if mod_obj is None:
            continue
        if (
            mod_name.endswith(".modules.hold_my_beer")
            or mod_name.endswith(".hold_my_beer")
            or mod_name == "hold_my_beer"
            or mod_name.endswith(".modules.mug_shot")
            or mod_name.endswith(".mug_shot")
            or mod_name == "mug_shot"
        ):
            fn = getattr(mod_obj, "clear_cached_segmenters", None)
            if callable(fn) and id(fn) not in seen_funcs:
                seen_funcs.add(id(fn))
                try:
                    res = fn()
                    if isinstance(res, (list, tuple)):
                        cleared.extend(res)
                except Exception:
                    pass
    return cleared


def _execute_hud_purge(purge_ram=True, purge_vram=True):
    if purge_vram or purge_ram:
        try:
            _clear_pack2_cached_segmenters()
        except Exception:
            pass

    if purge_vram:
        try:
            if model_management is not None:
                if hasattr(model_management, "unload_all_models"):
                    model_management.unload_all_models()
                if hasattr(model_management, "soft_empty_cache"):
                    model_management.soft_empty_cache()
        except Exception:
            pass
        try:
            if torch is not None and torch.cuda.is_available():
                torch.cuda.empty_cache()
        except Exception:
            pass

    if purge_ram:
        try:
            gc.collect()
        except Exception:
            pass
        try:
            if model_management is not None and hasattr(model_management, "soft_empty_cache"):
                model_management.soft_empty_cache()
        except Exception:
            pass
        if os.name == "nt":
            try:
                kernel32 = ctypes.windll.kernel32
                kernel32.GetCurrentProcess.restype = ctypes.c_void_p
                kernel32.SetProcessWorkingSetSize.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t]
                kernel32.SetProcessWorkingSetSize.restype = ctypes.c_int
                size_t_max = ctypes.c_size_t(-1).value
                kernel32.SetProcessWorkingSetSize(kernel32.GetCurrentProcess(), size_t_max, size_t_max)
            except Exception:
                pass

    return _collect_hud_metrics(force_refresh=True)


def _is_comfy_queue_idle():
    """
    Safely checks whether ComfyUI's execution queue is idle.
    Returns True if idle or if PromptServer/prompt_queue is unavailable,
    and False if any prompt is currently running or queued.
    """
    try:
        srv = server
        if srv is None:
            srv = sys.modules.get("server")
        prompt_server_cls = getattr(srv, "PromptServer", None) if srv is not None else None
        instance = getattr(prompt_server_cls, "instance", None) if prompt_server_cls is not None else None
        pq = getattr(instance, "prompt_queue", None) if instance is not None else None
        if pq is None:
            return True

        get_current = getattr(pq, "get_current_queue", None)
        if callable(get_current):
            current = get_current()
            if isinstance(current, (tuple, list)) and len(current) >= 2:
                running, pending = current[0], current[1]
                if (running and len(running) > 0) or (pending and len(pending) > 0):
                    return False
                return True

        get_remaining = getattr(pq, "get_tasks_remaining", None)
        if callable(get_remaining):
            return int(get_remaining()) == 0

        running_attr = getattr(pq, "currently_running", None)
        if running_attr and len(running_attr) > 0:
            return False
        pending_attr = getattr(pq, "queue", None)
        if pending_attr and len(pending_attr) > 0:
            return False
    except Exception:
        return True
    return True


def _clear_ephemeral_pipe_registry(clear_pipe_registry=None, channel_id="", clear_all_pipes=False):
    """
    Removes requested stale ephemeral entries from `torch._ssg_piperegistry`.
    Never modifies `torch._ssg_vault_registry` so Smart Vault cached latents remain intact.
    """
    cleared = []
    if clear_pipe_registry is False:
        return cleared

    should_clear = (clear_pipe_registry is True) or (
        clear_pipe_registry is None and bool(channel_id)
    )
    if not should_clear or torch is None:
        return cleared

    try:
        pipe_reg = getattr(torch, "_ssg_piperegistry", None)
        if not isinstance(pipe_reg, dict):
            return cleared

        clean_channel = str(channel_id or "").strip()
        if clear_all_pipes or (clear_pipe_registry is True and not clean_channel):
            cleared = list(pipe_reg.keys())
            pipe_reg.clear()
        elif clean_channel:
            for key in (clean_channel, f"{clean_channel}_TX", f"{clean_channel}_RX"):
                if key in pipe_reg:
                    pipe_reg.pop(key, None)
                    cleared.append(key)
    except Exception:
        pass
    return cleared


def _execute_memory_purge(clear_pipe_registry=None, channel_id="", clear_all_pipes=False, source=""):
    """
    Performs a safe RAM + VRAM purge when ComfyUI's execution queue is idle.
    Preserves `torch._ssg_vault_registry` unconditionally.
    """
    if not _is_comfy_queue_idle():
        vram_pct, vram_used_gb, vram_total_gb = _get_vram_metrics()
        return {
            "ok": True,
            "purged": False,
            "reason": "queue_busy",
            "cleared_pipes": [],
            "vram_after": {
                "vram_pct": vram_pct,
                "vram_used_gb": vram_used_gb,
                "vram_total_gb": vram_total_gb,
            },
        }

    cleared_pipes = _clear_ephemeral_pipe_registry(
        clear_pipe_registry=clear_pipe_registry,
        channel_id=channel_id,
        clear_all_pipes=clear_all_pipes,
    )

    try:
        _clear_pack2_cached_segmenters()
    except Exception:
        pass

    mm = model_management
    if mm is None:
        mm = sys.modules.get("comfy.model_management")

    if mm is not None:
        try:
            if hasattr(mm, "unload_all_models"):
                mm.unload_all_models()
        except Exception:
            pass
        try:
            if hasattr(mm, "soft_empty_cache"):
                mm.soft_empty_cache()
        except Exception:
            pass

    try:
        gc.collect()
    except Exception:
        pass

    try:
        if torch is not None and getattr(torch, "cuda", None) is not None and torch.cuda.is_available():
            if hasattr(torch.cuda, "empty_cache"):
                torch.cuda.empty_cache()
            if hasattr(torch.cuda, "ipc_collect"):
                torch.cuda.ipc_collect()
    except Exception:
        pass

    if os.name == "nt":
        try:
            kernel32 = ctypes.windll.kernel32
            kernel32.GetCurrentProcess.restype = ctypes.c_void_p
            kernel32.SetProcessWorkingSetSize.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t]
            kernel32.SetProcessWorkingSetSize.restype = ctypes.c_int
            size_t_max = ctypes.c_size_t(-1).value
            kernel32.SetProcessWorkingSetSize(kernel32.GetCurrentProcess(), size_t_max, size_t_max)
        except Exception:
            pass

    vram_pct, vram_used_gb, vram_total_gb = _get_vram_metrics()
    return {
        "ok": True,
        "purged": True,
        "cleared_pipes": cleared_pipes,
        "vram_after": {
            "vram_pct": vram_pct,
            "vram_used_gb": vram_used_gb,
            "vram_total_gb": vram_total_gb,
        },
    }


async def handle_post_purge_memory(request):
    try:
        clear_pipe_registry = None
        channel_id = ""
        clear_all_pipes = False
        source = ""

        try:
            raw_body = await request.text()
            if raw_body and raw_body.strip():
                data = json.loads(raw_body)
                if isinstance(data, dict):
                    if "clear_pipe_registry" in data:
                        clear_pipe_registry = bool(data["clear_pipe_registry"])
                    if "channel_id" in data and data["channel_id"] is not None:
                        channel_id = str(data["channel_id"]).strip()
                    if "clear_all_pipes" in data:
                        clear_all_pipes = bool(data["clear_all_pipes"])
                    if "source" in data and data["source"] is not None:
                        source = str(data["source"]).strip()
        except Exception:
            pass

        loop = asyncio.get_running_loop()
        result = await loop.run_in_executor(
            None,
            _execute_memory_purge,
            clear_pipe_registry,
            channel_id,
            clear_all_pipes,
            source,
        )
        return web.json_response(result)
    except Exception as e:
        return web.json_response({"ok": False, "purged": False, "error": str(e)}, status=500)


_FEED_ALLOWED_TYPES = ("output", "temp")
_FEED_REPORT_ALLOWED_TYPES = ("output", "temp", "input")
_FEED_REPORT_MAX_BYTES = 512 * 1024
_FEED_ALLOWED_IMAGE_EXTS = {
    ".png", ".jpg", ".jpeg", ".bmp", ".webp", ".gif", ".tif", ".tiff"
}


def _resolve_comfy_media_dir(media_type: str):
    """Resolve ComfyUI's output, temp, or input directory without external dependencies."""
    fp = folder_paths
    if fp is None:
        try:
            import folder_paths as fp
        except Exception:
            fp = None

    if fp is not None:
        if media_type == "temp":
            fn = getattr(fp, "get_temp_directory", None)
            if callable(fn):
                cand = fn()
                if cand:
                    return os.path.realpath(os.path.abspath(str(cand)))
            attr = getattr(fp, "temp_directory", None)
            if attr:
                return os.path.realpath(os.path.abspath(str(attr)))
        elif media_type == "input":
            fn = getattr(fp, "get_input_directory", None)
            if callable(fn):
                cand = fn()
                if cand:
                    return os.path.realpath(os.path.abspath(str(cand)))
            attr = getattr(fp, "input_directory", None)
            if attr:
                return os.path.realpath(os.path.abspath(str(attr)))
        else:
            fn = getattr(fp, "get_output_directory", None)
            if callable(fn):
                cand = fn()
                if cand:
                    return os.path.realpath(os.path.abspath(str(cand)))
            attr = getattr(fp, "output_directory", None)
            if attr:
                return os.path.realpath(os.path.abspath(str(attr)))

    root = _find_comfyui_root_upward(os.path.abspath(__file__))
    if root:
        return os.path.realpath(os.path.join(root, media_type))
    return None


def _resolve_safe_feed_path(filename, subfolder="", media_type="output"):
    """Validate a ComfyUI /view descriptor strictly inside output or temp."""
    if not isinstance(filename, str) or not filename.strip():
        return None, "Missing filename.", 400
    raw_name = filename.strip()
    if "\x00" in raw_name or "\r" in raw_name or "\n" in raw_name:
        return None, "Invalid characters in filename.", 400
    if os.path.isabs(raw_name) or raw_name.startswith(("/", "\\")) or re.match(r"^[A-Za-z]:", raw_name):
        return None, "Absolute paths are not allowed.", 403

    raw_sub = ""
    if subfolder is not None:
        if not isinstance(subfolder, str):
            return None, "Invalid subfolder.", 400
        raw_sub = subfolder.strip()
        if "\x00" in raw_sub or "\r" in raw_sub or "\n" in raw_sub:
            return None, "Invalid characters in subfolder.", 400
        if raw_sub and (os.path.isabs(raw_sub) or raw_sub.startswith(("/", "\\")) or re.match(r"^[A-Za-z]:", raw_sub)):
            return None, "Absolute subfolder paths are not allowed.", 403

    clean_type = str(media_type or "output").strip().lower()
    if clean_type not in _FEED_ALLOWED_TYPES:
        return None, "Invalid media type. Allowed: output, temp.", 403

    base_dir = _resolve_comfy_media_dir(clean_type)
    if not base_dir or not os.path.isdir(base_dir):
        return None, f"ComfyUI {clean_type} directory is unavailable.", 500

    joined = os.path.join(base_dir, raw_sub, raw_name) if raw_sub else os.path.join(base_dir, raw_name)
    resolved = os.path.realpath(os.path.abspath(joined))

    try:
        common = os.path.commonpath([base_dir, resolved])
    except ValueError:
        return None, "Path outside allowed ComfyUI directories.", 403

    if os.path.normcase(common) != os.path.normcase(base_dir):
        return None, "Path outside allowed ComfyUI directories.", 403
    if os.path.normcase(resolved) == os.path.normcase(base_dir):
        return None, "Target path must be a file.", 400
    if not os.path.isfile(resolved):
        return None, "File not found.", 404

    return resolved, None, 200


def _set_desktop_wallpaper(target_path: str):
    if os.name != "nt":
        return {"ok": False, "error": "Set as Desktop is only supported on Windows."}, 501
    ext = os.path.splitext(target_path)[1].lower()
    if ext not in _FEED_ALLOWED_IMAGE_EXTS:
        return {"ok": False, "error": f"Unsupported image format for wallpaper: {ext or 'unknown'}."}, 400
    norm_path = os.path.normpath(target_path)
    try:
        spi = ctypes.windll.user32.SystemParametersInfoW
        spi.argtypes = [ctypes.c_uint, ctypes.c_uint, ctypes.c_wchar_p, ctypes.c_uint]
        spi.restype = ctypes.c_int
        ok = bool(spi(20, 0, norm_path, 3))
        if not ok:
            return {"ok": False, "error": "Windows rejected the wallpaper update."}, 500
        return {"ok": True, "path": norm_path}, 200
    except Exception as e:
        return {"ok": False, "error": f"Failed to set desktop wallpaper: {e}"}, 500


async def _parse_feed_request_json(request):
    try:
        data = await request.json()
        if isinstance(data, dict):
            return data, None
        return None, "Request body must be a JSON object."
    except Exception:
        return None, "Invalid JSON payload."


def _resolve_safe_feed_report_path(filename, subfolder="", media_type="output"):
    """Resolve a matching <stem>.txt sidecar strictly inside output, temp, or input."""
    if not isinstance(filename, str) or not filename.strip():
        return None, None, "Missing filename.", 400
    raw_name = filename.strip()
    if "\x00" in raw_name or "\r" in raw_name or "\n" in raw_name:
        return None, None, "Invalid characters in filename.", 400
    if os.path.isabs(raw_name) or raw_name.startswith(("/", "\\")) or re.match(r"^[A-Za-z]:", raw_name):
        return None, None, "Absolute paths are not allowed.", 403

    raw_sub = ""
    if subfolder is not None:
        if not isinstance(subfolder, str):
            return None, None, "Invalid subfolder.", 400
        raw_sub = subfolder.strip()
        if "\x00" in raw_sub or "\r" in raw_sub or "\n" in raw_sub:
            return None, None, "Invalid characters in subfolder.", 400
        if raw_sub and (os.path.isabs(raw_sub) or raw_sub.startswith(("/", "\\")) or re.match(r"^[A-Za-z]:", raw_sub)):
            return None, None, "Absolute subfolder paths are not allowed.", 403

    clean_type = str(media_type or "output").strip().lower()
    if clean_type not in _FEED_REPORT_ALLOWED_TYPES:
        return None, None, "Invalid media type. Allowed: output, temp, input.", 403

    stem, _ = os.path.splitext(raw_name)
    if not stem or stem in (".", ".."):
        return None, None, "Invalid filename stem.", 400
    sidecar_rel = f"{stem}.txt"

    base_dir = _resolve_comfy_media_dir(clean_type)
    if not base_dir or not os.path.isdir(base_dir):
        return None, None, f"ComfyUI {clean_type} directory is unavailable.", 500

    joined = os.path.join(base_dir, raw_sub, sidecar_rel) if raw_sub else os.path.join(base_dir, sidecar_rel)
    resolved = os.path.realpath(os.path.abspath(joined))

    try:
        common = os.path.commonpath([base_dir, resolved])
    except ValueError:
        return None, None, "Path outside allowed ComfyUI directories.", 403

    if os.path.normcase(common) != os.path.normcase(base_dir):
        return None, None, "Path outside allowed ComfyUI directories.", 403
    if os.path.normcase(resolved) == os.path.normcase(base_dir):
        return None, None, "Target path must be a file.", 400
    if os.path.splitext(resolved)[1].lower() != ".txt":
        return None, None, "Only .txt sidecar reports are allowed.", 403
    if not os.path.isfile(resolved):
        return None, None, None, 200

    return resolved, os.path.basename(resolved), None, 200


async def handle_get_feed_report(request):
    query = request.rel_url.query
    resolved, sidecar_name, err, status = _resolve_safe_feed_report_path(
        query.get("filename"),
        query.get("subfolder", ""),
        query.get("type", "output"),
    )
    if err:
        return web.json_response({"ok": False, "has_report": False, "error": err}, status=status)
    if not resolved:
        return web.json_response({"ok": True, "has_report": False})
    try:
        with open(resolved, "rb") as f:
            raw = f.read(_FEED_REPORT_MAX_BYTES + 1)
        truncated = len(raw) > _FEED_REPORT_MAX_BYTES
        if truncated:
            raw = raw[:_FEED_REPORT_MAX_BYTES]
        text = raw.decode("utf-8", errors="replace")
        if truncated:
            text += "\n\n[Truncated at 512 KB]"
        return web.json_response({
            "ok": True,
            "has_report": True,
            "filename": sidecar_name,
            "text": text,
        })
    except Exception as e:
        return web.json_response({"ok": False, "has_report": False, "error": str(e)}, status=500)


async def handle_post_feed_set_desktop(request):
    if os.name != "nt":
        return web.json_response(
            {"ok": False, "error": "Set as Desktop is only supported on Windows."},
            status=501,
        )
    data, parse_err = await _parse_feed_request_json(request)
    if parse_err:
        return web.json_response({"ok": False, "error": parse_err}, status=400)
    resolved, err, status = _resolve_safe_feed_path(
        data.get("filename"),
        data.get("subfolder", ""),
        data.get("type", "output"),
    )
    if err:
        return web.json_response({"ok": False, "error": err}, status=status)
    payload, code = _set_desktop_wallpaper(resolved)
    return web.json_response(payload, status=code)


try:
    routes = server.PromptServer.instance.app.router

    async def handle_get_suite_docs(request):
        readme_path = os.path.join(current_dir, "README.md")
        manual_path = os.path.join(current_dir, "web", "docs", "manual.md")
        hud_guide_path = os.path.join(current_dir, "web", "docs", "smart_hud.md")

        return web.json_response({
            "version": get_package_version(),
            "readme": read_file_safely(readme_path),
            "manual": read_file_safely(manual_path),
            "hud_guide": read_file_safely(hud_guide_path)
        })

    async def handle_get_benchmarks(request):
        if os.path.exists(telemetry_file):
            content = read_file_safely(telemetry_file)
            if content:
                try:
                    return web.json_response(json.loads(content))
                except Exception:
                    pass
        return web.json_response({})

    async def handle_post_benchmarks(request):
        try:
            data = await request.json()
            os.makedirs(os.path.dirname(telemetry_file), exist_ok=True)
            with open(telemetry_file, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
            return web.json_response({"status": "success"})
        except Exception as e:
            return web.json_response({"status": "error", "message": str(e)}, status=500)

    async def handle_get_hud_state(request):
        raw_canvas_id = request.query.get("canvas_id") if hasattr(request, "query") else None
        canvas_id = raw_canvas_id.strip() if isinstance(raw_canvas_id, str) and raw_canvas_id.strip() else None
        if os.path.exists(hud_state_file):
            content = read_file_safely(hud_state_file)
            if content:
                try:
                    parsed = json.loads(content)
                    if isinstance(parsed, dict):
                        if canvas_id is not None:
                            canvases = parsed.get("canvases")
                            if isinstance(canvases, dict):
                                scoped = canvases.get(canvas_id)
                                if isinstance(scoped, dict):
                                    return web.json_response(scoped)
                            return web.json_response({})
                        return web.json_response(parsed)
                except Exception:
                    pass
        return web.json_response({})

    async def handle_post_hud_state(request):
        try:
            data = await request.json()
            if not isinstance(data, dict):
                return web.json_response({"status": "error", "message": "Invalid JSON object payload"}, status=400)

            existing = {}
            if os.path.exists(hud_state_file):
                content = read_file_safely(hud_state_file)
                if content:
                    try:
                        parsed = json.loads(content)
                        if isinstance(parsed, dict):
                            existing = parsed
                    except Exception:
                        pass

            raw_canvas_id = data.get("canvas_id")
            canvas_id = raw_canvas_id.strip() if isinstance(raw_canvas_id, str) and raw_canvas_id.strip() else None
            if canvas_id is not None:
                canvases = existing.get("canvases")
                if not isinstance(canvases, dict):
                    canvases = {}
                    existing["canvases"] = canvases
                target = canvases.get(canvas_id)
                if not isinstance(target, dict):
                    target = {}
                    canvases[canvas_id] = target
            else:
                target = existing

            for key in ("left", "top", "toggle_left", "toggle_top"):
                if key in data:
                    val = data[key]
                    if val is None or (isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(val)):
                        target[key] = val

            os.makedirs(os.path.dirname(hud_state_file), exist_ok=True)
            tmp_file = f"{hud_state_file}.tmp"
            with open(tmp_file, "w", encoding="utf-8") as f:
                json.dump(existing, f, indent=2)
            os.replace(tmp_file, hud_state_file)

            return web.json_response({"status": "success", "state": existing})
        except Exception as e:
            return web.json_response({"status": "error", "message": str(e)}, status=500)

    routes.add_get("/ssg/suite/docs", handle_get_suite_docs)
    routes.add_get("/ssg/telemetry/benchmarks", handle_get_benchmarks)
    routes.add_post("/ssg/telemetry/benchmarks", handle_post_benchmarks)
    routes.add_get("/ssg/hud/state", handle_get_hud_state)
    routes.add_post("/ssg/hud/state", handle_post_hud_state)

    async def handle_get_hud_metrics(request):
        try:
            loop = asyncio.get_running_loop()
            metrics = await loop.run_in_executor(None, _collect_hud_metrics)
            return web.json_response(metrics)
        except Exception as e:
            return web.json_response({"status": "error", "message": str(e)}, status=500)

    async def handle_post_hud_purge(request):
        try:
            purge_ram = True
            purge_vram = True
            try:
                raw_body = await request.text()
                if raw_body and raw_body.strip():
                    data = json.loads(raw_body)
                    if isinstance(data, dict):
                        if "ram" in data:
                            purge_ram = bool(data["ram"])
                        if "vram" in data:
                            purge_vram = bool(data["vram"])
            except Exception:
                pass

            loop = asyncio.get_running_loop()
            metrics = await loop.run_in_executor(None, _execute_hud_purge, purge_ram, purge_vram)
            return web.json_response({"status": "success", "metrics": metrics})
        except Exception as e:
            return web.json_response({"status": "error", "message": str(e)}, status=500)

    routes.add_get("/ssg/hud/metrics", handle_get_hud_metrics)
    routes.add_post("/ssg/hud/purge", handle_post_hud_purge)
    routes.add_post("/ssg/purge_memory", handle_post_purge_memory)
    routes.add_get("/ssg/feed/report", handle_get_feed_report)
    routes.add_post("/ssg/feed/set_desktop", handle_post_feed_set_desktop)

except Exception as e:
    print(f"{AW_BLUE}[SSG Suite Warning]{AW_RESET} Could not register SSG API routes: {e}")

core_count = len(NODE_CLASS_MAPPINGS)
pkg_version = get_package_version()

print(f"{AW_BLUE}=========================================================================={AW_RESET}")
print(f"{AW_BLUE}{AW_BOLD}SSG CUSTOM NODE ECOSYSTEM (V4 ARCHITECTURE){AW_RESET}")
print(f"{AW_BLUE}Status: {core_count}-Core Smart Suite Engine v{pkg_version} + Smart HUD ➔ {AW_BOLD}LOADED SUCCESSFULLY{AW_RESET}")
print(f"{AW_BLUE}\"We build tools that tune the engine. We don't just repaint the chassis.\"{AW_RESET}")
print(f"{AW_BLUE}=========================================================================={AW_RESET}")

WEB_DIRECTORY = "./web"

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]