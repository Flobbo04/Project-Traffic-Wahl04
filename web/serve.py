"""Lokaler Webserver für die 3D-Simulation.

Startet einen Server im Ordner dieser Datei und öffnet
http://phantomstau.localhost:8000 im Browser. Namen mit der Endung
.localhost leiten Chrome, Edge und Firefox automatisch auf den eigenen
Rechner um – dafür ist keine Einstellung nötig.

Aufruf:  python serve.py [--name phantomstau] [--port 8000] [--no-browser]
"""
import argparse
import functools
import http.server
import socket
import sys
import webbrowser
from pathlib import Path


class DualStackServer(http.server.ThreadingHTTPServer):
    """Lauscht auf IPv4 und IPv6, damit *.localhost immer erreichbar ist."""
    address_family = socket.AF_INET6

    def server_bind(self):
        try:
            self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        except (AttributeError, OSError):
            pass
        super().server_bind()


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.mjs': 'text/javascript',
                      '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json'}

    def end_headers(self):
        # Kein Caching, damit Änderungen am Code sofort sichtbar sind
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass  # Konsole ruhig halten


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--name', default='phantomstau', help='Name vor .localhost')
    parser.add_argument('--port', type=int, default=8000)
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()

    root = Path(__file__).resolve().parent
    handler = functools.partial(Handler, directory=str(root))

    server = None
    for port in range(args.port, args.port + 20):  # nächsten freien Port suchen
        for cls, host in ((DualStackServer, '::'), (http.server.ThreadingHTTPServer, '')):
            try:
                server = cls((host, port), handler)  # IPv4+IPv6, sonst nur IPv4
                break
            except OSError:
                continue
        if server:
            break
    if server is None:
        sys.exit(f'Kein freier Port zwischen {args.port} und {args.port + 19} gefunden.')

    url = f'http://{args.name}.localhost:{port}/'
    print()
    print('  Phantomstau – 3D-Simulation')
    print(f'  {url}')
    print(f'  (alternativ: http://localhost:{port}/)')
    print()
    print('  Beenden mit Strg+C')
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\n  Server beendet.')
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
