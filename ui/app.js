import * as C from "./comun.js";
import { T, crear, icono, pedir, portada } from "./comun.js";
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
  $("calidadRapida").replaceChildren(...(video ? [[0, T("La mejor")], [2160, "4K"], [1440, "1440p"], [1080, "1080p"], [720, "720p"], [480, "480p"]]
    : [["mp3", "MP3"], ["m4a", "M4A"], ["flac", "FLAC"], ["best", "Original"]]).map(([v, t]) => new Option(t, v)));
  $("calidadRapida").value = video ? prefs.altura : prefs.audio;
  if ($("calidadRapida").selectedIndex < 0) $("calidadRapida").add(new Option(C.nombreAltura(prefs.altura), prefs.altura, true, true));
  $("perfiles").replaceChildren(...C.botonesPerfil(prefs, d => C.cumple(prefs, d), d => { Object.assign(prefs, d); guardar(); mirarRepetidos(); }),
    ...(C.hayPerfil(prefs) ? [] : [crear("button", { type: "button", className: "texto", textContent: T("Guardar como perfil"), onclick: guardarPerfil })]));
}
function guardarPerfil() {
  const d = C.comoPerfil(prefs), lleva = [d.subs && T("subtítulos"), d.caratula && T("carátula"), d.patrocinios && T("sin patrocinios")].filter(Boolean);
  $("textoPerfil").textContent = [C.describir(prefs), ...lleva].join(", ") + ". " + T("Podrás quitarlo en Ajustes, General.");
  $("nombrePerfil").value = "";
  $("formPerfil").onsubmit = e => {
    e.preventDefault();
    const nombre = $("nombrePerfil").value.trim();
    if (!nombre) return $("nombrePerfil").focus();
    prefs.perfiles = [...prefs.perfiles, { nombre, d }];
    guardar();
    $("dialogoPerfil").close();
  };
  $("dialogoPerfil").showModal();
}
const duenna = f => porFlag[f] || Object.values(porFlag).find(o => o.no === f);

function pintarFichas() {
  const flags = Object.keys(prefs.elegidas);
  $("cuentaOpciones").textContent = flags.length || "";
  $("fichas").hidden = !flags.length;
  $("fichas").replaceChildren(T("También se aplica:"), ...flags.map(f => {
    const o = duenna(f) || { nombre: f };
    const valor = C.esSecreta(f) ? "••••" : prefs.elegidas[f].map(g => g.join(" ")).filter(Boolean).join("; ");
    return crear("button", { title: T("Dejar de aplicar"), onclick: () => { delete prefs.elegidas[f]; guardar(); } }, (o.no === f ? T("No") + ": " : "") + o.nombre + (valor && ": " + valor), icono("cerrar", 14));
  }));
}

const nombreOpcion = f => duenna(f)?.nombre || f;
async function encargar(urls, d, info = {}, repes = []) {
  const args = i => C.argumentos(repes[i]?.archivo ? { ...d, deNuevo: true } : d, prefs.elegidas, nombreOpcion), carpeta = C.carpetaDe(prefs, d.tipo, base);
  for (const [i, u] of (urls.length ? urls.map(x => [x]) : [[]]).entries())
    await pedir("descargar", { encargo: { urls: u, args: args(i), carpeta, etiqueta: u.length ? C.describir(d) : "", titulo: info.titulo || "", canal: info.canal || "", miniatura: info.miniatura || "", duracion: info.duracion || 0 } });
  $("enlace").value = "";
  repe = { de: "", lista: [] };
  contarEnlaces();
  ver("descargas");
  await actualizar();
}
function enlaces() {
  const e = C.separarEnlaces($("enlace").value);
  if (!e.length && !SIN_ENLACE.some(f => prefs.elegidas[f])) { $("enlace").focus(); throw new Error(T("Pega un enlace primero.")); }
  return e;
}
function contarEnlaces() {
  const urls = C.separarEnlaces($("enlace").value), lista = repe.de === claveRepe(urls) ? repe.lista : [];
  $("bajar").textContent = urls.length > 1 ? T("Descargar {0}", urls.length) : lista[0]?.archivo ? T("Descargar otra vez") : T("Descargar");
  $("repe").replaceChildren(...C.tiraRepetidos(lista, urls, quedan => { $("enlace").value = quedan.join(" "); mirarRepetidos(); $("enlace").focus(); }));
  $("repe").hidden = !$("repe").childNodes.length;
}
// Lo último que se comprobó: los enlaces de la casilla y qué se sabe de cada uno
let repe = { de: "", lista: [] };
const claveRepe = urls => [prefs.tipo, ...urls].join(" ");
async function mirarRepetidos() {
  const urls = C.separarEnlaces($("enlace").value), de = claveRepe(urls), lista = urls.length && base.video ? await C.repetidos(urls.map(url => ({ url })), prefs, base) : [];
  if (de === claveRepe(C.separarEnlaces($("enlace").value))) { repe = { de, lista }; contarEnlaces(); }
}

$("barra").onsubmit = e => { e.preventDefault(); conAviso(async () => {
  const urls = enlaces();
  if (repe.de !== claveRepe(urls)) {
    await mirarRepetidos();
    if (repe.lista.some(Boolean)) return; // se enseña el aviso; si aun así se quiere, basta con pulsar otra vez
  }
  await encargar(urls, C.rapida(prefs), {}, repe.lista);
})(); };
let esperaRepe;
$("enlace").onpaste = C.pegarVarios;
$("enlace").oninput = () => { avisar(); contarEnlaces(); clearTimeout(esperaRepe); esperaRepe = setTimeout(mirarRepetidos, 250); };
$("tipoRapido").onclick = e => { if (e.target.dataset.tipo) { prefs.tipo = e.target.dataset.tipo; guardar(); mirarRepetidos(); } };
$("calidadRapida").onchange = e => { if (prefs.tipo === "video") prefs.altura = +e.target.value; else prefs.audio = e.target.value; guardar(); };
$("detalles").onclick = conAviso(async () => {
  const lista = enlaces();
  if (lista.length !== 1) throw new Error(T("Para elegir detalles, pega un solo enlace."));
  abrirHoja($("hoja"), lista[0], prefs, base, {
    guardar, elegirCarpeta, descargar: (d, info) => encargar(lista, d, info).catch(e => avisar(e.message || String(e))), opciones: () => abrirPagina(2), irA });
});

async function elegirCarpeta(tipo) {
  const ruta = await pedir("elegir", { tipo: "carpeta" });
  if (ruta) { prefs.carpetas = { ...prefs.carpetas, [tipo]: ruta }; guardar(); }
}

// ---------- Descargas ----------
const filas = new Map(), obras = new Map();
const redondo = (i, texto, onclick) => crear("button", { className: "redondo", title: texto, "aria-label": texto, onclick }, icono(i));
const orden = (id, que) => conAviso(async () => { await pedir("accion", { id, que, conexion: que === "continuar" ? C.conexion(prefs.elegidas) : null }); await actualizar(); });

function crearFila(t) {
  const f = { portada: portada(), titulo: crear("h3"), que: crear("p"), estado: crear("p", { className: "estado" }), avance: crear("div") };
  f.barra = crear("div", { className: "progreso", role: "progressbar", "aria-label": T("Avance") }, f.avance);
  f.pausar = redondo("pausa", T("Pausar"), orden(t.id, "pausar"));
  f.seguir = redondo("seguir", T("Continuar"), orden(t.id, "continuar"));
  f.repetir = redondo("repetir", T("Reintentar"), orden(t.id, "continuar"));
  f.ver = redondo("registro", T("Ver el registro"), () => abrirRegistro(t.id, f.titulo.textContent));
  f.quitar = redondo("cerrar", "", () => f.t.descargado && !["lista", "error"].includes(f.t.estado) ? preguntarCancelar(f.t) : orden(t.id, "quitar")());
  f.arreglo = crear("button", { className: "texto", onclick: () => irA(C.solucion(f.t.error)[1]) });
  f.raiz = crear("article", { className: "fila" }, f.portada, crear("div", { className: "cuerpo" }, f.titulo, f.que, f.barra, f.estado, f.arreglo),
    crear("div", { className: "botones" }, f.repetir, f.seguir, f.pausar, f.ver, f.quitar));
  return f;
}
function preguntarCancelar(t) {
  $("textoCancelar").textContent = T("{0}. Se borrarán los {1} que ya se han descargado.", t.titulo, C.tam(t.descargado));
  $("siCancelar").onclick = () => { $("dialogoCancelar").close(); orden(t.id, "quitar")(); };
  $("dialogoCancelar").showModal();
}
function pintarFila(f, t) {
  f.t = t;
  const mal = t.estado === "error", lista = t.estado === "lista", activa = ["preparando", "descargando", "procesando"].includes(t.estado);
  C.cambiarPortada(f.portada, t.miniatura);
  f.titulo.textContent = f.titulo.title = t.titulo;
  f.que.textContent = [t.canal, t.etiqueta, t.indice && t.cuantos ? T("{0} de {1}", t.indice, t.cuantos) : ""].filter(Boolean).join(", ");
  const parte = t.total ? t.descargado / t.total * 100 : 0;
  f.barra.hidden = mal || lista;
  f.barra.className = "progreso" + (t.estado === "pausada" ? " pausa" : activa && (t.estado !== "descargando" || !t.total) ? " sinfin" : "");
  f.barra.setAttribute("aria-valuenow", Math.round(parte));
  f.avance.style.width = parte + "%";
  f.estado.title = mal ? t.error : "";
  f.estado.className = "estado" + (mal ? " error" : "");
  f.estado.textContent = mal ? C.explicar(t.error) : lista ? T("Terminada, sin archivos") : C.detalleEstado(t);
  f.arreglo.textContent = mal && C.solucion(t.error)[0] || "";
  f.arreglo.hidden = !f.arreglo.textContent;
  f.pausar.hidden = !activa && t.estado !== "cola";
  f.seguir.hidden = t.estado !== "pausada";
  f.repetir.hidden = !mal;
  f.quitar.title = mal || lista ? T("Quitar de la lista") : T("Cancelar y borrar lo descargado");
  f.quitar.setAttribute("aria-label", f.quitar.title);
}
function crearObra(t) {
  const o = { portada: portada(t.miniatura), titulo: crear("h3", { textContent: t.titulo, title: t.titulo }) };
  o.raiz = crear("article", { className: "obra" },
    crear("button", { className: "ver", "aria-label": T("Abrir {0}", t.titulo), title: T("Abrir"), onclick: orden(t.id, "abrir") }, o.portada, crear("span", {}, icono("seguir", 44))),
    crear("div", { className: "mas" }, ...(t.error ? [redondo("repetir", T("Reintentar lo que falta"), orden(t.id, "continuar"))] : []), redondo("carpeta", T("Ver en la carpeta"), orden(t.id, "carpeta")), redondo("cerrar", T("Quitar de la lista"), orden(t.id, "quitar"))),
    o.titulo, crear("p", { title: t.error && C.explicar(t.error), textContent: [t.etiqueta, t.error ? T("{0} de {1}, el resto falló", t.archivos.length, t.cuantos) : t.archivos.length > 1 ? T("{0} archivos", t.archivos.length) : t.duracion ? C.tiempo(t.duracion) : ""].filter(Boolean).join(", ") }));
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
  const palabras = llano($("buscarListas").value.trim()).split(/\s+/), halladas = listas.filter(t => { const x = llano([t.titulo, t.canal, t.etiqueta].join(" ")); return palabras.every(p => x.includes(p)); });
  colocar($("listas"), halladas, obras, "l", crearObra);
  colocar($("fallos"), fallos, filas, "e", crearFila, pintarFila);
  $("bloqueCurso").hidden = !curso.length;
  $("bloqueFallos").hidden = !fallos.length;
  $("pausarTodo").hidden = porHacer < 2;
  $("pausarTodo").dataset.que = enPausa === porHacer ? "continuar" : "pausar";
  $("pausarTodo").textContent = enPausa === porHacer ? T("Continuar todo") : T("Pausar todo");
  $("reintentarTodo").hidden = fallos.length < 2;
  $("bloqueHoy").hidden = !hoy.length;
  $("vacio").hidden = curso.length + fallos.length + hoy.length > 0;
  $("vacioListas").hidden = listas.length > 0;
  $("nadaListas").hidden = !listas.length || halladas.length > 0;
  $("vaciar").hidden = $("cajaListas").hidden = !listas.length;
  $("cuentaCurso").textContent = porHacer || "";
  $("cuentaListas").textContent = listas.length || "";
  pintarPrograma(await pedir("programa"));
  if ($("dialogoRegistro").open) await pintarRegistro();
}

const paraTodas = que => conAviso(async () => { await pedir("todas", { que, conexion: C.conexion(prefs.elegidas) }); await actualizar(); })();
$("pausarTodo").onclick = () => paraTodas($("pausarTodo").dataset.que);
$("reintentarTodo").onclick = () => paraTodas("reintentar");
$("buscarListas").oninput = conAviso(actualizar);

// ---------- Horario ----------
let programa = {};
const hora = ms => new Date(ms).toLocaleTimeString(C.idioma, { hour: "numeric", minute: "2-digit" });
const programar = (inicio, apagar) => conAviso(async () => { await pedir("programar", { inicio, apagar }); await actualizar(); })();
function pintarPrograma(p) {
  programa = p || {};
  const { inicio, apagar, apagado } = programa;
  $("programa").hidden = !(inicio || apagar);
  $("programa").classList.toggle("urgente", !!apagado);
  const texto = apagado ? T("El PC se apagará en {0} s.", Math.max(0, Math.ceil((apagado - Date.now()) / 1000)))
    : inicio ? (apagar ? T("La cola empezará a las {0}. Al acabar se apagará el PC.", hora(inicio)) : T("La cola empezará a las {0}.", hora(inicio))) : T("Al acabar las descargas se apagará el PC.");
  if ($("textoPrograma").textContent !== texto) $("textoPrograma").textContent = texto;
  $("empezarYa").hidden = !inicio;
  $("noApagar").hidden = !apagar;
}
$("empezarYa").onclick = () => programar(null, programa.apagar);
$("noApagar").onclick = () => programar(programa.inicio, false);
$("programar").onclick = () => {
  const { inicio, apagar } = programa;
  $("conHora").setAttribute("aria-checked", !!inicio || !apagar);
  $("alApagar").setAttribute("aria-checked", !!apagar);
  if (inicio) $("horaPrograma").value = new Date(inicio).toTimeString().slice(0, 5);
  $("horaPrograma").disabled = $("conHora").getAttribute("aria-checked") !== "true";
  $("dialogoPrograma").showModal();
};
const marcado = id => $(id).getAttribute("aria-checked") === "true";
$("conHora").onclick = () => { $("conHora").setAttribute("aria-checked", !marcado("conHora")); $("horaPrograma").disabled = !marcado("conHora"); };
$("alApagar").onclick = () => $("alApagar").setAttribute("aria-checked", !marcado("alApagar"));
$("noPrograma").onclick = () => $("dialogoPrograma").close();
$("formPrograma").onsubmit = e => {
  e.preventDefault();
  const [h, m] = $("horaPrograma").value.split(":").map(Number), cuando = new Date();
  if (marcado("conHora") && isNaN(m)) return $("horaPrograma").focus();
  cuando.setHours(h, m, 0, 0);
  if (cuando <= new Date()) cuando.setDate(cuando.getDate() + 1);
  $("dialogoPrograma").close();
  programar(marcado("conHora") ? +cuando : null, marcado("alApagar"));
};
$("noPerfil").onclick = () => $("dialogoPerfil").close();
$("noCancelar").onclick = () => $("dialogoCancelar").close();

let registroDe = 0;
async function pintarRegistro() {
  const e = $("textoRegistro"), texto = await pedir("registro", { id: registroDe }) || T("Todavía no hay nada que mostrar.");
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
  if (ORDENES.includes(o.flag)) return crear("button", { className: "pildora", id, textContent: T("Ejecutar"), onclick: conAviso(async () => {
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
      new Option(T("Automático"), ""), new Option(T("Sí"), "si"), new Option(T("No"), "no"));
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
      autocomplete: C.esSecreta(o.flag) ? "new-password" : "off", placeholder: o.valores.length > 1 ? pide : T("Sin definir"), "aria-label": o.nombre + (o.valores.length > 1 ? ", " + pide : "") });
    if (o.sugerencias.length && !n) i.setAttribute("list", "sug" + o.flag);
    if (!/^(\[TYPES:\])?(FILE|CERTFILE|KEYFILE|PATH|DIR)$/.test(pide)) return [i];
    const tipo = !pide.includes("FILE") ? "carpeta" : ["--download-archive", "--print-to-file"].includes(o.flag) ? "guardar" : "archivo";
    return [i, crear("button", { type: "button", className: "redondo", title: T("Elegir"), "aria-label": T("Elegir"), onclick: async () => {
      const ruta = await pedir("elegir", { tipo });
      if (ruta) { i.value = ruta; leer(); }
    } }, icono("carpeta"))];
  }));
  if (o.sugerencias.length) caja.append(crear("datalist", { id: "sug" + o.flag }, ...o.sugerencias.map(v => new Option(v, v))));
  for (const g of e[o.flag] || [[]]) caja.append(grupo(g));
  caja.querySelector("input").id = id;
  if (o.repetible) {
    const otro = crear("button", { className: "texto", textContent: T("Añadir otro"), onclick: () => { const g = grupo([]); otro.before(g); g.querySelector("input").focus(); } });
    caja.append(otro);
  }
  return caja;
}

function filaOpcion(o) {
  const fila = crear("div", { className: "opcion" });
  const marcar = () => fila.classList.toggle("activa", !!(prefs.elegidas[o.flag] || prefs.elegidas[o.no]));
  const ingles = crear("p", { className: "ingles", lang: "en", hidden: true, textContent: `${o.flag}: ${o.ayuda}` });
  const masInfo = crear("button", { title: T("Explicación original, en inglés"), "aria-label": T("Explicación original, en inglés"), "aria-expanded": false,
    onclick: () => { ingles.hidden = !ingles.hidden; masInfo.setAttribute("aria-expanded", !ingles.hidden); } }, icono("info", 16));
  fila.append(crear("div", { className: "que" }, crear("label", { className: "nombre", htmlFor: "op" + o.flag, textContent: o.nombre }),
    masInfo, ...(o.pista ? [crear("div", { className: "pista", textContent: o.pista })] : []), ingles),
    crear("div", { className: "control" }, control(o, marcar)));
  marcar();
  return fila;
}
const filaCarpeta = (tipo, nombre) => crear("div", { className: "opcion" },
  crear("div", { className: "que" }, crear("div", { className: "nombre", textContent: nombre }), crear("div", { className: "pista", textContent: C.carpetaDe(prefs, tipo, base) })),
  crear("button", { className: "pildora", textContent: T("Cambiar"), onclick: async () => { await elegirCarpeta(tipo); pintarOpciones(); } }));

const filaApp = (i, nombre, pista, control, clase = "") => crear("div", { className: "opcion" }, icono(i),
  crear("div", { className: "que" }, crear("div", { className: "nombre", textContent: nombre }), crear("div", { className: "pista " + clase, textContent: pista })), control);
function paginaGeneral() {
  const tema = (valor, nombre, ...tonos) => crear("button", { "aria-pressed": prefs.tema === valor, onclick: e => {
    prefs.tema = valor; guardar(); ponerTema();
    for (const b of e.currentTarget.parentElement.children) b.setAttribute("aria-pressed", b === e.currentTarget);
  } }, crear("i", {}, ...tonos.map(t => crear("span", { className: t }))), nombre);
  const avisos = interruptor("avisar", prefs.avisar, si => { prefs.avisar = si; guardar(); ponerAviso(); });
  avisos.setAttribute("aria-label", T("Avisar al copiar un enlace"));
  const lista = (nombre, valor, valores, cambiar) => { const s = crear("select", { "aria-label": nombre, onchange: () => cambiar(s.value) }, ...valores.map(([v, t]) => new Option(t, v))); s.value = valor; return s; };
  const idiomas = lista(T("Idioma"), prefs.idioma, [["", T("El de Windows")], ["es", "Español"], ["en", "English"]], v => { prefs.idioma = v; guardar(); location.hash = "0"; location.reload(); });
  const cuantas = lista(T("Descargas a la vez"), prefs.simultaneas, [1, 2, 3, 4, 5, 6, 8].map(n => [n, n]), v => { prefs.simultaneas = +v; guardar(); ponerSimultaneas(); });
  return [crear("h2", { textContent: T("Tema") }),
    crear("div", { className: "temas", role: "group", "aria-label": T("Tema") }, tema("", T("El de Windows"), "dia", "noche"), tema("light", T("Claro"), "dia"), tema("dark", T("Oscuro"), "noche")),
    crear("div", { className: "bloque" }, filaApp("red", T("Idioma"), T("De la app y de los subtítulos que descarga."), idiomas),
      filaApp("velocidad", T("Descargas a la vez"), T("Las demás esperan en la cola."), cuantas)),
    ...(prefs.perfiles.length ? [crear("h2", { textContent: T("Tus perfiles") }), crear("div", { className: "bloque" }, ...prefs.perfiles.map(p =>
      filaApp("ajustes", p.nombre, C.describir({ ...prefs, ...p.d }), redondo("cerrar", T("Quitar el perfil {0}", p.nombre), () => { prefs.perfiles = prefs.perfiles.filter(x => x !== p); guardar(); pintarOpciones(); }))))] : []),
    crear("h2", { textContent: T("Descargar desde otros programas") }),
    crear("div", { className: "bloque" },
      filaApp("portapapeles", T("Avisar al copiar un enlace"), T("Al copiar el enlace de un vídeo, la barra rápida aparece unos segundos."), avisos),
      filaApp("teclado", T("Barra rápida"), base.atajo === false ? T("Otro programa ya usa Ctrl+Alt+D. Ábrela desde el icono junto al reloj.") : T("Se abre desde cualquier programa con este atajo."), base.atajo === false ? "" : crear("kbd", { textContent: "Ctrl+Alt+D" })),
      filaApp("extension", T("Extensión para el navegador"), T("Envía el vídeo que estés viendo en Chrome, Edge, Brave o Vivaldi."), crear("button", { className: "pildora", textContent: T("Cómo instalarla"), onclick: () => $("dialogoExtension").showModal() }))),
    crear("h2", { textContent: T("Motor de descargas") }),
    crear("div", { className: "bloque" }, filaApp("carpeta", T("Carpeta de yt-dlp"), base.carpetaYt || T("Cámbiala si has movido yt-dlp.exe a otro sitio."),
      crear("button", { className: "pildora", textContent: T("Cambiar"), onclick: conAviso(async () => { if (await pedir("cambiar_yt")) { await cargarOpciones(); buscarVersiones(); } }) })),
      ...(base.propia === false ? [filaApp("bajar", T("Guardar yt-dlp junto a la app"), T("Copia yt-dlp, ffmpeg y Deno a la carpeta de Cliptomaniac. Así puedes mover o borrar la otra."),
        crear("button", { className: "pildora", textContent: T("Copiar"), onclick: conAviso(async e => { e.target.disabled = true; try { await pedir("traer_yt"); await cargarOpciones(); } finally { e.target.disabled = false; } }) }))] : []))];
}
function paginaNovedades() {
  const buscando = Object.values(novedades).some(n => n.estado === "buscando"), ocupado = Object.values(novedades).some(n => n.estado === "instalando");
  const fila = (que, i, para, alInstalar) => {
    const n = novedades[que], [texto, clase] = n.estado === "buscando" ? [T("Buscando…")] : n.estado === "instalando" ? [T("Instalando la {0}…", n.nueva)] : n.estado === "fallo" ? [T("No se pudo comprobar. Revisa tu conexión.")]
      : n.problema ? [n.problema] : n.lista ? [T("La {0} está lista. Se instala sola al cerrar la ventana, cuando no haya descargas.", n.nueva), "nuevo"] : n.nueva ? [T("Disponible la {0}.", n.nueva) + " " + alInstalar, "nuevo"] : n.estado === "al día" ? [T("Al día"), "bien"] : [""];
    const f = filaApp(i, n.nombre + " " + n.version, para, n.nueva && n.estado !== "buscando" ? crear("button", { className: "pildora azul", disabled: ocupado, textContent: T("Actualizar"), "aria-label": T("Actualizar {0}", n.nombre), onclick: () => instalar(que) }) : "");
    f.querySelector(".que").append(crear("div", { className: "pista " + (clase || ""), textContent: texto }));
    return f;
  };
  const sola = interruptor("sola", prefs.autoactualizar, si => { prefs.autoactualizar = si; guardar(); prepararVersion(); });
  sola.setAttribute("aria-label", T("Actualizar Cliptomaniac sola"));
  return [crear("div", { className: "bloque", role: "status" },
      fila("app", "novedad", T("La app: ventanas, barra rápida y avisos."), T("La app se cierra y vuelve a abrirse; las descargas se pausan.")),
      fila("yt", "bajar", T("El motor que descarga. Si un sitio deja de funcionar, actualízalo."), "")),
    crear("div", { className: "bloque" }, filaApp("escudo", T("Actualizar Cliptomaniac sola"), T("Solo instala versiones con la firma de Cliptomaniac, y nunca a mitad de una descarga."), sola)),
    crear("button", { className: "pildora", disabled: buscando || ocupado, textContent: buscando ? T("Buscando…") : T("Buscar actualizaciones"), onclick: conAviso(buscarVersiones) })];
}
const PAGINAS = [
  { nombre: "General", icono: "tuerca", texto: T("Aspecto de la app y formas de enviarle enlaces."), pintar: paginaGeneral },
  { nombre: T("Actualizaciones"), icono: "novedad", texto: T("Se comprueban al abrir la app y una vez al día."), pintar: paginaNovedades },
];
function abrirPagina(n) { categoria = n; verMas = false; $("buscar").value = ""; ver("opciones"); $("opciones").scrollTop = 0; }
/** Lleva al ajuste que arregla un fallo: una página, o una opción de yt-dlp por su nombre. */
function irA(destino) {
  if (destino === "general" || destino === "novedades") return abrirPagina(destino === "general" ? 0 : 1);
  const n = cats.findIndex(c => destino === "carpetas" ? c.icono === "carpeta" : [...c.visibles, ...c.resto].some(o => o.flag === destino));
  if (n < 0) return abrirPagina(0);
  abrirPagina(n + PAGINAS.length);
  if (cats[n].resto.some(o => o.flag === destino)) { verMas = true; pintarOpciones(); }
  const e = $("op" + destino);
  e?.scrollIntoView({ block: "center" });
  e?.focus();
}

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
    $("tituloOpciones").textContent = T("Resultados");
    $("textoOpciones").textContent = halladas.length ? halladas.length === 1 ? T("1 opción coincide") : T("{0} opciones coinciden", halladas.length) : T("Ninguna opción coincide. Prueba con otra palabra.");
    $("listaOpciones").replaceChildren(...(halladas.length ? [bloque(halladas.map(filaOpcion))] : []));
    return;
  }
  const c = [...PAGINAS, ...cats][categoria] || PAGINAS[0];
  $("tituloOpciones").textContent = c.nombre;
  $("textoOpciones").textContent = c.texto;
  if (c.pintar) return $("listaOpciones").replaceChildren(...c.pintar());
  $("listaOpciones").replaceChildren(
    ...(c.icono === "carpeta" ? [bloque([filaCarpeta("video", T("Guardar los vídeos en")), filaCarpeta("audio", T("Guardar la música en"))])] : []),
    bloque(c.visibles.map(filaOpcion)),
    ...(!c.resto.length ? [] : verMas ? [bloque(c.resto.map(filaOpcion))] : [crear("button", { className: "pildora", textContent: T("Ver {0} opciones más", c.resto.length), onclick: () => { verMas = true; pintarOpciones(); } })]));
}

// ---------- Arranque ----------
C.prepararPagina();
pedir("poner_idioma", { ingles: C.idioma === "en" });
document.querySelectorAll("[data-carpeta]").forEach(b => { const i = icono("fuera"); i.classList.add("fuera"); b.append(i); });
$("cerrar").onclick = () => ventana.hide();
$("minimizar").onclick = () => ventana.minimize();
$("maximizar").onclick = () => ventana.toggleMaximize();
ventana.onResized(async () => {
  const si = await ventana.isMaximized(), b = $("maximizar");
  b.textContent = si ? "\uE923" : "\uE922";
  b.title = si ? T("Restaurar") : T("Maximizar");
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
const ponerSimultaneas = () => pedir("simultaneas", { cuantas: prefs.simultaneas });
ponerSimultaneas();
ventana.listen("ir", e => irA(e.payload)); // desde la barra rápida
$("cerrarExtension").onclick = () => $("dialogoExtension").close();
$("abrirExtension").onclick = () => pedir("abrir_extension").catch(e => { $("dialogoExtension").close(); avisar(e); });

// ---------- Actualizaciones de la app y de yt-dlp ----------
function pintarCuenta(e) {
  const n = Object.values(novedades).filter(x => x.nueva).length;
  e.textContent = n || "";
  e.title = n ? T("Hay algo que actualizar") : "";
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
    if (que === "app" && n.nueva) prepararVersion();
  }));
}
/** Descarga y comprueba la versión nueva de la app; la instala la parte nativa cuando no molesta. */
async function prepararVersion() {
  const n = novedades.app;
  n.lista = false; n.problema = "";
  try { n.lista = await pedir("preparar_version", { version: prefs.autoactualizar && n.nueva || null }); } catch (e) { n.problema = String(e); }
  pintarNovedades();
}
const instalar = que => conAviso(async () => {
  const n = novedades[que];
  n.estado = "instalando";
  pintarNovedades();
  try {
    if (que === "app") await pedir("instalar_version", { version: n.nueva });
    else {
      const r = await pedir("actualizar");
      if (!/^Updated|up to date/i.test(r)) throw new Error(T("No se pudo actualizar yt-dlp: {0}", r));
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
  $("pistaAtajo").replaceChildren(...(o.atajo ? [T("Barra rápida") + " ", crear("kbd", { textContent: "Ctrl+Alt+D" })] : []));
  if (!o.ffmpeg) avisar(T("No encuentro ffmpeg. Sin él no se pueden crear MP3 ni unir vídeo y audio: pon ffmpeg.exe en la misma carpeta que yt-dlp.exe o vuelve a abrir el instalador para descargarlo."));
  pintarFichas();
  if (!$("opciones").hidden) pintarOpciones();
}
pintarBarra();
ver("descargas");
if (location.hash) { abrirPagina(+location.hash.slice(1)); history.replaceState(null, "", location.pathname + location.search); } // tras cambiar de idioma
$("bajar").disabled = $("detalles").disabled = true;
conAviso(async () => {
  novedades.app.version = await window.__TAURI__.app.getVersion();
  try { await cargarOpciones(); $("bajar").disabled = $("detalles").disabled = false; } finally { buscarVersiones(); }
})();
for (;;) {
  if (!document.hidden) await actualizar().catch(e => avisar(String(e)));
  await new Promise(r => setTimeout(r, 500));
}
