#![windows_subsystem = "windows"]
mod avisos;
mod enlaces;
mod idioma;
mod motor;
mod version;

use enlaces::{Enlace, Pendiente};
use idioma::tr;
use motor::{Centro, Consulta, Encargo, Programa};
use serde_json::{json, Value};
use std::{
    ffi::c_void,
    fs,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::Command,
    sync::{atomic::{AtomicBool, AtomicPtr, Ordering}, Mutex},
    time::SystemTime,
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    webview::PageLoadEvent,
    AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, RunEvent, State, WebviewWindow, WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

const ATAJO: &str = "ctrl+alt+d";

/// Ayuda y versión de yt-dlp, válidas mientras no cambie el programa.
#[derive(Default)]
struct Ayuda(Mutex<Option<(SystemTime, Value)>>);

/// Archivo con la carpeta de yt-dlp. Lo escriben el instalador y `preguntar_yt`.
struct Ajuste(PathBuf);

fn recordar_yt(ajuste: &Path, carpeta: &Path) -> Result<bool, String> {
    ajuste.parent().map_or(Ok(()), fs::create_dir_all).and_then(|_| fs::write(ajuste, format!("\u{feff}{}", carpeta.display()))) // con marca UTF-8, para que el instalador lea bien las tildes
        .map_err(|e| format!("{}: {e}", tr("No se pudo guardar la carpeta", "Could not save the folder")))?;
    Ok(motor::localizar_yt(ajuste))
}

/// Pide la carpeta de yt-dlp y la recuerda. Devuelve false si se cancela.
fn preguntar_yt(dialogo: rfd::FileDialog, ajuste: &Path) -> Result<bool, String> {
    let Some(d) = dialogo.set_title(tr("Elige la carpeta donde está yt-dlp.exe", "Choose the folder that contains yt-dlp.exe")).pick_folder() else { return Ok(false) };
    if !d.join("yt-dlp.exe").is_file() {
        return Err(format!("{}: {}", tr("yt-dlp.exe no está en esa carpeta", "yt-dlp.exe isn't in that folder"), d.display()));
    }
    recordar_yt(ajuste, &d)
}

fn mostrar(app: &AppHandle) {
    if let Some(v) = app.get_webview_window("main") {
        let _ = v.show();
        let _ = v.unminimize();
        let _ = v.set_focus();
    }
}

#[link(name = "user32")]
extern "system" {
    fn ShowWindow(ventana: *mut c_void, como: i32) -> i32;
    fn SetWindowPos(ventana: *mut c_void, tras: *mut c_void, x: i32, y: i32, ancho: i32, alto: i32, marcas: u32) -> i32;
    fn GetForegroundWindow() -> *mut c_void;
    fn SetForegroundWindow(ventana: *mut c_void) -> i32;
}
const SW_SHOWNOACTIVATE: i32 = 4;
const OCULTAR_SIN_ACTIVAR: u32 = 0x97; // SWP_HIDEWINDOW | NOACTIVATE | NOZORDER | NOMOVE | NOSIZE

/// Ventana en la que estaba la persona al abrirse la cápsula.
static ANTERIOR: AtomicPtr<c_void> = AtomicPtr::new(std::ptr::null_mut());

fn delante(v: &WebviewWindow) -> bool {
    v.hwnd().is_ok_and(|h| h.0 == unsafe { GetForegroundWindow() })
}

/// Oculta la cápsula y devuelve a la ventana de antes. SW_HIDE no sirve: activa la ventana principal, y
/// Tauri no oculta lo que no ha mostrado él.
fn ocultar_capsula(app: &AppHandle) {
    let Some(v) = app.get_webview_window("capsula") else { return };
    let Ok(h) = v.hwnd() else { return };
    unsafe {
        let estaba = GetForegroundWindow() == h.0;
        SetWindowPos(h.0, std::ptr::null_mut(), 0, 0, 0, 0, OCULTAR_SIN_ACTIVAR);
        if estaba {
            SetForegroundWindow(ANTERIOR.load(Ordering::Relaxed));
        }
    }
    let _ = v.hide();
}

fn alternar_capsula(app: &AppHandle) {
    if app.get_webview_window("capsula").is_some_and(|v| v.is_visible().unwrap_or(false)) {
        ocultar_capsula(app);
    } else {
        abrir_capsula(app, None);
    }
}

fn abrir_capsula(app: &AppHandle, enlace: Option<Enlace>) {
    let Some(v) = app.get_webview_window("capsula") else { return };
    if !delante(&v) {
        ANTERIOR.store(unsafe { GetForegroundWindow() }, Ordering::Relaxed);
    }
    let aviso = enlace.as_ref().is_some_and(|e| e.copiado);
    if enlace.is_some() {
        *app.state::<Pendiente>().0.lock().unwrap() = enlace;
    }
    // En la pantalla donde está el ratón, centrada y algo por debajo del borde
    let raton = app.cursor_position().unwrap_or_default();
    if let Ok(Some(m)) = app.monitor_from_point(raton.x, raton.y) {
        let ancho = v.outer_size().map_or(760, |s| s.width) as i32;
        let (p, s) = (m.position(), m.size());
        let _ = v.set_position(PhysicalPosition::new(p.x + (s.width as i32 - ancho) / 2, p.y + s.height as i32 / 7));
    }
    if aviso {
        // Tauri siempre da el foco al mostrar una ventana, y un aviso no debe interrumpir a quien escribe
        if let Ok(h) = v.hwnd() {
            unsafe { ShowWindow(h.0, SW_SHOWNOACTIVATE) };
        }
    } else {
        let _ = v.show();
        let _ = v.set_focus();
    }
    let _ = v.emit_to("capsula", "abierta", ());
}

fn salida(args: &[&str]) -> String {
    let r = motor::yt().args(args).env("COLUMNS", "5000").output(); // sin cortes de línea en la ayuda
    r.map(|s| String::from_utf8_lossy(&s.stdout).into_owned()).unwrap_or_default()
}

#[tauri::command(async)]
fn opciones(app: AppHandle, ayuda: State<Ayuda>) -> Result<Value, String> {
    let fecha = motor::ruta_yt().metadata().and_then(|m| m.modified()).map_err(|_| tr("No encuentro yt-dlp.exe", "Can't find yt-dlp.exe"))?;
    let mut guardada = ayuda.0.lock().unwrap();
    if let Some((f, v)) = &*guardada {
        if *f == fecha {
            return Ok(v.clone());
        }
    }
    let version = std::thread::spawn(|| salida(&["--version"]));
    let texto = salida(&["--ignore-config", "--help"]);
    let dir = |d: tauri::Result<std::path::PathBuf>| d.map(|p| p.to_string_lossy().into_owned()).unwrap_or_default();
    let v = json!({
        "version": version.join().unwrap_or_default().trim(), "ayuda": texto,
        "video": dir(app.path().video_dir()), "audio": dir(app.path().audio_dir()),
        "ffmpeg": motor::hay_ffmpeg(), "carpetaYt": motor::texto_carpeta(), "propia": motor::es_propia(),
        "atajo": app.global_shortcut().is_registered(ATAJO),
    });
    *guardada = Some((fecha, v.clone()));
    Ok(v)
}

#[tauri::command(async)]
fn cambiar_yt(ventana: WebviewWindow, ajuste: State<Ajuste>, ayuda: State<Ayuda>) -> Result<bool, String> {
    let cambiada = preguntar_yt(rfd::FileDialog::new().set_parent(&ventana), &ajuste.0)?;
    if cambiada {
        *ayuda.0.lock().unwrap() = None;
    }
    Ok(cambiada)
}

#[tauri::command(async)]
fn traer_yt(ajuste: State<Ajuste>, ayuda: State<Ayuda>) -> Result<(), String> {
    recordar_yt(&ajuste.0, &motor::traer()?)?;
    *ayuda.0.lock().unwrap() = None;
    Ok(())
}

#[tauri::command(async)]
fn actualizar() -> String {
    // Sin los argumentos de siempre: un yt-dlp antiguo no conoce --js-runtimes y no llegaría a actualizarse
    let Ok(s) = Command::new(motor::ruta_yt()).args(["--encoding", "utf-8", "--update"]).creation_flags(motor::SIN_CONSOLA).output() else { return tr("No se pudo abrir yt-dlp.exe", "Could not open yt-dlp.exe").into() };
    // Si falla, el motivo va por la salida de errores
    let texto = String::from_utf8_lossy(if s.status.success() { &s.stdout } else { &s.stderr }).into_owned();
    texto.lines().rfind(|l| !l.trim().is_empty()).unwrap_or(tr("yt-dlp no ha dicho por qué", "yt-dlp didn't say why")).to_string()
}

#[tauri::command(async)]
fn analizar(url: String, args: Vec<String>) -> Result<Value, String> {
    motor::analizar(&url, &args)
}

#[tauri::command(async)]
fn descargar(app: AppHandle, encargo: Encargo) -> u64 {
    motor::anadir(&app, encargo)
}

#[tauri::command(async)]
fn estado(app: AppHandle) -> Vec<Value> {
    motor::resumen(&app)
}

#[tauri::command(async)]
fn registro(app: AppHandle, id: u64) -> String {
    motor::registro(&app, id)
}

#[tauri::command(async)]
fn accion(app: AppHandle, id: u64, que: String, conexion: Option<Vec<String>>) -> Result<(), String> {
    motor::accion(&app, id, &que, conexion)
}

#[tauri::command(async)]
fn todas(app: AppHandle, que: String, conexion: Vec<String>) {
    motor::todas(&app, &que, conexion)
}

#[tauri::command(async)]
fn repetidos(app: AppHandle, enlaces: Vec<Consulta>, audio: bool, carpeta: String) -> Vec<Option<Value>> {
    motor::repetidos(&app, enlaces, audio, &carpeta)
}

#[tauri::command(async)]
fn abrir_archivo(ruta: String) -> Result<(), String> {
    motor::abrir_archivo(&ruta)
}

#[tauri::command(async)]
fn simultaneas(app: AppHandle, cuantas: usize) {
    motor::simultaneas(&app, cuantas)
}

#[tauri::command(async)]
fn programa(app: AppHandle) -> Programa {
    motor::programa(&app)
}

#[tauri::command(async)]
fn programar(app: AppHandle, inicio: Option<u64>, apagar: bool) {
    motor::programar(&app, inicio, apagar)
}

#[tauri::command(async)]
fn vaciar(app: AppHandle) {
    motor::vaciar_terminadas(&app)
}

#[tauri::command(async)]
fn elegir(ventana: WebviewWindow, tipo: String) -> Option<String> {
    let d = rfd::FileDialog::new().set_parent(&ventana);
    match tipo.as_str() {
        "carpeta" => d.pick_folder(),
        "guardar" => d.save_file(),
        _ => d.pick_file(),
    }
    .map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command(async)]
fn abrir_carpeta(ruta: String) -> Result<(), String> {
    if !Path::new(&ruta).is_dir() {
        return Err(format!("{}: {ruta}", tr("Esta carpeta no existe", "This folder doesn't exist")));
    }
    tauri_plugin_opener::open_path(ruta, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
fn altura(ventana: WebviewWindow, alto: f64) {
    if ventana.label() == "capsula" {
        let _ = ventana.set_size(LogicalSize::new(760.0, alto.clamp(100.0, 900.0)));
    }
}

#[tauri::command]
fn abrir_principal(app: AppHandle) {
    ocultar_capsula(&app);
    mostrar(&app);
}

#[tauri::command]
fn ocultar(app: AppHandle) {
    ocultar_capsula(&app);
}

/// Enseña la carpeta que hay que arrastrar al navegador. La pone el instalador junto a la app.
#[tauri::command(async)]
fn abrir_extension() -> Result<(), String> {
    let carpeta = std::env::current_exe().map_err(|e| e.to_string())?.with_file_name("extension");
    if !carpeta.is_dir() {
        return Err(tr("No encuentro la extensión. Vuelve a instalar Cliptomaniac", "Can't find the extension. Install Cliptomaniac again").into());
    }
    tauri_plugin_opener::reveal_item_in_dir(carpeta).map_err(|e| e.to_string())
}

/// El del icono junto al reloj. Se vuelve a crear al cambiar de idioma.
fn menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    Menu::with_items(app, &[
        &MenuItem::with_id(app, "abrir", tr("Abrir Cliptomaniac", "Open Cliptomaniac"), true, None::<&str>)?,
        &MenuItem::with_id(app, "capsula", tr("Descarga rápida (Ctrl+Alt+D)", "Quick download (Ctrl+Alt+D)"), true, None::<&str>)?,
        &MenuItem::with_id(app, "salir", tr("Salir", "Quit"), true, None::<&str>)?,
    ])
}

fn main() {
    if enlaces::es_navegador() {
        return enlaces::atender_navegador();
    }
    let enlace = enlaces::de_args(std::env::args());
    let con_enlace = enlace.is_some();
    let oculta = std::env::args().any(|a| a == "--oculta"); // tras actualizarse sola, sigue junto al reloj
    let sin_abrir = AtomicBool::new(con_enlace); // al cambiar de idioma, la página se carga otra vez
    let contexto = tauri::generate_context!();
    let datos = PathBuf::from(std::env::var_os("APPDATA").unwrap_or_default()).join(&contexto.config().identifier);
    let ajuste = datos.join("carpeta-yt-dlp.txt");
    let mut problema = tr("No encuentro yt-dlp.exe", "Can't find yt-dlp.exe").to_string();
    while !motor::localizar_yt(&ajuste) {
        let seguir = rfd::MessageDialog::new()
            .set_level(rfd::MessageLevel::Warning)
            .set_title("Cliptomaniac")
            .set_description(format!("{problema}.\n\n{}", tr("Pulsa Aceptar para elegir la carpeta donde lo tienes. Si aún no lo tienes, descárgalo de github.com/yt-dlp/yt-dlp",
                "Click OK to choose the folder where you have it. If you don't have it yet, get it from github.com/yt-dlp/yt-dlp")))
            .set_buttons(rfd::MessageButtons::OkCancel)
            .show();
        if seguir != rfd::MessageDialogResult::Ok {
            return;
        }
        if let Err(e) = preguntar_yt(rfd::FileDialog::new(), &ajuste) {
            problema = e;
        }
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _| match enlaces::de_args(args) {
            Some(e) => abrir_capsula(app, Some(e)),
            None => mostrar(app),
        }))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _, e| {
                    if e.state() == ShortcutState::Pressed {
                        alternar_capsula(app);
                    }
                })
                .build(),
        )
        .manage(Centro::default())
        .manage(Ayuda::default())
        .manage(Ajuste(ajuste))
        .manage(Pendiente(Mutex::new(enlace)))
        .setup(|app| {
            motor::cargar(app.handle());
            motor::vigilar_reloj(app.handle().clone());
            version::vigilar(app.handle().clone());
            enlaces::vigilar_portapapeles(app.handle().clone(), |app, e| abrir_capsula(app, Some(e)));
            // Si otro programa ya usa el atajo, la cápsula sigue disponible en el icono junto al reloj
            let _ = app.global_shortcut().register(ATAJO);
            let menu = menu(app.handle())?;
            TrayIconBuilder::with_id("reloj")
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Cliptomaniac")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "abrir" => mostrar(app),
                    "capsula" => alternar_capsula(app),
                    _ => {
                        motor::pausar_todo(app);
                        version::al_salir(app);
                        app.exit(0);
                    }
                })
                .on_tray_icon_event(|icono, e| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                        mostrar(icono.app_handle());
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_page_load(move |v, p| {
            // Se muestra ya pintada, sin destello blanco. Si la abre la extensión, basta con la cápsula
            if p.event() == PageLoadEvent::Finished {
                match v.label() {
                    "main" if !con_enlace && !oculta => drop(v.window().show()),
                    "capsula" if sin_abrir.swap(false, Ordering::Relaxed) => abrir_capsula(v.app_handle(), None),
                    _ => {}
                }
            }
        })
        .on_window_event(|v, e| match e {
            // Cerrar la ventana la guarda junto al reloj: las descargas y el atajo siguen
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                if v.label() == "capsula" {
                    ocultar_capsula(v.app_handle());
                } else {
                    let _ = v.hide();
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            idioma::poner_idioma, repetidos, abrir_archivo, simultaneas, programa, programar, version::buscar_version, version::instalar_version, version::preparar_version, traer_yt, enlaces::enlace_pendiente, enlaces::vigilar, ocultar, abrir_extension, opciones, cambiar_yt, actualizar, analizar, descargar, estado, registro, accion, todas, vaciar, elegir, abrir_carpeta, altura, abrir_principal
        ])
        .build(contexto)
        .expect("no se pudo abrir la ventana")
        .run(|app, e| if let RunEvent::Exit = e { avisos::retirar(app) });
}
