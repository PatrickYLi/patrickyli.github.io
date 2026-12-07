#!/bin/zsh
# Rebuild when the local bundle is installed and open the site in the default browser.
cd "$(dirname "$0")/.." || exit 1
if command -v bundle >/dev/null && bundle check >/dev/null 2>&1; then
  bundle exec jekyll build && python3 scripts/file_preview.py || exit 1
elif [[ -f _site/index.html ]]; then
  print "Serving the existing build. To rebuild source changes, install the gems with bundle install."
else
  print "Install the gems with bundle install, then open this file again."
  exit 1
fi
exec python3 - <<'PY'
import errno
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser

build = Path("_site").resolve()
if not (build / "index.html").is_file():
    raise SystemExit("Build the site with Jekyll first.")
handler = partial(SimpleHTTPRequestHandler, directory=str(build))
try:
    server = ThreadingHTTPServer(("127.0.0.1", 4173), handler)
except OSError as error:
    if error.errno != errno.EADDRINUSE:
        raise
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
with server:
    url = f"http://127.0.0.1:{server.server_address[1]}/"
    print(f"Local preview: {url}", flush=True)
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
PY
