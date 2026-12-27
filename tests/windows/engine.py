"""Checks the capture engine of a debug build against the real Windows clipboard."""
import contextlib, ctypes, os, pathlib, shutil, sqlite3, subprocess, sys, tempfile, time
import clip

EXE = pathlib.Path(__file__).parents[2] / "src-tauri/target/debug/recollo.exe"
data = pathlib.Path(tempfile.mkdtemp(prefix="recollo-test-"))
failures = 0

def check(name, ok, detail=""):
    global failures; failures += not ok
    print(("ok   " if ok else "FAIL ") + name, detail if not ok else "")

def rows(sql, *a):
    with contextlib.closing(sqlite3.connect(f"file:{data/'recollo.db'}?mode=ro", uri=True)) as c: return c.execute(sql, a).fetchall()

def store(**settings):
    with contextlib.closing(sqlite3.connect(data / "recollo.db")) as c:
        c.executemany("insert or replace into settings values(?,?)", settings.items()); c.commit()

def wait(fn, seconds=5):
    end = time.time() + seconds
    while time.time() < end:
        try:
            if fn(): return True
        except sqlite3.Error: pass
        time.sleep(0.02)
    return False

def count(text): return (rows("select copy_count from clipboard_items where searchable_text=?", text) or [(0,)])[0][0]

def start():
    p = subprocess.Popen([EXE], env={**os.environ, "RECOLLO_DATA_DIR": str(data)})
    assert wait(lambda: rows("select 1 from sqlite_master where name='settings'"), 20); time.sleep(1.5)
    return p

def close(p):
    """Closes the dashboard window. With the tray setting off this quits normally."""
    cb = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    def each(h, _):
        pid = ctypes.wintypes.DWORD(); clip.u.GetWindowThreadProcessId(ctypes.c_void_p(h), ctypes.byref(pid))
        b = ctypes.create_unicode_buffer(32); clip.u.GetWindowTextW(ctypes.c_void_p(h), b, 32)
        if pid.value == p.pid and b.value == "Recollo": clip.u.PostMessageW(ctypes.c_void_p(h), 0x10, 0, 0)
        return True
    clip.u.EnumWindows(cb(each), None); return p.wait(10)

def main():
    p = start()
    clip.text("  hello\r\n\tworld  "); check("captures text exactly", wait(lambda: count("  hello\r\n\tworld  ") == 1))
    src = rows("select source_application from clipboard_items")[0][0]; check("records the source program", src and src.lower().startswith("python"), src)
    clip.text("other"); wait(lambda: count("other")); clip.text("  hello\r\n\tworld  ")
    check("counts a repeated copy", wait(lambda: count("  hello\r\n\tworld  ") == 2))
    clip.put({}); clip.text("   "); clip.put({clip.fmt("Some Unknown Format"): b"zz"}); clip.text("after-odd")
    check("ignores empty, blank and unknown content", wait(lambda: count("after-odd")) and rows("select count(*) from clipboard_items")[0][0] == 3)
    clip.put({clip.UNICODE: "p4ss".encode("utf-16le") + b"\0\0", clip.fmt("ExcludeClipboardContentFromMonitorProcessing"): b"\0"}); time.sleep(.2)
    clip.put({clip.UNICODE: "p5ss".encode("utf-16le") + b"\0\0", clip.fmt("CanIncludeInClipboardHistory"): b"\0\0\0\0"}); clip.text("after-private")
    check("skips content marked private", wait(lambda: count("after-private")) and not count("p4ss") and not count("p5ss"))
    clip.text("contended", hold=.2); check("retries while another program holds the clipboard", wait(lambda: count("contended")))
    for n in range(40): clip.text(f"rapid {n}"); time.sleep(.03)
    check("keeps up with 40 rapid copies", wait(lambda: rows("select count(*) from clipboard_items where searchable_text like 'rapid %'")[0][0] == 40), rows("select count(*) from clipboard_items where searchable_text like 'rapid %'"))
    big = "x" * 3_000_000; clip.text(big); check("stores a 3 MB text in full", wait(lambda: rows("select 1 from clipboard_formats where length(text_payload)=3000000")))
    clip.text("y" * 9_000_000); clip.text("after-big"); check("skips text above the limit and carries on", wait(lambda: count("after-big")) and not rows("select 1 from clipboard_formats where length(text_payload)>3000000"))
    p.kill(); p.wait(); check("survives being killed", rows("pragma integrity_check")[0][0] == "ok" and count("contended") == 1)
    store(monitoring="false", close_to_tray="false")
    p = start(); clip.text("while-paused"); time.sleep(1); check("records nothing while paused, also after a restart", not count("while-paused"))
    code = close(p); check("exits cleanly and releases the database", code == 0 and not (data / "recollo.db-wal").exists(), (code, os.listdir(data)))
    store(monitoring="true")
    p = start(); clip.text("last words"); time.sleep(.05); check("stores a copy made just before quitting", close(p) == 0 and count("last words") == 1)

if __name__ == "__main__":
    saved = clip.backup()
    try: main()
    finally: clip.put(saved)
    shutil.rmtree(data, ignore_errors=True); print("failures:", failures); sys.exit(bool(failures))
