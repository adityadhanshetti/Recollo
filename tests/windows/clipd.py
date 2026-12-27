"""Clipboard helper for app.mjs. Reads one JSON command per line and answers with one JSON line.
The user's clipboard is saved at the start and put back at the end."""
import json, queue, struct, sys, threading
import clip

def is_visible(title):
    """Whether any visible window has this title. Hidden helper windows can share it."""
    found = []; name = clip.C.create_unicode_buffer(200)
    @clip.C.WINFUNCTYPE(clip.W.BOOL, clip.W.HWND, clip.W.LPARAM)
    def look(window, _):
        clip.u.GetWindowTextW(window, name, 200)
        if name.value == title and clip.u.IsWindowVisible(window): found.append(window)
        return True
    clip.u.GetWindowTextW.argtypes = [clip.W.HWND, clip.W.LPWSTR, clip.C.c_int]; clip.u.IsWindowVisible.argtypes = [clip.W.HWND]
    clip.u.EnumWindows(look, 0)
    return bool(found)
saved = clip.backup(); lines = queue.Queue()
threading.Thread(target=lambda: [lines.put(l) for l in sys.stdin] + [lines.put(None)], daemon=True).start()
def dib(w, h): return struct.pack("<IiiHHIIiiII", 40, w, h, 1, 32, 0, w * h * 4, 0, 0, 0, 0) + bytes([40, 120, 200, 0]) * (w * h)
def drop(paths): return struct.pack("<IiiII", 20, 0, 0, 0, 1) + "".join(p + "\0" for p in paths).encode("utf-16le") + b"\0\0"
def state():
    header = clip.get(clip.DIB); files = clip.get(clip.HDROP)
    return {"text": clip.get_text(), "image": list(struct.unpack("<ii", header[4:12])) if header else None, "png": bool(clip.get(clip.fmt("PNG"))),
            "files": [p for p in files[20:].decode("utf-16le").split("\0") if p] if files else None}
try:
    while True:
        try: line = lines.get(timeout=0.02)
        except queue.Empty: clip.pump(); continue
        if line is None: break
        c = json.loads(line)
        if "text" in c: clip.text(c["text"])
        elif "image" in c: clip.put({clip.DIB: dib(*c["image"])})
        elif "files" in c: clip.put({clip.HDROP: drop(c["files"])})
        answer = state() if "get" in c else {}
        if "visible" in c: answer = {"visible": is_visible(c["visible"])}
        print(json.dumps(answer), flush=True)
finally: clip.put(saved)
