"""Copies real images and files, and checks what Recollo stores and puts back. Usage: media.py [recollo.exe]"""
import contextlib, ctypes as C, os, pathlib, sqlite3, struct, subprocess, sys, tempfile, time, zlib
import clip

exe = sys.argv[1] if len(sys.argv) > 1 else r"D:\Recollo\src-tauri\target\debug\recollo.exe"
failures = 0
def check(name, ok, note=""):
    global failures; failures += not ok; print("ok  " if ok else "FAIL", name, note, flush=True)
def dib(w, h, seed=0, header=40):
    row = bytes((x * 3 + seed) & 255 for x in range(w * 4)); pixels = row * h
    if header == 40: head = struct.pack("<IiiHHIIiiII", 40, w, h, 1, 32, 0, len(pixels), 0, 0, 0, 0)
    else: head = struct.pack("<IiiHHIIiiII", 124, w, h, 1, 32, 3, len(pixels), 0, 0, 0, 0) + struct.pack("<IIII", 0xFF0000, 0xFF00, 0xFF, 0xFF000000) + b"BGRs" + bytes(64)
    return head + pixels
def png(w, h):
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    raw = b"".join(b"\0" + bytes([y & 255, 80, 160, 128]) * w for y in range(h))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
def drop(paths): return struct.pack("<IiiII", 20, 0, 0, 0, 1) + "".join(p + "\0" for p in paths).encode("utf-16le") + b"\0\0"

saved = clip.backup(); app = None
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as temp:
    data = pathlib.Path(temp, "data"); db = data / "recollo.db"
    def rows(sql):
        with contextlib.closing(sqlite3.connect(db)) as c: return c.execute(sql).fetchall()
    def wait_for(sql, want, seconds=8):
        end = time.time() + seconds
        while time.time() < end:
            clip.pump()
            got = rows(sql)
            if got == want: return True, got
            time.sleep(0.05)
        return False, got
    try:
        app = subprocess.Popen([exe], env={**os.environ, "RECOLLO_DATA_DIR": str(data)})
        end = time.time() + 15
        while not db.exists() and time.time() < end: time.sleep(0.1)
        time.sleep(2)
        count = "select count(*) from clipboard_items where primary_category='image'"
        clip.put({clip.DIB: dib(800, 400)}); check("bitmap is stored", *wait_for(count, [(1,)]))
        check("with its size and a thumbnail", rows("select searchable_text from clipboard_items") == [("Image 800 × 400",)] and rows("select count(*) from assets") == [(2,)])
        clip.put({clip.DIB: dib(800, 400)}); check("the same picture counts up", *wait_for("select copy_count from clipboard_items", [(2,)]))
        clip.put({clip.fmt("PNG"): png(40, 30)}); check("small transparent PNG is stored", *wait_for(count, [(2,)]))
        clip.put({17: dib(64, 48, 5, 124)}); check("bitmap with a version 5 header is stored", *wait_for(count, [(3,)]))
        start = time.time(); clip.put({clip.DIB: dib(3840, 2160, 9)}); ok, got = wait_for(count, [(4,)]); check("4K screenshot is stored", ok, f"{(time.time() - start) * 1000:.0f} ms in {'debug' if 'debug' in exe else 'release'} build")
        clip.put({clip.DIB: b"\x28\0\0\0" + b"\xff" * 60}); time.sleep(0.5); check("damaged image is ignored", rows(count) == [(4,)])
        clip.put({clip.DIB: dib(50, 50, 1), clip.UNICODE: "cell\0".encode("utf-16le")}); check("text wins over a picture of itself", *wait_for("select primary_category from clipboard_items order by id desc limit 1", [("text",)]))
        real = pathlib.Path(temp, "report ü.txt"); real.write_text("x"); paths = [str(real), r"C:\gone\missing.pdf"]
        clip.put({clip.HDROP: drop(paths), clip.UNICODE: "ignored\0".encode("utf-16le")})
        check("file list is stored in order", *wait_for("select text_payload from clipboard_formats where format_type='files'", [("\n".join(paths),)]))
        subprocess.run(["powershell", "-NoProfile", "-Command", f"Set-Clipboard -LiteralPath '{real}'"], creationflags=0x08000000)
        check("files copied by another Windows program", *wait_for("select count(*) from clipboard_items where primary_category='file'", [(2,)]))
        subprocess.run(["powershell", "-NoProfile", "-STA", "-Command", "Add-Type -A System.Windows.Forms,System.Drawing; $b=New-Object Drawing.Bitmap 300,200; [Drawing.Graphics]::FromImage($b).Clear('Teal'); [Windows.Forms.Clipboard]::SetImage($b)"], creationflags=0x08000000)
        check("image copied by another Windows program", *wait_for(count, [(5,)]))
        photo = pathlib.Path(temp, "photo.png"); photo.write_bytes(png(1200, 600))
        subprocess.run(["powershell", "-NoProfile", "-Command", f"Set-Clipboard -LiteralPath '{photo}'"], creationflags=0x08000000)
        check("a copied picture file is an image", *wait_for(count, [(6,)]))
        check("and still pastes as a file", rows("select text_payload from clipboard_formats where format_type='files' order by id desc limit 1") == [(str(photo),)])
        files = sum(1 for p in (data / "assets").rglob("*") if p.is_file())
        check("every file belongs to a row", [(files,)] == rows("select count(*) from assets"), str(files))
        check("no unfinished files", not list((data / "assets").rglob("*.tmp")))
    finally:
        if app: subprocess.run(["taskkill", "/PID", str(app.pid), "/T", "/F"], capture_output=True)
        clip.put(saved); time.sleep(0.5)
print("failures:", failures); sys.exit(failures > 0)
