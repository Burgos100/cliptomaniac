//! Actualización de la propia app, y aviso de la de yt-dlp, desde las versiones publicadas en GitHub.
//! Los instaladores van firmados: la clave privada está en los secretos de GitHub y la pública, aquí dentro.
use crate::{idioma::tr, motor};
use ed25519_compact::{PublicKey, Signature};
use serde_json::Value;
use std::{fs, os::windows::process::CommandExt, path::{Path, PathBuf}, process::Command, sync::Mutex, time::Duration};
use tauri::{AppHandle, Manager};

const REPO: &str = "Burgos100/cliptomaniac";
const CLAVE_PUBLICA: &str = include_str!("../clave-publica.txt");
/// Versión descargada y comprobada, a la espera de un momento en que no moleste.
static LISTA: Mutex<Option<String>> = Mutex::new(None);

/// Las pruebas ponen aquí un servidor propio, solo en este mismo PC. La firma se comprueba igual.
fn de_prueba() -> Option<String> {
    std::env::var("CLIPTOMANIAC_PRUEBA").ok().filter(|o| o.starts_with("http://127.0.0.1:"))
}

fn web(sitio: &str) -> String {
    de_prueba().unwrap_or(format!("https://{sitio}"))
}

/// curl viene con Windows desde la versión 1803.
fn curl(args: &[&str]) -> Option<Vec<u8>> {
    let ruta = PathBuf::from(std::env::var_os("SystemRoot")?).join("System32").join("curl.exe");
    let s = Command::new(ruta).args(["-sfL", "--proto", if de_prueba().is_some() { "=http" } else { "=https" }, "--connect-timeout", "15"]).args(args).creation_flags(motor::SIN_CONSOLA).output().ok()?;
    s.status.success().then_some(s.stdout)
}

fn numeros(v: &str) -> Option<Vec<u64>> {
    v.split('.').map(|n| n.parse().ok()).collect()
}

fn mas_nueva(publicada: &str, actual: &str) -> bool {
    matches!((numeros(publicada), numeros(actual)), (Some(p), Some(a)) if p > a)
}

/// Número de la versión publicada de la app o de yt-dlp, si es más nueva que la actual.
#[tauri::command(async)]
pub fn buscar_version(que: String, actual: String) -> Result<Option<String>, String> {
    let repo = if que == "yt" { "yt-dlp/yt-dlp" } else { REPO };
    let v: Value = curl(&[&format!("{}/repos/{repo}/releases/latest", web("api.github.com"))]).and_then(|r| serde_json::from_slice(&r).ok()).ok_or(tr("GitHub no responde", "GitHub isn't responding"))?;
    let publicada = v["tag_name"].as_str().ok_or(tr("GitHub no responde", "GitHub isn't responding"))?.trim_start_matches('v');
    Ok(mas_nueva(publicada, &actual).then(|| publicada.to_string()))
}

fn de_hex(t: &str) -> Option<Vec<u8>> {
    let t = t.trim().as_bytes();
    t.chunks(2).map(|p| u8::from_str_radix(std::str::from_utf8(p).ok()?, 16).ok()).collect()
}

/// La firma cubre el número de versión además del archivo: un instalador antiguo no puede pasar por nuevo.
fn firma_valida(clave: &str, version: &str, instalador: &[u8], firma: &str) -> bool {
    let (Some(c), Some(f)) = (de_hex(clave), de_hex(firma)) else { return false };
    let (Ok(c), Ok(f)) = (PublicKey::from_slice(&c), Signature::from_slice(&f)) else { return false };
    c.verify([format!("cliptomaniac {version}\n").as_bytes(), instalador].concat(), &f).is_ok()
}

fn instalada() -> bool {
    std::env::current_exe().is_ok_and(|p| p.with_file_name("unins000.exe").exists())
}

fn carpeta(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_local_data_dir().map(|d| d.join("actualizacion")).map_err(|e| e.to_string())
}

/// Ruta del instalador si está descargado y su firma es buena.
fn comprobado(carpeta: &Path, version: &str) -> Option<PathBuf> {
    let ruta = carpeta.join(format!("Cliptomaniac-{version}-instalador.exe"));
    let firma = fs::read_to_string(ruta.with_extension("exe.firma")).ok()?;
    firma_valida(CLAVE_PUBLICA, version, &fs::read(&ruta).ok()?, &firma).then_some(ruta)
}

/// Descarga la versión, si hace falta, y comprueba su firma.
fn preparar(app: &AppHandle, version: &str) -> Result<(), String> {
    if !mas_nueva(version, env!("CARGO_PKG_VERSION")) {
        return Err(tr("Versión no válida", "Invalid version").into());
    }
    let carpeta = carpeta(app)?;
    if comprobado(&carpeta, version).is_some() {
        return Ok(());
    }
    let _ = fs::remove_dir_all(&carpeta);
    fs::create_dir_all(&carpeta).map_err(|e| e.to_string())?;
    let nombre = format!("Cliptomaniac-{version}-instalador.exe");
    for n in [format!("{nombre}.firma"), nombre] {
        curl(&["-o", &carpeta.join(&n).to_string_lossy(), &format!("{}/{REPO}/releases/download/v{version}/{n}", web("github.com"))])
            .ok_or(tr("No se pudo descargar la nueva versión. Prueba más tarde", "Could not download the new version. Try again later"))?;
    }
    if comprobado(&carpeta, version).is_none() {
        let _ = fs::remove_dir_all(&carpeta);
        return Err(tr("La nueva versión no lleva la firma de Cliptomaniac y no se ha instalado", "The new version isn't signed by Cliptomaniac, so it was not installed").into());
    }
    Ok(())
}

/// Abre el instalador, que espera a que la app se cierre. La firma se mira otra vez justo antes.
fn lanzar(app: &AppHandle, version: &str, opciones: &[&str]) -> Result<(), String> {
    let carpeta = carpeta(app)?;
    let ruta = comprobado(&carpeta, version).ok_or(tr("No se pudo abrir el instalador", "Could not open the installer"))?;
    Command::new(ruta).args(["/SUPPRESSMSGBOXES", "/NORESTART", "/ACTUALIZAR"]).args(opciones).spawn()
        .map_err(|e| format!("{}: {e}", tr("No se pudo abrir el instalador", "Could not open the installer")))?;
    // Una sola vez por versión sin que nadie lo pida: si el instalador fallara, la app se cerraría una y otra vez
    let _ = fs::write(carpeta.join("intentada.txt"), version);
    Ok(())
}

/// El botón Actualizar.
#[tauri::command(async)]
pub fn instalar_version(app: AppHandle, version: String) -> Result<(), String> {
    if !instalada() {
        // Copia suelta, sin instalador que la actualice
        return tauri_plugin_opener::open_url(format!("https://github.com/{REPO}/releases/latest"), None::<&str>).map_err(|e| e.to_string());
    }
    preparar(&app, &version)?;
    lanzar(&app, &version, &["/SILENT"])?;
    motor::pausar_todo(&app);
    app.exit(0);
    Ok(())
}

/// Deja la versión lista para instalarse sola, u olvida la que hubiera. Devuelve si se va a instalar.
#[tauri::command(async)]
pub fn preparar_version(app: AppHandle, version: Option<String>) -> Result<bool, String> {
    *LISTA.lock().unwrap() = None;
    let Some(version) = version else { return Ok(false) };
    if !instalada() || fs::read_to_string(carpeta(&app)?.join("intentada.txt")).is_ok_and(|v| v == version) {
        return Ok(false);
    }
    preparar(&app, &version)?;
    *LISTA.lock().unwrap() = Some(version);
    Ok(true)
}

/// Instala la versión lista cuando la app lleva un minuto oculta y sin nada pendiente, y la deja como estaba: junto al reloj.
pub fn vigilar(app: AppHandle) {
    if let Ok(c) = carpeta(&app) {
        if fs::read_to_string(c.join("intentada.txt")).is_ok_and(|v| !mas_nueva(&v, env!("CARGO_PKG_VERSION"))) {
            let _ = fs::remove_dir_all(c); // ya está instalada
        }
    }
    std::thread::spawn(move || {
        let mut quieta = 0;
        loop {
            std::thread::sleep(Duration::from_secs(5));
            let ocultas = app.webview_windows().values().all(|v| !v.is_visible().unwrap_or(true));
            quieta = if ocultas && motor::libre(&app) { quieta + 1 } else { 0 };
            if quieta >= 12 && instalar_lista(&app, "/OCULTA") {
                return app.exit(0);
            }
        }
    });
}

/// Al pulsar Salir se aprovecha para actualizar, sin volver a abrir la app.
pub fn al_salir(app: &AppHandle) {
    instalar_lista(app, "/NOABRIR");
}

fn instalar_lista(app: &AppHandle, como: &str) -> bool {
    let version = LISTA.lock().unwrap().take();
    version.is_some_and(|v| lanzar(app, &v, &["/VERYSILENT", como]).is_ok())
}

#[test]
fn compara_versiones_por_numeros() {
    assert!(mas_nueva("1.10.0", "1.9.3") && mas_nueva("2.0", "1.9.9"));
    assert!(!mas_nueva("1.1.0", "1.1.0") && !mas_nueva("1.0.9", "1.1.0") && !mas_nueva("1.2.0-beta", "1.1.0") && !mas_nueva("", "1.1.0"));
    // yt-dlp: por fecha, y las diarias llevan la hora detrás
    assert!(mas_nueva("2026.12.12", "2026.08.01") && !mas_nueva("2026.12.12", "2026.12.12.233045"));
}

#[test]
fn solo_acepta_su_firma_y_su_version() {
    let par = ed25519_compact::KeyPair::from_seed(ed25519_compact::Seed::new([7; 32]));
    let hex = |b: &[u8]| b.iter().map(|x| format!("{x:02x}")).collect::<String>();
    let (clave, firma) = (hex(&par.pk[..]), hex(&par.sk.sign(b"cliptomaniac 1.7.0\nprograma", None)[..]));
    assert!(firma_valida(&clave, "1.7.0", b"programa", &firma));
    assert!(!firma_valida(&clave, "1.8.0", b"programa", &firma), "instalador antiguo con otro número");
    assert!(!firma_valida(&clave, "1.7.0", b"programA", &firma), "archivo cambiado");
    assert!(!firma_valida(CLAVE_PUBLICA, "1.7.0", b"programa", &firma), "otra clave");
    for mala in ["", "00", "ñ", "zz", &firma[1..]] {
        assert!(!firma_valida(&clave, "1.7.0", b"programa", mala));
    }
    assert!(PublicKey::from_slice(&de_hex(CLAVE_PUBLICA).unwrap()).is_ok());
}
