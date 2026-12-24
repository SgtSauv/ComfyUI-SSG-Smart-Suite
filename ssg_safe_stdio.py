"""
SSG Safe Stdio Guard (V4 Architecture)
Prevents Windows detached-console OSError [Errno 22] (plus EBADF/EPIPE/closed ValueError)
during stdout/stderr/LogInterceptor flush() & write(). Zero dependencies; fully idempotent.
"""

import errno
import functools
import sys

_IGNORABLE_ERRNOS = frozenset((errno.EINVAL, errno.EBADF, errno.EPIPE))
_IGNORABLE_WINERRORS = frozenset((6, 109, 232))  # INVALID_HANDLE, BROKEN_PIPE, NO_DATA
_ssg_safe_stdio_installed = False


def _is_ignorable_stdio_error(exc: BaseException) -> bool:
    if isinstance(exc, ValueError):
        return True
    if isinstance(exc, OSError):
        return (
            getattr(exc, "errno", None) in _IGNORABLE_ERRNOS
            or getattr(exc, "winerror", None) in _IGNORABLE_WINERRORS
        )
    return False


class _SafeStreamProxy:
    """Transparent wrapper for C streams whose flush/write attributes are read-only."""

    _ssg_safe_stdio_installed = True

    def __init__(self, stream):
        object.__setattr__(self, "_ssg_wrapped_stream", stream)

    def write(self, data):
        try:
            return object.__getattribute__(self, "_ssg_wrapped_stream").write(data)
        except (OSError, ValueError) as exc:
            if not _is_ignorable_stdio_error(exc):
                raise
            return len(data) if isinstance(data, (str, bytes, bytearray)) else 0

    def writelines(self, lines):
        try:
            return object.__getattribute__(self, "_ssg_wrapped_stream").writelines(lines)
        except (OSError, ValueError) as exc:
            if not _is_ignorable_stdio_error(exc):
                raise
            return None

    def flush(self):
        try:
            return object.__getattribute__(self, "_ssg_wrapped_stream").flush()
        except (OSError, ValueError) as exc:
            if not _is_ignorable_stdio_error(exc):
                raise
            return None

    def __getattr__(self, name):
        return getattr(object.__getattribute__(self, "_ssg_wrapped_stream"), name)

    def __setattr__(self, name, value):
        if name in ("_ssg_wrapped_stream", "_ssg_safe_stdio_installed"):
            object.__setattr__(self, name, value)
        else:
            setattr(object.__getattribute__(self, "_ssg_wrapped_stream"), name, value)


def _wrap_method(fn, is_write: bool = False):
    @functools.wraps(fn)
    def _safe_call(*args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except (OSError, ValueError) as exc:
            if not _is_ignorable_stdio_error(exc):
                raise
            if is_write and args:
                data = args[0]
                return len(data) if isinstance(data, (str, bytes, bytearray)) else 0
            return None

    _safe_call._ssg_safe_stdio_installed = True
    return _safe_call


def _patch_writable_stream(obj) -> bool:
    patched = False
    for name, is_write in (("flush", False), ("write", True), ("writelines", False)):
        orig = getattr(obj, name, None)
        if callable(orig) and not getattr(orig, "_ssg_safe_stdio_installed", False):
            setattr(obj, name, _wrap_method(orig, is_write=is_write))
            patched = True
    if patched:
        setattr(obj, "_ssg_safe_stdio_installed", True)
    return patched


def _guard_nested_streams(stream, seen: set) -> None:
    for attr in ("stream", "buffer"):
        try:
            sub = getattr(stream, attr, None)
        except Exception:
            sub = None
        if sub is None or sub is stream or id(sub) in seen:
            continue
        seen.add(id(sub))
        if not getattr(sub, "_ssg_safe_stdio_installed", False):
            try:
                _patch_writable_stream(sub)
            except (AttributeError, TypeError):
                pass
        _guard_nested_streams(sub, seen)


def _guard_stream_object(stream, seen: set):
    if stream is None:
        return None
    _guard_nested_streams(stream, seen)
    if getattr(stream, "_ssg_safe_stdio_installed", False) or id(stream) in seen:
        return stream
    seen.add(id(stream))
    try:
        if _patch_writable_stream(stream):
            return stream
    except (AttributeError, TypeError):
        return _SafeStreamProxy(stream)
    return _SafeStreamProxy(stream)


def _guard_comfy_log_interceptor(seen: set) -> None:
    comfy_logger = sys.modules.get("app.logger")
    if comfy_logger is None:
        try:
            from app import logger as comfy_logger  # type: ignore
        except Exception:
            return

    cls = getattr(comfy_logger, "LogInterceptor", None)
    if cls is not None and not getattr(cls, "_ssg_safe_stdio_installed", False):
        orig_flush = getattr(cls, "flush", None)
        if callable(orig_flush) and not getattr(orig_flush, "_ssg_safe_stdio_installed", False):
            @functools.wraps(orig_flush)
            def _safe_cls_flush(self, *args, **kwargs):
                try:
                    return orig_flush(self, *args, **kwargs)
                except (OSError, ValueError) as exc:
                    if not _is_ignorable_stdio_error(exc):
                        raise
                    try:
                        for cb in getattr(self, "_flush_callbacks", None) or ():
                            cb(getattr(self, "_logs_since_flush", []))
                            self._logs_since_flush = []
                    except Exception:
                        pass
                    return None

            _safe_cls_flush._ssg_safe_stdio_installed = True
            try:
                cls.flush = _safe_cls_flush
            except (AttributeError, TypeError):
                pass

        orig_write = getattr(cls, "write", None)
        if callable(orig_write) and not getattr(orig_write, "_ssg_safe_stdio_installed", False):
            @functools.wraps(orig_write)
            def _safe_cls_write(self, data, *args, **kwargs):
                try:
                    return orig_write(self, data, *args, **kwargs)
                except (OSError, ValueError) as exc:
                    if not _is_ignorable_stdio_error(exc):
                        raise
                    return len(data) if isinstance(data, (str, bytes, bytearray)) else 0

            _safe_cls_write._ssg_safe_stdio_installed = True
            try:
                cls.write = _safe_cls_write
            except (AttributeError, TypeError):
                pass

        try:
            cls._ssg_safe_stdio_installed = True
        except (AttributeError, TypeError):
            pass

    for attr in ("stdout_interceptor", "stderr_interceptor"):
        inst = getattr(comfy_logger, attr, None)
        if inst is not None:
            _guard_stream_object(inst, seen)


def install_safe_stdio_guard() -> bool:
    """Idempotently guard ComfyUI LogInterceptor, sys.stdout, sys.stderr, and sub-streams."""
    global _ssg_safe_stdio_installed
    seen: set = set()
    _guard_comfy_log_interceptor(seen)

    if sys.stdout is not None:
        guarded = _guard_stream_object(sys.stdout, seen)
        if guarded is not None and guarded is not sys.stdout:
            sys.stdout = guarded

    if sys.stderr is not None:
        guarded = _guard_stream_object(sys.stderr, seen)
        if guarded is not None and guarded is not sys.stderr:
            sys.stderr = guarded

    _ssg_safe_stdio_installed = True
    return True

