//! Actualización de la propia app, y aviso de la de yt-dlp, desde las versiones publicadas en GitHub.
use crate::{idioma::tr, motor};
use serde_json::Value;
use std::{os::windows::process::CommandExt, path::PathBuf, process::Command};
use tauri::AppHandle;

const REPO: &str = "Burgos100/cliptomaniac";

/// curl viene con Windows desde la versión 1803.
fn curl(args: &[&str]) -> Option<Vec<u8>> {
    let ruta = PathBuf::from(std::env::var_os("SystemRoot")?).join("System32").join("curl.exe");
    let s = Command::new(ruta).args(["-sfL", "--proto", "=https", "--connect-timeout", "15"]).args(args).creation_flags(motor::SIN_CONSOLA).output().ok()?;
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
    let v: Value = curl(&[&format!("https://api.github.com/repos/{repo}/releases/latest")]).and_then(|r| serde_json::from_slice(&r).ok()).ok_or(tr("GitHub no responde", "GitHub isn't responding"))?;
    let publicada = v["tag_name"].as_str().ok_or(tr("GitHub no responde", "GitHub isn't responding"))?.trim_start_matches('v');
    Ok(mas_nueva(publicada, &actual).then(|| publicada.to_string()))
}

// shortcut: se fía de HTTPS y de la cuenta de GitHub, firmar las versiones si el proyecto crece
#[tauri::command(async)]
pub fn instalar_version(app: AppHandle, version: String) -> Result<(), String> {
    numeros(&version).ok_or(tr("Versión no válida", "Invalid version"))?;
    let instalada = std::env::current_exe().is_ok_and(|p| p.with_file_name("unins000.exe").exists());
    if !instalada {
        // Copia suelta, sin instalador que la actualice
        return tauri_plugin_opener::open_url(format!("https://github.com/{REPO}/releases/latest"), None::<&str>).map_err(|e| e.to_string());
    }
    let destino = std::env::temp_dir().join(format!("Cliptomaniac-{version}-instalador.exe"));
    let url = format!("https://github.com/{REPO}/releases/download/v{version}/Cliptomaniac-{version}-instalador.exe");
    curl(&["-o", &destino.to_string_lossy(), &url]).ok_or(tr("No se pudo descargar la nueva versión. Prueba más tarde", "Could not download the new version. Try again later"))?;
    Command::new(&destino).args(["/SILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/ACTUALIZAR"]).spawn().map_err(|e| format!("{}: {e}", tr("No se pudo abrir el instalador", "Could not open the installer")))?;
    motor::pausar_todo(&app);
    app.exit(0);
    Ok(())
}

#[test]
fn compara_versiones_por_numeros() {
    assert!(mas_nueva("1.10.0", "1.9.3") && mas_nueva("2.0", "1.9.9"));
    assert!(!mas_nueva("1.1.0", "1.1.0") && !mas_nueva("1.0.9", "1.1.0") && !mas_nueva("1.2.0-beta", "1.1.0") && !mas_nueva("", "1.1.0"));
    // yt-dlp: por fecha, y las diarias llevan la hora detrás
    assert!(mas_nueva("2026.12.12", "2026.08.01") && !mas_nueva("2026.12.12", "2026.12.12.233045"));
}
