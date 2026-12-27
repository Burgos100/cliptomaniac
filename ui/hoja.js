// Hoja «Nueva descarga»: analiza el enlace y deja elegir calidad, extras y fragmento.
import * as C from "./comun.js";
import { T, crear, icono, portada } from "./comun.js";

/** entera: lee la lista de reproducción a la que pertenece el vídeo del enlace. */
export async function abrirHoja(hoja, url, prefs, base, hacer, entera = false) {
  const cerrar = () => hoja.close();
  hoja.replaceChildren(crear("div", { className: "espera" }, crear("p", { textContent: entera ? T("Leyendo la lista…") : T("Leyendo el enlace…") }),
    crear("div", { className: "progreso sinfin" }, crear("div")), crear("button", { className: "pildora", textContent: T("Cancelar"), onclick: cerrar })));
  const turno = hoja.turno = Symbol();
  if (!hoja.open) hoja.showModal();
  let info;
  try { info = await C.analizar(url, prefs.elegidas, entera); } catch (e) {
    const [arreglo, destino] = C.solucion(e.message || String(e));
    if (hoja.turno === turno && hoja.open) hoja.replaceChildren(crear("div", { className: "espera" }, crear("h1", { textContent: T("No se pudo leer el enlace") }),
      crear("p", { textContent: C.explicar(e.message || String(e)), title: String(e), style: "user-select: text" }), ...(arreglo ? [crear("button", { className: "pildora azul", textContent: arreglo, onclick: () => { cerrar(); hacer.irA(destino); } })] : []), crear("button", { className: "pildora", textContent: T("Cerrar"), onclick: cerrar })));
    return;
  }
  if (hoja.turno !== turno || !hoja.open) return; // se cerró mientras tanto

  const esLista = info.cuantos != null, conLista = /[?&]list=/.test(url) && (!esLista || entera), corta = !esLista && info.duracion > 1 && !info.directo;
  const soloAudio = !esLista && !info.calidades.length && info.audio != null;
  const calidades = info.calidades.length ? info.calidades.slice(0, 6) : esLista ? [2160, 1080, 720, 480].map(altura => ({ altura })) : [{ altura: 0 }];
  const subs = esLista ? C.SUBS : C.subtitulos(info);
  // La calidad preferida o, si no existe, la más cercana por debajo
  const cercana = h => !h ? calidades[0].altura : (calidades.find(c => c.altura <= h) || calidades.at(-1)).altura;
  const d = { ...prefs, tipo: soloAudio ? "audio" : prefs.tipo, altura: cercana(prefs.altura) };
  let desde = 0, hasta = Math.floor(info.duracion), porPartes = false;

  const tipos = crear("div", { className: "segmentos", role: "group", "aria-label": T("Qué descargar") },
    ...[["video", T("Vídeo")], ["audio", T("Solo audio")]].map(([t, n]) => crear("button", { textContent: n, disabled: soloAudio && t === "video", onclick: () => { d.tipo = t; pintar(); } })));
  const opciones = crear("div", { className: "bloque" }), extras = crear("div", { className: "bloque" });
  const destino = crear("span");
  const nota = (h, i) => i === 0 && h > 1080 ? T("La mejor") : h === 1080 ? T("Recomendada") : h === 720 ? T("Para el móvil") : i === calidades.length - 1 && i ? T("La más ligera") : h ? "" : T("La mejor disponible");

  function pintar() {
    [...tipos.children].forEach((b, i) => b.setAttribute("aria-pressed", (i === 0) === (d.tipo === "video")));
    const fila = (nombre, texto, peso, si, elegir) => crear("button", { className: "calidad", "aria-pressed": si, onclick: () => { elegir(); pintar(); } },
      crear("b", { textContent: nombre }), crear("span", { textContent: texto }), crear("span", { textContent: peso ? C.tam(peso) : "" }), crear("i", {}, icono("hecho", 22)));
    opciones.replaceChildren(...(d.tipo === "video"
      ? calidades.map((c, i) => fila(c.altura ? C.nombreAltura(c.altura) : T("Vídeo"), nota(c.altura, i), c.peso, d.altura === c.altura, () => { d.altura = c.altura; }))
      : [["mp3", "MP3", T("Suena en cualquier sitio")], ["m4a", "M4A", T("Buena calidad, ocupa poco")], ["flac", "FLAC", T("Para editar, ocupa más")], ["best", "Original", T("Sin convertir"), info.audio]]
        .map(([v, n, t, p]) => fila(n, t, p, d.audio === v, () => { d.audio = v; }))));
    const extra = (clave, nombre, texto, puede = true, si = d[clave], cambiar = () => { d[clave] = !d[clave]; pintar(); }) => crear("div", { className: "extra" },
      crear("div", { id: "ex" + clave }, nombre, ...(texto ? [crear("small", { textContent: texto })] : [])),
      crear("button", { className: "interruptor", role: "switch", "aria-labelledby": "ex" + clave, "aria-checked": puede && !!si, disabled: !puede, onclick: cambiar }));
    extras.replaceChildren(
      ...(conLista ? [extra("entera", T("Lista de reproducción"), esLista ? T("Marca los vídeos que quieres") : T("El enlace incluye una"), true, esLista, () => abrirHoja(hoja, url, prefs, base, hacer, !esLista))] : []),
      ...(d.tipo === "video" ? [extra("subs", T("Subtítulos en español"), !subs ? T("Este vídeo no tiene") : subs.automaticos ? T("Generados por el sitio") : "", !!subs)] : []),
      extra("caratula", T("Carátula, título y autor")),
      ...(/youtube/i.test(info.sitio) ? [extra("patrocinios", T("Quitar patrocinios"), T("Corta los anuncios del autor"))] : []));
    destino.textContent = C.carpetaDe(prefs, d.tipo, base);
    mirarRepetido();
  }

  // ---------- ¿Ya lo tienes? ----------
  const repe = crear("div", { className: "repe", role: "status", hidden: true });
  let ya = null, miradoTipo = "";
  async function mirarRepetido() {
    if (esLista) return;
    const tipo = d.tipo;
    if (miradoTipo !== tipo) {
      miradoTipo = tipo;
      [ya] = await C.repetidos([{ url, id: info.id }], { ...prefs, tipo }, base, true);
      if (tipo !== d.tipo) return;
    }
    repe.replaceChildren(...C.tiraRepetidos(porPartes ? [] : [ya], [url]));
    repe.hidden = !repe.childNodes.length;
    bajar.textContent = !repe.hidden && ya.archivo ? T("Descargar otra vez") : T("Descargar");
  }

  // ---------- Fragmento ----------
  const tramo = crear("section", { className: "tramo", hidden: !corta });
  if (corta) {
    const total = Math.floor(info.duracion), marco = crear("div", { className: "marco" }), cuadros = crear("div", { className: "cuadros" }, ...Array.from({ length: 6 }, () => portada(info.miniatura)));
    const mando = nombre => crear("input", { type: "range", min: 0, max: total, step: 1, "aria-label": nombre });
    const caja = nombre => crear("input", { "aria-label": nombre, spellcheck: false });
    const [a, b, ta, tb] = [mando(T("Desde")), mando(T("Hasta")), caja(T("Desde")), caja(T("Hasta"))];
    const tira = crear("div", { className: "tira" }, cuadros, marco, a, b);
    const modo = crear("div", { className: "segmentos", role: "group", "aria-label": T("Qué parte") },
      crear("button", { textContent: T("Vídeo entero"), onclick: () => { porPartes = false; medir(); mirarRepetido(); } }), crear("button", { textContent: T("Solo una parte"), onclick: () => { porPartes = true; medir(); mirarRepetido(); } }));
    const medir = () => {
      const [x, y] = porPartes ? [desde, hasta] : [0, total];
      a.value = x; b.value = y; ta.value = C.tiempo(x); tb.value = C.tiempo(y);
      ta.disabled = tb.disabled = !porPartes;
      marco.style.left = x / total * 100 + "%"; marco.style.right = 100 - y / total * 100 + "%";
      cuadros.style.opacity = porPartes ? .55 : 1;
      tira.classList.toggle("entero", !porPartes);
      [...modo.children].forEach((e, i) => e.setAttribute("aria-pressed", (i === 1) === porPartes));
    };
    const poner = (x, y) => { desde = Math.max(0, Math.min(x, total - 1)); hasta = Math.min(total, Math.max(y, desde + 1)); medir(); };
    a.oninput = () => poner(Math.min(+a.value, hasta - 1), hasta);
    b.oninput = () => poner(desde, Math.max(+b.value, desde + 1));
    ta.onchange = () => poner(C.leerTiempo(ta.value) ?? desde, hasta);
    tb.onchange = () => poner(desde, C.leerTiempo(tb.value) ?? hasta);
    tramo.append(crear("header", {}, crear("h2", { textContent: T("Fragmento") }), ta, T("a"), tb), tira, modo);
    medir();
  }

  // ---------- Vídeos de una lista ----------
  const videos = crear("section", { className: "videos", hidden: !esLista }), bajar = crear("button", { className: "pildora azul", textContent: T("Descargar"), autofocus: true });
  const casillas = (info.entradas || []).map((v, i) => crear("input", { type: "checkbox", checked: !!v.titulo || !info.entradas.some(x => x.titulo), "aria-label": v.titulo || T("Vídeo {0}", i + 1) }));
  const marcados = () => casillas.flatMap((c, i) => c.checked ? [i + 1] : []);
  if (esLista) {
    const cuenta = crear("h2", { role: "status" }), alternar = crear("button", { className: "texto" });
    const contar = () => {
      const n = marcados().length;
      cuenta.textContent = T("{0} de {1}", n, casillas.length);
      alternar.textContent = n === casillas.length ? T("Quitar todos") : T("Marcar todos");
      bajar.disabled = !n;
      bajar.textContent = n ? T("Descargar {0}", n) : T("Descargar");
    };
    alternar.onclick = () => { const si = marcados().length < casillas.length; casillas.forEach(c => { c.checked = si; }); contar(); };
    videos.onchange = contar;
    videos.append(crear("header", {}, cuenta, alternar), crear("div", {}, ...info.entradas.map((v, i) => crear("label", { title: v.titulo || "" }, casillas[i],
      crear("span", { textContent: v.titulo || (casillas[i].checked ? T("Vídeo {0}", i + 1) : T("No disponible")) }), crear("small", { textContent: v.duracion ? C.tiempo(v.duracion) : "" })))));
    contar();
  }

  bajar.onclick = () => {
    const elegidos = marcados();
    Object.assign(prefs, { tipo: d.tipo, audio: d.audio, caratula: d.caratula, patrocinios: d.patrocinios });
    if (d.tipo === "video") { if (calidades.length > 1) prefs.altura = d.altura; if (subs) prefs.subs = d.subs; }
    hacer.guardar();
    cerrar();
    hacer.descargar({ ...d, subs: d.subs && subs, lista: conLista ? esLista : undefined, elegidos: elegidos.length < casillas.length ? elegidos : undefined, patrocinios: d.patrocinios && /youtube/i.test(info.sitio),
      tramo: porPartes ? [desde, hasta] : null, deNuevo: !!ya?.archivo }, info);
  };
  pintar();
  hoja.replaceChildren(
    crear("section", { className: esLista ? "izq con-lista" : "izq" }, portada(info.miniatura), crear("h1", { textContent: info.titulo || url }),
      crear("p", { className: "sub", textContent: [info.canal, C.nombreSitio(info.sitio), esLista ? T("{0} elementos", info.cuantos) : info.directo ? T("En directo") : info.duracion ? C.tiempo(info.duracion) : ""].filter(Boolean).join(", ") }),
      ...(esLista ? [videos] : [crear("div", { style: "flex: 0 1 auto; margin-top: auto" }, tramo)])),
    crear("section", { className: "der" }, repe, tipos, crear("div", { className: "listas" }, opciones, extras),
      crear("button", { className: "texto", style: "align-self: flex-start", textContent: T("Todas las opciones"), onclick: () => { cerrar(); hacer.opciones(); } }),
      crear("footer", {}, crear("button", { className: "destino", title: T("Cambiar la carpeta"), onclick: async () => { await hacer.elegirCarpeta(d.tipo); miradoTipo = ""; pintar(); } }, icono("carpeta"), destino),
        crear("button", { className: "pildora", textContent: T("Cancelar"), onclick: cerrar }), bajar)));
}
