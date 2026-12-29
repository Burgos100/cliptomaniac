// Lo que comparten la ventana principal, la cápsula y la prueba.
import INGLES from "./ingles.js";

const INICIALES = { idioma: "", tema: "", avisar: true, autoactualizar: true, simultaneas: 3, tipo: "video", altura: 1080, contenedor: "mp4", audio: "mp3", subs: false, caratula: true, patrocinios: false, carpetas: {}, elegidas: {}, perfiles: [] };
export function leerPrefs() {
  const p = JSON.parse(localStorage.getItem("prefs") || "null");
  return { ...INICIALES, ...(p && { idioma: "es" }), ...p }; // hasta la 1.5 la app solo hablaba español: a quien ya la usaba no se le cambia
}
export const idiomaDe = p => p.idioma || (/^es/i.test(navigator.language) ? "es" : "en");
export const idioma = typeof document === "undefined" ? "es" : idiomaDe(leerPrefs()); // sin página es la prueba, con Node
/** El texto en el idioma elegido. El español es la clave; {0}, {1}… se cambian por los demás argumentos. */
export const T = (texto, ...v) => (idioma === "en" && INGLES[texto] || texto).replace(/\{(\d)\}/g, (_, n) => v[n]);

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
  portapapeles: ["M8.500 11h7M8.500 15.500h4.500", "M4.500 4h15v18h-15z", "M8.500 2h7v5h-7z"], teclado: ["M8 15.500h8", "M2 5h20v14H2z", "M5.500 8.500H8V11H5.500zM10.750 8.500h2.500V11h-2.500zM16 8.500h2.500V11H16z"], reloj: ["M12 7v5.500l4 2.500", DISCO], info: ["M12 11v6", DISCO, "M10.900 6.500h2.200v2.200h-2.200z"],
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
/** Rellena los <… data-i="nombre"> escritos en el HTML y traduce sus textos. */
export function prepararPagina() {
  document.documentElement.lang = idioma;
  const textos = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  while (textos.nextNode()) { const n = textos.currentNode, t = n.data.trim(); if (t) n.data = n.data.replace(t, () => T(t)); }
  for (const a of ["title", "aria-label", "placeholder"]) document.querySelectorAll(`[${a}]`).forEach(e => e.setAttribute(a, T(e.getAttribute(a))));
  document.querySelectorAll("[data-i]").forEach(e => e.prepend(icono(e.dataset.i, e.dataset.lado || 20)));
}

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

const decimal = n => idioma === "es" ? n.replace(".", ",") : n;
export const tam = b => b >= 1e9 ? decimal((b / 1e9).toFixed(2)) + " GB" : b >= 1e7 ? Math.round(b / 1e6) + " MB" : b >= 1e6 ? decimal((b / 1e6).toFixed(1)) + " MB" : Math.round(b / 1e3) + " KB";
export function tiempo(s) {
  s = Math.round(s);
  const dos = n => String(n).padStart(2, "0"), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return h ? `${h}:${dos(m)}:${dos(s % 60)}` : `${m}:${dos(s % 60)}`;
}
export const quedan = s => s >= 3600 ? T("quedan {0} h {1} min", Math.floor(s / 3600), Math.floor(s % 3600 / 60)) : s >= 60 ? T("quedan {0} min", Math.round(s / 60)) : T("quedan {0} s", Math.ceil(s));
export function leerTiempo(t) {
  if (!/^\d+(:\d{1,2}){0,2}$/.test(t.trim())) return null;
  return t.trim().split(":").reduce((a, n) => a * 60 + +n, 0);
}
export const nombreAltura = h => h >= 4320 ? "8K" : h >= 2160 ? "4K" : h + "p";

// ---------- Preferencias: las comparten las dos ventanas ----------
const SECRETA = /^--(password|video-password|ap-password|twofactor|client-certificate-password)$/;
export const esSecreta = flag => SECRETA.test(flag);
export function guardarPrefs(p) {
  const elegidas = Object.fromEntries(Object.entries(p.elegidas).filter(([f]) => !esSecreta(f)));
  localStorage.setItem("prefs", JSON.stringify({ ...p, elegidas }));
}

// ---------- Perfiles: un clic cambia varias preferencias ----------
const DE_SERIE = [
  { nombre: T("Máxima calidad"), d: { tipo: "video", altura: 0 } },
  { nombre: T("Para el móvil"), d: { tipo: "video", altura: 720 } },
  { nombre: T("Música en MP3"), d: { tipo: "audio", audio: "mp3" } },
];
export const cumple = (p, d) => Object.entries(d).every(([k, v]) => p[k] === v);
export const comoPerfil = p => ({ tipo: p.tipo, ...(p.tipo === "video" ? { altura: p.altura, subs: !!p.subs } : { audio: p.audio }), caratula: p.caratula, patrocinios: p.patrocinios });
export const hayPerfil = p => [...DE_SERIE, ...p.perfiles].some(x => cumple(p, x.d));
export const botonesPerfil = (prefs, puesto, elegir) => [...DE_SERIE, ...prefs.perfiles].map(({ nombre, d }) =>
  crear("button", { type: "button", className: "perfil", "aria-pressed": puesto(d), textContent: nombre, onclick: () => elegir(d) }));

// ---------- De lo elegido en pantalla a argumentos de yt-dlp ----------
function deOpciones(elegidas, nombre = f => f) {
  const args = [];
  // Las negativas van primero: --no-js-runtimes borraría un --js-runtimes anterior
  for (const f of Object.keys(elegidas).sort((a, b) => b.startsWith("--no-") - a.startsWith("--no-")))
    for (const g of elegidas[f]) {
      if (g.includes("")) throw new Error(T("Falta rellenar una casilla en «{0}».", nombre(f)));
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
/** d: tipo, altura (0 = la mejor), contenedor, audio, subs (idiomas), caratula, patrocinios, tramo [desde, hasta], lista, elegidos (números de la lista), deNuevo (sustituye el archivo que ya se tiene) */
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
  else if (d.deNuevo) args.push("--force-overwrites");
  // Con la calidad y el tramo en el nombre, yt-dlp no confunde una descarga con otra del mismo vídeo
  const trozo = d.tramo ? ` ${d.tramo.map(tiempo).join("-").replaceAll(":", ".")}` : "";
  args.push("-o", `%(title)s [%(id)s]${d.tipo === "video" ? "%(height& {}p|)s" : ""}${trozo}.%(ext)s`);
  // Lo marcado en la lista va al final, para que mande sobre lo puesto en Ajustes
  return [...args, ...deOpciones(elegidas, nombre), ...(d.elegidos ? ["--playlist-items", rangos(d.elegidos)] : [])];
}
export const describir = d => d.tipo === "audio" ? d.audio === "best" ? T("Audio original") : "Audio " + d.audio.toUpperCase()
  : d.altura ? T("Vídeo {0} en {1}", d.contenedor.toUpperCase(), nombreAltura(d.altura)) : T("Vídeo {0}", d.contenedor.toUpperCase());

/** Para analizar un enlace solo sirven las opciones de cuenta y conexión. */
const DE_CONEXION = /^--(cookies|username|password|twofactor|video-password|netrc|ap-|client-cert|proxy|socket|source-address|impersonate|force-ipv|geo|xff|extractor-args|add-headers|no-check-cert|legacy|js-runtimes|no-js|plugin-dirs|remote-comp)/;
export const conexion = elegidas => deOpciones(Object.fromEntries(Object.entries(elegidas).filter(([f]) => DE_CONEXION.test(f))));
export const analizar = (url, elegidas, entera) => pedir("analizar", { url, args: [...conexion(elegidas), ...(entera ? ["--yes-playlist"] : [])] });

/** Subtítulos en el idioma de la app: los del autor si existen y, si no, los automáticos. */
export const SUBS = { idiomas: [idioma, idioma + "-.*"] };
export function subtitulos(info) {
  const propios = info.subs.filter(i => i === idioma || i.startsWith(idioma + "-")), automaticos = info.autosubs.filter(i => i === idioma || i === idioma + "-orig");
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
export const rapida = prefs => ({ ...prefs, subs: prefs.subs && SUBS });
export const carpetaDe = (prefs, tipo, base) => prefs.carpetas[tipo] || base[tipo];

// ---------- Repetidos ----------
/** Por cada enlace, null, { titulo, archivo } si ya se tiene o { titulo, curso } si está en la lista. Una lista de reproducción puede traer vídeos nuevos: no se mira, salvo que solo se vaya a bajar el vídeo. */
export async function repetidos(enlaces, prefs, base, soloVideo) {
  const r = await pedir("repetidos", { enlaces, audio: prefs.tipo === "audio", carpeta: carpetaDe(prefs, prefs.tipo, base) }).catch(() => null) || [];
  return enlaces.map((e, i) => !soloVideo && /[?&]list=/.test(e.url) ? null : r[i] || null);
}
/** quitar(enlaces que quedan): solo hace falta si puede haber varios. */
export function tiraRepetidos(lista, urls, quitar) {
  const cuantos = lista.filter(Boolean).length, r = lista[0];
  if (!cuantos) return [];
  const texto = crear("span", { textContent: urls.length > 1 ? T("{0} de {1} enlaces ya están descargados o en la lista.", cuantos, urls.length) : r.curso ? T("Ya está en la lista de descargas: {0}", r.titulo) : T("Ya lo tienes: {0}", r.titulo) });
  return [texto, ...(urls.length > 1 ? [crear("button", { type: "button", className: "texto", textContent: T("Quitar los repetidos"), onclick: () => quitar(urls.filter((_, i) => !lista[i])) })]
    : r.archivo ? [crear("button", { type: "button", className: "texto", textContent: T("Abrir"), onclick: () => pedir("abrir_archivo", { ruta: r.archivo }).catch(e => { texto.textContent = e; }) })] : [])];
}

// [fallo, explicación, botón que lo arregla, adónde lleva: una página de Ajustes o una opción]
const ERRORES = [
  [/no such option/, T("Tu yt-dlp es demasiado antiguo. Actualízalo y reintenta"), T("Actualizar yt-dlp"), "novedades"],
  [/HTTP Error 403|unable to extract|nsig extraction/i, T("El sitio ha rechazado la descarga. Reintenta en un rato o busca una actualización de yt-dlp"), T("Buscar actualizaciones"), "novedades"],
  [/HTTP Error 429/, T("El sitio pide una pausa por demasiadas descargas. Prueba más tarde")],
  [/cookie database|decrypt|DPAPI|could not find \w+ cookies/i, T("No se puede leer la sesión de ese navegador. Ciérralo del todo o elige otro: Firefox es el que menos falla"), T("Elegir otro navegador"), "--cookies-from-browser"],
  [/confirm you.re not a bot|Sign in|log ?in|cookies/i, T("El sitio pide iniciar sesión. Elige el navegador donde ya la tengas iniciada y reintenta"), T("Elegir el navegador"), "--cookies-from-browser"],
  [/private/i, T("El vídeo es privado. Si tu cuenta puede verlo, elige el navegador donde tengas la sesión iniciada"), T("Elegir el navegador"), "--cookies-from-browser"],
  [/not available in your country|geo.?restrict/i, T("El vídeo no está disponible en tu país"), T("Simular otro país"), "--xff"],
  [/unavailable|not available|removed|does not exist|HTTP Error 404/i, T("El vídeo ya no está disponible")],
  [/Unsupported URL|is not a valid URL/, T("Este enlace no es compatible")],
  [/getaddrinfo|timed out|Unable to connect|Connection/i, T("No hay conexión con el sitio. Revisa tu internet y reintenta")],
  [/No space left|Errno 28/, T("No queda espacio en el disco. Libera espacio o guarda en otro sitio"), T("Elegir otra carpeta"), "carpetas"],
  [/ffmpeg.*not (found|installed)|ffprobe.*not found/i, T("Falta ffmpeg, que une el vídeo con el audio. Ponlo en la carpeta de yt-dlp o abre otra vez el instalador"), T("Ver la carpeta de yt-dlp"), "general"],
];
const fallo = e => ERRORES.find(([r]) => r.test(e)) || [0, e];
/** Mensaje claro para los fallos habituales; el resto se enseña tal cual. */
export const explicar = e => fallo(e)[1];
/** [texto del botón, destino], o nada si no hay un ajuste que lo resuelva. */
export const solucion = e => fallo(e).slice(2);
export const nombreSitio = s => s === "Youtube" ? "YouTube" : s;

export function detalleEstado(t) {
  if (t.estado === "cola") return T("En cola");
  if (t.estado === "preparando") return T("Preparando");
  if (t.estado === "procesando") return T("Terminando el archivo");
  const parte = t.total ? Math.floor(t.descargado / t.total * 100) : 0;
  if (t.estado === "pausada") return parte ? T("En pausa al {0} %", parte) : T("En pausa");
  const partes = [t.total ? T("{0} de {1}", tam(t.descargado), tam(t.total)) : T("Descargando")];
  if (t.velocidad) partes.push(T("{0} por segundo", tam(t.velocidad)), quedan(t.restante));
  return partes.join(", ");
}
