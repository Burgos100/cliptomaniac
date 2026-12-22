// Comprueba, con el yt-dlp.exe real, que ninguna opción se pierde ni queda sin sitio. Uso: node prueba.mjs [ruta de yt-dlp.exe]
import assert from "node:assert";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { categorias, leerAyuda } from "./ui/opciones.js";
import { argumentos, leerTiempo, rangos, separarEnlaces, tiempo } from "./ui/comun.js";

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

const sinTexto = todas.filter(o => o.nombre === o.flag).map(o => o.flag);
console.log(`Bien: ${reales.size} opciones, todas en la interfaz.`, ...(sinTexto.length ? ["Sin traducir:", ...sinTexto] : []));
