"""Direct access to the Windows clipboard for tests, with backup and restore of the user's own content."""
import ctypes as C, ctypes.wintypes as W, time

u = C.WinDLL("user32", use_last_error=True); k = C.WinDLL("kernel32", use_last_error=True)
u.GetClipboardData.restype = W.HANDLE; u.SetClipboardData.argtypes = [W.UINT, W.HANDLE]; u.SetClipboardData.restype = W.HANDLE
k.GlobalAlloc.restype = W.HGLOBAL; k.GlobalAlloc.argtypes = [W.UINT, C.c_size_t]
k.GlobalLock.restype = C.c_void_p; k.GlobalLock.argtypes = [W.HGLOBAL]; k.GlobalUnlock.argtypes = [W.HGLOBAL]
k.GlobalSize.restype = C.c_size_t; k.GlobalSize.argtypes = [W.HGLOBAL]
u.CreateWindowExW.restype = W.HWND; u.CreateWindowExW.argtypes = [W.DWORD, W.LPCWSTR, W.LPCWSTR, W.DWORD] + [C.c_int] * 4 + [W.HWND, W.HMENU, W.HINSTANCE, W.LPVOID]
u.OpenClipboard.argtypes = [W.HWND]
UNICODE, HDROP, DIB = 13, 15, 8
GDI = {2, 3, 9, 14, 0x80, 0x82, 0x83, 0x8E}  # handles that are not plain memory
window = u.CreateWindowExW(0, "Static", "recollo-test", 0, 0, 0, 0, 0, None, None, None, None)

def fmt(name): return u.RegisterClipboardFormatW(name)

def _open():
    for _ in range(100):
        if u.OpenClipboard(window): return
        time.sleep(0.01)
    raise OSError("clipboard busy")

def put(items, hold=0.0):
    """items: {format id: bytes}. hold keeps the clipboard locked afterwards, to simulate contention."""
    _open()
    try:
        u.EmptyClipboard()
        for f, data in items.items():
            m = k.GlobalAlloc(2, max(1, len(data))); p = k.GlobalLock(m); C.memmove(p, data, len(data)); k.GlobalUnlock(m)
            u.SetClipboardData(f, m)
        time.sleep(hold)
    finally: u.CloseClipboard()

def get(f):
    _open()
    try:
        h = u.GetClipboardData(f)
        if not h: return None
        p = k.GlobalLock(h)
        try: return C.string_at(p, k.GlobalSize(h)) if p else None
        finally: k.GlobalUnlock(h)
    finally: u.CloseClipboard()

def text(s, **kw): put({UNICODE: s.encode("utf-16le") + b"\0\0"}, **kw)
def get_text():
    d = get(UNICODE)
    return None if d is None else d.decode("utf-16le", "replace").split("\0")[0]

def backup():
    _open(); out = {}; f = 0
    try:
        while (f := u.EnumClipboardFormats(f)):
            if f in GDI: continue
            h = u.GetClipboardData(f); n = k.GlobalSize(h) if h else 0; p = k.GlobalLock(h) if n else None
            if p: out[f] = C.string_at(p, n); k.GlobalUnlock(h)
    finally: u.CloseClipboard()
    return out

def pump():
    """Answers window messages. Emptying the clipboard waits up to five seconds for an owner that does not."""
    message = W.MSG()
    while u.PeekMessageW(C.byref(message), None, 0, 0, 1): u.DispatchMessageW(C.byref(message))
