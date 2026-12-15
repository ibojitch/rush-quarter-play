"""Serve only game files; stay on loopback unless --lan is passed."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading
import webbrowser

ROOT = Path(__file__).resolve().parent

class GameHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript",
                      ".glb": "model/gltf-binary", ".mp3": "audio/mpeg", ".ogg": "audio/ogg"}

    def send_head(self):
        path = Path(self.translate_path(self.path)).resolve()
        if path == ROOT:
            return super().send_head()
        if not path.is_relative_to(ROOT):
            self.send_error(404)
            return
        relative = path.relative_to(ROOT).parts
        if relative[0] not in {"assets", "src", "vendor"} and relative not in {
            ("index.html",), ("offline.html",), ("style.css",), ("cutin.css",)
        }:
            self.send_error(404)
            return
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404, "Directory listing disabled")

def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("--port", type=int, default=0)
    cli.add_argument("--lan", action="store_true", help="Permit devices on the same network")
    cli.add_argument("--no-open", action="store_true")
    args = cli.parse_args()
    handler = partial(GameHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("0.0.0.0" if args.lan else "127.0.0.1", args.port), handler) as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print("GAME_URL=" + url, flush=True)
        if args.lan:
            print(f"LAN enabled. On the phone use http://<this PC's IPv4>:{server.server_port}/", flush=True)
        if not args.no_open:
            threading.Timer(.25, webbrowser.open, args=(url,)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__ == "__main__":
    main()
