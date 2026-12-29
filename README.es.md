# Cliptomaniac

[English](README.md)

*Clip* + *kleptomaniac*: para quien no puede evitar llevarse los clips. Es una app de escritorio para Windows que pone ventana a [yt-dlp](https://github.com/yt-dlp/yt-dlp). Pegas un enlace, eliges la calidad y descargas, sin escribir comandos.

![Ventana principal](docs/principal-claro.png)

## Qué hace

- Descarga vídeo o solo audio, con el tamaño real de cada calidad antes de empezar.
- Recorta un fragmento sin bajar el vídeo entero.
- Añade subtítulos, carátula y datos, y quita patrocinios.
- Baja listas de reproducción, enteras o solo los vídeos que marques.
- Acepta varios enlaces de una vez. Puedes pausar las descargas y seguir otro día.
- Si ya tienes un vídeo, te lo dice y te ofrece abrirlo.
- Guarda tus ajustes favoritos como perfiles, para usarlos con un clic.
- Puede empezar la cola a una hora y apagar el PC al acabar, con un minuto para cancelarlo.
- Si algo falla, un botón lleva al ajuste que lo arregla.
- Avisa con una notificación de Windows cuando termina cada descarga.
- Reúne todas las opciones de yt-dlp por categorías, con buscador.
- Abre una barra rápida con **Ctrl+Alt+D** desde cualquier programa.
- Avisa cuando copias el enlace de un vídeo, para descargarlo con un clic. Se puede desactivar.
- Recibe vídeos desde el navegador con su extensión.
- Está en español y en inglés, con tema claro, oscuro o el de Windows.

![Ficha de una descarga](docs/ficha-oscuro.png)
![Barra rápida](docs/capsula-oscuro.png)

## Instalar

1. Descarga el instalador de la [última versión](https://github.com/Burgos100/cliptomaniac/releases/latest) y ábrelo.
2. Si ya tienes yt-dlp, elige su carpeta; el instalador lo copia a la de Cliptomaniac, salvo que desmarques la casilla. Si no lo tienes, marca la casilla y el instalador descarga lo necesario de sus páginas oficiales: [yt-dlp](https://github.com/yt-dlp/yt-dlp), [ffmpeg](https://github.com/yt-dlp/FFmpeg-Builds) para crear MP3 y unir vídeo y audio, y [Deno](https://github.com/denoland/deno) para YouTube.

Al abrirse y una vez al día, la app pregunta a GitHub si hay una versión nueva de ella o de yt-dlp. La app se actualiza sola al cerrar la ventana, cuando no hay descargas pendientes, y solo si la versión lleva la firma de Cliptomaniac. Se puede apagar en **Ajustes**, **Actualizaciones**. yt-dlp se actualiza con un botón en esa misma página.

El instalador no lleva un certificado de Windows, que es de pago, así que Windows puede mostrar un aviso de «editor desconocido». Cada instalador lo compila GitHub a partir de este código; puedes ver el proceso en la pestaña Actions.

Requisitos: Windows 10 (1809) u 11 de 64 bits, con WebView2 (Windows 11 ya lo trae).

## Extensión para el navegador

Sirve para Chrome, Edge, Brave y Vivaldi. Se instala desde la app, en **Ajustes**, **Extensión para el navegador**:

1. Abre `chrome://extensions` y activa el modo de desarrollador.
2. En la app, pulsa **Mostrar la carpeta** y arrastra la carpeta `extension` a esa página.

Lee [qué datos usa](PRIVACIDAD.md).

Pulsa su icono para enviar la página que estás viendo, o haz clic derecho en un enlace y elige **Descargar con Cliptomaniac**. Solo lee la dirección de la pestaña cuando la usas, y se la pasa directamente a la app.

## Enlaces copiados

Con **Avisar al copiar** activado, la app mira el texto que copias para reconocer enlaces de YouTube, TikTok, Instagram y otros sitios de vídeo. Lo comprueba en tu PC, no lo guarda, y no se conecta al sitio hasta que pulsas **Elegir calidad**.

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
