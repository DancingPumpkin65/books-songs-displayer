import json
import os
import pwd
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

user = pwd.getpwuid(os.getuid())
faces = [Path.home() / ".face", Path.home() / ".face.icon",
         Path("/var/lib/AccountsService/icons") / user.pw_name,
         Path("/usr/share/icons/breeze/places/24/user-identity.svg")]


class Wallpaper(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host") != "127.0.0.1:5174":
            return self.send_error(403)
        if self.path == "/desktop-user":
            data = json.dumps(user.pw_gecos.split(",")[0] or user.pw_name).encode()
            mime = "application/json"
        elif self.path == "/desktop-face":
            for face in faces:
                try:
                    data = face.read_bytes()
                    break
                except OSError:
                    continue
            else:
                return self.send_error(404)
            mime = "image/svg+xml" if face.suffix == ".svg" else "image/jpeg" if data.startswith(b"\xff\xd8") else "image/png"
        else:
            return super().do_GET()
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)


ThreadingHTTPServer(("127.0.0.1", 5174), Wallpaper).serve_forever()
