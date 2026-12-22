import * as C from "./comun.js";
import { crear, icono, pedir, portada } from "./comun.js";
import { categorias, leerAyuda } from "./opciones.js";
import { abrirHoja } from "./hoja.js";

const $ = id => document.getElementById(id);
const ventana = window.__TAURI__.window.getCurrentWindow();
let prefs = C.leerPrefs(), base = { video: "", audio: "" }, cats = [], porFlag = {}, categoria = 0, verMas = false;
// Las dos primeras categorías son de la app; el resto, de yt-dlp
const novedades = { app: { nombre: "Cliptomaniac", version: "" }, yt: { nombre: "yt-dlp", version: "" } };
// Opciones que hacen algo por sí solas, sin necesitar un enlace
const ORDENES = ["--help", "--version", "--update", "--list-extractors", "--extractor-descriptions", "--ap-list-mso", "--list-impersonate-targets", "--rm-cache-dir"];
const SIN_ENLACE = ["--update-to", "--batch-file", "--load-info-json"];

function avisar(texto) { $("aviso").textContent = texto || ""; $("aviso").hidden = !texto; }
const conAviso = f => async (...a) => { try { avisar(); await f(...a); } catch (e) { avisar(e.message || String(e)); } };
function guardar() { C.guardarPrefs(prefs); pintarBarra(); pintarFichas(); }

function ver(vista) {
  for (const v of ["descargas", "terminadas", "opciones"]) $(v).hidden = v !== vista;
  document.querySelectorAll("[data-vista]").forEach(b => b.setAttribute("aria-pressed", b.dataset.vista === vista));
  const op = vista === "opciones";
  $("lateral").classList.toggle("ancho", op);
  $("navPrincipal").hidden = $("navApp").hidden = op;
  $("navOpciones").hidden = $("volver").hidden = !op;
  if (op) pintarOpciones();
}

// ---------- Barra de enlace ----------
function pintarBarra() {
  document.querySelectorAll("#tipoRapido button").forEach(b => b.setAttribute("aria-pressed", b.dataset.tipo === prefs.tipo));
  const video = prefs.tipo === "video";
  $("calidadRapida").replaceChildren(...(video ? [[0, "La mejor"], [2160, "4K"], [1440, "1440p"], [1080, "1080p"], [720, "720p"], [480, "480p"]]
    : [["mp3", "MP3"], ["m4a", "M4A"], ["flac", "FLAC"], ["best", "Original"]]).map(([v, t]) => new Option(t, v)));
  $("calidadRapida").value = video ? prefs.altura : prefs.audio;
  if ($("calidadRapida").selectedIndex < 0) $("calidadRapida").add(new Option(C.nombreAltura(prefs.altura), prefs.altura, true, true));
}
const duenna = f => porFlag[f] || Object.values(porFlag).find(o => o.no === f);

function pintarFichas() {
  const flags = Object.keys(prefs.elegidas);
  $("cuentaOpciones").textContent = flags.length || "";
  $("fichas").hidden = !flags.length;
  $("fichas").replaceChildren("También se aplica:", ...flags.map(f => {
    const o = duenna(f) || { nombre: f };
    const valor = C.esSecreta(f) ? "••••" : prefs.elegidas[f].map(g => g.join(" ")).filter(Boolean).join("; ");
    return crear("button", { title: "Dejar de aplicar", onclick: () => { delete prefs.elegidas[f]; guardar(); } }, (o.no === f ? "No: " : "") + o.nombre + (valor && ": " + valor), icono("cerrar", 14));
  }));
}

const nombreOpcion = f => duenna(f)?.nombre || f;
async function encargar(urls, d, info = {}) {
  const args = C.argumentos(d, prefs.elegidas, nombreOpcion), carpeta = C.carpetaDe(prefs, d.tipo, base);
  for (const u of urls.length ? urls.map(x => [x]) : [[]])
    await pedir("descargar", { encargo: { urls: u, args, carpeta, etiqueta: u.length ? C.describir(d) : "", titulo: info.titulo || "", canal: info.canal || "", miniatura: info.miniatura || "", duracion: info.duracion || 0 } });
  $("enlace").value = "";
  contarEnlaces();
  ver("descargas");
  await actualizar();
}
function enlaces() {
  const e = C.separarEnlaces($("enlace").value);
  if (!e.length && !SIN_ENLACE.some(f => prefs.elegidas[f])) { $("enlace").focus(); throw new Error("Pega un enlace primero."); }
  return e;
}
function contarEnlaces() {
  const n = C.separarEnlaces($("enlace").value).length;
  $("bajar").textContent = n > 1 ? `Descargar ${n}` : "Descargar";
}

$("barra").onsubmit = e => { e.preventDefault(); conAviso(() => encargar(enlaces(), C.rapida(prefs)))(); };
$("enlace").onpaste = C.pegarVarios;
$("enlace").oninput = () => { avisar(); contarEnlaces(); };
$("tipoRapido").onclick = e => { if (e.target.dataset.tipo) { prefs.tipo = e.target.dataset.tipo; guardar(); } };
$("calidadRapida").onchange = e => { if (prefs.tipo === "video") prefs.altura = +e.target.value; else prefs.audio = e.target.value; guardar(); };
$("detalles").onclick = conAviso(async () => {
  const lista = enlaces();
  if (lista.length !== 1) throw new Error("Para elegir detalles, pega un solo enlace.");
  abrirHoja($("hoja"), lista[0], prefs, base, {
    guardar, elegirCarpeta, descargar: (d, info) => encargar(lista, d, info).catch(e => avisar(e.message || String(e))), opciones: () => abrirPagina(2) });
});

async function elegirCarpeta(tipo) {
  const ruta = await pedir("elegir", { tipo: "carpeta" });
  if (ruta) { prefs.carpetas = { ...prefs.carpetas, [tipo]: ruta }; guardar(); }
}

// ---------- Descargas ----------
const filas = new Map(), obras = new Map();
const redondo = (i, texto, onclick) => crear("button", { className: "redondo", title: texto, "aria-label": texto, onclick }, icono(i));
const orden = (id, que) => conAviso(async () => { await pedir("accion", { id, que }); await actualizar(); });

function crearFila(t) {
  const f = { portada: portada(), titulo: crear("h3"), que: crear("p"), estado: crear("p", { className: "estado" }), avance: crear("div") };
  f.barra = crear("div", { className: "progreso", role: "progressbar", "aria-label": "Avance" }, f.avance);
  f.pausar = redondo("pausa", "Pausar", orden(t.id, "pausar"));
  f.seguir = redondo("seguir", "Continuar", orden(t.id, "continuar"));
  f.repetir = redondo("repetir", "Reintentar", orden(t.id, "continuar"));
  f.ver = redondo("registro", "Ver el registro", () => abrirRegistro(t.id, f.titulo.textContent));
  f.quitar = redondo("cerrar", "", () => f.t.descargado && !["lista", "error"].includes(f.t.estado) ? preguntarCancelar(f.t) : orden(t.id, "quitar")());
  f.raiz = crear("article", { className: "fila" }, f.portada, crear("div", { className: "cuerpo" }, f.titulo, f.que, f.barra, f.estado),
    crear("div", { className: "botones" }, f.repetir, f.seguir, f.pausar, f.ver, f.quitar));
  return f;
}
function preguntarCancelar(t) {
  $("textoCancelar").textContent = `${t.titulo}. Se borrarán los ${C.tam(t.descargado)} que ya se han descargado.`;
  $("siCancelar").onclick = () => { $("dialogoCancelar").close(); orden(t.id, "quitar")(); };
  $("dialogoCancelar").showModal();
}
function pintarFila(f, t) {
  f.t = t;
  const mal = t.estado === "error", lista = t.estado === "lista", activa = ["preparando", "descargando", "procesando"].includes(t.estado);
  C.cambiarPortada(f.portada, t.miniatura);
  f.titulo.textContent = f.titulo.title = t.titulo;
  f.que.textContent = [t.canal, t.etiqueta, t.indice && t.cuantos ? `${t.indice} de ${t.cuantos}` : ""].filter(Boolean).join(", ");
  const parte = t.total ? t.descargado / t.total * 100 : 0;
  f.barra.hidden = mal || lista;
  f.barra.className = "progreso" + (t.estado === "pausada" ? " pausa" : activa && (t.estado !== "descargando" || !t.total) ? " sinfin" : "");
  f.barra.setAttribute("aria-valuenow", Math.round(parte));
  f.avance.style.width = parte + "%";
  f.estado.title = mal ? t.error : "";
  f.estado.className = "estado" + (mal ? " error" : "");
  f.estado.textContent = mal ? C.explicar(t.error) : lista ? "Terminada, sin archivos" : C.detalleEstado(t);
  f.pausar.hidden = !activa && t.estado !== "cola";
  f.seguir.hidden = t.estado !== "pausada";
  f.repetir.hidden = !mal;
  f.quitar.title = mal || lista ? "Quitar de la lista" : "Cancelar y borrar lo descargado";
  f.quitar.setAttribute("aria-label", f.quitar.title);
}
function crearObra(t) {
  const o = { portada: portada(t.miniatura), titulo: crear("h3", { textContent: t.titulo, title: t.titulo }) };
  o.raiz = crear("article", { className: "obra" },
    crear("button", { className: "ver", "aria-label": "Abrir " + t.titulo, title: "Abrir", onclick: orden(t.id, "abrir") }, o.portada, crear("span", {}, icono("seguir", 44))),
    crear("div", { className: "mas" }, ...(t.error ? [redondo("repetir", "Reintentar lo que falta", orden(t.id, "continuar"))] : []), redondo("carpeta", "Ver en la carpeta", orden(t.id, "carpeta")), redondo("cerrar", "Quitar de la lista", orden(t.id, "quitar"))),
    o.titulo, crear("p", { title: t.error && C.explicar(t.error), textContent: [t.etiqueta, t.error ? `${t.archivos.length} de ${t.cuantos}, el resto falló` : t.archivos.length > 1 ? t.archivos.length + " archivos" : t.duracion ? C.tiempo(t.duracion) : ""].filter(Boolean).join(", ") }));
  return o;
}
/** Reutiliza lo ya dibujado, para no perder el foco ni parpadear. */
function colocar(caja, trabajos, mapa, prefijo, nuevo, pintar) {
  const nodos = trabajos.map(t => {
    const k = prefijo + t.id;
    if (!mapa.has(k)) mapa.set(k, nuevo(t));
    pintar?.(mapa.get(k), t);
    return mapa.get(k).raiz;
  });
  const claves = new Set(trabajos.map(t => prefijo + t.id));
  for (const k of [...mapa.keys()]) if (k.startsWith(prefijo) && !claves.has(k)) mapa.delete(k);
  if (nodos.length !== caja.children.length || nodos.some((n, i) => caja.children[i] !== n)) caja.replaceChildren(...nodos);
}

async function actualizar() {
  const todos = (await pedir("estado")).reverse();
  const listas = todos.filter(t => t.estado === "lista" && t.archivos.length).sort((a, b) => b.terminado - a.terminado);
  const fallos = todos.filter(t => t.estado === "error"), curso = todos.filter(t => !listas.includes(t) && !fallos.includes(t));
  const enPausa = curso.filter(t => t.estado === "pausada").length, porHacer = curso.filter(t => t.estado !== "lista").length;
  const hoy = listas.filter(t => new Date(t.terminado).toDateString() === new Date().toDateString()).slice(0, 8);
  colocar($("curso"), curso, filas, "f", crearFila, pintarFila);
  colocar($("hoy"), hoy, obras, "h", crearObra);
  colocar($("listas"), listas, obras, "l", crearObra);
  colocar($("fallos"), fallos, filas, "e", crearFila, pintarFila);
  $("bloqueCurso").hidden = !curso.length;
  $("bloqueFallos").hidden = !fallos.length;
  $("pausarTodo").hidden = porHacer < 2;
  $("pausarTodo").textContent = enPausa === porHacer ? "Continuar todo" : "Pausar todo";
  $("reintentarTodo").hidden = fallos.length < 2;
  $("bloqueHoy").hidden = !hoy.length;
  $("vacio").hidden = curso.length + fallos.length + hoy.length > 0;
  $("vacioListas").hidden = listas.length > 0;
  $("vaciar").hidden = !listas.length;
  $("cuentaCurso").textContent = porHacer || "";
  $("cuentaListas").textContent = listas.length || "";
  if ($("dialogoRegistro").open) await pintarRegistro();
}

const paraTodas = que => conAviso(async () => { await pedir("todas", { que }); await actualizar(); })();
$("pausarTodo").onclick = () => paraTodas($("pausarTodo").textContent === "Continuar todo" ? "continuar" : "pausar");
$("reintentarTodo").onclick = () => paraTodas("reintentar");
$("noCancelar").onclick = () => $("dialogoCancelar").close();

let registroDe = 0;
async function pintarRegistro() {
  const e = $("textoRegistro"), texto = await pedir("registro", { id: registroDe }) || "Todavía no hay nada que mostrar.";
  if (texto === e.textContent) return;
  const alFinal = e.scrollTop + e.clientHeight >= e.scrollHeight - 20;
  e.textContent = texto;
  if (alFinal) e.scrollTop = e.scrollHeight;
}
async function abrirRegistro(id, titulo) {
  registroDe = id;
  $("textoRegistro").textContent = "";
  $("tituloRegistro").textContent = titulo;
  await pintarRegistro();
  $("dialogoRegistro").showModal();
}

// ---------- Opciones ----------
function poner(flag, grupos) {
  if (grupos.length) prefs.elegidas[flag] = grupos; else delete prefs.elegidas[flag];
  guardar();
}
const interruptor = (id, si, cambiar) => {
  const b = crear("button", { className: "interruptor", id, role: "switch", "aria-checked": si, onclick: () => {
    const ahora = b.getAttribute("aria-checked") !== "true";
    b.setAttribute("aria-checked", ahora);
    cambiar(ahora);
  } });
  return b;
};

function control(o, marcar) {
  const id = "op" + o.flag, e = prefs.elegidas;
  if (ORDENES.includes(o.flag)) return crear("button", { className: "pildora", id, textContent: "Ejecutar", onclick: conAviso(async () => {
    const nuevo = await pedir("descargar", { encargo: { args: [o.flag], titulo: o.nombre } });
    ver("descargas"); await actualizar(); await abrirRegistro(nuevo, o.nombre);
  }) });
  if (!o.valores.length && (!o.no || o.defecto)) {
    // El interruptor enseña lo que va a pasar; solo se guarda si cambia lo habitual
    const normal = o.defecto === "sí";
    return interruptor(id, e[o.flag] ? true : e[o.no] ? false : normal, si => {
      poner(o.flag, si && !normal ? [[]] : []);
      if (o.no) poner(o.no, !si && normal ? [[]] : []);
      marcar();
    });
  }
  if (o.no) {
    const s = crear("select", { id, onchange: () => { poner(o.flag, s.value === "si" ? [[]] : []); poner(o.no, s.value === "no" ? [[]] : []); marcar(); } },
      new Option("Automático", ""), new Option("Sí", "si"), new Option("No", "no"));
    s.value = e[o.flag] ? "si" : e[o.no] ? "no" : "";
    return s;
  }
  const caja = crear("div", { style: "display: contents" });
  const leer = () => {
    poner(o.flag, [...caja.querySelectorAll(".grupo")].map(g => [...g.querySelectorAll("input")].map(i => i.value.trim())).filter(g => g.some(Boolean)));
    marcar();
  };
  const grupo = valores => crear("div", { className: "grupo" }, ...o.valores.flatMap((pide, n) => {
    const i = crear("input", { value: valores[n] || "", spellcheck: false, oninput: leer, type: C.esSecreta(o.flag) ? "password" : "text",
      autocomplete: C.esSecreta(o.flag) ? "new-password" : "off", placeholder: o.valores.length > 1 ? pide : "Sin definir", "aria-label": o.nombre + (o.valores.length > 1 ? ", " + pide : "") });
    if (o.sugerencias.length && !n) i.setAttribute("list", "sug" + o.flag);
    if (!/^(\[TYPES:\])?(FILE|CERTFILE|KEYFILE|PATH|DIR)$/.test(pide)) return [i];
    const tipo = !pide.includes("FILE") ? "carpeta" : ["--download-archive", "--print-to-file"].includes(o.flag) ? "guardar" : "archivo";
    return [i, crear("button", { type: "button", className: "redondo", title: "Elegir", "aria-label": "Elegir", onclick: async () => {
      const ruta = await pedir("elegir", { tipo });
      if (ruta) { i.value = ruta; leer(); }
    } }, icono("carpeta"))];
  }));
  if (o.sugerencias.length) caja.append(crear("datalist", { id: "sug" + o.flag }, ...o.sugerencias.map(v => new Option(v, v))));
  for (const g of e[o.flag] || [[]]) caja.append(grupo(g));
  caja.querySelector("input").id = id;
  if (o.repetible) {
    const otro = crear("button", { className: "texto", textContent: "Añadir otro", onclick: () => { const g = grupo([]); otro.before(g); g.querySelector("input").focus(); } });
    caja.append(otro);
  }
  return caja;
}

function filaOpcion(o) {
  const fila = crear("div", { className: "opcion" });
  const marcar = () => fila.classList.toggle("activa", !!(prefs.elegidas[o.flag] || prefs.elegidas[o.no]));
  const ingles = crear("p", { className: "ingles", lang: "en", hidden: true, textContent: `${o.flag}: ${o.ayuda}` });
  const masInfo = crear("button", { title: "Explicación original, en inglés", "aria-label": "Explicación original, en inglés", "aria-expanded": false,
    onclick: () => { ingles.hidden = !ingles.hidden; masInfo.setAttribute("aria-expanded", !ingles.hidden); } }, icono("info", 16));
  fila.append(crear("div", { className: "que" }, crear("label", { className: "nombre", htmlFor: "op" + o.flag, textContent: o.nombre }),
    masInfo, ...(o.pista ? [crear("div", { className: "pista", textContent: o.pista })] : []), ingles),
    crear("div", { className: "control" }, control(o, marcar)));
  marcar();
  return fila;
}
const filaCarpeta = (tipo, nombre) => crear("div", { className: "opcion" },
  crear("div", { className: "que" }, crear("div", { className: "nombre", textContent: nombre }), crear("div", { className: "pista", textContent: C.carpetaDe(prefs, tipo, base) })),
  crear("button", { className: "pildora", textContent: "Cambiar", onclick: async () => { await elegirCarpeta(tipo); pintarOpciones(); } }));

const filaApp = (i, nombre, pista, control, clase = "") => crear("div", { className: "opcion" }, icono(i),
  crear("div", { className: "que" }, crear("div", { className: "nombre", textContent: nombre }), crear("div", { className: "pista " + clase, textContent: pista })), control);
function paginaGeneral() {
  const tema = (valor, nombre, ...tonos) => crear("button", { "aria-pressed": prefs.tema === valor, onclick: e => {
    prefs.tema = valor; guardar(); ponerTema();
    for (const b of e.currentTarget.parentElement.children) b.setAttribute("aria-pressed", b === e.currentTarget);
  } }, crear("i", {}, ...tonos.map(t => crear("span", { className: t }))), nombre);
  const avisos = interruptor("avisar", prefs.avisar, si => { prefs.avisar = si; guardar(); ponerAviso(); });
  avisos.setAttribute("aria-label", "Avisar al copiar un enlace");
  return [crear("h2", { textContent: "Tema" }),
    crear("div", { className: "temas", role: "group", "aria-label": "Tema" }, tema("", "El de Windows", "dia", "noche"), tema("light", "Claro", "dia"), tema("dark", "Oscuro", "noche")),
    crear("h2", { textContent: "Descargar desde otros programas" }),
    crear("div", { className: "bloque" },
      filaApp("portapapeles", "Avisar al copiar un enlace", "Al copiar el enlace de un vídeo, la barra rápida aparece unos segundos.", avisos),
      filaApp("teclado", "Barra rápida", base.atajo === false ? "Otro programa ya usa Ctrl+Alt+D. Ábrela desde el icono junto al reloj." : "Se abre desde cualquier programa con este atajo.", base.atajo === false ? "" : crear("kbd", { textContent: "Ctrl+Alt+D" })),
      filaApp("extension", "Extensión para el navegador", "Envía el vídeo que estés viendo en Chrome, Edge, Brave o Vivaldi.", crear("button", { className: "pildora", textContent: "Cómo instalarla", onclick: () => $("dialogoExtension").showModal() }))),
    crear("h2", { textContent: "Motor de descargas" }),
    crear("div", { className: "bloque" }, filaApp("carpeta", "Carpeta de yt-dlp", "Cámbiala si has movido yt-dlp.exe a otro sitio.",
      crear("button", { className: "pildora", textContent: "Cambiar", onclick: conAviso(async () => { if (await pedir("cambiar_yt")) { await cargarOpciones(); buscarVersiones(); } }) })))];
}
function paginaNovedades() {
  const buscando = Object.values(novedades).some(n => n.estado === "buscando"), ocupado = Object.values(novedades).some(n => n.estado === "instalando");
  const fila = (que, i, para, alInstalar) => {
    const n = novedades[que], [texto, clase] = n.estado === "buscando" ? ["Buscando…"] : n.estado === "instalando" ? ["Instalando la " + n.nueva + "…"] : n.estado === "fallo" ? ["No se pudo comprobar. Revisa tu conexión."]
      : n.nueva ? [`Disponible la ${n.nueva}. ${alInstalar}`, "nuevo"] : n.estado === "al día" ? ["Al día", "bien"] : [""];
    const f = filaApp(i, n.nombre + " " + n.version, para, n.nueva && n.estado !== "buscando" ? crear("button", { className: "pildora azul", disabled: ocupado, textContent: "Actualizar", "aria-label": "Actualizar " + n.nombre, onclick: () => instalar(que) }) : "");
    f.querySelector(".que").append(crear("div", { className: "pista " + (clase || ""), textContent: texto }));
    return f;
  };
  return [crear("div", { className: "bloque", role: "status" },
      fila("app", "novedad", "La app: ventanas, barra rápida y avisos.", "La app se cierra y vuelve a abrirse; las descargas se pausan."),
      fila("yt", "bajar", "El motor que descarga. Si un sitio deja de funcionar, actualízalo.", "")),
    crear("button", { className: "pildora", disabled: buscando || ocupado, textContent: buscando ? "Buscando…" : "Buscar actualizaciones", onclick: conAviso(buscarVersiones) })];
}
const PAGINAS = [
  { nombre: "General", icono: "tuerca", texto: "Aspecto de la app y formas de enviarle enlaces.", pintar: paginaGeneral },
  { nombre: "Actualizaciones", icono: "novedad", texto: "Se comprueban al abrir la app y una vez al día.", pintar: paginaNovedades },
];
function abrirPagina(n) { categoria = n; verMas = false; $("buscar").value = ""; ver("opciones"); $("opciones").scrollTop = 0; }

const llano = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function pintarOpciones() {
  const busca = llano($("buscar").value.trim()), palabras = busca.split(/\s+/);
  const nav = [...PAGINAS, ...cats].map((c, i) => crear("button", { className: "nav", "aria-pressed": !busca && i === categoria,
    onclick: () => { abrirPagina(i); $("categorias").querySelector("[aria-pressed=true]").focus(); } },
    icono(c.icono), crear("span", { textContent: c.nombre }), crear("span", { className: "cuenta", textContent: c.total || "" })));
  pintarCuenta(nav[1].lastChild);
  $("categorias").replaceChildren(crear("h2", { textContent: "Cliptomaniac" }), ...nav.slice(0, 2), ...(cats.length ? [crear("h2", { textContent: "yt-dlp" }), ...nav.slice(2)] : []));
  const bloque = filas => crear("div", { className: "bloque" }, ...filas);
  if (busca) {
    const halladas = [...new Set(cats.flatMap(c => [...c.visibles, ...c.resto]))].filter(o => { const t = llano([o.nombre, o.pista, o.flag, o.no, o.ayuda].join(" ")); return palabras.every(p => t.includes(p)); });
    // Primero las que coinciden en el nombre
    halladas.sort((a, b) => llano(b.nombre).includes(busca) - llano(a.nombre).includes(busca));
    $("tituloOpciones").textContent = "Resultados";
    $("textoOpciones").textContent = halladas.length ? `${halladas.length} ${halladas.length === 1 ? "opción coincide" : "opciones coinciden"}` : "Ninguna opción coincide. Prueba con otra palabra.";
    $("listaOpciones").replaceChildren(...(halladas.length ? [bloque(halladas.map(filaOpcion))] : []));
    return;
  }
  const c = [...PAGINAS, ...cats][categoria] || PAGINAS[0];
  $("tituloOpciones").textContent = c.nombre;
  $("textoOpciones").textContent = c.texto;
  if (c.pintar) return $("listaOpciones").replaceChildren(...c.pintar());
  $("listaOpciones").replaceChildren(
    ...(c.icono === "carpeta" ? [bloque([filaCarpeta("video", "Guardar los vídeos en"), filaCarpeta("audio", "Guardar la música en")])] : []),
    bloque(c.visibles.map(filaOpcion)),
    ...(!c.resto.length ? [] : verMas ? [bloque(c.resto.map(filaOpcion))] : [crear("button", { className: "pildora", textContent: `Ver ${c.resto.length} opciones más`, onclick: () => { verMas = true; pintarOpciones(); } })]));
}

// ---------- Arranque ----------
C.ponerIconos();
document.querySelectorAll("[data-carpeta]").forEach(b => { const i = icono("fuera"); i.classList.add("fuera"); b.append(i); });
$("cerrar").onclick = () => ventana.hide();
$("minimizar").onclick = () => ventana.minimize();
$("maximizar").onclick = () => ventana.toggleMaximize();
ventana.onResized(async () => {
  const si = await ventana.isMaximized(), b = $("maximizar");
  b.textContent = si ? "\uE923" : "\uE922";
  b.title = si ? "Restaurar" : "Maximizar";
  b.setAttribute("aria-label", b.title);
});
// El tema cambia las dos ventanas; los colores salen de prefers-color-scheme
const ponerTema = () => window.__TAURI__.app.setTheme(prefs.tema || null);
ponerTema();
function ponerAviso() {
  $("avisar")?.setAttribute("aria-checked", prefs.avisar);
  pedir("vigilar", { si: prefs.avisar });
}
ponerAviso();
$("cerrarExtension").onclick = () => $("dialogoExtension").close();
$("abrirExtension").onclick = () => pedir("abrir_extension").catch(e => { $("dialogoExtension").close(); avisar(e); });

// ---------- Actualizaciones de la app y de yt-dlp ----------
function pintarCuenta(e) {
  const n = Object.values(novedades).filter(x => x.nueva).length;
  e.textContent = n || "";
  e.title = n ? "Hay algo que actualizar" : "";
  e.classList.toggle("nueva", n > 0);
}
function pintarNovedades() {
  pintarCuenta($("cuentaNovedades"));
  if (!$("opciones").hidden && !$("buscar").value) categoria === 1 ? pintarOpciones() : pintarCuenta(document.querySelectorAll("#categorias .nav")[1].lastChild);
}
async function buscarVersiones() {
  await Promise.all(Object.entries(novedades).map(async ([que, n]) => {
    if (!n.version || ["buscando", "instalando"].includes(n.estado)) return;
    n.estado = "buscando";
    pintarNovedades();
    try { n.nueva = await pedir("buscar_version", { que, actual: n.version }); n.estado = "al día"; } catch { n.estado = "fallo"; }
    pintarNovedades();
  }));
}
const instalar = que => conAviso(async () => {
  const n = novedades[que];
  n.estado = "instalando";
  pintarNovedades();
  try {
    if (que === "app") await pedir("instalar_version", { version: n.nueva });
    else {
      const r = await pedir("actualizar");
      if (!/^Updated|up to date/i.test(r)) throw new Error("No se pudo actualizar yt-dlp: " + r);
      await cargarOpciones();
      n.nueva = null;
    }
  } finally { n.estado = n.nueva ? "" : "al día"; pintarNovedades(); }
})();
setInterval(buscarVersiones, 24 * 3600 * 1000);
document.querySelectorAll("[data-pagina]").forEach(b => b.onclick = () => abrirPagina(+b.dataset.pagina));
document.querySelectorAll("[data-vista]").forEach(b => b.onclick = () => ver(b.dataset.vista));
document.querySelectorAll("[data-carpeta]").forEach(b => b.onclick = conAviso(() => pedir("abrir_carpeta", { ruta: C.carpetaDe(prefs, b.dataset.carpeta, base) })));
$("volver").onclick = () => ver("descargas");
$("buscar").oninput = pintarOpciones;
$("vaciar").onclick = conAviso(async () => { await pedir("vaciar"); await actualizar(); });
$("cerrarRegistro").onclick = () => $("dialogoRegistro").close();
addEventListener("contextmenu", e => { if (!e.target.closest("input, pre, .aviso, .error")) e.preventDefault(); });
addEventListener("storage", () => { const secretas = Object.entries(prefs.elegidas).filter(([f]) => C.esSecreta(f)); prefs = C.leerPrefs(); Object.assign(prefs.elegidas, Object.fromEntries(secretas)); pintarBarra(); pintarFichas(); ponerAviso(); });

async function cargarOpciones() {
  const [o, etiquetas] = await Promise.all([pedir("opciones"), fetch("etiquetas.json").then(r => r.json())]);
  base = o;
  const secciones = leerAyuda(o.ayuda, etiquetas);
  cats = categorias(secciones);
  porFlag = Object.fromEntries(secciones.flatMap(s => s.opciones).map(x => [x.flag, x]));
  // Una opción guardada puede haber desaparecido en una versión nueva de yt-dlp
  for (const f of Object.keys(prefs.elegidas)) if (!duenna(f)) delete prefs.elegidas[f];
  novedades.yt.version = o.version;
  $("pistaAtajo").replaceChildren(...(o.atajo ? ["Barra rápida ", crear("kbd", { textContent: "Ctrl+Alt+D" })] : []));
  if (!o.ffmpeg) avisar("No encuentro ffmpeg. Sin él no se pueden crear MP3 ni unir vídeo y audio: pon ffmpeg.exe en la misma carpeta que yt-dlp.exe o vuelve a abrir el instalador para descargarlo.");
  pintarFichas();
  if (!$("opciones").hidden) pintarOpciones();
}
pintarBarra();
ver("descargas");
$("bajar").disabled = $("detalles").disabled = true;
conAviso(async () => {
  novedades.app.version = await window.__TAURI__.app.getVersion();
  try { await cargarOpciones(); $("bajar").disabled = $("detalles").disabled = false; } finally { buscarVersiones(); }
})();
for (;;) {
  if (!document.hidden) await actualizar().catch(e => avisar(String(e)));
  await new Promise(r => setTimeout(r, 500));
}
