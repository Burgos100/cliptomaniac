// Lo que comparten la ventana principal, la cápsula y la prueba.
export const pedir = (orden, datos) => window.__TAURI__.core.invoke(orden, datos);

const ICONOS = {
  bajar: "M12 4v11M7 11l5 5 5-5M5 20h14", hecho: "M5 12.5l4.5 4.5L19 7.5", ajustes: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  buscar: "M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M16 16l4.5 4.5", pausa: "M9 6v12M15 6v12", seguir: "M8 5.5l10.5 6.5L8 18.5z", cerrar: "M7 7l10 10M17 7L7 17",
  menos: "M6 12h12", mas: "M12 6v12M6 12h12", repetir: "M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4", volver: "M15 5l-7 7 7 7", abajo: "M6 9l6 6 6-6",
  carpeta: "M3.5 7.500a2 2 0 0 1 2-2h4l2 2.500h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z", video: "M4 6.500h16v11H4zM10.500 9.500l4 2.500-4 2.500z",
  musica: "M9 17.500V6l10-2v11.500M9 17.500a2.500 2 0 1 1-5 0a2.500 2 0 0 1 5 0M19 15.500a2.500 2 0 1 1-5 0a2.500 2 0 0 1 5 0",
  texto: "M4 5.500h16v13H4zM7 11h4M13 11h4M7 14.500h7", lista: "M5 7h14M5 12h14M5 17h8", registro: "M6 4h12v16H6zM9 9h6M9 12.500h6M9 16h3",
  red: "M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16M4 12h16M12 4c-5 5-5 11 0 16M12 4c5 5 5 11 0 16", llave: "M8 11a4 4 0 1 0 0 8a4 4 0 0 0 0-8M11 12.500l8-8M16 7.500l2.500 2.500",
  tijera: "M6 5l12 11M18 5L6 16M6 15.500a2.200 2.200 0 1 0 0 4.400a2.200 2.200 0 0 0 0-4.400M18 15.500a2.200 2.200 0 1 0 0 4.400a2.200 2.200 0 0 0 0-4.400",
  velocidad: "M4.500 17a8.500 8.500 0 1 1 15 0M12 14l4-5", escudo: "M12 4l7 2.500v5c0 4.500-3 7.500-7 8.500c-4-1-7-4-7-8.500v-5z",
  foto: "M4 5.500h16v13H4zM4 16l5-5 4 4 2.500-2.500L20 16", enlace: "M10 14l4-4M8.500 11.500l-2 2a3.500 3.500 0 0 0 5 5l2-2M15.500 12.500l2-2a3.500 3.500 0 0 0-5-5l-2 2",
};
export function icono(nombre, lado = 20) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [k, v] of Object.entries({ class: "i", width: lado, height: lado, viewBox: "0 0 24 24", "aria-hidden": "true" })) s.setAttribute(k, v);
  const p = document.createElementNS(s.namespaceURI, "path");
  p.setAttribute("d", ICONOS[nombre]);
  s.append(p);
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
  // Lo marcado en la lista va al final, para que mande sobre lo puesto en Opciones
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
  [/HTTP Error 403/, "El sitio ha rechazado la descarga. Prueba otra vez en un rato o busca una actualización de yt-dlp"],
  [/HTTP Error 429/, "El sitio pide una pausa por demasiadas descargas. Prueba más tarde"],
  [/confirm you.re not a bot|Sign in|log ?in|cookies/i, "El sitio pide iniciar sesión. Elige tu navegador en Opciones, Cuentas, «Usar la sesión de tu navegador»"],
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
