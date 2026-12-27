// Comprueba, con el yt-dlp.exe real, que ninguna opción se pierde ni queda sin sitio. Uso: node prueba.mjs [ruta de yt-dlp.exe]
import assert from "node:assert";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { categorias, leerAyuda } from "./ui/opciones.js";
import { argumentos, explicar, leerTiempo, rangos, separarEnlaces, solucion, tiempo } from "./ui/comun.js";
import INGLES from "./ui/ingles.js";

const aqui = import.meta.dirname;
const ayuda = execFileSync(process.argv[2] || aqui + "/../yt-dlp.exe", ["--ignore-config", "--encoding", "utf-8", "--help"], { encoding: "utf8", env: { ...process.env, COLUMNS: "5000" } });
const secciones = leerAyuda(ayuda, JSON.parse(readFileSync(aqui + "/ui/etiquetas.json", "utf8")));
const todas = secciones.flatMap(s => s.opciones);
const reales = new Set([...ayuda.split("  Preset Aliases:")[0].matchAll(/^ {4}(?:-\w, )?(--[\w-]+)/gm)].map(m => m[1]));
assert(reales.size > 200);
assert.deepEqual(new Set(todas.flatMap(o => [o.flag, o.no]).filter(Boolean)), reales);

const cats = categorias(secciones);
const puestas = new Set(cats.flatMap(c => [...c.visibles, ...c.resto]));
assert.equal(puestas.size, todas.length);
assert.equal(cats.reduce((n, c) => n + c.total, 0), todas.length);

const porFlag = Object.fromEntries(todas.map(o => [o.flag, o]));
assert.equal(porFlag["--write-subs"].defecto, "no");
assert.equal(porFlag["--part"].defecto, "sí");

const base = { tipo: "video", altura: 1080, contenedor: "mp4", audio: "mp3" };
assert.deepEqual(argumentos(base, {}), ["-S", "res:1080,vcodec:h264,acodec:aac", "--merge-output-format", "mp4", "--remux-video", "mp4", "-o", "%(title)s [%(id)s]%(height& {}p|)s.%(ext)s"]);
assert.deepEqual(argumentos({ ...base, tipo: "audio", tramo: [65, 90] }, { "--js-runtimes": [["bun"]], "--no-js-runtimes": [[]], "--proxy": [['""']] }).slice(-10),
  ["--download-sections", "*65-90", "--force-overwrites", "-o", "%(title)s [%(id)s] 1.05-1.30.%(ext)s", "--no-js-runtimes", "--js-runtimes", "bun", "--proxy", ""]);
assert.throws(() => argumentos(base, { "--print-to-file": [["title", ""]] }));
assert.deepEqual([leerTiempo("1:05"), leerTiempo("1:00:05"), leerTiempo("x")], [65, 3605, null]);
assert.equal(tiempo(3605), "1:00:05");

assert.equal(argumentos({ ...base, tramo: [0, 9] }, {})[1], "res:1080,proto:m3u8,vcodec:h264,acodec:aac");

assert.equal(rangos([1, 2, 3, 7, 9, 10]), "1-3,7,9-10");
assert.deepEqual(argumentos({ ...base, elegidos: [2, 3] }, { "--playlist-items": [["9"]] }).slice(-4), ["--playlist-items", "9", "--playlist-items", "2-3"]);
assert.deepEqual(separarEnlaces("Mira: https://a.es/1, y\nhttps://b.es/2 https://a.es/1"), ["https://a.es/1", "https://b.es/2"]);
assert.deepEqual([separarEnlaces(" ytsearch:dos gatos "), separarEnlaces("  ")], [["ytsearch:dos gatos"], []]);

assert.equal(argumentos({ ...base, deNuevo: true }, {}).includes("--force-overwrites"), true);
assert.equal(solucion("ERROR: Sign in to confirm you're not a bot")[1], "--cookies-from-browser");
assert.equal(solucion("ERROR: Could not copy Chrome cookie database")[0], "Elegir otro navegador");
assert.deepEqual([explicar("algo raro"), solucion("algo raro")], ["algo raro", []]);

// Todo texto en español tiene su versión en inglés, con los mismos huecos, y no sobra ninguna
const leer = f => readFileSync(aqui + "/ui/" + f, "utf8"), etiquetas = JSON.parse(leer("etiquetas.json"));
const textos = new Set(Object.values(etiquetas.opciones).flat());
for (const f of ["app.js", "capsula.js", "comun.js", "hoja.js", "opciones.js"]) for (const m of leer(f).matchAll(/\bT\("((?:[^"\\]|\\.)*)"/g)) textos.add(JSON.parse(`"${m[1]}"`));
for (const f of ["index.html", "capsula.html"]) for (const m of leer(f).replace(/&#x\w+;/g, "").matchAll(/>([^<]+)<|(?:title|aria-label|placeholder)="([^"]+)"/g)) if (/\p{L}/u.test(m[1] ?? m[2])) textos.add((m[1] ?? m[2]).trim());
const huecos = t => (t.match(/\{\d\}/g) || []).sort().join();
assert.deepEqual([...textos].filter(t => !INGLES[t]), [], "sin traducir al inglés");
assert.deepEqual(Object.keys(INGLES).filter(t => !textos.has(t)), [], "traducciones que ya no se usan");
assert.deepEqual(Object.entries(INGLES).filter(([a, b]) => huecos(a) !== huecos(b)), [], "huecos distintos");

const sinTexto = todas.filter(o => o.nombre === o.flag).map(o => o.flag);
console.log(`Bien: ${reales.size} opciones, todas en la interfaz.`, ...(sinTexto.length ? ["Sin traducir:", ...sinTexto] : []));
