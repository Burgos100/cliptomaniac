// Hoja «Nueva descarga»: analiza el enlace y deja elegir calidad, extras y fragmento.
import * as C from "./comun.js";
import { crear, icono, portada } from "./comun.js";

export async function abrirHoja(hoja, url, prefs, base, hacer) {
  const cerrar = () => hoja.close();
  hoja.replaceChildren(crear("div", { className: "espera" }, crear("p", { textContent: "Leyendo el enlace…" }),
    crear("div", { className: "progreso sinfin" }, crear("div")), crear("button", { className: "pildora", textContent: "Cancelar", onclick: cerrar })));
  const turno = hoja.turno = Symbol();
  hoja.showModal();
  let info;
  try { info = await C.analizar(url, prefs.elegidas); } catch (e) {
    if (hoja.turno === turno && hoja.open) hoja.replaceChildren(crear("div", { className: "espera" }, crear("h1", { textContent: "No se pudo leer el enlace" }),
      crear("p", { textContent: C.explicar(e.message || String(e)), title: String(e), style: "user-select: text" }), crear("button", { className: "pildora", textContent: "Cerrar", onclick: cerrar })));
    return;
  }
  if (hoja.turno !== turno || !hoja.open) return; // se cerró mientras tanto

  const esLista = info.cuantos != null, conLista = !esLista && /[?&]list=/.test(url), corta = !esLista && info.duracion > 1 && !info.directo;
  const soloAudio = !esLista && !info.calidades.length && info.audio != null;
  const calidades = info.calidades.length ? info.calidades.slice(0, 6) : esLista ? [2160, 1080, 720, 480].map(altura => ({ altura })) : [{ altura: 0 }];
  const subs = esLista ? { idiomas: ["es", "es-.*"] } : C.subtitulos(info);
  // La calidad preferida o, si no existe, la más cercana por debajo
  const cercana = h => !h ? calidades[0].altura : (calidades.find(c => c.altura <= h) || calidades.at(-1)).altura;
  const d = { ...prefs, tipo: soloAudio ? "audio" : prefs.tipo, altura: cercana(prefs.altura), entera: false };
  let desde = 0, hasta = Math.floor(info.duracion), porPartes = false;

  const tipos = crear("div", { className: "segmentos", role: "group", "aria-label": "Qué descargar" },
    ...[["video", "Vídeo"], ["audio", "Solo audio"]].map(([t, n]) => crear("button", { textContent: n, disabled: soloAudio && t === "video", onclick: () => { d.tipo = t; pintar(); } })));
  const opciones = crear("div", { className: "bloque" }), extras = crear("div", { className: "bloque" });
  const destino = crear("span");
  const nota = (h, i) => i === 0 && h > 1080 ? "La mejor" : h === 1080 ? "Recomendada" : h === 720 ? "Para el móvil" : i === calidades.length - 1 && i ? "La más ligera" : h ? "" : "La mejor disponible";

  function pintar() {
    [...tipos.children].forEach((b, i) => b.setAttribute("aria-pressed", (i === 0) === (d.tipo === "video")));
    const fila = (nombre, texto, peso, si, elegir) => crear("button", { className: "calidad", "aria-pressed": si, onclick: () => { elegir(); pintar(); } },
      crear("b", { textContent: nombre }), crear("span", { textContent: texto }), crear("span", { textContent: peso ? C.tam(peso) : "" }), crear("i", {}, icono("hecho", 22)));
    opciones.replaceChildren(...(d.tipo === "video"
      ? calidades.map((c, i) => fila(c.altura ? C.nombreAltura(c.altura) : "Vídeo", nota(c.altura, i), c.peso, d.altura === c.altura, () => { d.altura = c.altura; }))
      : [["mp3", "MP3", "Suena en cualquier sitio"], ["m4a", "M4A", "Buena calidad, ocupa poco"], ["flac", "FLAC", "Para editar, ocupa más"], ["best", "Original", "Sin convertir", info.audio]]
        .map(([v, n, t, p]) => fila(n, t, p, d.audio === v, () => { d.audio = v; }))));
    const extra = (clave, nombre, texto, puede = true) => crear("div", { className: "extra" },
      crear("div", { id: "ex" + clave }, nombre, ...(texto ? [crear("small", { textContent: texto })] : [])),
      crear("button", { className: "interruptor", role: "switch", "aria-labelledby": "ex" + clave, "aria-checked": puede && !!d[clave], disabled: !puede, onclick: () => { d[clave] = !d[clave]; pintar(); } }));
    extras.replaceChildren(
      ...(conLista ? [extra("entera", "Toda la lista de reproducción", "El enlace incluye una")] : []),
      ...(d.tipo === "video" ? [extra("subs", "Subtítulos en español", !subs ? "Este vídeo no tiene" : subs.automaticos ? "Generados por el sitio" : "", !!subs)] : []),
      extra("caratula", "Carátula, título y autor"),
      ...(/youtube/i.test(info.sitio) ? [extra("patrocinios", "Quitar patrocinios", "Corta los anuncios del autor")] : []));
    destino.textContent = C.carpetaDe(prefs, d.tipo, base);
  }

  // ---------- Fragmento ----------
  const tramo = crear("section", { className: "tramo", hidden: !corta });
  if (corta) {
    const total = Math.floor(info.duracion), marco = crear("div", { className: "marco" }), cuadros = crear("div", { className: "cuadros" }, ...Array.from({ length: 6 }, () => portada(info.miniatura)));
    const mando = nombre => crear("input", { type: "range", min: 0, max: total, step: 1, "aria-label": nombre });
    const caja = nombre => crear("input", { "aria-label": nombre, spellcheck: false });
    const [a, b, ta, tb] = [mando("Desde"), mando("Hasta"), caja("Desde"), caja("Hasta")];
    const tira = crear("div", { className: "tira" }, cuadros, marco, a, b);
    const modo = crear("div", { className: "segmentos", role: "group", "aria-label": "Qué parte" },
      crear("button", { textContent: "Vídeo entero", onclick: () => { porPartes = false; medir(); } }), crear("button", { textContent: "Solo una parte", onclick: () => { porPartes = true; medir(); } }));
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
    tramo.append(crear("header", {}, crear("h2", { textContent: "Fragmento" }), ta, "a", tb), tira, modo);
    medir();
  }

  const descargar = () => {
    Object.assign(prefs, { tipo: d.tipo, audio: d.audio, caratula: d.caratula, patrocinios: d.patrocinios });
    if (d.tipo === "video") { if (calidades.length > 1) prefs.altura = d.altura; if (subs) prefs.subs = d.subs; }
    hacer.guardar();
    cerrar();
    hacer.descargar({ ...d, subs: d.subs && subs, lista: conLista ? d.entera : undefined, patrocinios: d.patrocinios && /youtube/i.test(info.sitio),
      tramo: porPartes ? [desde, hasta] : null }, d.entera ? {} : info);
  };
  pintar();
  hoja.replaceChildren(
    crear("section", { className: "izq" }, portada(info.miniatura), crear("h1", { textContent: info.titulo || url }),
      crear("p", { className: "sub", textContent: [info.canal, C.nombreSitio(info.sitio), esLista ? info.cuantos + " elementos" : info.directo ? "En directo" : info.duracion ? C.tiempo(info.duracion) : ""].filter(Boolean).join(", ") }),
      crear("div", { style: "flex: 0 1 auto; margin-top: auto" }, tramo)),
    crear("section", { className: "der" }, tipos, crear("div", { className: "listas" }, opciones, extras),
      crear("button", { className: "texto", style: "align-self: flex-start", textContent: "Todas las opciones", onclick: () => { cerrar(); hacer.opciones(); } }),
      crear("footer", {}, crear("button", { className: "destino", title: "Cambiar la carpeta", onclick: async () => { await hacer.elegirCarpeta(d.tipo); pintar(); } }, icono("carpeta"), destino),
        crear("button", { className: "pildora", textContent: "Cancelar", onclick: cerrar }), crear("button", { className: "pildora azul", textContent: "Descargar", autofocus: true, onclick: descargar }))));
}
