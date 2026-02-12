#!/usr/bin/env python3
import platform
import tempfile
import urllib.request
import argparse
import os
import socket
import subprocess
import sys
import time
import webbrowser
import ssl, certifi
from pathlib import Path
from importlib.metadata import version as pkg_version
from urllib.error import HTTPError, URLError
DESKTOP_RELEASE_BASE = "https://github.com/DrewbisAnubis/razz-desktop/releases/latest/download"

def _platform_asset_name():
    sysname = platform.system().lower()

    if sysname.startswith("win"):
        return "Razz-Desktop-Setup.exe"
    if sysname == "darwin":
        return "Razz-Desktop.dmg"
    return "Razz-Desktop.AppImage"

def install_desktop_app():
    asset = _platform_asset_name()
    url = f"{DESKTOP_RELEASE_BASE}/{asset}"

    tmpdir = Path(tempfile.mkdtemp(prefix="razz-install-"))
    dest = tmpdir / asset

    print(f"Downloading: {url}")
    ctx = ssl.create_default_context(cafile=certifi.where())

    try:
        with urllib.request.urlopen(url, context=ctx) as r, open(dest, "wb") as f:
            f.write(r.read())
    except HTTPError as e:
        if e.code == 404:
            print("Could not find the installer in GitHub Releases.")
            print(f"Expected asset name: {asset}")
            print("Make sure you created a *published* release and uploaded that asset.")
            raise SystemExit(2)
        raise
    except URLError as e:
        print(f"Network error downloading installer: {e}")
        raise SystemExit(2)

    print(f"Downloaded to: {dest}")
    print("Launching installer...")

    if platform.system().lower().startswith("win"):
        os.startfile(str(dest))
    elif platform.system() == "Darwin":
        subprocess.call(["open", str(dest)])
    else:
        subprocess.call(["chmod", "+x", str(dest)])
        subprocess.call(["xdg-open", str(dest)])

    print("Done.")


def _find_free_port() -> int:
    s = socket.socket()
    s.bind(("", 0))
    port = s.getsockname()[1]
    s.close()
    return port

def _print_version_and_license(root: Path):
    try:
        v = pkg_version("razz")
    except Exception:
        v = "unknown"

    lic = root / "LICENSE"
    license_line = ""
    if lic.exists():
        for line in lic.read_text(encoding="utf-8", errors="ignore").splitlines():
            if line.strip():
                license_line = line.strip()
                break

    print(f"Razz v{v}")
    if license_line:
        print(license_line)

def _launch_editor(root: Path, port: int, project: Path | None = None, file_to_load: Path | None = None):
    env = os.environ.copy()
    env["RAZZ_PORT"] = str(port)

    if project is not None:
        env["RAZZ_PROJECT"] = str(project.resolve())

    if file_to_load is not None:
        env["RAZZ_FILE"] = str(file_to_load.resolve())

    proc = subprocess.Popen(
        [sys.executable, str(root / "app.py")],
        cwd=str(root),
        env=env
    )

    time.sleep(0.6)
    webbrowser.open(f"http://127.0.0.1:{port}/")

    try:
        proc.wait()
    except KeyboardInterrupt:
        try:
            proc.terminate()
            proc.wait(timeout=2)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
        print("\nRazz stopped.")
        return

def main():
    parser = argparse.ArgumentParser(prog="razz", add_help=True)
    parser.add_argument(
        "path",
        nargs="?",
        default=None,
        help="app.py to open editor, or a .py file to run"
    )
    parser.add_argument(
        "--port",
        type=int,
        default=0,
        help="Port for the editor server (default: auto)"
    )
    parser.add_argument(
        "-open",
        nargs="?",
        const=".",
        default=None,
        dest="open_project",
        metavar="PROJECT",
        help="razz -open | razz -open . | razz -open /path/to/project script.py"
    )
    parser.add_argument(
        "-install",
        nargs=1,
        metavar="app",
        choices=["app"],
        help="Install razz-desktop multi-lingual editor/translator"
    )

    args = parser.parse_args()

    root = Path(__file__).resolve().parent

    if args.install and args.install[0] == "app":
        install_desktop_app()
        return

    if args.open_project is not None:
        port = args.port or int(os.environ.get("RAZZ_PORT", "0")) or _find_free_port()

        project = Path(args.open_project).expanduser().resolve()

        file_to_load = None
        if args.path is not None:
            p = Path(args.path).expanduser()
            file_to_load = (project / p).resolve() if not p.is_absolute() else p.resolve()

        _launch_editor(root, port, project=project, file_to_load=file_to_load)
        return

    if args.path is None and args.open_project is None:
        _print_version_and_license(root)
        return

    target = Path(args.path).expanduser().resolve()

    if target.name == "app.py" and target.parent == root:
        port = args.port or int(os.environ.get("RAZZ_PORT", "0")) or _find_free_port()
        _launch_editor(root, port)
        return

    if target.suffix.lower() == ".py" and target.exists():
        raise SystemExit(subprocess.call([sys.executable, str(target)]))

    print("Usage:")
    print("  razz           # print version and license")
    print("  razz -open     # launch editor web app")
    print("  razz app.py    # launch editor web app")
    print("  razz <file.py> # run a python script")
    print("  razz -install app  # install desktop editor app")
    raise SystemExit(2)

if __name__ == "__main__":
    main()
