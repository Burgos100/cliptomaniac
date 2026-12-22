import * as C from "./comun.js";
import { crear, pedir, portada } from "./comun.js";

const $ = id => document.getElementById(id);
const ventana = window.__TAURI__.window.getCurrentWindow();
const ocultar = () => pedir("ocultar");
let base, turno = 0, enviar = null;

function mensaje(texto, avance) {
  enviar = null;
  $("panel").hidden = !texto;
  $("panel").replaceChildren(crear("p", { textContent: texto || "", role: "status" }), ...(avance ? [crear("div", { className: "progreso sinfin" }, crear("div"))] : []));
}

async function leer() {
  const urls = C.separarEnlaces($("enlace").value), url = urls[0] || "", mio = ++turno;
  if (urls.length > 1) return varios(urls);
  if (!/^https?:\/\/\S+$/.test(url)) return mensaje(url && "Pega una dirección completa, que empiece por https://");
  mensaje("Leyendo el enlace…", true);
  const prefs = C.leerPrefs();
  let info;
  try { base ??= await pedir("opciones"); info = await C.analizar(url, prefs.elegidas); } catch (e) {
    if (mio === turno) mensaje(C.explicar(e.message || String(e)));
    return;
  }
  if (mio !== turno) return; // ya se pegó otro enlace

  const esLista = info.cuantos != null, subs = esLista ? { idiomas: ["es", "es-.*"] } : C.subtitulos(info), youtube = /youtube/i.test(info.sitio);
  const hay = info.calidades.length ? info.calidades : esLista ? [2160, 1080, 720].map(altura => ({ altura })) : info.audio != null ? [] : [{ altura: 0 }];
  // Tres calidades útiles: la mejor, 1080p y 720p, o las primeras que haya
  const elegidas = [...new Set([hay[0], hay.find(c => c.altura === 1080), hay.find(c => c.altura === 720), ...hay].filter(Boolean))].slice(0, 3).sort((a, b) => b.altura - a.altura);
  const d = { ...prefs, tipo: elegidas.length ? prefs.tipo : "audio" };
  d.altura = (elegidas.find(c => !prefs.altura || c.altura <= prefs.altura) || elegidas.at(-1) || {}).altura;
  const losas = crear("div", { className: "losas", role: "group", "aria-label": "Qué descargar" }), extras = crear("div", { style: "display: contents" });

  function pintar() {
    const losa = (nombre, nota, si, elegir) => crear("button", { "aria-pressed": si, onclick: () => { elegir(); pintar(); } }, crear("b", { textContent: nombre }), nota);
    losas.replaceChildren(...elegidas.map(c => losa(c.altura ? C.nombreAltura(c.altura) : "Vídeo", c.peso ? C.tam(c.peso) : "MP4", d.tipo === "video" && d.altura === c.altura, () => { d.tipo = "video"; d.altura = c.altura; })),
      losa("Solo audio", d.audio === "best" ? "Original" : d.audio.toUpperCase(), d.tipo === "audio", () => { d.tipo = "audio"; }));
    const extra = (clave, nombre, puede) => crear("button", { className: "extraC", textContent: nombre, disabled: !puede, title: puede ? "" : "No disponible", "aria-pressed": puede && !!d[clave], onclick: () => { d[clave] = !d[clave]; pintar(); } });
    extras.replaceChildren(extra("subs", "Subtítulos", !!subs && d.tipo === "video"), extra("caratula", "Carátula", true), extra("patrocinios", "Sin patrocinios", youtube));
  }
  enviar = async () => {
    enviar = null;
    const conLista = !esLista && /[?&]list=/.test(url);
    try {
      const args = C.argumentos({ ...d, subs: d.subs && subs, patrocinios: d.patrocinios && youtube, lista: conLista ? false : undefined }, prefs.elegidas);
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
      crear("p", { className: "sub", textContent: [info.canal, C.nombreSitio(info.sitio), esLista ? info.cuantos + " elementos" : info.duracion ? C.tiempo(info.duracion) : ""].filter(Boolean).join(", ") }))),
    losas, crear("div", { className: "pie" }, extras, crear("span", { className: "hueco" }), crear("button", { className: "pildora azul", textContent: "Descargar", onclick: () => enviar?.() })));
}

/** Varios enlaces no se analizan uno a uno: van a la cola con lo elegido la última vez. */
function varios(urls) {
  const prefs = C.leerPrefs(), d = C.rapida(prefs);
  mensaje(`${urls.length} enlaces. Se descargarán como ${C.describir(d)}.`);
  enviar = async () => {
    enviar = null;
    try {
      base ??= await pedir("opciones");
      const args = C.argumentos(d, prefs.elegidas);
      for (const u of urls) await pedir("descargar", { encargo: { urls: [u], args, carpeta: C.carpetaDe(prefs, d.tipo, base), etiqueta: C.describir(d) } });
    } catch (e) { return mensaje(e.message || String(e)); }
    $("enlace").value = "";
    $("enlace").focus();
    mensaje("");
    await actualizar();
  };
  $("panel").append(crear("div", { className: "pie" }, crear("span", { className: "hueco" }), crear("button", { className: "pildora azul", textContent: `Descargar ${urls.length}`, onclick: () => enviar?.() })));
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
const verTodas = crear("button", { className: "texto", textContent: "Ver todas", onclick: () => pedir("abrir_principal") });
async function actualizar() {
  const ts = (await pedir("estado")).filter(t => !["lista", "pausada"].includes(t.estado)).reverse().slice(0, 3);
  for (const id of [...minis.keys()]) if (!ts.some(t => t.id === id)) minis.delete(id);
  const nodos = ts.map(t => {
    if (!minis.has(t.id)) minis.set(t.id, mini());
    const m = minis.get(t.id);
    C.cambiarPortada(m.portada, t.miniatura);
    m.titulo.textContent = t.titulo;
    m.estado.textContent = t.estado === "error" ? "No se pudo descargar" : C.detalleEstado(t);
    m.raiz.classList.toggle("error", t.estado === "error");
    m.arco.style.display = t.descargado ? "" : "none"; // con cero, el trazo redondo deja un punto
    m.arco.setAttribute("stroke-dasharray", `${t.total ? t.descargado / t.total * 100.5 : 0} 101`);
    return m.raiz;
  });
  $("curso").hidden = !ts.length;
  if (nodos.length !== $("curso").children.length - 1 || nodos.some((n, i) => $("curso").children[i] !== n)) $("curso").replaceChildren(...nodos, verTodas);
}

C.ponerIconos();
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
  mensaje("Has copiado un enlace de " + new URL(url).hostname.replace(/^www\./, ""));
  $("panel").append(crear("div", { className: "pie" },
    crear("button", { className: "texto", textContent: "No avisar más", title: "Puedes volver a activarlo en la ventana principal", onclick: () => { C.guardarPrefs({ ...C.leerPrefs(), avisar: false }); ocultar(); } }),
    crear("span", { className: "hueco" }), crear("button", { className: "pildora azul", textContent: "Elegir calidad", onclick: () => { clearTimeout(despedida); leer(); } })));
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
