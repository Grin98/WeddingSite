#!/usr/bin/env python3
"""Serve resources/sender.html on the local network so it can be opened from a phone.

Only the one page is served: it is copied into a private temp directory (so the rest of
resources/, with the guest spreadsheet and exports, is never exposed) and the copy is
deleted when the server stops. The page contains phone numbers and invite codes, so use
this only on a network you trust and stop it when done.

Usage:  python3 -I scripts/serve_sender.py [--port 8000] [--regen]
"""
import argparse
import functools
import http.server
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / "resources" / "sender.html"


def lan_ip():
    """The address other devices on the network can reach this machine at."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # UDP connect sends nothing; it only picks a route
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--regen", action="store_true", help="regenerate sender.html from Supabase first")
    args = ap.parse_args()

    if args.regen:
        subprocess.run([sys.executable, "-I", str(ROOT / "scripts" / "gen_sender.py")], check=True)
    if not PAGE.exists():
        sys.exit(f"{PAGE} not found. Run: python3 -I scripts/gen_sender.py")

    tmp = Path(tempfile.mkdtemp(prefix="sender-serve-"))
    shutil.copyfile(PAGE, tmp / "index.html")
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(tmp))
    try:
        server = http.server.ThreadingHTTPServer(("0.0.0.0", args.port), handler)
    except OSError as e:
        shutil.rmtree(tmp, ignore_errors=True)
        sys.exit(f"cannot listen on port {args.port}: {e}")

    # a plain `kill` should clean up the temp copy too
    signal.signal(signal.SIGTERM, lambda *_: (_ for _ in ()).throw(KeyboardInterrupt()))

    ip = lan_ip()
    print("Serving the sender page (Ctrl+C to stop)")
    if ip:
        print(f"  On your phone (same Wi-Fi), open:  http://{ip}:{args.port}/")
    else:
        print("  Could not detect the LAN address; find it with `hostname -I`.")
    print(f"  On this machine:                   http://localhost:{args.port}/")
    print("  The page has phone numbers and invite codes: trusted network only.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
