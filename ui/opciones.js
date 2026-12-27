import { T } from "./comun.js";

// Las opciones salen de la propia ayuda de yt-dlp, así no falta ninguna y siguen al día al actualizarlo.

export function leerAyuda(texto, etiquetas) {
  const secciones = [];
  for (const linea of texto.split(/\r?\n/)) {
    const grupo = linea.match(/^ {2}(\S.*):$/);
    if (grupo) {
      if (grupo[1] === "Preset Aliases") break; // son valores de --preset-alias, no opciones
      secciones.push({ id: grupo[1], opciones: [] });
      continue;
    }
    const m = linea.match(/^ {4}(?:-\w, )?(--[\w-]+)(?: (\S+(?: \S+)*))?(?:\s{2,}(.*))?$/);
    if (!m) continue;
    const [, flag, valores = "", ayuda = ""] = m;
    // Una opción nueva de yt-dlp, aún sin traducir, aparece con su nombre original
    const [nombre, pista = ""] = etiquetas.opciones[flag] || [flag];
    secciones.at(-1).opciones.push({ flag, valores: valores.split(" ").filter(Boolean), ayuda, nombre: T(nombre), pista: T(pista),
      sugerencias: etiquetas.sugerencias[flag] || [],
      repetible: ayuda.includes("multiple times") || ["--paths", "--output", "--parse-metadata"].includes(flag) });
  }
  // Cada --x se une con su --no-x en un solo interruptor
  const interruptores = Object.fromEntries(secciones.flatMap(s => s.opciones).filter(o => !o.valores.length).map(o => [o.flag, o]));
  for (const s of secciones) s.opciones = s.opciones.filter(o => {
    const positiva = o.flag.startsWith("--no-") && interruptores[o.flag.replace("--no-", "--")];
    if (!positiva) return true;
    positiva.no = o.flag;
    positiva.defecto = /\(default\)/i.test(o.ayuda) ? "no" : /\(default\)/i.test(positiva.ayuda) ? "sí" : "";
    positiva.ayuda += `\n${o.flag}: ${o.ayuda}`;
    return false;
  });
  return secciones;
}

// [nombre, icono, texto, secciones de yt-dlp, opciones que se ven primero]
const CATEGORIAS = [
  [T("Formato y calidad"), "video", T("Qué versión del vídeo se elige cuando hay varias."), ["Video Format Options"],
    ["--format", "--format-sort", "--merge-output-format", "--prefer-free-formats", "--check-formats", "--list-formats"]],
  [T("Subtítulos"), "texto", T("Qué subtítulos se descargan. Para meterlos en el vídeo, mira Conversión y edición."), ["Subtitle Options"], []],
  [T("Archivos y carpetas"), "carpeta", T("Dónde se guardan las descargas y cómo se llaman."), ["Filesystem Options"],
    ["--output", "--download-archive", "--restrict-filenames", "--no-overwrites", "--force-overwrites", "--continue", "--write-description"]],
  [T("Conversión y edición"), "tijera", T("Lo que se hace con el archivo al terminar."), ["Post-Processing Options"],
    ["--embed-subs", "--embed-thumbnail", "--embed-metadata", "--embed-chapters", "--split-chapters", "--remux-video", "--recode-video", "--audio-quality"]],
  [T("Velocidad y reintentos"), "velocidad", T("Cuánto corre cada descarga y cuándo reintenta."), ["Download Options"],
    ["--concurrent-fragments", "--limit-rate", "--retries", "--download-sections", "--playlist-random"]],
  [T("Quitar patrocinios"), "escudo", T("Con SponsorBlock, solo en YouTube."), ["SponsorBlock Options"], []],
  [T("Listas y filtros"), "lista", T("Qué vídeos se bajan de una lista o un canal."), ["Video Selection"],
    ["--playlist-items", "--dateafter", "--datebefore", "--max-filesize", "--download-archive", "--break-on-existing", "--match-filters", "--max-downloads"]],
  [T("Cuentas"), "llave", T("Para vídeos privados o con edad restringida."), ["Authentication Options"],
    ["--cookies-from-browser", "--cookies", "--username", "--password", "--video-password", "--twofactor"]],
  [T("Red y país"), "red", T("Cómo se conecta la app a los sitios."), ["Network Options", "Geo-restriction"], []],
  [T("Miniaturas y accesos"), "foto", T("Archivos pequeños que se guardan junto al vídeo."), ["Thumbnail Options", "Internet Shortcut Options"], []],
  [T("Avanzado"), "ajustes", T("Diagnóstico, complementos y ajustes por sitio."), [],
    ["--simulate", "--skip-download", "--verbose", "--live-from-start", "--mark-watched", "--preset-alias", "--js-runtimes", "--rm-cache-dir", "--list-extractors"]],
];

/** Reparte las secciones de yt-dlp en categorías. Lo que no tenga sitio, también lo que añada yt-dlp, va a Avanzado. */
export function categorias(secciones) {
  const porFlag = Object.fromEntries(secciones.flatMap(s => s.opciones).map(o => [o.flag, o]));
  const usadas = new Set(CATEGORIAS.flatMap(c => c[3]));
  return CATEGORIAS.map(([nombre, icono, texto, ids, primeras], i) => {
    const suyas = secciones.filter(s => i === CATEGORIAS.length - 1 ? !usadas.has(s.id) : ids.includes(s.id)).flatMap(s => s.opciones);
    const visibles = primeras.length ? primeras.map(f => porFlag[f]).filter(Boolean) : suyas;
    return { nombre, icono, texto, total: suyas.length, visibles, resto: suyas.filter(o => !visibles.includes(o)) };
  });
}
