// Lo que comparten la ventana principal, la cápsula y la prueba.
export const pedir = (orden, datos) => window.__TAURI__.core.invoke(orden, datos);

// Dibujo propio: [trazo, vidrio, relleno]. El vidrio es la pieza translúcida de detrás; las hojas llevan la esquina cortada del logotipo.
const HOJA = "M3 4h13l5 5v11H3z", DISCO = "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z";
const ICONOS = {
  bajar: ["M12 2v11M6.5 8.500l5.500 5.500 5.500-5.500", "M2.500 13h4.500l2.500 4h5l2.500-4h4.500v8h-19z"], hecho: ["M4 12.500l5.500 5.500L20 6.500"], terminadas: ["M7.500 12.500l3.500 3.500 6-6.500", HOJA],
  ajustes: ["", "M2.500 6h19v2.500h-19zM2.500 15.500h19V18h-19z", "M13.500 3.500h4.500v7.500h-4.500zM6 13h4.500v7.500H6z"], tuerca: ["M12 8.500a3.500 3.500 0 1 0 0 7a3.500 3.500 0 0 0 0-7z", "M12 1.500l9 5.250v10.500l-9 5.250-9-5.250V6.750z"],
  novedad: ["M12 17.500V8M7.500 12L12 7.500l4.500 4.500", DISCO], buscar: ["M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 0 0 0-13zM15.500 15.500L21 21", "M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 0 0 0-13z"],
  pausa: ["", "", "M6 5h4v14H6zM14 5h4v14h-4z"], seguir: ["", "", "M7 4l13 8-13 8z"], cerrar: ["M6 6l12 12M18 6L6 18"], repetir: ["M20 12a8 8 0 1 1-2.500-5.800M20.500 2.500V8H15"], volver: ["M15 5l-7 7 7 7"], fuera: ["M9 6h9v9M18 6L6 18"],
  carpeta: ["", "M3 4h7l2.500 3H21v4H3z", "M3 11h18v9H3z"], video: ["", HOJA, "M9 8l7.500 4.500L9 17z"], musica: ["M9 18V6l10-2.500V15.500", "M9 6l10-2.500v5L9 11z", "M6.500 15.500a2.800 2.500 0 1 0 0 5a2.800 2.500 0 0 0 0-5zM16.500 13a2.800 2.500 0 1 0 0 5a2.800 2.500 0 0 0 0-5z"],
  texto: ["M6 12.500h3M11 12.500h7M6 16.500h7M15 16.500h3", HOJA], lista: ["M10 6h11M10 12h11M10 18h11", "M3 4h4v4H3zM3 10h4v4H3zM3 16h4v4H3z"], registro: ["M8 10h5M8 14h8M8 18h8", "M4.500 2H14l5.500 5.500V22h-15z"],
  red: ["M3 12h18M12 3c-5 5.500-5 12.500 0 18M12 3c5 5.500 5 12.500 0 18", DISCO], llave: ["M8 11.500a4.500 4.500 0 1 0 0 9a4.500 4.500 0 0 0 0-9zM11.500 12.500L20 4M15.500 8.500l3.500 3.500", "M8 11.500a4.500 4.500 0 1 0 0 9a4.500 4.500 0 0 0 0-9z"],
  tijera: ["M5.500 3l10 12.500M18.500 3l-10 12.500M6 14.500a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM18 14.500a3 3 0 1 0 0 6a3 3 0 0 0 0-6z", "M6 14.500a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM18 14.500a3 3 0 1 0 0 6a3 3 0 0 0 0-6z"],
  velocidad: ["M12 17l5-7M7 21h10", "M3 18a9.500 9.500 0 1 1 18 0z"], escudo: ["M8 12h8", "M12 2l8.500 3v6.500c0 5-3.500 8.500-8.500 10.500c-5-2-8.500-5.500-8.500-10.500V5z"], foto: ["", HOJA, "M3 20l6.500-8 4 4.500 2.500-2.500 5 6zM7 7.500h3v3H7z"],
  enlace: ["M10 7H7.500a5 5 0 0 0 0 10H10M14 7h2.500a5 5 0 0 1 0 10H14M8 12h8", "M7.500 7h9a5 5 0 0 1 0 10h-9a5 5 0 0 1 0-10z"], extension: ["M12 10v7M8.500 13.500L12 17l3.500-3.500", "M3 7.500h18V21H3z", "M3 3h18v4.500H3z"],
  portapapeles: ["M8.500 11h7M8.500 15.500h4.500", "M4.500 4h15v18h-15z", "M8.500 2h7v5h-7z"], teclado: ["M8 15.500h8", "M2 5h20v14H2z", "M5.500 8.500H8V11H5.500zM10.750 8.500h2.500V11h-2.500zM16 8.500h2.500V11H16z"], info: ["M12 11v6", DISCO, "M10.900 6.500h2.200v2.200h-2.200z"],
};
export function icono(nombre, lado = 20) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), [trazo, vidrio, relleno] = ICONOS[nombre];
  for (const [k, v] of Object.entries({ class: "i", width: lado, height: lado, viewBox: "0 0 24 24", "aria-hidden": "true" })) s.setAttribute(k, v);
  for (const [clase, d] of [["vidrio", vidrio], ["relleno", relleno], ["trazo", trazo]]) if (d) {
    const p = document.createElementNS(s.namespaceURI, "path");
    p.setAttribute("class", clase);
    p.setAttribute("d", d);
    s.append(p);
  }
  return s;
}
/** Rellena los <… data-i="nombre"> escritos en el HTML. */
export const ponerIconos = () => document.querySelectorAll("[data-i]").forEach(e => e.prepend(icono(e.dataset.i, e.dataset.lado || 20)));

/** crear("button", { className, onclick, "aria-label": … }, hijos…) */
export function crear(etiqueta, props = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) k.includes("-") || k === "role" ? e.setAttribute(k, v) : (e[k] = v);
  e.append(...hijos);
  return e;
}
export function portada(url) {
  const i = crear("img", { className: "portada", alt: "", referrerPolicy: "no-referrer", draggable: false });
  cambiarPortada(i, url);
  return i;
}
const VACIA = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
export function cambiarPortada(img, url) {
  url = (url || "").replace(/^http:/, "https:");
  if (img.dataset.url === url) return;
  img.dataset.url = url;
  img.onerror = () => { img.onerror = null; img.src = VACIA; };
  img.src = url || VACIA;
}

export const tam = b => b >= 1e9 ? (b / 1e9).toFixed(2).replace(".", ",") + " GB" : b >= 1e7 ? Math.round(b / 1e6) + " MB" : b >= 1e6 ? (b / 1e6).toFixed(1).replace(".", ",") + " MB" : Math.round(b / 1e3) + " KB";
export function tiempo(s) {
  s = Math.round(s);
  const dos = n => String(n).padStart(2, "0"), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return h ? `${h}:${dos(m)}:${dos(s % 60)}` : `${m}:${dos(s % 60)}`;
}
export const quedan = s => s >= 3600 ? `quedan ${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min` : s >= 60 ? `quedan ${Math.round(s / 60)} min` : `quedan ${Math.ceil(s)} s`;
export function leerTiempo(t) {
  if (!/^\d+(:\d{1,2}){0,2}$/.test(t.trim())) return null;
  return t.trim().split(":").reduce((a, n) => a * 60 + +n, 0);
}
export const nombreAltura = h => h >= 4320 ? "8K" : h >= 2160 ? "4K" : h + "p";

// ---------- Preferencias: las comparten las dos ventanas ----------
const INICIALES = { tema: "", avisar: true, tipo: "video", altura: 1080, contenedor: "mp4", audio: "mp3", subs: false, caratula: true, patrocinios: false, carpetas: {}, elegidas: {} };
export const leerPrefs = () => ({ ...INICIALES, ...JSON.parse(localStorage.getItem("prefs") || "{}") });
const SECRETA = /^--(password|video-password|ap-password|twofactor|client-certificate-password)$/;
export const esSecreta = flag => SECRETA.test(flag);
export function guardarPrefs(p) {
  const elegidas = Object.fromEntries(Object.entries(p.elegidas).filter(([f]) => !esSecreta(f)));
  localStorage.setItem("prefs", JSON.stringify({ ...p, elegidas }));
}

// ---------- De lo elegido en pantalla a argumentos de yt-dlp ----------
function deOpciones(elegidas, nombre = f => f) {
  const args = [];
  // Las negativas van primero: --no-js-runtimes borraría un --js-runtimes anterior
  for (const f of Object.keys(elegidas).sort((a, b) => b.startsWith("--no-") - a.startsWith("--no-")))
    for (const g of elegidas[f]) {
      if (g.includes("")) throw new Error(`Falta rellenar una casilla en «${nombre(f)}».`);
      args.push(f, ...g.map(v => v === '""' ? "" : v));
    }
  return args;
}
/** [1, 2, 3, 7] pasa a "1-3,7" */
export function rangos(numeros) {
  const r = [];
  for (const n of numeros) r.at(-1)?.[1] === n - 1 ? (r.at(-1)[1] = n) : r.push([n, n]);
  return r.map(([a, b]) => a === b ? a : `${a}-${b}`).join();
}
/** d: tipo, altura (0 = la mejor), contenedor, audio, subs (idiomas), caratula, patrocinios, tramo [desde, hasta], lista, elegidos (números de la lista) */
export function argumentos(d, elegidas, nombre) {
  const args = [];
  if (d.tipo === "video") {
    const orden = [d.altura ? "res:" + d.altura : "res"];
    if (d.tramo) orden.push("proto:m3u8"); // por segmentos solo se baja el trozo; de un archivo único, ffmpeg se atasca en YouTube
    if (d.contenedor === "mp4") orden.push("vcodec:h264", "acodec:aac");
    args.push("-S", orden.join());
    if (d.contenedor) args.push("--merge-output-format", d.contenedor, "--remux-video", d.contenedor);
    if (d.subs) args.push(d.subs.automaticos ? "--write-auto-subs" : "--write-subs", "--sub-langs", d.subs.idiomas.join(), "--embed-subs");
  } else args.push("-f", "ba/b", ...(d.tramo ? ["-S", "proto:m3u8"] : []), "-x", "--audio-format", d.audio, "--audio-quality", "0");
  if (d.caratula) args.push("--embed-thumbnail", "--embed-metadata");
  if (d.patrocinios) args.push("--sponsorblock-remove", "sponsor");
  if (d.lista !== undefined) args.push(d.lista ? "--yes-playlist" : "--no-playlist");
  // Un fragmento a medias no se puede continuar: se empieza de cero
  if (d.tramo) args.push("--download-sections", `*${d.tramo[0]}-${d.tramo[1]}`, "--force-overwrites");
  // Con la calidad y el tramo en el nombre, yt-dlp no confunde una descarga con otra del mismo vídeo
  const trozo = d.tramo ? ` ${d.tramo.map(tiempo).join("-").replaceAll(":", ".")}` : "";
  args.push("-o", `%(title)s [%(id)s]${d.tipo === "video" ? "%(height& {}p|)s" : ""}${trozo}.%(ext)s`);
  // Lo marcado en la lista va al final, para que mande sobre lo puesto en Ajustes
  return [...args, ...deOpciones(elegidas, nombre), ...(d.elegidos ? ["--playlist-items", rangos(d.elegidos)] : [])];
}
export const describir = d => d.tipo === "audio" ? "Audio " + (d.audio === "best" ? "original" : d.audio.toUpperCase())
  : `Vídeo ${d.contenedor.toUpperCase()}`.trim() + (d.altura ? ` en ${nombreAltura(d.altura)}` : "");

/** Para analizar un enlace solo sirven las opciones de cuenta y conexión. */
const DE_CONEXION = /^--(cookies|username|password|twofactor|video-password|netrc|ap-|client-cert|proxy|socket|source-address|impersonate|force-ipv|geo|xff|extractor-args|add-headers|no-check-cert|legacy|js-runtimes|no-js|plugin-dirs|remote-comp)/;
export const analizar = (url, elegidas, entera) =>
  pedir("analizar", { url, args: [...deOpciones(Object.fromEntries(Object.entries(elegidas).filter(([f]) => DE_CONEXION.test(f)))), ...(entera ? ["--yes-playlist"] : [])] });

/** Subtítulos en español: los del autor si existen y, si no, los automáticos. */
export function subtitulos(info) {
  const es = l => l.filter(i => /^es(-|$)/.test(i));
  const propios = es(info.subs), automaticos = info.autosubs.filter(i => i === "es" || i === "es-orig");
  return propios.length ? { idiomas: propios } : automaticos.length ? { idiomas: automaticos.slice(-1), automaticos: true } : null;
}
export const separarEnlaces = t => {
  const u = new Set(t.split(/\s+/).map(x => x.replace(/[,;]+$/, "")).filter(x => /^https?:\/\/./.test(x)));
  return u.size ? [...u] : t.trim() ? [t.trim()] : [];
};
/** Una casilla de una línea junta lo copiado en varias: se separa con espacios. */
export function pegarVarios(e) {
  const t = e.clipboardData.getData("text").trim(), i = e.target;
  if (!/\n/.test(t)) return;
  e.preventDefault();
  i.setRangeText(t.replace(/\s+/g, " "), i.selectionStart, i.selectionEnd, "end");
  i.dispatchEvent(new Event("input"));
}
/** Lo elegido la última vez, para descargar sin analizar antes. */
export const rapida = prefs => ({ ...prefs, subs: prefs.subs && { idiomas: ["es", "es-.*"] } });
export const carpetaDe = (prefs, tipo, base) => prefs.carpetas[tipo] || base[tipo];

const ERRORES = [
  [/no such option/, "Tu yt-dlp es demasiado antiguo. Pulsa Actualizaciones y actualízalo"],
  [/HTTP Error 403/, "El sitio ha rechazado la descarga. Prueba otra vez en un rato o busca una actualización de yt-dlp"],
  [/HTTP Error 429/, "El sitio pide una pausa por demasiadas descargas. Prueba más tarde"],
  [/confirm you.re not a bot|Sign in|log ?in|cookies/i, "El sitio pide iniciar sesión. Elige tu navegador en Ajustes, Cuentas, «Usar la sesión de tu navegador»"],
  [/private/i, "El vídeo es privado"],
  [/not available in your country|geo.?restrict/i, "El vídeo no está disponible en tu país"],
  [/unavailable|not available|removed|does not exist|HTTP Error 404/i, "El vídeo ya no está disponible"],
  [/Unsupported URL|is not a valid URL/, "Este enlace no es compatible"],
  [/getaddrinfo|timed out|Unable to connect|Connection/i, "No hay conexión con el sitio. Revisa tu internet y reintenta"],
  [/No space left|Errno 28/, "No queda espacio en el disco"],
];
/** Mensaje en español para los fallos habituales; el resto se enseña tal cual. */
export const explicar = e => (ERRORES.find(([r]) => r.test(e)) || [0, e])[1];
export const nombreSitio = s => s === "Youtube" ? "YouTube" : s;

export function detalleEstado(t) {
  if (t.estado === "cola") return "En cola";
  if (t.estado === "preparando") return "Preparando";
  if (t.estado === "procesando") return "Terminando el archivo";
  const parte = t.total ? Math.floor(t.descargado / t.total * 100) : 0;
  if (t.estado === "pausada") return parte ? `En pausa al ${parte} %` : "En pausa";
  const partes = [t.total ? `${tam(t.descargado)} de ${tam(t.total)}` : "Descargando"];
  if (t.velocidad) partes.push(tam(t.velocidad) + " por segundo", quedan(t.restante));
  return partes.join(", ");
}
