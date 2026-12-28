"""Drives the real popup with real keys and pastes into a separate test window.

Usage: python popup.py [recollo.exe] [folder for screenshots]
Keys are only sent while Recollo or the test window has the focus. The user's clipboard is restored.
"""
import ctypes as C, ctypes.wintypes as W, os, pathlib, subprocess, sys, tempfile, time
import clip

u = C.WinDLL("user32"); u.GetForegroundWindow.restype = W.HWND; u.FindWindowW.restype = W.HWND
for name in ("IsWindowVisible", "SetForegroundWindow", "ShowWindow"): getattr(u, name).argtypes = [W.HWND] + ([C.c_int] if name == "ShowWindow" else [])
u.GetWindowThreadProcessId.argtypes = [W.HWND, C.POINTER(W.DWORD)]
CTRL, ALT, SHIFT, V, P, ENTER, ESC, DOWN, TAB, END, DELETE = 0x11, 0x12, 0x10, 0x56, 0x50, 0x0D, 0x1B, 0x28, 0x09, 0x23, 0x2E
EXTENDED = {DOWN, END, DELETE}
exe = sys.argv[1] if len(sys.argv) > 1 else r"D:\Recollo\src-tauri\target\debug\recollo.exe"
TARGET = r'''
import tkinter as t, sys, pathlib
r = t.Tk(); r.title(sys.argv[2]); r.geometry("500x200+80+80"); x = t.Text(r); x.pack(); x.focus_set()
out = pathlib.Path(sys.argv[1])
def save(): out.write_text(x.get("1.0", "end-1c"), "utf8"); r.after(30, save)
save(); r.after(100, lambda: (r.lift(), r.focus_force(), x.focus_set())); r.mainloop()
'''
failures = 0
def check(name, ok, note=""):
    global failures; failures += not ok; print("ok  " if ok else "FAIL", name, note, flush=True)
def until(test, seconds=4):
    end = time.time() + seconds
    while time.time() < end:
        clip.pump()
        if test(): return True
        time.sleep(0.01)
    return False
def find(title): return u.FindWindowW(None, title)
def event(key, up): u.keybd_event(key, 0, (2 if up else 0) | (1 if key in EXTENDED else 0), 0)
def press(*keys, allowed, hold=0.0):
    if u.GetForegroundWindow() not in allowed: raise SystemExit("Stopped: another window has the focus")
    for key in keys: event(key, False)
    time.sleep(hold)
    for key in reversed(keys): event(key, True)
    time.sleep(0.08)

saved = clip.backup(); target = app = None
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as temp:
    typed = pathlib.Path(temp, "typed.txt"); title = "Recollo paste target"
    try:
        app = subprocess.Popen([exe], env={**os.environ, "RECOLLO_DATA_DIR": temp + r"\data"})
        assert until(lambda: find("Recollo") and find("Recollo quick access"), 15), "app did not start"
        time.sleep(2); popup = find("Recollo quick access"); main = find("Recollo")
        for t in ["third item", "second\n  item\twith tab", "https://example.com/first"]: clip.text(t); time.sleep(0.3)
        target = subprocess.Popen([sys.executable, "-c", TARGET, str(typed), title])
        assert until(lambda: find(title)); window = find(title)
        def focus_target():
            event(ALT, False); u.SetForegroundWindow(window); event(ALT, True)
            event(ESC, False); event(ESC, True)
            return until(lambda: u.GetForegroundWindow() == window)
        assert focus_target(), "test window did not get the focus"
        visible = lambda: bool(u.IsWindowVisible(popup)); front = lambda w: u.GetForegroundWindow() == w
        content = lambda: typed.read_text("utf8") if typed.exists() else ""
        ours = (popup, window)
        def open_popup(hold=0.0):
            if not front(window): focus_target()
            if not front(window): raise SystemExit("Stopped: another window has the focus")
            start = time.time(); event(ALT, False); event(V, False)
            ok = until(lambda: visible() and front(popup)); took = time.time() - start
            time.sleep(hold); event(V, True); event(ALT, True)
            time.sleep(0.15)  # Nobody presses the next key sooner than this.
            return ok, took
        ok, took = open_popup(); check("Alt+V opens the popup with the focus", ok, f"{took * 1000:.0f} ms")
        check("the dashboard stays as it was", bool(u.IsWindowVisible(main)))
        time.sleep(0.4)
        if len(sys.argv) > 2:
            subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", f". '{sys.argv[2]}\\win.ps1'; Save-Shot ([IntPtr]{popup}) '{sys.argv[2]}\\popup.png'"], creationflags=0x08000000)
        press(ESC, allowed=ours); check("Escape closes it and returns the focus", until(lambda: not visible() and front(window)))
        open_popup(); press(ENTER, allowed=ours)
        check("Enter pastes the newest item", until(lambda: content() == "https://example.com/first"), repr(content()))
        check("popup closed and focus returned", until(lambda: not visible() and front(window)))
        typed_before = content(); open_popup(); press(DOWN, allowed=ours); press(ENTER, allowed=ours)
        want = typed_before + "second\n  item\twith tab"
        check("Down then Enter pastes the second item exactly", until(lambda: content() == want), repr(content()))
        check("the pasted item is also on the clipboard", clip.get_text() == "second\n  item\twith tab")
        open_popup()
        for key in map(ord, "THIRD"): press(key, allowed=ours)
        time.sleep(0.4); press(ENTER, allowed=ours); want += "third item"
        check("typing searches, Enter pastes the match", until(lambda: content() == want), repr(content()))
        open_popup(); press(ALT, allowed=ours, hold=0.5); time.sleep(0.1)
        check("holding Alt keeps the popup open and focused", visible() and front(popup))
        press(ENTER, allowed=ours); want += "https://example.com/first"
        check("keys still work after Alt", until(lambda: content() == want), repr(content()))
        box = W.RECT(); u.GetWindowRect.argtypes = [W.HWND, C.POINTER(W.RECT)]; pointer = W.POINT(); u.GetCursorPos(C.byref(pointer))
        open_popup(); u.GetWindowRect(popup, C.byref(box)); before = box.right - box.left; middle = (box.top + box.bottom) // 2
        u.SetCursorPos(box.right - 2, middle); time.sleep(0.15); u.mouse_event(2, 0, 0, 0, 0)
        for step in range(1, 9): u.SetCursorPos(box.right - 2 - step * 20, middle); time.sleep(0.03)
        u.mouse_event(4, 0, 0, 0, 0); time.sleep(0.5); u.SetCursorPos(pointer.x, pointer.y); u.GetWindowRect(popup, C.byref(box)); after = box.right - box.left
        press(ESC, allowed=ours); until(lambda: not visible()); open_popup(); u.GetWindowRect(popup, C.byref(box))
        check("dragging an edge resizes the popup and it stays that size", after < before - 100 and abs(box.right - box.left - after) <= 3, f"{before} {after} {box.right - box.left}")
        press(ESC, allowed=ours); until(lambda: not visible())
        import sqlite3, contextlib
        with contextlib.closing(sqlite3.connect(temp + r"\data\recollo.db")) as db:
            rows = db.execute("select count(*), max(copy_count) from clipboard_items").fetchone()
        check("pasting adds nothing to the history", rows == (3, 1), str(rows))
        open_popup(); press(ALT, V, allowed=[popup]); check("Alt+V again closes it", until(lambda: not visible()))
        until(lambda: front(window)); open_popup(); target.kill(); target.wait(); time.sleep(0.2)
        if front(popup):
            press(ENTER, allowed=[popup]); time.sleep(0.6)
            check("without a target it stays open and keeps the copy", visible() and clip.get_text() == "https://example.com/first" or clip.get_text() == "third item")
    finally:
        for key in (ALT, CTRL, SHIFT): event(key, True)
        for process in (target, app):
            if process and process.poll() is None: subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], capture_output=True)
        clip.put(saved); time.sleep(0.5)
print("failures:", failures); sys.exit(failures > 0)
