//! Textos de la parte nativa (menú, avisos y diálogos) en español o en inglés. Los de las ventanas están en ui/ingles.js.
use std::sync::atomic::{AtomicU8, Ordering};
use tauri::{AppHandle, Manager};

#[link(name = "kernel32")]
extern "system" {
    fn GetUserDefaultUILanguage() -> u16;
}

/// 0: aún no se sabe, 1: español, 2: inglés
static IDIOMA: AtomicU8 = AtomicU8::new(0);

/// Hasta que la ventana diga cuál ha elegido la persona, vale el de Windows.
pub fn ingles() -> bool {
    match IDIOMA.load(Ordering::Relaxed) {
        0 => (unsafe { GetUserDefaultUILanguage() }) & 0x3ff != 0x0a, // 0x0a: español de cualquier país
        i => i == 2,
    }
}

pub fn tr<'a>(es: &'a str, en: &'a str) -> &'a str {
    if ingles() { en } else { es }
}

#[tauri::command]
pub fn poner_idioma(app: AppHandle, ingles: bool) -> Result<(), String> {
    IDIOMA.store(1 + ingles as u8, Ordering::Relaxed);
    if let Some(v) = app.get_webview_window("capsula") {
        let _ = v.set_title(tr("Descarga rápida", "Quick download"));
    }
    let menu = crate::menu(&app).map_err(|e| e.to_string())?;
    app.tray_by_id("reloj").map_or(Ok(()), |i| i.set_menu(Some(menu))).map_err(|e| e.to_string())
}
