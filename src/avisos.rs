//! Avisos de Windows al terminar una descarga. El instalador registra el nombre y el icono con los que salen.
use crate::{idioma::tr, motor};
use tauri::{AppHandle, Manager};
use windows::{
    core::{Interface, HSTRING},
    Data::Xml::Dom::XmlDocument,
    Foundation::TypedEventHandler,
    UI::Notifications::{ToastActivatedEventArgs, ToastNotification, ToastNotificationManager},
};

fn escapar(t: &str) -> String {
    // XML 1.0 no admite caracteres de control, y un título raro no debe dejar sin aviso
    t.chars().filter(|c| !c.is_control()).collect::<String>().replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

fn plantilla(titulo: &str, texto: &str, con_archivo: bool) -> String {
    let botones = if con_archivo {
        format!(r#"<actions><action content="{}" arguments="abrir"/><action content="{}" arguments="carpeta"/></actions>"#, tr("Abrir", "Open"), tr("Ver en la carpeta", "Show in folder"))
    } else {
        String::new()
    };
    format!(
        r#"<toast launch="{}"><visual><binding template="ToastGeneric"><text>{}</text><text>{}</text></binding></visual>{botones}</toast>"#,
        if con_archivo { "abrir" } else { "app" }, escapar(titulo), escapar(texto)
    )
}

/// No avisa si la persona ya está mirando la ventana principal.
pub fn avisar(app: &AppHandle, id: u64, titulo: &str, texto: &str, con_archivo: bool) {
    if app.get_webview_window("main").is_some_and(|v| v.is_focused().unwrap_or(false)) {
        return;
    }
    let _ = enviar(app, id, &plantilla(titulo, texto, con_archivo)); // sin avisos, la descarga sigue valiendo
}

fn enviar(app: &AppHandle, id: u64, xml: &str) -> windows::core::Result<()> {
    let doc = XmlDocument::new()?;
    doc.LoadXml(&HSTRING::from(xml))?;
    let aviso = ToastNotification::CreateToastNotification(&doc)?;
    let copia = app.clone();
    aviso.Activated(&TypedEventHandler::new(move |_, e: windows::core::Ref<windows::core::IInspectable>| {
        let que = e.ok()?.cast::<ToastActivatedEventArgs>()?.Arguments()?.to_string();
        if que == "app" || motor::accion(&copia, id, &que, None).is_err() {
            crate::mostrar(&copia);
        }
        Ok(())
    }))?;
    ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(&app.config().identifier))?.Show(&aviso)
}

/// Con la app cerrada, sus avisos ya no responden: se retiran al salir.
pub fn retirar(app: &AppHandle) {
    let _ = ToastNotificationManager::History().and_then(|h| h.ClearWithId(&HSTRING::from(&app.config().identifier)));
}

#[test]
fn un_titulo_raro_no_rompe_el_aviso() {
    for con_archivo in [true, false] {
        let doc = XmlDocument::new().unwrap();
        doc.LoadXml(&HSTRING::from(plantilla("Fin", "Tú & yo <3 «ñ» \"x\" \u{8}😀", con_archivo))).unwrap();
        assert_eq!(doc.DocumentElement().unwrap().InnerText().unwrap().to_string(), "FinTú & yo <3 «ñ» \"x\" 😀");
    }
}
