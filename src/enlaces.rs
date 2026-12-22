//! Enlaces que llegan de fuera: los copiados al portapapeles y los que envía la extensión del navegador.
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    io::{self, Read, Write},
    os::windows::{io::{AsRawHandle, RawHandle}, process::CommandExt},
    process::{Command, Stdio},
    sync::{atomic::{AtomicBool, Ordering}, Mutex},
    time::Duration,
};
use tauri::{AppHandle, Manager, State, Url};

#[derive(Clone, Serialize)]
pub struct Enlace {
    pub url: String,
    /// Copiado: se avisa sin quitar el foco. Si no, lo ha enviado la extensión.
    pub copiado: bool,
}

/// Lo recoge la cápsula al abrirse.
#[derive(Default)]
pub struct Pendiente(pub Mutex<Option<Enlace>>);

#[tauri::command]
pub fn enlace_pendiente(pendiente: State<Pendiente>) -> Option<Enlace> {
    pendiente.0.lock().unwrap().take()
}

fn valido(t: &str) -> Option<Url> {
    let t = t.trim();
    if t.len() > 4000 || t.contains(|c: char| c.is_whitespace() || c.is_control()) {
        return None;
    }
    Url::parse(t).ok().filter(|u| matches!(u.scheme(), "http" | "https") && u.has_host())
}

pub fn de_args(args: impl IntoIterator<Item = String>) -> Option<Enlace> {
    args.into_iter().skip(1).find_map(|a| valido(&a)).map(|u| Enlace { url: u.into(), copiado: false })
}

// ---------- Portapapeles ----------
// shortcut: lista corta de sitios conocidos, ampliar si alguien echa en falta el suyo. El resto se pega a mano
const SITIOS: &[(&str, &[&str])] = &[
    ("youtube.com", &["/watch", "/shorts/", "/live/", "/playlist"]),
    ("youtu.be", &["/"]),
    ("vimeo.com", &["/"]),
    ("dailymotion.com", &["/video/"]),
    ("dai.ly", &["/"]),
    ("tiktok.com", &["/video/", "/t/"]),
    ("vm.tiktok.com", &["/"]),
    ("instagram.com", &["/reel/", "/reels/", "/p/", "/tv/"]),
    ("facebook.com", &["/watch", "/reel/", "/videos/", "/share/v/", "/share/r/"]),
    ("fb.watch", &["/"]),
    ("x.com", &["/status/"]),
    ("twitter.com", &["/status/"]),
    ("twitch.tv", &["/videos/", "/clip/"]),
    ("clips.twitch.tv", &["/"]),
    ("soundcloud.com", &["/"]),
    ("bandcamp.com", &["/track/", "/album/"]),
    ("bilibili.com", &["/video/"]),
    ("reddit.com", &["/comments/"]),
    ("v.redd.it", &["/"]),
];

fn de_video(u: &Url) -> bool {
    let sitio = u.host_str().unwrap_or_default();
    u.path().len() > 1
        && SITIOS.iter().any(|(s, partes)| {
            sitio.strip_suffix(s).is_some_and(|antes| antes.is_empty() || antes.ends_with('.')) && partes.iter().any(|p| u.path().contains(p))
        })
}

static AVISAR: AtomicBool = AtomicBool::new(false);

/// Lo activa la ventana principal según las preferencias.
#[tauri::command]
pub fn vigilar(si: bool) {
    AVISAR.store(si, Ordering::Relaxed);
}

/// Los gestores de contraseñas marcan así lo que otros programas no deben leer.
fn privado() -> bool {
    clipboard_win::register_format("ExcludeClipboardContentFromMonitorProcessing").is_some_and(|f| clipboard_win::is_format_avail(f.get()))
}

pub fn vigilar_portapapeles(app: AppHandle, avisar: fn(&AppHandle, Enlace)) {
    std::thread::spawn(move || {
        let mut visto = clipboard_win::seq_num();
        loop {
            std::thread::sleep(Duration::from_millis(500));
            let ahora = clipboard_win::seq_num();
            // El número cambia con cada copia; el contenido solo se lee si el aviso está activado
            if std::mem::replace(&mut visto, ahora) == ahora || !AVISAR.load(Ordering::Relaxed) || privado() {
                continue;
            }
            if app.webview_windows().values().any(|v| v.is_focused().unwrap_or(false)) {
                continue; // copiado dentro de la propia app
            }
            let Ok(texto) = clipboard_win::get_clipboard_string() else { continue };
            if let Some(u) = valido(&texto).filter(de_video) {
                avisar(&app, Enlace { url: u.into(), copiado: true });
            }
        }
    });
}

// ---------- Extensión del navegador ----------
/// El navegador ejecuta la app con el origen de la extensión y le habla por la entrada estándar:
/// cuatro bytes con el tamaño y un JSON. Solo admite la extensión indicada en navegador.json.
pub fn es_navegador() -> bool {
    std::env::args().nth(1).is_some_and(|a| a.starts_with("chrome-extension://"))
}

fn leer(mut entrada: impl Read) -> Option<Url> {
    let mut n = [0; 4];
    entrada.read_exact(&mut n).ok()?;
    let mut datos = vec![0; Some(u32::from_le_bytes(n) as usize).filter(|n| *n <= 64 * 1024)?];
    entrada.read_exact(&mut datos).ok()?;
    valido(serde_json::from_slice::<Value>(&datos).ok()?["url"].as_str()?)
}

#[link(name = "kernel32")]
extern "system" {
    fn SetHandleInformation(canal: RawHandle, mascara: u32, valor: u32) -> i32;
}

/// Abre la app con el enlace. Si ya está abierta, single-instance se lo pasa.
fn abrir_con(url: Url) -> io::Result<()> {
    const FUERA_DEL_GRUPO: u32 = 0x0100_0000; // el navegador cierra a los hijos de este proceso, salvo que salgan de su grupo
    // Si la app heredase los canales del navegador, los dejaría ocupados mientras siga abierta
    for canal in [io::stdin().as_raw_handle(), io::stdout().as_raw_handle(), io::stderr().as_raw_handle()] {
        unsafe { SetHandleInformation(canal, 1, 0) }; // 1: HANDLE_FLAG_INHERIT
    }
    let abrir = |marcas| {
        Command::new(std::env::current_exe()?).arg(url.as_str()).creation_flags(marcas)
            .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn()
    };
    abrir(FUERA_DEL_GRUPO).or_else(|_| abrir(0)).map(drop)
}

pub fn atender_navegador() {
    let bien = leer(io::stdin()).is_some_and(|u| abrir_con(u).is_ok());
    let r = json!({ "ok": bien }).to_string();
    let mut s = io::stdout();
    let _ = s.write_all(&(r.len() as u32).to_le_bytes()).and_then(|_| s.write_all(r.as_bytes())).and_then(|_| s.flush());
}

#[test]
fn solo_avisa_de_enlaces_de_video() {
    let avisa = |t: &str| valido(t).is_some_and(|u| de_video(&u));
    for t in ["https://www.youtube.com/watch?v=abc", " https://youtu.be/abc\r\n", "https://music.youtube.com/watch?v=a", "https://x.com/a/status/1", "https://vm.tiktok.com/Z1/"] {
        assert!(avisa(t), "{t}");
    }
    for t in ["https://www.youtube.com/", "https://www.youtube.com/@canal", "https://ejemplo.com/watch", "https://noyoutube.com/watch?v=a", "https://youtube.com.malo.es/watch?v=a",
        "mira https://youtu.be/abc", "file:///C:/watch", "clave", ""] {
        assert!(!avisa(t), "{t}");
    }
}

#[test]
fn lee_el_mensaje_del_navegador() {
    let mensaje = |j: &str| [&(j.len() as u32).to_le_bytes(), j.as_bytes()].concat();
    assert_eq!(leer(&mensaje(r#"{"url":"https://a.es/v?x=1&y=2"}"#)[..]).unwrap().as_str(), "https://a.es/v?x=1&y=2");
    for malo in [mensaje(r#"{"url":"--exec calc"}"#), mensaje(r#"{"url":"javascript:alert(1)"}"#), mensaje("{}"), vec![255; 8], vec![]] {
        assert!(leer(&malo[..]).is_none());
    }
}
