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
    secciones.at(-1).opciones.push({ flag, valores: valores.split(" ").filter(Boolean), ayuda, nombre, pista,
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

// [nombre, color, icono, texto, secciones de yt-dlp, opciones que se ven primero]
const CATEGORIAS = [
  ["Formato y calidad", "#5e4fd1", "video", "Qué versión del vídeo se elige cuando hay varias.", ["Video Format Options"],
    ["--format", "--format-sort", "--merge-output-format", "--prefer-free-formats", "--check-formats", "--list-formats"]],
  ["Subtítulos", "#0071e3", "texto", "Qué subtítulos se descargan. Para meterlos en el vídeo, mira Conversión y edición.", ["Subtitle Options"], []],
  ["Archivos y carpetas", "#0a7a8f", "carpeta", "Dónde se guardan las descargas y cómo se llaman.", ["Filesystem Options"],
    ["--output", "--download-archive", "--restrict-filenames", "--no-overwrites", "--force-overwrites", "--continue", "--write-description"]],
  ["Conversión y edición", "#b3530a", "tijera", "Lo que se hace con el archivo al terminar.", ["Post-Processing Options"],
    ["--embed-subs", "--embed-thumbnail", "--embed-metadata", "--embed-chapters", "--split-chapters", "--remux-video", "--recode-video", "--audio-quality"]],
  ["Velocidad y reintentos", "#1f7a4d", "velocidad", "Cuánto corre cada descarga y cuándo reintenta.", ["Download Options"],
    ["--concurrent-fragments", "--limit-rate", "--retries", "--download-sections", "--playlist-random"]],
  ["Quitar patrocinios", "#c2255c", "escudo", "Con SponsorBlock, solo en YouTube.", ["SponsorBlock Options"], []],
  ["Listas y filtros", "#7a5c00", "lista", "Qué vídeos se bajan de una lista o un canal.", ["Video Selection"],
    ["--playlist-items", "--dateafter", "--datebefore", "--max-filesize", "--download-archive", "--break-on-existing", "--match-filters", "--max-downloads"]],
  ["Cuentas", "#4a4f63", "llave", "Para vídeos privados o con edad restringida.", ["Authentication Options"],
    ["--cookies-from-browser", "--cookies", "--username", "--password", "--video-password", "--twofactor"]],
  ["Red y país", "#2b62b8", "red", "Cómo se conecta la app a los sitios.", ["Network Options", "Geo-restriction"], []],
  ["Miniaturas y accesos", "#9b3fb0", "foto", "Archivos pequeños que se guardan junto al vídeo.", ["Thumbnail Options", "Internet Shortcut Options"], []],
  ["Avanzado", "#55555c", "ajustes", "Diagnóstico, complementos y ajustes por sitio.", [],
    ["--simulate", "--skip-download", "--verbose", "--live-from-start", "--mark-watched", "--preset-alias", "--js-runtimes", "--rm-cache-dir", "--list-extractors"]],
];

/** Reparte las secciones de yt-dlp en categorías. Lo que no tenga sitio, también lo que añada yt-dlp, va a Avanzado. */
export function categorias(secciones) {
  const porFlag = Object.fromEntries(secciones.flatMap(s => s.opciones).map(o => [o.flag, o]));
  const usadas = new Set(CATEGORIAS.flatMap(c => c[4]));
  return CATEGORIAS.map(([nombre, color, icono, texto, ids, primeras], i) => {
    const suyas = secciones.filter(s => i === CATEGORIAS.length - 1 ? !usadas.has(s.id) : ids.includes(s.id)).flatMap(s => s.opciones);
    const visibles = primeras.length ? primeras.map(f => porFlag[f]).filter(Boolean) : suyas;
    return { nombre, color, icono, texto, total: suyas.length, visibles, resto: suyas.filter(o => !visibles.includes(o)) };
  });
}
