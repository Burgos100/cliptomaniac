//! Cola de descargas: lanza yt-dlp.exe, sigue su avance y recuerda la lista entre sesiones.
use crate::avisos;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::VecDeque,
    fs,
    io::{BufRead, BufReader},
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{Mutex, RwLock},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager};

pub const SIN_CONSOLA: u32 = 0x0800_0000;
// shortcut: 3 descargas a la vez fijas, hacerlo ajustable si alguien lo necesita
const A_LA_VEZ: usize = 3;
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

#[derive(Default)]
pub struct Centro {
    trabajos: Mutex<Vec<Trabajo>>,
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
        lista.iter().map(|t| Trabajo { args: sin_secretos(&t.args), ..t.clone() }).collect();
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
        let mut lista = centro.trabajos.lock().unwrap();
        let mut libres = A_LA_VEZ.saturating_sub(lista.iter().filter(|t| t.estado.en_marcha()).count());
        for t in lista.iter_mut().filter(|t| t.estado == Estado::Cola) {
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
            if let Err(e) = correr(&app, id, vuelta) {
                con(&app, id, vuelta, |t| {
                    t.estado = Estado::Error;
                    t.error = format!("No se pudo ejecutar yt-dlp: {e}");
                });
            }
            arrancar(&app);
        });
    }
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

pub fn accion(app: &AppHandle, id: u64, que: &str) -> Result<(), String> {
    let centro = app.state::<Centro>();
    let mut lista = centro.trabajos.lock().unwrap();
    let i = lista.iter().position(|t| t.id == id).ok_or("Esa descarga ya no está en la lista")?;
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
                None if que == "abrir" && falta => return Err("El archivo ya no está donde se guardó".into()),
                None => tauri_plugin_opener::open_path(carpeta, None::<&str>),
            }
            .map_err(|e| format!("No se pudo abrir: {e}"));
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
pub fn todas(app: &AppHandle, que: &str) {
    let de = match que {
        "pausar" => return pausar_todo(app),
        "continuar" => Estado::Pausada,
        "reintentar" => Estado::Error,
        _ => return,
    };
    for t in app.state::<Centro>().trabajos.lock().unwrap().iter_mut().filter(|t| t.estado == de) {
        t.estado = Estado::Cola;
        t.intentos = 0;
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
            if otro_video && !t.args.iter().any(|a| a == "--download-sections") {
                t.total = v["filesize_approx"].as_f64().unwrap_or(0.0) as u64;
            }
        }
    }
}

fn correr(app: &AppHandle, id: u64, vuelta: u64) -> std::io::Result<()> {
    let mut encargo = None;
    con(app, id, vuelta, |t| encargo = Some((t.urls.clone(), t.args.clone(), t.carpeta.clone())));
    let Some((urls, args, carpeta)) = encargo else { return Ok(()) };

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
                if t.args.iter().any(|a| a == "--download-sections") {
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
    let mut aviso = None;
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
            t.terminado = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64);
        } else if otra_vez {
            // YouTube rechaza algunas direcciones al azar: al volver a empezar da otras
            t.intentos += 1;
            t.estado = Estado::Cola;
        } else {
            t.estado = Estado::Error;
            if t.error.is_empty() {
                t.error = t.registro.back().cloned().unwrap_or(format!("yt-dlp terminó con el código {codigo}"));
            }
        }
        aviso = match t.estado {
            Estado::Lista if t.archivos.is_empty() => None, // una orden, como buscar la versión
            Estado::Lista if t.error.is_empty() => Some(("Descarga terminada", t.titulo.clone(), true)),
            Estado::Lista => Some(("Descarga terminada, pero falló algún vídeo", t.titulo.clone(), true)),
            Estado::Error if !t.urls.is_empty() => Some(("No se pudo descargar", t.titulo.clone(), false)),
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
    Ok(())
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
        "titulo": texto(v, "title"), "canal": texto(v, "channel").or(texto(v, "uploader")),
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
        .map_err(|e| format!("No se pudo ejecutar yt-dlp: {e}"))?;
    match serde_json::from_slice::<Value>(&s.stdout) {
        Ok(v) if v.is_object() => Ok(resumir_info(&v)),
        _ => {
            let e = String::from_utf8_lossy(&s.stderr).into_owned();
            Err(e.lines().rev().find_map(error_en).unwrap_or("yt-dlp no reconoce ese enlace").into())
        }
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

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
