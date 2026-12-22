# Cliptomaniac

*Clip* + *kleptomaniac*: para quien no puede evitar llevarse los clips. Es una app de escritorio para Windows que pone ventana a [yt-dlp](https://github.com/yt-dlp/yt-dlp). Pegas un enlace, eliges la calidad y descargas, sin escribir comandos.

![Ventana principal](docs/principal-claro.png)

## Qué hace

- Descarga vídeo o solo audio, con el tamaño real de cada calidad antes de empezar.
- Recorta un fragmento sin bajar el vídeo entero.
- Añade subtítulos en español, carátula y datos, y quita patrocinios.
- Baja listas de reproducción y varias descargas a la vez. Puedes pausarlas y seguir otro día.
- Reúne todas las opciones de yt-dlp por categorías, con buscador y en español.
- Abre una barra rápida con **Ctrl+Alt+D** desde cualquier programa.
- Tiene tema claro, oscuro o el de Windows.

![Ficha de una descarga](docs/ficha-oscuro.png)
![Barra rápida](docs/capsula-oscuro.png)

## Instalar

1. Descarga [yt-dlp.exe](https://github.com/yt-dlp/yt-dlp/releases/latest) y guárdalo en una carpeta. Pon ahí también `ffmpeg.exe` y `ffprobe.exe` ([compilaciones de yt-dlp](https://github.com/yt-dlp/FFmpeg-Builds/releases/latest)): hacen falta para crear MP3 y unir vídeo y audio.
2. Descarga el instalador de la [última versión](https://github.com/Burgos100/cliptomaniac/releases/latest) y ábrelo.
3. Cuando pregunte dónde tienes yt-dlp, elige esa carpeta. Después puedes cambiarla desde la app.

El instalador no está firmado, así que Windows puede mostrar un aviso de «editor desconocido». Cada instalador lo compila GitHub a partir de este código; puedes ver el proceso en la pestaña Actions.

Para YouTube, yt-dlp necesita [Deno](https://deno.com) o [Node.js](https://nodejs.org) instalado.

Requisitos: Windows 10 (1809) u 11 de 64 bits, con WebView2 (Windows 11 ya lo trae).

## Compilar

Con [Rust](https://rustup.rs) y las herramientas de C++ de Visual Studio:

```powershell
cargo build --release
cargo test --release
node prueba.mjs "C:\carpeta\yt-dlp.exe"
```

El programa queda en `target\release`. `prueba.mjs` comprueba que todas las opciones de tu yt-dlp aparecen en la interfaz. El instalador se crea con [Inno Setup](https://jrsoftware.org/isinfo.php) e `instalador.iss`.

Está hecho con [Tauri](https://tauri.app). La interfaz es HTML, CSS y JavaScript sin dependencias, en `ui/`; el motor de descargas está en `src/motor.rs`.

## Aviso

Este proyecto no pertenece a yt-dlp ni a los sitios de los que descarga. Descarga solo contenido que tengas derecho a guardar.

## Licencia

[MIT](LICENSE).
