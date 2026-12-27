; Instalador de Cliptomaniac (Inno Setup 6.3 o posterior).
; Uso: ISCC /DVersion=1.0.0 /DExe=target\release\cliptomaniac.exe instalador.iss
; Sin ventanas: instalador.exe /VERYSILENT y /YTDLP="C:\carpeta de yt-dlp" o /DESCARGAR
; La app se actualiza con /SILENT /ACTUALIZAR: espera a que se cierre y la vuelve a abrir
#define Id "local.centro-de-descargas"

[Setup]
AppId={{6E0B0B0E-5B1D-4C39-9C53-2F1D7C1E8A47}
AppName=Cliptomaniac
AppVersion={#Version}
AppPublisher=Burgos100
AppPublisherURL=https://github.com/Burgos100/cliptomaniac
DefaultDirName={autopf}\Cliptomaniac
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
WizardStyle=modern
SetupIconFile=icons\icon.ico
UninstallDisplayIcon={app}\Cliptomaniac.exe
OutputDir=target\instalador
OutputBaseFilename=Cliptomaniac-{#Version}-instalador
SolidCompression=yes

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[CustomMessages]
es.Abierta=Cliptomaniac está abierta. Ciérrala del todo: clic derecho en su icono junto al reloj y Salir.
en.Abierta=Cliptomaniac is open. Close it completely: right-click its icon next to the clock and choose Quit.
es.FaltaWebView=A este Windows le falta WebView2, de Microsoft, y sin él la app no se abre.%n%n¿Abrir su página de descarga?
en.FaltaWebView=This Windows doesn't have Microsoft's WebView2, and the app can't open without it.%n%nOpen its download page?
es.DondeTitulo=¿Dónde tienes yt-dlp?
en.DondeTitulo=Where is your yt-dlp?
es.DondeTexto=Cliptomaniac usa yt-dlp para descargar.
en.DondeTexto=Cliptomaniac uses yt-dlp to download.
es.DondeAyuda=Elige la carpeta donde está yt-dlp.exe y pulsa Siguiente. Si no lo tienes, marca la casilla.
en.DondeAyuda=Choose the folder that contains yt-dlp.exe and click Next. If you don't have it, tick the box.
es.NoLoTengo=No lo tengo: descargar todo lo necesario (yt-dlp, ffmpeg y Deno, unos 160 MB)
en.NoLoTengo=I don't have it: download everything needed (yt-dlp, ffmpeg and Deno, about 160 MB)
es.BajandoTitulo=Descargando lo necesario
en.BajandoTitulo=Downloading what you need
es.BajandoTexto=Viene de las páginas oficiales de cada programa en GitHub.
en.BajandoTexto=It comes from each program's official page on GitHub.
es.NoEsta=En esa carpeta no está yt-dlp.exe. Puedes marcar la casilla para descargarlo.%n%n¿Instalar igualmente? La app te lo volverá a preguntar al abrirla.
en.NoEsta=yt-dlp.exe isn't in that folder. You can tick the box to download it.%n%nInstall anyway? The app will ask you again when it opens.
es.FaltaFfmpeg=ffmpeg (92 MB), para crear MP3 y unir vídeo y audio
en.FaltaFfmpeg=ffmpeg (92 MB), to create MP3s and join video and audio
es.FaltaDeno=Deno (44 MB), para descargar de YouTube
en.FaltaDeno=Deno (44 MB), to download from YouTube
es.Falta=Tienes yt-dlp, pero falta:%n%1%n%n¿Descargarlo en esa misma carpeta?
en.Falta=You have yt-dlp, but this is missing:%n%1%n%nDownload it to that same folder?
es.NoBajo=No se pudo descargar: %1%n%nPulsa Instalar para reintentarlo.
en.NoBajo=Could not download: %1%n%nClick Install to try again.
es.NoGuardo=No se pudo guardar el contenido de %1 en %2
en.NoGuardo=Could not save the contents of %1 in %2
es.CarpetaYt=Carpeta de yt-dlp:
en.CarpetaYt=yt-dlp folder:

[Tasks]
Name: "escritorio"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#Exe}"; DestDir: "{app}"; DestName: "Cliptomaniac.exe"; Flags: ignoreversion
Source: "navegador.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "extension\*"; DestDir: "{app}\extension"; Flags: ignoreversion recursesubdirs

; Así encuentran la app los navegadores. Brave, Vivaldi y Opera leen la clave de Chrome
[Registry]
Root: HKCU; Subkey: "Software\Google\Chrome\NativeMessagingHosts\io.github.burgos100.cliptomaniac"; ValueType: string; ValueData: "{app}\navegador.json"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Microsoft\Edge\NativeMessagingHosts\io.github.burgos100.cliptomaniac"; ValueType: string; ValueData: "{app}\navegador.json"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Chromium\NativeMessagingHosts\io.github.burgos100.cliptomaniac"; ValueType: string; ValueData: "{app}\navegador.json"; Flags: uninsdeletekey

; Nombre e icono de los avisos de Windows
Root: HKCU; Subkey: "Software\Classes\AppUserModelId\{#Id}"; ValueType: string; ValueName: "DisplayName"; ValueData: "Cliptomaniac"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\AppUserModelId\{#Id}"; ValueType: string; ValueName: "IconUri"; ValueData: "{app}\extension\icono128.png"

[Icons]
Name: "{autoprograms}\Cliptomaniac"; Filename: "{app}\Cliptomaniac.exe"
Name: "{autodesktop}\Cliptomaniac"; Filename: "{app}\Cliptomaniac.exe"; Tasks: escritorio

[Run]
Filename: "{app}\Cliptomaniac.exe"; Description: "{cm:LaunchProgram,Cliptomaniac}"; Flags: nowait postinstall skipifsilent
Filename: "{app}\Cliptomaniac.exe"; Flags: nowait; Check: Actualizando

[UninstallDelete]
Type: filesandordirs; Name: "{app}\herramientas"

[Code]
const
  URL_YTDLP = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe';
  URL_FFMPEG = 'https://github.com/yt-dlp/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-win64-gpl-shared.zip';
  URL_DENO = 'https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip';
  WEB_WEBVIEW = 'https://developer.microsoft.com/microsoft-edge/webview2/';
  CLAVE_WEBVIEW = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';

var
  PaginaYt: TInputDirWizardPage;
  PaginaBajar: TDownloadWizardPage;
  Descargar: TNewCheckBox;
  BajarFfmpeg, BajarDeno: Boolean;

procedure Abrir(Web: String);
var
  Codigo: Integer;
begin
  ShellExec('open', Web, '', '', SW_SHOWNORMAL, ewNoWait, Codigo);
end;

function Actualizando: Boolean;
begin
  Result := Pos('/ACTUALIZAR', Uppercase(GetCmdTail)) > 0;
end;

{ Windows no deja reemplazar ni borrar un programa abierto }
function AppCerrada: Boolean;
var
  I: Integer;
begin
  if Actualizando then
    for I := 1 to 60 do
      if CheckForMutexes('{#Id}-sim') then
        Sleep(500);
  Result := not CheckForMutexes('{#Id}-sim');
  while not Result do
  begin
    if SuppressibleMsgBox(CustomMessage('Abierta'),
      mbError, MB_RETRYCANCEL, IDCANCEL) <> IDRETRY then
      Exit;
    Result := not CheckForMutexes('{#Id}-sim');
  end;
end;

function InitializeUninstall: Boolean;
begin
  Result := AppCerrada;
end;

{ Windows 11 lo trae; en algunos Windows 10 falta }
function HayWebView: Boolean;
var
  V: String;
begin
  Result := (RegQueryStringValue(HKLM32, 'SOFTWARE\' + CLAVE_WEBVIEW, 'pv', V) or
    RegQueryStringValue(HKCU, 'Software\' + CLAVE_WEBVIEW, 'pv', V)) and (V <> '') and (V <> '0.0.0.0');
end;

function InitializeSetup: Boolean;
begin
  Result := AppCerrada;
  if Result and not HayWebView then
    if SuppressibleMsgBox(CustomMessage('FaltaWebView'), mbConfirmation, MB_YESNO, IDNO) = IDYES then
      Abrir(WEB_WEBVIEW);
end;

function ArchivoAjuste: String;
begin
  Result := ExpandConstant('{userappdata}\{#Id}\carpeta-yt-dlp.txt');
end;

{ La indicada al ejecutar, la de una instalación anterior, o la primera donde aparezca yt-dlp.exe }
function CarpetaInicial: String;
var
  Lineas: TArrayOfString;
begin
  Result := ExpandConstant('{param:YTDLP|}');
  if (Result = '') and LoadStringsFromFile(ArchivoAjuste, Lineas) and (GetArrayLength(Lineas) > 0) then
    Result := Trim(Lineas[0]);
  if Result = '' then
    Result := RemoveBackslashUnlessRoot(ExtractFilePath(FileSearch('yt-dlp.exe', ExpandConstant('{src};{%USERPROFILE}\Downloads;') + GetEnv('PATH'))));
  if Result = '' then
    Result := ExpandConstant('{%USERPROFILE}\Downloads');
end;

function EstaEn(Carpeta: String): Boolean;
begin
  Result := (Carpeta <> '') and FileExists(AddBackslash(Carpeta) + 'yt-dlp.exe');
end;

{ En la carpeta elegida o en el PATH }
function Hay(Programa, Carpeta: String): Boolean;
begin
  Result := FileSearch(Programa, Carpeta + ';' + GetEnv('PATH')) <> '';
end;

function CarpetaYt: String;
begin
  if Descargar.Checked then
    Result := ExpandConstant('{app}\herramientas')
  else
    Result := RemoveBackslashUnlessRoot(PaginaYt.Values[0]);
end;

procedure AlMarcar(Sender: TObject);
begin
  PaginaYt.Edits[0].Enabled := not Descargar.Checked;
  PaginaYt.Buttons[0].Enabled := not Descargar.Checked;
end;

procedure InitializeWizard;
begin
  PaginaYt := CreateInputDirPage(wpSelectDir, CustomMessage('DondeTitulo'), CustomMessage('DondeTexto'),
    CustomMessage('DondeAyuda'), False, '');
  PaginaYt.Add('');
  PaginaYt.Values[0] := CarpetaInicial;

  Descargar := TNewCheckBox.Create(PaginaYt);
  Descargar.Parent := PaginaYt.Surface;
  Descargar.Top := PaginaYt.Edits[0].Top + PaginaYt.Edits[0].Height + ScaleY(16);
  Descargar.Width := PaginaYt.SurfaceWidth;
  Descargar.Height := ScaleY(20);
  Descargar.Caption := CustomMessage('NoLoTengo');
  Descargar.OnClick := @AlMarcar;
  Descargar.Checked := (Pos('/DESCARGAR', Uppercase(GetCmdTail)) > 0) or (not WizardSilent and not EstaEn(PaginaYt.Values[0]));

  PaginaBajar := CreateDownloadPage(CustomMessage('BajandoTitulo'), CustomMessage('BajandoTexto'), nil);
end;

function RevisarCarpeta: Boolean;
var
  Faltan: String;
begin
  Result := True;
  BajarFfmpeg := Descargar.Checked;
  BajarDeno := Descargar.Checked;
  if Descargar.Checked then
    Exit;
  if not EstaEn(PaginaYt.Values[0]) then
  begin
    Result := SuppressibleMsgBox(CustomMessage('NoEsta'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2, IDYES) = IDYES;
    Exit;
  end;
  if not Hay('ffmpeg.exe', PaginaYt.Values[0]) then
    Faltan := #13#10 + CustomMessage('FaltaFfmpeg');
  if not Hay('deno.exe', PaginaYt.Values[0]) and not Hay('node.exe', '') then
    Faltan := Faltan + #13#10 + CustomMessage('FaltaDeno');
  if (Faltan <> '') and (SuppressibleMsgBox(FmtMessage(CustomMessage('Falta'), [Faltan]), mbConfirmation, MB_YESNO, IDNO) = IDYES) then
  begin
    BajarFfmpeg := Pos('ffmpeg', Faltan) > 0;
    BajarDeno := Pos('Deno', Faltan) > 0;
  end;
end;

function Bajar: Boolean;
begin
  Result := True;
  if not (Descargar.Checked or BajarFfmpeg or BajarDeno) then
    Exit;
  PaginaBajar.Clear;
  if Descargar.Checked then
    PaginaBajar.Add(URL_YTDLP, 'yt-dlp.exe', '');
  if BajarFfmpeg then
    PaginaBajar.Add(URL_FFMPEG, 'ffmpeg.zip', '');
  if BajarDeno then
    PaginaBajar.Add(URL_DENO, 'deno.zip', '');
  PaginaBajar.Show;
  try
    try
      PaginaBajar.Download;
    except
      Result := False;
      if not PaginaBajar.AbortedByUser then
        SuppressibleMsgBox(FmtMessage(CustomMessage('NoBajo'), [GetExceptionMessage]), mbError, MB_OK, IDOK);
    end;
  finally
    PaginaBajar.Hide;
  end;
end;

function NextButtonClick(Pagina: Integer): Boolean;
begin
  Result := True;
  if Pagina = PaginaYt.ID then
    Result := RevisarCarpeta
  else if Pagina = wpReady then
    Result := Bajar;
end;

{ tar viene con Windows y abre archivos zip }
procedure Extraer(Zip, Opciones, Carpeta: String);
var
  Codigo: Integer;
begin
  if not Exec(ExpandConstant('{sys}\tar.exe'), '-xf "' + ExpandConstant('{tmp}\') + Zip + '" -C "' + Carpeta + '" ' + Opciones, '', SW_HIDE, ewWaitUntilTerminated, Codigo) or (Codigo <> 0) then
    SuppressibleMsgBox(FmtMessage(CustomMessage('NoGuardo'), [Zip, Carpeta]), mbError, MB_OK, IDOK);
end;

function UpdateReadyMemo(Space, NewLine, Usuario, Destino, Tipo, Componentes, Grupo, Tareas: String): String;
begin
  Result := Destino + NewLine + NewLine + CustomMessage('CarpetaYt') + NewLine + Space + CarpetaYt;
  if Tareas <> '' then
    Result := Result + NewLine + NewLine + Tareas;
end;

procedure CurStepChanged(Paso: TSetupStep);
var
  Lineas: TArrayOfString;
begin
  if Paso <> ssPostInstall then
    Exit;
  if Descargar.Checked then
  begin
    ForceDirectories(CarpetaYt);
    CopyFile(ExpandConstant('{tmp}\yt-dlp.exe'), CarpetaYt + '\yt-dlp.exe', False);
  end;
  if BajarFfmpeg then
    Extraer('ffmpeg.zip', '--strip-components=2 "*/bin/*"', CarpetaYt);
  if BajarDeno then
    Extraer('deno.zip', '', CarpetaYt);
  if EstaEn(CarpetaYt) then
  begin
    SetArrayLength(Lineas, 1);
    Lineas[0] := CarpetaYt;
    if not (ForceDirectories(ExtractFilePath(ArchivoAjuste)) and SaveStringsToUTF8File(ArchivoAjuste, Lineas, False)) then
      Log('No se pudo guardar la carpeta de yt-dlp; la app la preguntará');
  end;
end;
