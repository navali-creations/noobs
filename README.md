# No(de)obs
> Previously named "warcraft-recorder-obs-engine"

This library is still very young, you probably don't want to use it.

Native node bindings to libobs, built for Warcraft Recorder. 

An alternative but less mature `obs-studio-node` with a focus on recording gameplay from a replay buffer.

Uses a [custom](https://github.com/aza547/warcraft-recorder-obs-studio) fork of libobs to:
- Enable "replay_buffer to recording".
- Allow libobs to be used as a library easier.

This fork integrates [upstream Linux PR #23](https://github.com/aza547/noobs/pull/23).

| Platform | Status |
| --- | --- |
| Windows x64 | Existing recording backend |
| Linux x64 | Experimental Wayland/PipeWire capture; X11/XWayland rendering |
| macOS / ARM64 | No native runtime yet; rejected explicitly by the loader |

The checked-in Linux libraries require **glibc 2.38 or newer**. Ubuntu 24.04
is the build/test baseline. Ubuntu 22.04 and Debian 12 cannot load the current
x264 binary; supporting them requires rebuilding the native dependencies on
an older baseline. This package does not provide an X11 capture backend.

## Installation

```bash
npm install ./noobs-0.0.208.tgz
```

Download the tarball from this fork's [releases](https://github.com/navali-creations/noobs/releases).
It contains both Windows and Linux addons and their platform runtimes. The
upstream npm `noobs` release does not automatically include this fork's changes.
Installing a complete tarball uses its prebuilt Node-API addon and does not
require a compiler. A source checkout still requires a native build.

## Usage

### Lifecycle
```javascript
import noobs from 'noobs';

const distPath = ...;
const logPath = ...;
const cb = (signal) => console.log(signal);

noobs.Init(distPath, logPath, cb);
...
noobs.Shutdown();
```

### Sources
```javascript
noobs.CreateSource('Test Source', 'monitor_capture'); // Creates a source
noobs.AddSourceToScene('Test Source'); // Add the source to the scene
const s = noobs.GetSourceSettings('Test Source'); // View current settings
const p = noobs.GetSourceProperties('Test Source'); // View settings schema
noobs.SetSourceSettings('Test Source', { ...s, monitor: 1 });
noobs.RemoveSourceFromScene('Test Source'); // Remove a source from the scene
noobs.DeleteSource('Test Source') // Release a source
```

###  Basic Recording Usage
```javascript
noobs.StartRecording();
...
noobs.StopRecording();
```

### Buffer Recording
```javascript
noobs.SetBuffering(true, 120, 2048);
noobs.SetRecordingCfg(recordingDirectory, 'mp4');

noobs.StartBuffer();
...
noobs.StartRecording(5); // include last 5 seconds of the recording buffer
...
noobs.StopRecording();
```

### Preview
```javascript
const hwnd = this.mainWindow.getNativeWindowHandle();
noobs.InitPreview(hwnd);
noobs.ShowPreview(x, y, width, height); // Use this for moving/resizing
// noobs.HidePreview();
```

See `test.js` for more.

### TypeScript

This package includes TypeScript definitions.

## Linux application integration

Linux capture uses `pipewire-window-capture-source`. The desktop portal lets
the user select a window or monitor. Create it with initial settings, including
any persisted `RestoreToken`, rather than treating it as Windows' window list:

```javascript
const source = noobs.CreateSource('Capture', 'pipewire-window-capture-source', {
  // RestoreToken: savedToken,
});
noobs.AddSourceToScene(source);
```

`GetSourceCaptureState(source)` returns `pending`, `ready`, `cancelled`,
`failed`, or `missing`. Linux portal cancellation/failure comes from the
bundled PipeWire plugin's private per-source state. It is not stored in
capture settings or restore tokens. The Linux workflow rebuilds that plugin
from pinned OBS 32.0.2 sources using `scripts/build_pipewire_capture.py`.
On Linux, portal callbacks are dispatched through a bounded GLib event pump on
Node's event loop. This keeps callbacks serialized with source destruction and
stops the pump on OBS shutdown or environment cleanup.

Linux microphone/output sources use PulseAudio and per-application audio uses
the bundled PipeWire audio plugin. Windows WASAPI source IDs do not work on
Linux. The host needs PipeWire, a working desktop portal/backend, and XWayland.

The runtime layout changed on **both** platforms:

| Contents | Windows | Linux |
| --- | --- | --- |
| Addon | `dist/noobs-win32-x64.node` | `dist/noobs-linux-x64.node` |
| Libraries and helper executables | `dist/bin/win64` | `dist/bin/linux` |
| OBS plugins | `dist/obs-plugins/win64` | `dist/obs-plugins/linux` |

Pass the `dist` directory to `Init`. Unpack the whole `dist` directory from
Electron's ASAR archive, including helper executables and plugin data.

Electron's bundled FFmpeg can conflict with OBS' FFmpeg symbols. Configure
the Linux application launcher **before starting Electron**, using the actual
unpacked package location:

```bash
NOOBS_BIN="$APP_DIR/resources/app.asar.unpacked/node_modules/noobs/dist/bin/linux"
export PATH="$NOOBS_BIN:$PATH"
export LD_LIBRARY_PATH="$NOOBS_BIN${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export LD_PRELOAD="$NOOBS_BIN/libavutil-noobs.so.61 $NOOBS_BIN/libavcodec-noobs.so.63 $NOOBS_BIN/libavformat-noobs.so.63"
exec "$APP_DIR/hinekora-bin" --ozone-platform=x11 "$@"
```

Scope these variables to the application launcher. Changing `LD_PRELOAD` after
Electron has started is too late. Forcing Electron's X11 backend enables OBS
preview rendering under XWayland; capture still uses the Wayland portal.
The FFmpeg binaries currently target the Electron 44-era FFmpeg 9 ABI, so a
new Electron major needs playback/recording checks before adoption.

## Requirements for source builds

- Node.js 24 and npm, Python 3, and a C++ compiler.
- Windows: Visual Studio 2022 or newer with the C++ workload and Windows SDK.
- Linux: X11 development headers and the runtime libraries below.
- A source build creates only the current platform's `dist`; CI combines the
  two native distributions into the release tarball.

## Building from Source

### Windows

```bash
npm ci --ignore-scripts
npm run build     # compile it
```

### Linux

On Ubuntu 24.04:

```bash
sudo apt-get update
sudo apt-get install -y build-essential python3 libx11-dev libxext-dev \
  libjansson4 libpulse0 libxcb-xinput0 libx11-xcb1 libgl1 libegl1 \
  libpipewire-0.3-0 libpci3 libva2 libva-drm2 libva-x11-2 libvdpau1 \
  libvpl2 libluajit-5.1-2 libglib2.0-0t64 libxcb-shape0 libxv1
```

Other distributions need equivalent libraries and glibc 2.38 or newer:

```bash
# Arch/CachyOS
sudo pacman -S libx11 libxext

# Fedora/Bazzite
sudo dnf install libX11-devel libXext-devel

npm ci --ignore-scripts
npm run build     # compile it
```

The pre-built OBS libraries are included in `bin/native/linux/`. If you rebuild those, run `./scripts/isolate_sonames.py` after so they don't clash with the system's. This also normalizes the PipeWire audio plugin's older `libobs.so.0` dependency to `libobs.so.30`, avoiding a second OBS instance when packaging materializes library aliases. Run `python3 scripts/isolate_sonames.py --verify` to check the checked-in binaries (requires `patchelf`).

### Validation and packaging

```bash
npm test             # synthetic loader, packaging and install-hook tests
npm run test:native  # load addon and validate pre-initialization errors
npm pack
npm run test:package # install tarball in a temporary project and run ffmpeg/ffprobe
```

Linux also has a generated-video smoke test. Run it in an isolated virtual
display/session, with `xvfb`, `xauth`, `dbus`, `pipewire`, and Mesa software rendering:

```bash
xvfb-run -a dbus-run-session -- env \
  LIBGL_ALWAYS_SOFTWARE=1 \
  LD_LIBRARY_PATH="$PWD/dist/bin/linux" \
  PATH="$PWD/dist/bin/linux:$PATH" \
  node test/linux-smoke.js
```

The build workflow preserves executable permissions with intermediate tar
archives, then produces one npm tarball containing both platforms. `dist.js`
materializes shared-library aliases because npm excludes symbolic links.
Every successful build of this fork's `main` branch automatically publishes the
combined tarball and `SHA256SUMS` as a GitHub release. Tags and release titles use
`v<package.json version>-linux.<CI build number>`, for example `v0.0.208-linux.2`.
No manual upload or version bump is needed for each commit. Previously published
assets are preserved when a workflow is rerun, and pull requests do not publish.
The build for the current `main` commit is marked Latest so GitHub displays its
version on the repository page. Linux remains experimental, as stated in each
release's notes. This workflow does not publish to npm.

## License

GPL-2.0
