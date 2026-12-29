//! Cola de descargas: lanza yt-dlp.exe, sigue su avance y recuerda la lista entre sesiones.
use crate::{avisos, idioma::tr};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::VecDeque,
    fs,
    io::{BufRead, BufReader},
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{atomic::{AtomicUsize, Ordering}, Mutex, RwLock},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager, Url};

pub const SIN_CONSOLA: u32 = 0x0800_0000;
/// Lo ajusta la ventana principal según las preferencias.
static A_LA_VEZ: AtomicUsize = AtomicUsize::new(3);
const PLAZO_APAGADO: u64 = 60_000;
const DE_AUDIO: [&str; 8] = ["mp3", "m4a", "flac", "opus", "ogg", "wav", "aac", "mka"];
const DE_VIDEO: [&str; 9] = ["mp4", "mkv", "webm", "mov", "avi", "flv", "3gp", "ts", "gif"];
const TERMINADAS_MAX: usize = 200;
const MARCA: &str = "@@";
const PROGRESO: &str = "download:@@%(progress.{status,downloaded_bytes,total_bytes,total_bytes_estimate,speed,eta,filename})j";
const CAMPOS: &str = "title,channel,uploader,thumbnail,duration,playlist_autonumber,playlist_title,n_entries";
const SECRETAS: [&str; 5] =
    ["--password", "--video-password", "--ap-password", "--twofactor", "--client-certificate-password"];
const CONVERSION: [&str; 9] = [
    "[Merger]", "[ExtractAudio]", "[VideoRemuxer]", "[VideoConvertor]", "[Metadata]", "[EmbedThumbnail]",
    "[EmbedSubtitle]", "[ThumbnailsConvertor]", "[ModifyChapters]",
];

#[derive(Clone, Copy, PartialEq, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Estado {
    #[default]
    Cola,
    Preparando,
    Descargando,
    Procesando,
    Pausada,
    Lista,
    Error,
}

impl Estado {
    fn en_marcha(self) -> bool {
        matches!(self, Estado::Preparando | Estado::Descargando | Estado::Procesando)
    }
}

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Trabajo {
    pub id: u64,
    urls: Vec<String>,
    args: Vec<String>,
    /// Opciones de cuenta y conexión puestas después, al reintentar.
    conexion: Vec<String>,
    carpeta: String,
    titulo: String,
    canal: String,
    miniatura: String,
    duracion: f64,
    etiqueta: String,
    estado: Estado,
    descargado: u64,
    total: u64,
    velocidad: f64,
    restante: f64,
    indice: u64,
    cuantos: u64,
    error: String,
    archivos: Vec<String>,
    terminado: u64,
    #[serde(skip)]
    registro: VecDeque<String>,
    #[serde(skip)]
    pid: u32,
    /// Cambia en cada arranque o pausa: lo que diga un proceso de una vuelta anterior se ignora.
    #[serde(skip)]
    vuelta: u64,
    #[serde(skip)]
    intentos: u32,
    /// Archivos a medias del vídeo actual, para borrarlos si se cancela.
    parciales: Vec<String>,
    /// Miniaturas y subtítulos sueltos del vídeo actual, que también sobran si se cancela.
    sueltos: Vec<String>,
}

impl Trabajo {
    fn pendiente(&self) -> bool {
        self.estado.en_marcha() || matches!(self.estado, Estado::Cola | Estado::Pausada)
    }
    fn es_fragmento(&self) -> bool {
        self.args.iter().any(|a| a == "--download-sections")
    }
}

#[derive(Default)]
pub struct Centro {
    trabajos: Mutex<Vec<Trabajo>>,
    programa: Mutex<Programa>,
}

/// Cuándo empieza la cola y qué pasa al acabar. Las horas, en milisegundos desde 1970.
#[derive(Clone, Default, Serialize)]
pub struct Programa {
    inicio: Option<u64>,
    apagar: bool,
    /// Cuenta atrás en marcha: a esta hora se apaga el PC.
    apagado: Option<u64>,
}

fn ahora() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}

/// Lo que la pantalla sabe del vídeo antes de descargarlo.
#[derive(Default, Deserialize)]
#[serde(default)]
pub struct Encargo {
    urls: Vec<String>,
    args: Vec<String>,
    carpeta: String,
    etiqueta: String,
    titulo: String,
    canal: String,
    miniatura: String,
    duracion: f64,
}

static CARPETA_YT: RwLock<Option<PathBuf>> = RwLock::new(None);

fn carpetas_path() -> Vec<PathBuf> {
    std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default()
}

fn hay_programa(nombre: &str) -> bool {
    carpetas_path().iter().any(|d| d.join(nombre).is_file())
}

/// Busca yt-dlp.exe donde dijo el usuario, junto a este programa y en el PATH. Devuelve si lo encontró.
pub fn localizar_yt(ajuste: &Path) -> bool {
    let guardada = fs::read_to_string(ajuste).ok().map(|t| PathBuf::from(t.trim_start_matches('\u{feff}').trim()));
    let propia = std::env::current_exe().ok().and_then(|p| p.parent().map(Path::to_path_buf));
    let hallada = guardada.into_iter().chain(propia).chain(carpetas_path()).find(|d| d.is_absolute() && d.join("yt-dlp.exe").is_file());
    let hay = hallada.is_some();
    *CARPETA_YT.write().unwrap() = hallada;
    hay
}

fn carpeta_yt() -> PathBuf {
    CARPETA_YT.read().unwrap().clone().unwrap_or_default()
}

/// La carpeta de Cliptomaniac para yt-dlp y compañía. El instalador la llena y la quita al desinstalar.
fn carpeta_propia() -> Option<PathBuf> {
    std::env::current_exe().ok().map(|p| p.with_file_name("herramientas"))
}

pub fn es_propia() -> bool {
    carpeta_propia().and_then(|p| p.canonicalize().ok()).is_some_and(|p| carpeta_yt().canonicalize().is_ok_and(|y| y == p))
}

pub fn texto_carpeta() -> String {
    carpeta_yt().display().to_string()
}

/// Lo que se copia de la carpeta del usuario, donde puede haber cualquier otra cosa. La misma lista está en instalador.iss.
/// shortcut: no copia yt-dlp-plugins, añadirla si alguien usa complementos
fn es_herramienta(nombre: &str) -> bool {
    let n = nombre.to_lowercase();
    ["yt-dlp.exe", "yt-dlp.conf", "ffmpeg.exe", "ffprobe.exe", "deno.exe"].contains(&n.as_str())
        || (n.ends_with(".dll") && ["avcodec-", "avdevice-", "avfilter-", "avformat-", "avutil-", "postproc-", "swresample-", "swscale-"].iter().any(|i| n.starts_with(i)))
}

fn copiar_herramientas(de: &Path, a: &Path) -> std::io::Result<()> {
    fs::create_dir_all(a)?;
    for f in fs::read_dir(de)? {
        let f = f?;
        if es_herramienta(&f.file_name().to_string_lossy()) {
            fs::copy(f.path(), a.join(f.file_name()))?;
        }
    }
    Ok(())
}

/// Copia yt-dlp y lo que tenga al lado a la carpeta de Cliptomaniac. Los originales se quedan donde están.
pub fn traer() -> Result<PathBuf, String> {
    let destino = carpeta_propia().ok_or("current_exe")?;
    if !es_propia() {
        copiar_herramientas(&carpeta_yt(), &destino).map_err(|e| format!("{}: {e}", tr("No se pudo copiar yt-dlp", "Could not copy yt-dlp")))?;
    }
    Ok(destino)
}

pub fn ruta_yt() -> PathBuf {
    carpeta_yt().join("yt-dlp.exe")
}

pub fn hay_ffmpeg() -> bool {
    carpeta_yt().join("ffmpeg.exe").is_file() || hay_programa("ffmpeg.exe")
}

/// yt-dlp sin ventana de consola y con lo que siempre necesita.
pub fn yt() -> Command {
    let carpeta = carpeta_yt();
    let mut c = Command::new(ruta_yt());
    c.creation_flags(SIN_CONSOLA).stdin(Stdio::null()).current_dir(&carpeta);
    c.args(["--encoding", "utf-8", "--color", "never"]);
    if carpeta.join("ffmpeg.exe").exists() {
        c.arg("--ffmpeg-location").arg(&carpeta);
    }
    // YouTube necesita un motor de JavaScript; si deno está en el PATH, yt-dlp ya lo usa por su cuenta
    if carpeta.join("deno.exe").exists() {
        c.arg("--js-runtimes").arg(format!("deno:{}", carpeta.join("deno.exe").display()));
    } else if !hay_programa("deno.exe") && hay_programa("node.exe") {
        c.args(["--js-runtimes", "node"]);
    }
    c
}

fn matar(pid: u32) {
    if pid != 0 {
        // /T: yt-dlp.exe lanza procesos hijos (él mismo y ffmpeg)
        let _ = Command::new("taskkill")
            .args(["/F", "/T", "/PID", &pid.to_string()])
            .creation_flags(SIN_CONSOLA)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
}

fn texto(v: &Value, clave: &str) -> Option<String> {
    v[clave].as_str().filter(|s| !s.is_empty()).map(String::from)
}

// ---------- Lista guardada ----------

fn archivo_lista(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("descargas.json"))
}

fn sin_secretos(args: &[String]) -> Vec<String> {
    let mut salida = vec![];
    let mut it = args.iter();
    while let Some(a) = it.next() {
        if SECRETAS.contains(&a.as_str()) {
            it.next();
        } else {
            salida.push(a.clone());
        }
    }
    salida
}

fn guardar(app: &AppHandle) {
    let Some(ruta) = archivo_lista(app) else { return };
    let lista = app.state::<Centro>().inner().trabajos.lock().unwrap();
    let copia: Vec<Trabajo> =
        lista.iter().map(|t| Trabajo { args: sin_secretos(&t.args), conexion: sin_secretos(&t.conexion), ..t.clone() }).collect();
    // Se escribe aparte y se renombra, con la lista bloqueada, para no dejar nunca un archivo a medias
    let nuevo = ruta.with_extension("tmp");
    let _ = fs::create_dir_all(ruta.parent().unwrap_or(Path::new(".")));
    if fs::write(&nuevo, serde_json::to_vec(&copia).unwrap_or_default()).is_ok() {
        let _ = fs::rename(&nuevo, &ruta);
    }
}

pub fn cargar(app: &AppHandle) {
    let Some(datos) = archivo_lista(app).and_then(|r| fs::read(r).ok()) else { return };
    let mut lista: Vec<Trabajo> = serde_json::from_slice(&datos).unwrap_or_default();
    for t in &mut lista {
        if t.estado.en_marcha() || t.estado == Estado::Cola {
            t.estado = Estado::Pausada; // la app se cerró a mitad
        }
    }
    *app.state::<Centro>().trabajos.lock().unwrap() = lista;
}

// ---------- Órdenes ----------

pub fn anadir(app: &AppHandle, e: Encargo) -> u64 {
    let id = {
        let mut lista = app.state::<Centro>().inner().trabajos.lock().unwrap();
        // Dos descargas idénticas a la vez escribirían en el mismo archivo
        let igual = lista.iter_mut().find(|t| !t.urls.is_empty() && t.pendiente() && (&t.urls, &t.args, &t.carpeta) == (&e.urls, &e.args, &e.carpeta));
        if let Some(t) = igual {
            if t.estado == Estado::Pausada {
                t.estado = Estado::Cola;
            }
            let id = t.id;
            drop(lista);
            arrancar(app);
            return id;
        }
        let id = lista.iter().map(|t| t.id).max().unwrap_or(0) + 1;
        let titulo = [e.titulo, e.urls.join(" "), e.args.join(" ")].into_iter().find(|s| !s.is_empty());
        lista.push(Trabajo {
            id, urls: e.urls, args: e.args, carpeta: e.carpeta, etiqueta: e.etiqueta, titulo: titulo.unwrap_or_default(),
            canal: e.canal, miniatura: e.miniatura, duracion: e.duracion, ..Default::default()
        });
        id
    };
    arrancar(app);
    id
}

/// Pone en marcha lo que quepa de la cola. Se llama cada vez que algo entra, termina o se detiene.
fn arrancar(app: &AppHandle) {
    let mut nuevos = vec![];
    {
        let centro = app.state::<Centro>();
        let espera = centro.programa.lock().unwrap().inicio.is_some();
        let mut lista = centro.trabajos.lock().unwrap();
        let mut libres = A_LA_VEZ.load(Ordering::Relaxed).saturating_sub(lista.iter().filter(|t| t.estado.en_marcha()).count());
        // Las órdenes sueltas de Ajustes, como ver la versión, no esperan a la hora programada
        for t in lista.iter_mut().filter(|t| t.estado == Estado::Cola && (!espera || (t.urls.is_empty() && t.args.len() == 1))) {
            if libres == 0 {
                break;
            }
            libres -= 1;
            t.estado = Estado::Preparando;
            t.vuelta += 1;
            t.error.clear();
            t.registro.clear();
            nuevos.push((t.id, t.vuelta));
        }
    }
    guardar(app);
    for (id, vuelta) in nuevos {
        let app = app.clone();
        std::thread::spawn(move || {
            let acabada = correr(&app, id, vuelta).unwrap_or_else(|e| {
                con(&app, id, vuelta, |t| {
                    t.estado = Estado::Error;
                    t.error = format!("{}: {e}", tr("No se pudo ejecutar yt-dlp", "Could not run yt-dlp"));
                })
            });
            arrancar(&app);
            if acabada {
                preparar_apagado(&app);
            }
        });
    }
}

// ---------- Horario y apagado ----------

fn activas(app: &AppHandle) -> bool {
    app.state::<Centro>().trabajos.lock().unwrap().iter().any(|t| t.estado.en_marcha() || t.estado == Estado::Cola)
}

/// Ni descargas pendientes de empezar ni horario: la app puede cerrarse un momento sin estropear nada.
pub fn libre(app: &AppHandle) -> bool {
    let p = programa(app);
    !activas(app) && p.inicio.is_none() && !p.apagar && p.apagado.is_none()
}

pub fn simultaneas(app: &AppHandle, cuantas: usize) {
    A_LA_VEZ.store(cuantas.clamp(1, 10), Ordering::Relaxed);
    arrancar(app);
}

pub fn programa(app: &AppHandle) -> Programa {
    app.state::<Centro>().programa.lock().unwrap().clone()
}

/// Con hora de inicio, lo que estaba en marcha vuelve a la cola y espera. Sin ella, la cola empieza ya.
pub fn programar(app: &AppHandle, inicio: Option<u64>, apagar: bool) {
    let centro = app.state::<Centro>();
    *centro.programa.lock().unwrap() = Programa { inicio, apagar, apagado: None };
    let mut pids = vec![];
    if inicio.is_some() {
        for t in centro.trabajos.lock().unwrap().iter_mut().filter(|t| t.estado.en_marcha()) {
            pids.push(detener(t));
            t.estado = Estado::Cola;
        }
    }
    pids.into_iter().for_each(matar);
    arrancar(app);
}

/// Al acabar la última descarga por sí sola. Pausar o cancelar no apaga el PC: hay alguien delante.
fn preparar_apagado(app: &AppHandle) {
    if activas(app) {
        return;
    }
    {
        let centro = app.state::<Centro>();
        let mut p = centro.programa.lock().unwrap();
        if !p.apagar || p.inicio.is_some() || p.apagado.is_some() {
            return;
        }
        p.apagado = Some(ahora() + PLAZO_APAGADO);
    }
    avisos::avisar(app, 0, tr("El PC se apagará en un minuto", "Your PC will shut down in one minute"),
        tr("Abre Cliptomaniac para cancelarlo", "Open Cliptomaniac to cancel"), false);
    crate::mostrar(app);
}

#[link(name = "kernel32")]
extern "system" {
    fn SetThreadExecutionState(marcas: u32) -> u32;
}

/// Empieza la cola a su hora, apaga al acabar la cuenta atrás y evita que el PC se suspenda mientras haya trabajo.
pub fn vigilar_reloj(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(std::time::Duration::from_secs(1));
        let hay = activas(&app);
        let (empezar, apagar, espera) = app.state::<Centro>().programa.lock().unwrap().paso(ahora(), hay);
        if empezar {
            arrancar(&app);
        }
        if apagar {
            pausar_todo(&app);
            // Sin /f: si otro programa tiene algo sin guardar, Windows lo pregunta antes de apagar
            let ruta = PathBuf::from(std::env::var_os("SystemRoot").unwrap_or_default()).join("System32").join("shutdown.exe");
            let _ = Command::new(ruta).args(["/s", "/t", "0"]).creation_flags(SIN_CONSOLA).status();
        }
        if hay || espera {
            unsafe { SetThreadExecutionState(1) }; // ES_SYSTEM_REQUIRED: reinicia la cuenta para suspender
        }
    });
}

impl Programa {
    /// Qué toca ahora: empezar la cola, apagar el PC, o seguir esperando la hora.
    fn paso(&mut self, ahora: u64, hay_activas: bool) -> (bool, bool, bool) {
        let empezar = self.inicio.is_some_and(|i| i <= ahora);
        if empezar {
            self.inicio = None;
        }
        if hay_activas {
            self.apagado = None; // ha entrado otra descarga: se apagará cuando acabe
        }
        let apagar = self.apagado.is_some_and(|a| a <= ahora);
        if apagar {
            *self = Programa::default();
        }
        (empezar, apagar, self.inicio.is_some())
    }
}

// ---------- Repetidos ----------

#[derive(Deserialize)]
pub struct Consulta {
    url: String,
    /// Lo sabe la pantalla cuando ya ha leído el enlace.
    id: Option<String>,
}

/// La misma para todas las formas de enlazar un vídeo. De YouTube devuelve también su identificador.
fn clave(url: &str) -> (String, Option<String>) {
    let Ok(u) = Url::parse(url) else { return (url.into(), None) };
    let sitio = u.host_str().unwrap_or_default();
    let sitio = ["www.", "m.", "music."].iter().find_map(|p| sitio.strip_prefix(p)).unwrap_or(sitio);
    let mut partes = u.path().trim_matches('/').split('/');
    let id = match sitio {
        "youtu.be" => partes.next().map(String::from),
        "youtube.com" => match partes.next() {
            Some("watch") => u.query_pairs().find(|(k, _)| k == "v").map(|(_, v)| v.into_owned()),
            Some("shorts" | "live" | "embed") => partes.next().map(String::from),
            _ => None,
        },
        _ => None,
    }.filter(|i| !i.is_empty());
    if let Some(i) = id {
        return (format!("youtube {i}"), Some(i));
    }
    let de_rastreo = |k: &str| k.starts_with("utm_") || ["si", "feature", "fbclid", "igsh", "igshid"].contains(&k);
    let resto: Vec<String> = u.query_pairs().filter(|(k, _)| !de_rastreo(k)).map(|(k, v)| format!("{k}={v}")).collect();
    (format!("{sitio}/{}?{}", u.path().trim_matches('/'), resto.join("&")), None)
}

fn extension(ruta: &Path) -> String {
    ruta.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default()
}

/// Un archivo entero de ese vídeo: ni un fragmento, que lleva los tiempos tras un espacio, ni una pista suelta.
fn es_de(nombre: &str, id: &str, audio: bool) -> bool {
    let tipos: &[&str] = if audio { &DE_AUDIO } else { &DE_VIDEO };
    nombre.rsplit_once(&format!("[{id}]")).is_some_and(|(_, resto)| !resto.contains(' '))
        && !es_pista(nombre) && tipos.contains(&extension(Path::new(nombre)).as_str())
}

/// Para cada enlace, el archivo que ya se tiene o la descarga que ya está en marcha.
pub fn repetidos(app: &AppHandle, enlaces: Vec<Consulta>, audio: bool, carpeta: &str) -> Vec<Option<Value>> {
    let guardados: Vec<PathBuf> = fs::read_dir(carpeta).into_iter().flatten().flatten().map(|e| e.path()).collect();
    let centro = app.state::<Centro>();
    let trabajos: Vec<(String, Trabajo)> = centro.trabajos.lock().unwrap().iter()
        .filter(|t| t.urls.len() == 1 && t.cuantos <= 1 && !t.es_fragmento() && t.args.iter().any(|a| a == "-x") == audio)
        .map(|t| (clave(&t.urls[0]).0, Trabajo { registro: VecDeque::new(), ..t.clone() })).collect();
    enlaces.into_iter().map(|e| {
        let (suya, de_youtube) = clave(&e.url);
        let id = e.id.or(de_youtube).filter(|i| !i.is_empty());
        let iguales = || trabajos.iter().rev().filter(|(c, _)| *c == suya).map(|(_, t)| t);
        if let Some(t) = iguales().find(|t| t.pendiente()) {
            return Some(serde_json::json!({ "titulo": t.titulo, "curso": true }));
        }
        let de_lista = iguales().find_map(|t| Some((t.titulo.clone(), PathBuf::from(t.archivos.iter().rev().find(|a| Path::new(a).is_file())?))));
        let hallado = de_lista.or_else(|| {
            let id = id?;
            guardados.iter().find_map(|r| {
                let nombre = r.file_name()?.to_str()?;
                es_de(nombre, &id, audio).then(|| (nombre.rsplit_once(&format!("[{id}]")).map_or(nombre, |(t, _)| t.trim()).to_string(), r.clone()))
            })
        });
        hallado.map(|(titulo, archivo)| serde_json::json!({ "titulo": titulo, "archivo": archivo }))
    }).collect()
}

/// Solo vídeos y música: la ventana no debe poder abrir un programa.
pub fn abrir_archivo(ruta: &str) -> Result<(), String> {
    let r = Path::new(ruta);
    if !r.is_file() || !(DE_AUDIO.contains(&extension(r).as_str()) || DE_VIDEO.contains(&extension(r).as_str())) {
        return Err(tr("El archivo ya no está donde se guardó", "The file is no longer where it was saved").into());
    }
    tauri_plugin_opener::open_path(ruta, None::<&str>).map_err(|e| format!("{}: {e}", tr("No se pudo abrir", "Could not open it")))
}

/// Modifica un trabajo si sigue en la misma vuelta. Devuelve false si se pausó, canceló o quitó.
fn con(app: &AppHandle, id: u64, vuelta: u64, f: impl FnOnce(&mut Trabajo)) -> bool {
    let centro = app.state::<Centro>();
    let mut lista = centro.trabajos.lock().unwrap();
    match lista.iter_mut().find(|t| t.id == id && t.vuelta == vuelta) {
        Some(t) => {
            f(t);
            true
        }
        None => false,
    }
}

fn detener(t: &mut Trabajo) -> u32 {
    t.vuelta += 1;
    t.velocidad = 0.0;
    std::mem::take(&mut t.pid)
}

/// conexion: opciones de cuenta y red de ahora, para que un reintento use lo que se acaba de cambiar en Ajustes.
pub fn accion(app: &AppHandle, id: u64, que: &str, conexion: Option<Vec<String>>) -> Result<(), String> {
    let centro = app.state::<Centro>();
    let mut lista = centro.trabajos.lock().unwrap();
    let i = lista.iter().position(|t| t.id == id).ok_or(tr("Esa descarga ya no está en la lista", "That download is no longer in the list"))?;
    match que {
        "pausar" if lista[i].estado.en_marcha() || lista[i].estado == Estado::Cola => {
            let pid = detener(&mut lista[i]);
            lista[i].estado = Estado::Pausada;
            drop(lista);
            matar(pid);
        }
        "continuar" if matches!(lista[i].estado, Estado::Pausada | Estado::Error) || (lista[i].estado == Estado::Lista && !lista[i].error.is_empty()) => {
            lista[i].estado = Estado::Cola;
            lista[i].intentos = 0;
            if let Some(c) = conexion {
                lista[i].conexion = c;
            }
            drop(lista);
        }
        // Cancelar borra lo que estaba a medias; quitar solo saca de la lista algo ya terminado
        "quitar" => {
            let mut t = lista.remove(i);
            drop(lista);
            matar(detener(&mut t));
            if t.estado != Estado::Lista {
                t.parciales.iter().for_each(|p| borrar_parcial(Path::new(p)));
                t.sueltos.iter().for_each(|p| drop(fs::remove_file(p)));
            }
        }
        "abrir" | "carpeta" => {
            let archivo = lista[i].archivos.iter().rev().find(|a| Path::new(a).exists()).cloned();
            let carpeta = lista[i].carpeta.clone();
            let falta = !lista[i].archivos.is_empty() && archivo.is_none();
            drop(lista);
            return match archivo {
                Some(a) if que == "abrir" => tauri_plugin_opener::open_path(a, None::<&str>),
                Some(a) => tauri_plugin_opener::reveal_item_in_dir(a),
                None if que == "abrir" && falta => return Err(tr("El archivo ya no está donde se guardó", "The file is no longer where it was saved").into()),
                None => tauri_plugin_opener::open_path(carpeta, None::<&str>),
            }
            .map_err(|e| format!("{}: {e}", tr("No se pudo abrir", "Could not open it")));
        }
        _ => return Ok(()),
    }
    arrancar(app);
    Ok(())
}

/// Solo toca lo que yt-dlp deja a medias: «x.part…», «x.ytdl» y las pistas sueltas «x.f137.mp4».
fn borrar_parcial(archivo: &Path) {
    let (Some(dir), Some(nombre)) = (archivo.parent(), archivo.file_name().and_then(|n| n.to_str())) else { return };
    for e in fs::read_dir(dir).into_iter().flatten().flatten() {
        let n = e.file_name().to_string_lossy().into_owned();
        if n == format!("{nombre}.ytdl") || n.starts_with(&format!("{nombre}.part")) || (n == nombre && es_pista(nombre)) {
            let _ = fs::remove_file(e.path());
        }
    }
}

fn es_pista(nombre: &str) -> bool {
    let mut partes = nombre.rsplit('.');
    partes.next();
    partes.next().is_some_and(|p| p.len() > 1 && p.starts_with('f') && p[1..].starts_with(|c: char| c.is_ascii_digit()))
}

pub fn vaciar_terminadas(app: &AppHandle) {
    app.state::<Centro>().trabajos.lock().unwrap().retain(|t| t.estado != Estado::Lista);
    guardar(app);
}

/// «continuar» sigue con lo que está en pausa; «reintentar», con lo que falló.
pub fn todas(app: &AppHandle, que: &str, conexion: Vec<String>) {
    let de = match que {
        "pausar" => return pausar_todo(app),
        "continuar" => Estado::Pausada,
        "reintentar" => Estado::Error,
        _ => return,
    };
    for t in app.state::<Centro>().trabajos.lock().unwrap().iter_mut().filter(|t| t.estado == de) {
        t.estado = Estado::Cola;
        t.intentos = 0;
        t.conexion = conexion.clone();
    }
    arrancar(app);
}

pub fn pausar_todo(app: &AppHandle) {
    let centro = app.state::<Centro>();
    let mut pids = vec![];
    for t in centro.trabajos.lock().unwrap().iter_mut() {
        if t.estado.en_marcha() || t.estado == Estado::Cola {
            pids.push(detener(t));
            t.estado = Estado::Pausada;
        }
    }
    pids.into_iter().for_each(matar);
    guardar(app);
}

pub fn resumen(app: &AppHandle) -> Vec<Value> {
    app.state::<Centro>().trabajos.lock().unwrap().iter().map(|t| {
        let mut v = serde_json::to_value(t).unwrap_or_default();
        if let Some(o) = v.as_object_mut() {
            o.remove("args");
            o.remove("conexion");
        }
        v
    }).collect()
}

pub fn registro(app: &AppHandle, id: u64) -> String {
    let centro = app.state::<Centro>();
    let lista = centro.trabajos.lock().unwrap();
    lista.iter().find(|t| t.id == id).map(|t| t.registro.iter().map(|l| format!("{l}\n")).collect()).unwrap_or_default()
}

// ---------- Una descarga ----------

/// Suma las pistas de un mismo vídeo (imagen y sonido) para que la barra avance una sola vez.
#[derive(Default)]
struct Cuenta {
    actual: String,
    anteriores: u64,
    parcial: u64,
    videos: usize,
    terminados: usize,
    lista: Option<String>,
}

impl Cuenta {
    fn progreso(&mut self, t: &mut Trabajo, p: &Value) {
        let archivo = p["filename"].as_str().unwrap_or_default();
        if archivo != self.actual {
            self.anteriores += self.parcial;
            self.actual = archivo.into();
            t.parciales.push(archivo.into());
        }
        self.parcial = p["downloaded_bytes"].as_f64().unwrap_or(0.0) as u64;
        let pista = p["total_bytes"].as_f64().or(p["total_bytes_estimate"].as_f64()).unwrap_or(0.0) as u64;
        t.descargado = self.anteriores + self.parcial;
        t.total = t.total.max(self.anteriores + pista).max(t.descargado);
        t.velocidad = p["speed"].as_f64().unwrap_or(0.0);
        t.restante = if t.velocidad > 0.0 { (t.total - t.descargado) as f64 / t.velocidad } else { 0.0 };
        t.estado = Estado::Descargando;
    }

    /// Lee las fichas que yt-dlp apunta al empezar (I) y al terminar (F) cada vídeo.
    fn fichas(&mut self, t: &mut Trabajo, fichas: &str) {
        let inicios = fichas.lines().filter(|l| l.starts_with('I')).count();
        let otro_video = inicios > self.videos;
        if otro_video {
            *self = Cuenta { videos: inicios, terminados: self.terminados, ..Default::default() };
            (t.descargado, t.total) = (0, 0);
        }
        // Lo de un vídeo terminado ya no son restos: cancelar el siguiente no debe tocarlo
        let terminados = fichas.lines().filter(|l| l.starts_with('F')).count();
        if terminados > self.terminados {
            self.terminados = terminados;
            t.parciales.clear();
            t.sueltos.clear();
        }
        t.archivos.clear();
        for linea in fichas.lines() {
            let Some(v) = linea.get(1..).and_then(|j| serde_json::from_str::<Value>(j).ok()) else { continue };
            if let Some(f) = texto(&v, "filepath") {
                t.archivos.push(f);
            }
            t.titulo = texto(&v, "title").unwrap_or(std::mem::take(&mut t.titulo));
            t.canal = texto(&v, "channel").or(texto(&v, "uploader")).unwrap_or(std::mem::take(&mut t.canal));
            t.miniatura = texto(&v, "thumbnail").unwrap_or(std::mem::take(&mut t.miniatura));
            t.duracion = v["duration"].as_f64().unwrap_or(t.duracion);
            self.lista = texto(&v, "playlist_title");
            t.indice = v["playlist_autonumber"].as_u64().unwrap_or(0);
            t.cuantos = v["n_entries"].as_u64().unwrap_or(0);
            // De un fragmento no se sabe cuánto pesará, solo lo que pesa el vídeo entero
            if otro_video && !t.es_fragmento() {
                t.total = v["filesize_approx"].as_f64().unwrap_or(0.0) as u64;
            }
        }
    }
}

/// Devuelve true si ha acabado, bien o mal; false si se pausó, se quitó o va a reintentarse.
fn correr(app: &AppHandle, id: u64, vuelta: u64) -> std::io::Result<bool> {
    let mut encargo = None;
    con(app, id, vuelta, |t| encargo = Some((t.urls.clone(), [&t.args[..], &t.conexion].concat(), t.carpeta.clone())));
    let Some((urls, args, carpeta)) = encargo else { return Ok(false) };

    let ficha = std::env::temp_dir().join(format!("centro-{}-{id}-{vuelta}.txt", std::process::id()));
    let ficha_yt = ficha.to_string_lossy().replace('%', "%%"); // yt-dlp trata la ruta como plantilla

    let (lector, escritor) = std::io::pipe()?;
    let mut hijo = {
        let mut c = yt();
        c.args(["--newline", "--progress", "--progress-delta", "0.3", "--progress-template", PROGRESO])
            .arg("--print-to-file").arg(format!("before_dl:I%(.{{{CAMPOS},filesize_approx}})j")).arg(&ficha_yt)
            .arg("--print-to-file").arg(format!("after_move:F%(.{{{CAMPOS},filepath}})j")).arg(&ficha_yt);
        if !carpeta.is_empty() {
            c.args(["-P", &carpeta]);
        }
        // "--" impide que una dirección se interprete como opción
        c.args(args).arg("--").args(urls);
        c.stdout(escritor.try_clone()?).stderr(escritor);
        c.spawn()?
    }; // aquí se cierra nuestra copia del extremo de escritura, y así la lectura termina con el proceso
    if !con(app, id, vuelta, |t| t.pid = hijo.id()) {
        matar(hijo.id());
    }

    let mut cuenta = Cuenta::default();
    for linea in BufReader::new(lector).split(b'\n') {
        let linea = String::from_utf8_lossy(&linea?).into_owned();
        let linea = linea.trim_end_matches('\r').rsplit('\r').next().unwrap_or_default();
        let progreso = linea.strip_prefix(MARCA).and_then(|j| serde_json::from_str::<Value>(j).ok());
        let fichas = match &progreso {
            Some(p) if p["filename"].as_str() == Some(&cuenta.actual) => None,
            _ => fs::read_to_string(&ficha).ok(),
        };
        con(app, id, vuelta, |t| {
            if let Some(f) = &fichas {
                cuenta.fichas(t, f);
            }
            if let Some(p) = &progreso {
                return cuenta.progreso(t, p);
            }
            if let Some(ruta) = linea.strip_prefix("[download] Destination: ") {
                t.estado = Estado::Descargando;
                if t.es_fragmento() {
                    t.sueltos.extend([ruta.to_string(), format!("{ruta}.part")]);
                }
            } else if CONVERSION.iter().any(|c| linea.starts_with(c)) {
                t.estado = Estado::Procesando;
            }
            if let Some((_, ruta)) = linea.strip_prefix("[info] Writing video ").and_then(|l| l.split_once(" to: ")) {
                t.sueltos.push(ruta.into());
            }
            if let Some(e) = error_en(&linea) {
                t.error = e.into();
            }
            if t.registro.len() >= 5000 {
                t.registro.pop_front();
            }
            t.registro.push_back(linea.into());
        });
    }

    let codigo = hijo.wait()?.code().unwrap_or(-1);
    let fichas = fs::read_to_string(&ficha).unwrap_or_default();
    let _ = fs::remove_file(&ficha);
    let (mut aviso, mut acabada) = (None, false);
    con(app, id, vuelta, |t| {
        cuenta.fichas(t, &fichas);
        t.pid = 0;
        t.velocidad = 0.0;
        // 101: yt-dlp paró porque se cumplió un límite que puso el usuario (p. ej. --max-downloads)
        let bien = matches!(codigo, 0 | 101);
        // Un 403 se reintenta antes de dar nada por perdido
        let otra_vez = !bien && t.error.contains("HTTP Error 403") && t.intentos < 3;
        // En una lista es normal que falte algún vídeo: lo demás vale, y el error queda para poder reintentar
        if bien || (!otra_vez && t.cuantos > 1 && !t.archivos.is_empty()) {
            t.estado = Estado::Lista;
            if bien {
                t.error.clear();
            }
            if let (Some(l), true) = (cuenta.lista, t.archivos.len() > 1) {
                t.titulo = l;
            }
            t.terminado = ahora();
        } else if otra_vez {
            // YouTube rechaza algunas direcciones al azar: al volver a empezar da otras
            t.intentos += 1;
            t.estado = Estado::Cola;
        } else {
            t.estado = Estado::Error;
            if t.error.is_empty() {
                t.error = t.registro.back().cloned().unwrap_or(format!("{} {codigo}", tr("yt-dlp terminó con el código", "yt-dlp exited with code")));
            }
        }
        acabada = !otra_vez && !t.urls.is_empty();
        aviso = match t.estado {
            Estado::Lista if t.archivos.is_empty() => None, // una orden, como buscar la versión
            Estado::Lista if t.error.is_empty() => Some((tr("Descarga terminada", "Download finished"), t.titulo.clone(), true)),
            Estado::Lista => Some((tr("Descarga terminada, pero falló algún vídeo", "Download finished, but some videos failed"), t.titulo.clone(), true)),
            Estado::Error if !t.urls.is_empty() => Some((tr("No se pudo descargar", "Could not download"), t.titulo.clone(), false)),
            _ => None,
        };
    });
    if let Some((titulo, texto, con_archivo)) = aviso {
        avisos::avisar(app, id, titulo, &texto, con_archivo);
    }
    let centro = app.state::<Centro>();
    let mut lista = centro.trabajos.lock().unwrap();
    let sobran = lista.iter().filter(|t| t.estado == Estado::Lista).count().saturating_sub(TERMINADAS_MAX);
    let mut quitadas = 0;
    lista.retain(|t| t.estado != Estado::Lista || quitadas >= sobran || { quitadas += 1; false });
    Ok(acabada)
}

// ---------- Análisis de un enlace ----------

/// El mayor de los formatos con tamaño conocido; si ninguno lo da, se calcula con el caudal, que suele pasarse.
fn peso<'a>(formatos: impl Iterator<Item = &'a Value> + Clone, duracion: f64) -> Option<f64> {
    let conocido = formatos.clone().filter_map(|f| f["filesize"].as_f64().or(f["filesize_approx"].as_f64()));
    let calculado = formatos.filter_map(|f| f["tbr"].as_f64().filter(|_| duracion > 0.0).map(|t| t * 125.0 * duracion));
    conocido.max_by(f64::total_cmp).or_else(|| calculado.max_by(f64::total_cmp))
}

/// Reduce el JSON de yt-dlp a lo que muestra la pantalla de nueva descarga.
pub fn resumir_info(v: &Value) -> Value {
    let nada = vec![];
    let duracion = v["duration"].as_f64().unwrap_or(0.0);
    let formatos = v["formats"].as_array().unwrap_or(&nada);
    let tiene = |f: &Value, c: &str| f[c].as_str().is_some_and(|x| x != "none");
    let empieza = |f: &Value, c: &str, con: &str| f[c].as_str().is_some_and(|x| x.starts_with(con));

    let sonidos: Vec<&Value> = formatos.iter().filter(|f| tiene(f, "acodec") && !tiene(f, "vcodec")).collect();
    let audio = peso(sonidos.iter().copied(), duracion);
    let aac = peso(sonidos.iter().copied().filter(|f| empieza(f, "acodec", "mp4a")), duracion).or(audio).unwrap_or(0.0);

    // yt-dlp llama «res» al lado corto, así un vídeo vertical de 1080x1920 también es 1080p
    let altura = |f: &Value| match (f["width"].as_u64(), f["height"].as_u64()) {
        (Some(a), Some(b)) => a.min(b),
        (_, b) => b.unwrap_or(0),
    };
    let videos: Vec<&Value> = formatos.iter().filter(|f| f["vcodec"].as_str() != Some("none") && altura(f) > 0).collect();
    let mut alturas: Vec<u64> = videos.iter().map(|f| altura(f)).collect();
    alturas.sort_unstable_by(|a, b| b.cmp(a));
    alturas.dedup();
    let calidades: Vec<Value> = alturas.iter().map(|&h| {
        let de_esta = videos.iter().copied().filter(|f| altura(f) == h);
        // El mismo criterio que se pide al descargar: H.264 si lo hay
        let h264 = de_esta.clone().any(|f| empieza(f, "vcodec", "avc1"));
        let candidatos = de_esta.filter(|f| !h264 || empieza(f, "vcodec", "avc1"));
        let con_sonido = candidatos.clone().all(|f| tiene(f, "acodec"));
        let p = peso(candidatos, duracion).map(|p| if con_sonido { p } else { p + aac });
        serde_json::json!({ "altura": h, "peso": p })
    }).collect();

    let idiomas = |c: &str| v[c].as_object().map(|o| o.keys().cloned().collect::<Vec<_>>()).unwrap_or_default();
    let entradas = v["entries"].as_array();
    let miniatura = texto(v, "thumbnail").or_else(|| {
        [v, entradas.and_then(|e| e.first()).unwrap_or(&Value::Null)].iter()
            .find_map(|x| x["thumbnails"].as_array()?.last().and_then(|t| texto(t, "url")))
    });
    serde_json::json!({
        "id": texto(v, "id"), "titulo": texto(v, "title"), "canal": texto(v, "channel").or(texto(v, "uploader")),
        "sitio": texto(v, "extractor_key").map(|s| s.trim_end_matches("Tab").to_string()),
        "duracion": duracion, "miniatura": miniatura, "directo": v["is_live"].as_bool().unwrap_or(false),
        "cuantos": entradas.map(|e| e.len()),
        "entradas": entradas.map(|e| e.iter().map(|x| serde_json::json!({ "titulo": texto(x, "title"), "duracion": x["duration"] })).collect::<Vec<_>>()),
        "calidades": calidades, "audio": audio,
        "subs": idiomas("subtitles"), "autosubs": idiomas("automatic_captions"),
    })
}

/// El mensaje de error de una línea: de una descarga, o de una opción que ese yt-dlp no conoce.
fn error_en(linea: &str) -> Option<&str> {
    linea.strip_prefix("ERROR: ").or_else(|| linea.split_once(".exe: error: ").map(|(_, e)| e))
}

pub fn analizar(url: &str, args: &[String]) -> Result<Value, String> {
    let s = yt().args(["--no-warnings", "--no-playlist", "--flat-playlist", "-J"]).args(args).args(["--", url]).output()
        .map_err(|e| format!("{}: {e}", tr("No se pudo ejecutar yt-dlp", "Could not run yt-dlp")))?;
    match serde_json::from_slice::<Value>(&s.stdout) {
        Ok(v) if v.is_object() => Ok(resumir_info(&v)),
        _ => {
            let e = String::from_utf8_lossy(&s.stderr).into_owned();
            Err(e.lines().rev().find_map(error_en).unwrap_or(tr("yt-dlp no reconoce ese enlace", "yt-dlp doesn't recognise that link")).into())
        }
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

    #[test]
    fn reconoce_el_mismo_video() {
        let id = |u: &str| clave(u).1;
        for u in ["https://youtu.be/abc_1?si=x", "https://www.youtube.com/watch?v=abc_1&t=3", "https://m.youtube.com/shorts/abc_1/", "https://music.youtube.com/watch?list=L&v=abc_1"] {
            assert_eq!(id(u).as_deref(), Some("abc_1"), "{u}");
        }
        for u in ["https://youtu.be/", "https://www.youtube.com/playlist?list=L", "https://www.youtube.com/@canal", "https://vimeo.com/1", "ytsearch:gatos"] {
            assert_eq!(id(u), None, "{u}");
        }
        assert_eq!(clave("https://www.vimeo.com/1/?utm_source=a").0, clave("https://vimeo.com/1").0);
        assert_ne!(clave("https://a.es/v?t=1").0, clave("https://a.es/v?t=2").0);

        assert!(es_de("Uno [abc]1080p.mp4", "abc", false) && es_de("Uno [abc].mp3", "abc", true));
        for (n, audio) in [("Uno [abc].mp3", false), ("Uno [abc]1080p.mp4", true), ("Uno [abc]1080p 1.05-1.30.mp4", false), ("Uno [abc]1080p.f137.mp4", false),
            ("Uno [abc]1080p.mp4.part", false), ("Uno [abcd]1080p.mp4", false), ("Uno [abc].es.srt", false)] {
            assert!(!es_de(n, "abc", audio), "{n}");
        }
    }

    #[test]
    fn el_horario_empieza_y_apaga_una_sola_vez() {
        let mut p = Programa { inicio: Some(100), apagar: true, apagado: None };
        assert_eq!(p.paso(99, true), (false, false, true));
        assert_eq!(p.paso(100, true), (true, false, false));
        assert_eq!(p.paso(101, true), (false, false, false));
        p.apagado = Some(200);
        assert_eq!(p.paso(199, false), (false, false, false));
        assert_eq!(p.paso(200, true), (false, false, false)); // entró otra descarga
        assert!(p.apagado.is_none() && p.apagar);
        p.apagado = Some(300);
        assert_eq!(p.paso(300, false), (false, true, false));
        assert_eq!(p.paso(301, false), (false, false, false));
        assert!(!p.apagar);
    }

    #[test]
    fn reconoce_los_errores() {
        assert_eq!(error_en("ERROR: Private video"), Some("Private video"));
        assert_eq!(error_en("yt-dlp.exe: error: no such option: --js-runtimes"), Some("no such option: --js-runtimes"));
        assert_eq!(error_en("[download] 5%"), None);
    }

    #[test]
    fn la_barra_suma_las_dos_pistas() {
        let (mut c, mut t) = (Cuenta::default(), Trabajo::default());
        t.sueltos.push("a.webp".into()); // la miniatura se guarda antes de empezar el vídeo
        c.fichas(&mut t, "I{\"title\":\"Uno\",\"filesize_approx\":300}\n");
        assert_eq!(t.sueltos.len(), 1);
        assert_eq!((t.titulo.as_str(), t.total), ("Uno", 300));
        c.progreso(&mut t, &json!({"filename":"a.f1.mp4","downloaded_bytes":200,"total_bytes":200,"speed":50.0}));
        assert_eq!((t.descargado, t.total, t.restante), (200, 300, 2.0));
        c.progreso(&mut t, &json!({"filename":"a.f2.m4a","downloaded_bytes":40,"total_bytes":100,"speed":null}));
        assert_eq!((t.descargado, t.total), (240, 300));
        // el siguiente vídeo de la lista empieza de cero y conserva el archivo del anterior
        c.fichas(&mut t, "I{}\nF{\"filepath\":\"C:\\\\a.mp4\"}\nI{\"title\":\"Dos\",\"playlist_autonumber\":2,\"filesize_approx\":70}\n");
        assert_eq!((t.descargado, t.total, t.indice, t.archivos.len()), (0, 70, 2, 1));
        assert!(t.parciales.is_empty() && t.sueltos.is_empty());
    }

    #[test]
    fn yt_dlp_se_usa_desde_la_carpeta_elegida() {
        let d = std::env::temp_dir().join(format!("centro-yt-ñ-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        fs::write(d.join("yt-dlp.exe"), "").unwrap();
        // el instalador puede dejar la marca UTF-8 y un salto de línea
        fs::write(d.join("ajuste.txt"), format!("\u{feff}{}\r\n", d.display())).unwrap();
        assert!(localizar_yt(&d.join("ajuste.txt")));
        assert_eq!(ruta_yt(), d.join("yt-dlp.exe"));
        fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn trae_las_herramientas_y_nada_mas() {
        let d = std::env::temp_dir().join(format!("cliptomaniac-traer-{}", std::process::id()));
        let (de, a) = (d.join("de ñ"), d.join("a"));
        fs::create_dir_all(&de).unwrap();
        for n in ["yt-dlp.exe", "FFmpeg.exe", "avcodec-61.dll", "otra.dll", "yt-dlp.exe.old", "factura.pdf"] {
            fs::write(de.join(n), n).unwrap();
        }
        copiar_herramientas(&de, &a).unwrap();
        let mut hay: Vec<_> = fs::read_dir(&a).unwrap().map(|f| f.unwrap().file_name().into_string().unwrap()).collect();
        hay.sort();
        assert_eq!(hay, ["FFmpeg.exe", "avcodec-61.dll", "yt-dlp.exe"]);
        assert!(de.join("yt-dlp.exe").exists());
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn no_se_guardan_contrasenas() {
        let a = ["--username", "yo", "--password", "x", "-x"].map(String::from);
        assert_eq!(sin_secretos(&a), ["--username", "yo", "-x"]);
    }

    #[test]
    fn cancelar_solo_borra_lo_que_esta_a_medias() {
        let d = std::env::temp_dir().join(format!("centro-prueba-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        for n in ["v.f137.mp4", "v.f137.mp4.part", "v.f137.mp4.part-Frag3", "v.f137.mp4.ytdl", "v.mp4", "v.mp4.part", "otro.mp4.part"] {
            fs::write(d.join(n), "x").unwrap();
        }
        borrar_parcial(&d.join("v.f137.mp4"));
        borrar_parcial(&d.join("v.mp4"));
        let mut quedan: Vec<_> = fs::read_dir(&d).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
        quedan.sort();
        fs::remove_dir_all(&d).unwrap();
        assert_eq!(quedan, ["otro.mp4.part", "v.mp4"]);
    }

    #[test]
    fn resumen_de_un_video() {
        let r = resumir_info(&json!({"title":"T","extractor_key":"Youtube","duration":10,"subtitles":{"es":[]},"formats":[
            {"vcodec":"none","acodec":"mp4a.40.2","filesize":10}, {"vcodec":"none","acodec":"opus","filesize":15},
            {"vcodec":"vp9","acodec":"none","width":1080,"height":1920,"filesize":500},
            {"vcodec":"avc1.6","acodec":"none","width":1080,"height":1920,"filesize":900},
            {"vcodec":"avc1.6","acodec":"none","width":1080,"height":1920,"tbr":9999},
            {"vcodec":"vp9","acodec":"none","width":3840,"height":2160,"filesize":4000},
            {"vcodec":"none","acodec":"none","width":48,"height":27}]}));
        assert_eq!(r["calidades"], json!([{"altura":2160,"peso":4010.0},{"altura":1080,"peso":910.0}]));
        assert_eq!((&r["audio"], &r["subs"], &r["entradas"]), (&json!(15.0), &json!(["es"]), &json!(null)));
        let l = resumir_info(&json!({"entries":[{"title":"Uno","duration":9},{"title":null}]}));
        assert_eq!((&l["cuantos"], &l["entradas"]), (&json!(2), &json!([{"titulo":"Uno","duracion":9},{"titulo":null,"duracion":null}])));
    }
}
