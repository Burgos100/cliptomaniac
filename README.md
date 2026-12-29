# Cliptomaniac

[Español](README.es.md)

*Clip* + *kleptomaniac*: for people who can't help taking the clips home. It's a Windows desktop app that puts a window on [yt-dlp](https://github.com/yt-dlp/yt-dlp). Paste a link, choose the quality and download, without typing commands.

![Main window](docs/en/principal-claro.png)

## What it does

- Downloads video or just the audio, showing the real size of each quality before you start.
- Cuts out a clip without downloading the whole video.
- Adds subtitles, cover art and details, and removes sponsors.
- Downloads playlists, whole or only the videos you tick.
- Takes several links at once. You can pause downloads and carry on another day.
- Tells you when you already have a video, and offers to open it.
- Keeps your favourite settings as profiles, one click away.
- Can start the queue at a set time and shut down the PC when it's done, with a minute to cancel.
- When something fails, a button takes you to the setting that fixes it.
- Shows a Windows notification when each download finishes.
- Brings together every yt-dlp option by category, with search.
- Opens a quick bar with **Ctrl+Alt+D** from any program.
- Notices when you copy a video link, so you can download it with one click. You can turn this off.
- Receives videos from the browser with its extension.
- Speaks English and Spanish, with a light, dark or Windows theme.

![Download details](docs/en/ficha-oscuro.png)
![Quick bar](docs/en/capsula-oscuro.png)

## Install

1. Download the installer of the [latest version](https://github.com/Burgos100/cliptomaniac/releases/latest) and open it.
2. If you already have yt-dlp, choose its folder; the installer copies it to the Cliptomaniac folder unless you untick the box. If you don't have it, tick the box and the installer downloads what's needed from the official pages: [yt-dlp](https://github.com/yt-dlp/yt-dlp), [ffmpeg](https://github.com/yt-dlp/FFmpeg-Builds) to create MP3s and join video and audio, and [Deno](https://github.com/denoland/deno) for YouTube.

When it opens and once a day, the app asks GitHub whether there is a new version of itself or of yt-dlp. The app updates itself after you close the window, when no downloads are pending, and only if the version is signed by Cliptomaniac. You can turn this off in **Settings**, **Updates**. yt-dlp updates with a button on that same page.

The installer doesn't have a paid Windows certificate, so Windows may show an "unknown publisher" warning. GitHub builds every installer from this code; you can see the process in the Actions tab.

Requirements: 64-bit Windows 10 (1809) or 11, with WebView2 (Windows 11 includes it).

## Browser extension

It works with Chrome, Edge, Brave and Vivaldi. Install it from the app, in **Settings**, **Browser extension**:

1. Open `chrome://extensions` and turn on developer mode.
2. In the app, click **Show the folder** and drag the `extension` folder onto that page.

Read [what data it uses](PRIVACY.md).

Click its icon to send the page you're watching, or right-click a link and choose **Download with Cliptomaniac**. It only reads the tab's address when you use it, and passes it straight to the app.

## Copied links

With **Notice copied links** turned on, the app looks at the text you copy to recognise links from YouTube, TikTok, Instagram and other video sites. It checks on your PC, doesn't store the text, and doesn't connect to the site until you click **Choose quality**.

## Build

With [Rust](https://rustup.rs) and the Visual Studio C++ tools:

```powershell
cargo build --release
cargo test --release
node prueba.mjs "C:\folder\yt-dlp.exe"
```

The program ends up in `target\release`. `prueba.mjs` checks that every option of your yt-dlp appears in the interface and that every text is translated. The installer is created with [Inno Setup](https://jrsoftware.org/isinfo.php) and `instalador.iss`.

It's made with [Tauri](https://tauri.app). The interface is HTML, CSS and JavaScript with no dependencies, in `ui/`; the download engine is in `src/motor.rs`. The code is written in Spanish; English texts are in `ui/ingles.js`.

## Notice

This project is not affiliated with yt-dlp or with the sites it downloads from. Only download content you have the right to keep.

## License

[MIT](LICENSE).
