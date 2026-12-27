import * as C from "./comun.js";
import { T, crear, pedir, portada } from "./comun.js";

const $ = id => document.getElementById(id);
const ventana = window.__TAURI__.window.getCurrentWindow();
const ocultar = () => pedir("ocultar");
let base, turno = 0, enviar = null;
const nuevaTira = () => crear("div", { className: "repe", role: "status", hidden: true });
function ponerTira(tira, lista, urls) {
  tira.replaceChildren(...C.tiraRepetidos(lista, urls, quedan => { $("enlace").value = quedan.join(" "); leer(); }));
  tira.hidden = !tira.childNodes.length;
}

function mensaje(texto, avance) {
  enviar = null;
  $("panel").hidden = !texto;
  $("panel").replaceChildren(crear("p", { textContent: texto || "", role: "status" }), ...(avance ? [crear("div", { className: "progreso sinfin" }, crear("div"))] : []));
}
function mensajeFallo(e) {
  const [arreglo, destino] = C.solucion(e.message || String(e));
  mensaje(C.explicar(e.message || String(e)));
  if (arreglo) $("panel").append(crear("div", { className: "pie" }, crear("span", { className: "hueco" }), crear("button", { className: "pildora azul", textContent: arreglo,
    onclick: async () => { await window.__TAURI__.event.emitTo("main", "ir", destino); pedir("abrir_principal"); } })));
}

async function leer() {
  const urls = C.separarEnlaces($("enlace").value), url = urls[0] || "", mio = ++turno;
  if (urls.length > 1) return varios(urls);
  if (!/^https?:\/\/\S+$/.test(url)) return mensaje(url && T("Pega una dirección completa, que empiece por https://"));
  mensaje(T("Leyendo el enlace…"), true);
  const prefs = C.leerPrefs();
  let info;
  try { base ??= await pedir("opciones"); info = await C.analizar(url, prefs.elegidas); } catch (e) {
    if (mio === turno) mensajeFallo(e);
    return;
  }
  if (mio !== turno) return; // ya se pegó otro enlace

  const esLista = info.cuantos != null, subs = esLista ? C.SUBS : C.subtitulos(info), youtube = /youtube/i.test(info.sitio);
  const hay = info.calidades.length ? info.calidades : esLista ? [2160, 1080, 720].map(altura => ({ altura })) : info.audio != null ? [] : [{ altura: 0 }];
  // Tres calidades útiles: la mejor, 1080p y 720p, o las primeras que haya
  const elegidas = [...new Set([hay[0], hay.find(c => c.altura === 1080), hay.find(c => c.altura === 720), ...hay].filter(Boolean))].slice(0, 3);
  const d = { ...prefs };
  let perfil = null, ya = null, miradoTipo = "";
  /** Cambia varias cosas a la vez y ajusta la calidad a las que tiene el vídeo. */
  function aplicar(cambios) {
    Object.assign(d, cambios);
    if (!hay.length) d.tipo = "audio";
    const c = hay.find(c => !d.altura || c.altura <= d.altura) || hay.at(-1);
    d.altura = c?.altura;
    if (c && !elegidas.includes(c)) elegidas[elegidas.length - 1] = c;
    elegidas.sort((a, b) => b.altura - a.altura);
  }
  aplicar();
  const losas = crear("div", { className: "losas", role: "group", "aria-label": T("Qué descargar") }), extras = crear("div", { style: "display: contents" });
  const perfiles = crear("div", { className: "perfiles", role: "group", "aria-label": T("Perfiles") }), tira = nuevaTira(), bajar = crear("button", { className: "pildora azul", onclick: () => enviar?.() });
  async function mirarRepetido() {
    if (esLista) return;
    const tipo = d.tipo;
    if (miradoTipo !== tipo) {
      miradoTipo = tipo;
      [ya] = await C.repetidos([{ url, id: info.id }], { ...prefs, tipo }, base, true);
      if (tipo !== d.tipo) return;
    }
    ponerTira(tira, [ya], [url]);
    bajar.textContent = ya?.archivo ? T("Descargar otra vez") : T("Descargar");
  }

  function pintar() {
    const losa = (nombre, nota, si, elegir) => crear("button", { "aria-pressed": si, onclick: () => { perfil = {}; elegir(); pintar(); } }, crear("b", { textContent: nombre }), nota);
    losas.replaceChildren(...elegidas.map(c => losa(c.altura ? C.nombreAltura(c.altura) : T("Vídeo"), c.peso ? C.tam(c.peso) : "MP4", d.tipo === "video" && d.altura === c.altura, () => { d.tipo = "video"; d.altura = c.altura; })),
      losa(T("Solo audio"), d.audio === "best" ? "Original" : d.audio.toUpperCase(), d.tipo === "audio", () => { d.tipo = "audio"; }));
    const extra = (clave, nombre, puede) => crear("button", { className: "extraC", textContent: nombre, disabled: !puede, title: puede ? "" : T("No disponible"), "aria-pressed": puede && !!d[clave], onclick: () => { perfil = {}; d[clave] = !d[clave]; pintar(); } });
    extras.replaceChildren(extra("subs", T("Subtítulos"), !!subs && d.tipo === "video"), extra("caratula", T("Carátula"), true), extra("patrocinios", T("Sin patrocinios"), youtube));
    perfiles.replaceChildren(...C.botonesPerfil(prefs, x => perfil ? perfil === x : C.cumple(prefs, x), x => { perfil = x; aplicar(x); pintar(); }));
    mirarRepetido();
  }
  enviar = async () => {
    enviar = null;
    const conLista = !esLista && /[?&]list=/.test(url);
    try {
      const args = C.argumentos({ ...d, subs: d.subs && subs, patrocinios: d.patrocinios && youtube, lista: conLista ? false : undefined, deNuevo: !!ya?.archivo }, prefs.elegidas);
      await pedir("descargar", { encargo: { urls: [url], args, carpeta: C.carpetaDe(prefs, d.tipo, base), etiqueta: C.describir(d), titulo: info.titulo || "", canal: info.canal || "", miniatura: info.miniatura || "", duracion: info.duracion || 0 } });
    } catch (e) { return mensaje(e.message || String(e)); }
    $("enlace").value = "";
    $("enlace").focus();
    mensaje("");
    await actualizar();
  };
  pintar();
  $("panel").replaceChildren(
    crear("div", { className: "cab" }, portada(info.miniatura), crear("div", { style: "min-width: 0" }, crear("h1", { textContent: info.titulo || url }),
      crear("p", { className: "sub", textContent: [info.canal, C.nombreSitio(info.sitio), esLista ? T("{0} elementos", info.cuantos) : info.duracion ? C.tiempo(info.duracion) : ""].filter(Boolean).join(", ") }))),
    tira, perfiles, losas, crear("div", { className: "pie" }, extras, crear("span", { className: "hueco" }), bajar));
}

/** Varios enlaces no se analizan uno a uno: van a la cola con lo elegido la última vez. */
function varios(urls) {
  const prefs = C.leerPrefs(), mio = turno, perfiles = crear("div", { className: "perfiles", role: "group", "aria-label": T("Perfiles") }), tira = nuevaTira();
  let repes = [];
  mensaje(" ");
  const pintar = async () => {
    $("panel").firstChild.textContent = T("{0} enlaces. Se descargarán como {1}.", urls.length, C.describir(prefs));
    perfiles.replaceChildren(...C.botonesPerfil(prefs, x => C.cumple(prefs, x), x => { Object.assign(prefs, x); pintar(); }));
    base ??= await pedir("opciones");
    const tipo = prefs.tipo, r = await C.repetidos(urls.map(url => ({ url })), prefs, base);
    if (mio !== turno || tipo !== prefs.tipo) return;
    repes = r;
    ponerTira(tira, repes, urls);
  };
  enviar = async () => {
    enviar = null;
    try {
      base ??= await pedir("opciones");
      const d = C.rapida(prefs);
      for (const [i, u] of urls.entries()) await pedir("descargar", { encargo: { urls: [u], args: C.argumentos({ ...d, deNuevo: !!repes[i]?.archivo }, prefs.elegidas), carpeta: C.carpetaDe(prefs, d.tipo, base), etiqueta: C.describir(d) } });
    } catch (e) { return mensaje(e.message || String(e)); }
    $("enlace").value = "";
    $("enlace").focus();
    mensaje("");
    await actualizar();
  };
  $("panel").append(tira, perfiles, crear("div", { className: "pie" }, crear("span", { className: "hueco" }), crear("button", { className: "pildora azul", textContent: T("Descargar {0}", urls.length), onclick: () => enviar?.() })));
  pintar().catch(e => mensaje(e.message || String(e)));
}

// ---------- En curso ----------
const minis = new Map();
function mini() {
  const m = { portada: portada(), titulo: crear("b"), estado: crear("small") };
  m.raiz = crear("div", { className: "mini" }, m.portada, crear("div", {}, m.titulo, m.estado));
  m.raiz.insertAdjacentHTML("beforeend", '<svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16"/><circle cx="20" cy="20" r="16" transform="rotate(-90 20 20)"/></svg>');
  m.arco = m.raiz.querySelector("circle + circle");
  return m;
}
const verTodas = crear("button", { className: "texto", textContent: T("Ver todas"), onclick: () => pedir("abrir_principal") });
async function actualizar() {
  const ts = (await pedir("estado")).filter(t => !["lista", "pausada"].includes(t.estado)).reverse().slice(0, 3);
  for (const id of [...minis.keys()]) if (!ts.some(t => t.id === id)) minis.delete(id);
  const nodos = ts.map(t => {
    if (!minis.has(t.id)) minis.set(t.id, mini());
    const m = minis.get(t.id);
    C.cambiarPortada(m.portada, t.miniatura);
    m.titulo.textContent = t.titulo;
    m.estado.textContent = t.estado === "error" ? T("No se pudo descargar") : C.detalleEstado(t);
    m.raiz.classList.toggle("error", t.estado === "error");
    m.arco.style.display = t.descargado ? "" : "none"; // con cero, el trazo redondo deja un punto
    m.arco.setAttribute("stroke-dasharray", `${t.total ? t.descargado / t.total * 100.5 : 0} 101`);
    return m.raiz;
  });
  $("curso").hidden = !ts.length;
  if (nodos.length !== $("curso").children.length - 1 || nodos.some((n, i) => $("curso").children[i] !== n)) $("curso").replaceChildren(...nodos, verTodas);
}

C.prepararPagina();
let espera;
$("enlace").oninput = () => { clearTimeout(espera); espera = setTimeout(leer, 250); };
$("enlace").onpaste = C.pegarVarios;
$("entrada").onsubmit = e => { e.preventDefault(); enviar ? enviar() : leer(); };
$("ocultar").onclick = ocultar;
// Al abrirse, el foco pasa de la ventana a la página y Windows lo cuenta como pérdida: se comprueba un momento después
addEventListener("blur", () => setTimeout(() => { if (!document.hasFocus()) ocultar(); }, 150));
addEventListener("keydown", e => { if (e.key === "Escape") ocultar(); });
addEventListener("contextmenu", e => { if (e.target.localName !== "input") e.preventDefault(); });

// ---------- Enlaces copiados o enviados por la extensión ----------
let despedida;
const despedir = () => { clearTimeout(despedida); despedida = setTimeout(() => { if (!document.hasFocus()) ocultar(); }, 8000); };
/** Solo pregunta: no se conecta a ningún sitio hasta que la persona pulsa. */
function ofrecer(url) {
  turno++;
  mensaje(T("Has copiado un enlace de {0}", new URL(url).hostname.replace(/^www\./, "")));
  $("panel").append(crear("div", { className: "pie" },
    crear("button", { className: "texto", textContent: T("No avisar más"), title: T("Puedes volver a activarlo en Ajustes"), onclick: () => { C.guardarPrefs({ ...C.leerPrefs(), avisar: false }); ocultar(); } }),
    crear("span", { className: "hueco" }), crear("button", { className: "pildora azul", textContent: T("Elegir calidad"), onclick: () => { clearTimeout(despedida); leer(); } })));
  despedir();
}
async function recibir() {
  const e = await pedir("enlace_pendiente");
  clearTimeout(despedida);
  if (e) $("enlace").value = e.url;
  if (e?.copiado) ofrecer(e.url);
  else {
    $("enlace").focus();
    $("enlace").select();
    if (e) leer();
  }
  await actualizar();
}
addEventListener("storage", () => { if (C.idiomaDe(C.leerPrefs()) !== C.idioma) location.reload(); });
addEventListener("pointerover", () => clearTimeout(despedida));
document.documentElement.addEventListener("pointerleave", () => { if (!document.hasFocus()) despedir(); });
await ventana.listen("abierta", recibir);
recibir();
// La ventana mide lo que mide su contenido
new ResizeObserver(() => pedir("altura", { alto: $("capsula").offsetHeight + 52 })).observe($("capsula"));
for (;;) {
  if (!document.hidden) await actualizar().catch(console.error);
  await new Promise(r => setTimeout(r, 700));
}
