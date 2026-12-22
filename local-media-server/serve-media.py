import json, mimetypes, os, re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

ROOT = os.path.dirname(os.path.abspath(__file__))
FOLDER = "Materi Mulmed Fragmen Malam Natal"

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def end_headers(self):
        for k, v in (("Access-Control-Allow-Origin", "*"),
                     ("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS"),
                     ("Access-Control-Allow-Headers", "Range"),
                     ("Access-Control-Allow-Private-Network", "true"),
                     ("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges, Content-Length")):
            self.send_header(k, v)
        super().end_headers()

    def reply(self, code, body=b"", ctype="application/json", extra=()):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in extra:
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_OPTIONS(self):
        self.reply(204)

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = unquote(urlsplit(self.path).path, encoding="utf-8")
        if path == "/health":
            return self.reply(200, b'{"ok": true}')
        if path == "/files":
            d = os.path.join(ROOT, FOLDER)
            names = sorted(os.listdir(d)) if os.path.isdir(d) else []
            return self.reply(200, json.dumps({"folder": FOLDER, "files": names}).encode())
        full = os.path.realpath(os.path.join(ROOT, path.lstrip("/")))
        base = os.path.realpath(os.path.join(ROOT, FOLDER)) + os.sep
        if not full.startswith(base) or not os.path.isfile(full):
            return self.reply(404, b'{"error": "not found"}')
        size = os.path.getsize(full)
        start, end, code = 0, size - 1, 200
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        if m and (m[1] or m[2]):
            if m[1]:
                start = int(m[1])
                end = min(int(m[2]), size - 1) if m[2] else size - 1
            else:
                start = max(size - int(m[2]), 0)
            if start > end or start >= size:
                return self.reply(416, extra=[("Content-Range", f"bytes */{size}")])
            code = 206
        self.send_response(code)
        self.send_header("Content-Type", mimetypes.guess_type(full)[0] or "application/octet-stream")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        if code == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()
        if self.command == "HEAD":
            return
        try:
            with open(full, "rb") as f:
                f.seek(start)
                left = end - start + 1
                while left > 0:
                    chunk = f.read(min(262144, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            self.close_connection = True

if __name__ == "__main__":
    print("Server media: http://127.0.0.1:8787/health")
    ThreadingHTTPServer(("127.0.0.1", 8787), Handler).serve_forever()
