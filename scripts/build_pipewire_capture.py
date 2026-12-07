#!/usr/bin/env python3
"""Rebuild the bundled OBS PipeWire plugin with private cancellation state.

The upstream sources retain their original GPL notices. This changes neither
Windows plugins nor their recording path. Build on Ubuntu 24.04 with the
development packages installed by the native workflow.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen
import shlex
import subprocess

ROOT = Path(__file__).resolve().parents[1]
COMMIT = "c025f210d36ada93c6b9ef2affd0f671b34c9775"  # OBS 32.0.2
BASE = f"https://raw.githubusercontent.com/obsproject/obs-studio/{COMMIT}/"
PLUGIN = "plugins/linux-pipewire/"
FILES = ["camera-portal.c", "camera-portal.h", "formats.c", "formats.h",
         "linux-pipewire.c", "pipewire.c", "pipewire.h", "portal.c", "portal.h",
         "screencast-portal.c", "screencast-portal.h"]


def patch_capture(text):
    marker = "/* ------------------------------------------------- */"
    helper = '''static void noobs_set_capture_state(struct screencast_portal_capture *capture, const char *state)
{
\tobs_data_t *settings = obs_source_get_private_settings(capture->source);
\tobs_data_set_string(settings, "noobs.portal-capture-state", state);
\tobs_data_release(settings);
}

'''
    text = text.replace(marker, helper + marker, 1)
    response = '\tif (response != 0) {'
    if text.count(response) != 3:
        raise RuntimeError("Unexpected OBS portal response handlers")
    text = text.replace(response, response + '\n\t\tnoobs_set_capture_state(capture, response == 1 ? "cancelled" : "failed");')
    return text


def main():
    with TemporaryDirectory(prefix="noobs-pipewire-") as temporary:
        build = Path(temporary)
        sources = {PLUGIN + name: name for name in FILES}
        sources.update({
            "deps/glad/include/glad/glad.h": "include/glad/glad.h",
            "deps/glad/include/KHR/khrplatform.h": "include/KHR/khrplatform.h",
            "deps/glad/src/glad.c": "glad.c",
        })

        def download(item):
            source, target = item
            data = urlopen(BASE + source, timeout=60).read()
            destination = build / target
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(data)

        with ThreadPoolExecutor(max_workers=6) as pool:
            list(pool.map(download, sources.items()))
        capture = build / "screencast-portal.c"
        capture.write_text(patch_capture(capture.read_text()))
        flags = shlex.split(subprocess.check_output([
            "pkg-config", "--cflags", "--libs", "gio-unix-2.0", "libpipewire-0.3", "libdrm"
        ], text=True))
        output = ROOT / "bin/obs-plugins/linux/linux-pipewire.so"
        subprocess.run([
            "cc", "-shared", "-fPIC", "-O2", "-D_GNU_SOURCE",
            "-I" + str(ROOT / "include"), "-I" + str(build / "include"),
            str(build / "glad.c"),
            *[str(build / name) for name in FILES if name.endswith(".c")],
            *flags, "-L" + str(ROOT / "bin/native/linux"),
            "-l:libobs.so.30", "-l:libEGL.so.1",
            "-Wl,-rpath,$ORIGIN/../../bin/linux", "-o", str(output),
        ], check=True)
        print("Built PipeWire plugin with per-source cancellation state")


if __name__ == "__main__":
    main()
