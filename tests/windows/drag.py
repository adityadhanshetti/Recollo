"""Moves the real popup with the real mouse. Usage: python drag.py [recollo.exe]

It uses its own data folder and shortcut, saves nothing that is copied, and stops if another window takes the focus.
Leave the keyboard alone: a key typed into the search turns the drag there into a text selection.
"""
import contextlib, ctypes as C, ctypes.wintypes as W, os, pathlib, sqlite3, subprocess, sys, tempfile, time

C.windll.shcore.SetProcessDpiAwareness(2)
u = C.WinDLL("user32"); u.GetForegroundWindow.restype = W.HWND
u.IsWindowVisible.argtypes = [W.HWND]; u.GetWindowRect.argtypes = [W.HWND, C.POINTER(W.RECT)]
u.GetWindowThreadProcessId.argtypes = [W.HWND, C.POINTER(W.DWORD)]; u.GetWindowTextW.argtypes = [W.HWND, W.LPWSTR, C.c_int]
exe = sys.argv[1] if len(sys.argv) > 1 else r"D:\Recollo\src-tauri\target\debug\recollo.exe"
SHORTCUT, KEYS, ESC = '"Ctrl+Alt+Shift+F9"', (0x11, 0x12, 0x10, 0x78), 0x1B
failures = 0

def check(name, ok, note=""):
    global failures; failures += not ok; print("ok  " if ok else "FAIL", name, note, flush=True)
def until(test, seconds=5):
    end = time.time() + seconds
    while time.time() < end:
        if test(): return True
        time.sleep(0.02)
    return False
def press(*keys):
    for key in keys: u.keybd_event(key, 0, 0, 0)
    for key in reversed(keys): u.keybd_event(key, 0, 2, 0)
def find(pid):
    found = []
    @C.WINFUNCTYPE(C.c_bool, W.HWND, W.LPARAM)
    def visit(window, _):
        text = C.create_unicode_buffer(99); owner = W.DWORD()
        u.GetWindowTextW(window, text, 99); u.GetWindowThreadProcessId(window, C.byref(owner))
        if owner.value == pid and text.value == "Recollo quick access": found.append(window)
        return True
    u.EnumWindows(visit, 0); return found[0] if found else None
def rect(window): r = W.RECT(); u.GetWindowRect(window, C.byref(r)); return r.left, r.top, r.right, r.bottom
def near(a, b, by=3): return all(abs(x - y) <= by for x, y in zip(a, b))
def start(data):
    app = subprocess.Popen([exe, "--in-tray"], env={**os.environ, "RECOLLO_DATA_DIR": data})
    assert until(lambda: find(app.pid), 15), "app did not start"
    time.sleep(2); return app, find(app.pid)
def stop(app): subprocess.run(["taskkill", "/PID", str(app.pid), "/T", "/F"], capture_output=True); time.sleep(0.5)
def write(data, values):
    with contextlib.closing(sqlite3.connect(data + r"\recollo.db")) as db:
        db.executemany("insert or replace into settings values (?, ?)", values); db.commit()

pointer = W.POINT(); u.GetCursorPos(C.byref(pointer)); app = None
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as data:
    try:
        app, popup = start(data); stop(app)
        write(data, [("shortcut", SHORTCUT), ("monitoring", "false")]); app, popup = start(data)
        shown = lambda: bool(u.IsWindowVisible(popup)) and u.GetForegroundWindow() == popup
        def reopen():
            if shown(): press(ESC); until(lambda: not u.IsWindowVisible(popup)); time.sleep(0.4)
            press(*KEYS); assert until(shown), "popup did not open"
            time.sleep(0.4); return rect(popup)
        def drag(x, y, dx, dy):
            if not shown(): raise SystemExit("Stopped: another window has the focus")
            u.SetCursorPos(x, y); time.sleep(0.1); u.mouse_event(2, 0, 0, 0, 0); time.sleep(0.05)
            for step in range(1, 41): u.SetCursorPos(x + dx * step // 40, y + dy * step // 40); time.sleep(0.02)  # As fast as a person.
            u.mouse_event(4, 0, 0, 0, 0); time.sleep(0.4); return rect(popup)
        moved = lambda box, dx, dy: (box[0] + dx, box[1] + dy, box[2] + dx, box[3] + dy)
        first = reopen()
        second = drag((first[0] + first[2]) // 2, first[1] + 40, -90, 110)
        check("dragging the search bar moves it", near(second, moved(first, -90, 110), 14), f"{first} {second}")
        check("it stays open with the focus", shown())
        check("it opens where it was left", near(reopen(), second), "")
        third = drag(second[2] - 40, second[3] - 20, 60, -50)
        check("dragging the bottom bar moves it", near(third, moved(second, 60, -50), 14), f"{second} {third}")
        press(ESC); until(lambda: not u.IsWindowVisible(popup)); time.sleep(0.6); stop(app)
        app, popup = start(data); check("the place survives a restart", near(reopen(), third), "")
        out = drag((third[0] + third[2]) // 2, third[1] + 40, -500, 300); back = reopen()
        width, height = u.GetSystemMetrics(0), u.GetSystemMetrics(1)
        check("dragged past an edge, it opens fully on the screen", out[0] < 0 and back[0] >= -10 and back[3] <= height + 10 and back[2] <= width + 10, f"{out} {back}")
        press(ESC)
    finally:
        u.mouse_event(4, 0, 0, 0, 0)
        for key in KEYS: u.keybd_event(key, 0, 2, 0)
        u.SetCursorPos(pointer.x, pointer.y)
        if app and app.poll() is None: stop(app)
print("failures:", failures); sys.exit(failures > 0)
