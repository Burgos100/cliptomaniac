// Firma un instalador: node firmar.mjs <versión> <instalador.exe>. Deja la firma al lado, en .firma.
// La clave privada llega en CLAVE_FIRMA (PKCS8 en base64). La firma incluye la versión, para que nadie pueda hacer pasar un instalador antiguo por uno nuevo.
import { createPrivateKey, createPublicKey, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [version, archivo] = process.argv.slice(2);
if (!process.env.CLAVE_FIRMA) throw new Error("Falta CLAVE_FIRMA");
const clave = createPrivateKey({ key: Buffer.from(process.env.CLAVE_FIRMA, "base64"), format: "der", type: "pkcs8" });
const publica = createPublicKey(clave).export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
if (publica !== readFileSync("clave-publica.txt", "utf8").trim()) throw new Error("La clave privada no es la pareja de clave-publica.txt: la app rechazaría esta firma");
writeFileSync(archivo + ".firma", sign(null, Buffer.concat([Buffer.from(`cliptomaniac ${version}\n`), readFileSync(archivo)]), clave).toString("hex"));
console.log("Firmado:", archivo);
