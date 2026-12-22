// Carga la extensión en un navegador con un perfil vacío y pulsa su botón. Lo usa probar-instalador.ps1.
// Uso: node probar-extension.mjs <chrome.exe o msedge.exe> <carpeta extension> <enlace>
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";

const [,, navegador, carpeta, enlace] = process.argv;
const permitido = JSON.parse(readFileSync(import.meta.dirname + "/navegador.json", "utf8")).allowed_origins[0];
// El paquete de la tienda no lleva clave ni admite YouTube: tiene que explicarlo en vez de enviar
const tienda = !JSON.parse(readFileSync(carpeta + "/manifest.json", "utf8")).key;
const p = spawn(navegador, ["--remote-debugging-pipe", "--enable-unsafe-extension-debugging", "--no-first-run", "--no-default-browser-check",
  "--user-data-dir=" + mkdtempSync(tmpdir() + "/clip-"), "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const fin = (texto, codigo) => { console.log(texto); p.kill(); process.exit(codigo); };
setTimeout(() => fin("El navegador no responde", 1), 40000);

let n = 0, resto = "";
const esperas = new Map();
p.stdio[4].setEncoding("utf8").on("data", d => {
  const partes = (resto + d).split("\0");
  resto = partes.pop();
  for (const m of partes.map(x => JSON.parse(x))) if (m.id) esperas.get(m.id)(m);
});
const pedir = (method, params = {}, sessionId) => new Promise((bien, mal) => {
  esperas.set(++n, m => m.error ? mal(new Error(method + ": " + m.error.message)) : bien(m.result));
  p.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + "\0");
});
const dormir = ms => new Promise(r => setTimeout(r, ms));

try {
  const { id } = await pedir("Extensions.loadUnpacked", { path: carpeta });
  if (!tienda && permitido !== `chrome-extension://${id}/`) throw new Error(`navegador.json no admite la extensión ${id}`);
  const paginas = async () => (await pedir("Target.getTargets")).targetInfos;
  let obrero;
  for (let i = 0; i < 20 && !obrero; i++) { await dormir(500); obrero = (await paginas()).find(t => t.type === "service_worker" && t.url.includes(id)); }
  if (!obrero) throw new Error("La extensión no arranca");
  const { sessionId } = await pedir("Target.attachToTarget", { targetId: obrero.targetId, flatten: true });
  const lista = () => pedir("Runtime.evaluate", { expression: "!!globalThis.chrome?.action && typeof enviar === 'function'" }, sessionId);
  for (let i = 0; i < 40 && !(await lista()).result.value; i++) await dormir(250);
  const r = await pedir("Runtime.evaluate", { expression: `chrome.action.onClicked.dispatch({ url: ${JSON.stringify(enlace)} })` }, sessionId);
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  await dormir(6000); // se deja abierto, para ver que la app sigue delante
  const ayuda = (await paginas()).find(t => t.url.includes("ayuda.html"))?.url.split("#")[1];
  if (tienda) fin(`Paquete de la tienda: ${ayuda}`, ayuda === "excluido" ? 0 : 1);
  if (ayuda) throw new Error("La extensión no encuentra la app");
  fin("Enviado", 0);
} catch (e) { fin(e.message, 1); }
