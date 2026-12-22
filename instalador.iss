; Instalador de Cliptomaniac (Inno Setup 6.3 o posterior).
; Uso: ISCC /DVersion=1.0.0 /DExe=target\release\cliptomaniac.exe instalador.iss
; Sin ventanas: instalador.exe /VERYSILENT /YTDLP="C:\carpeta de yt-dlp"
#define Id "local.centro-de-descargas"

[Setup]
AppId={{6E0B0B0E-5B1D-4C39-9C53-2F1D7C1E8A47}
AppName=Cliptomaniac
AppVersion={#Version}
AppPublisher=Burgos100
AppPublisherURL=https://github.com/Burgos100/cliptomaniac
AppMutex={#Id}-sim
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
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: "escritorio"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#Exe}"; DestDir: "{app}"; DestName: "Cliptomaniac.exe"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\Cliptomaniac"; Filename: "{app}\Cliptomaniac.exe"
Name: "{autodesktop}\Cliptomaniac"; Filename: "{app}\Cliptomaniac.exe"; Tasks: escritorio

[Run]
Filename: "{app}\Cliptomaniac.exe"; Description: "{cm:LaunchProgram,Cliptomaniac}"; Flags: nowait postinstall skipifsilent

[Code]
const
  WEB_YTDLP = 'https://github.com/yt-dlp/yt-dlp/releases/latest';
  WEB_WEBVIEW = 'https://developer.microsoft.com/microsoft-edge/webview2/';
  CLAVE_WEBVIEW = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';

var
  PaginaYt: TInputDirWizardPage;

procedure Abrir(Web: String);
var
  Codigo: Integer;
begin
  ShellExec('open', Web, '', '', SW_SHOWNORMAL, ewNoWait, Codigo);
end;

procedure AbrirYt(Sender: TObject);
begin
  Abrir(WEB_YTDLP);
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
  Result := True;
  if not HayWebView then
    if SuppressibleMsgBox('A este Windows le falta WebView2, de Microsoft, y sin él la app no se abre.' + #13#10#13#10 +
      '¿Abrir su página de descarga?', mbConfirmation, MB_YESNO, IDNO) = IDYES then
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

procedure InitializeWizard;
var
  Enlace: TNewStaticText;
begin
  PaginaYt := CreateInputDirPage(wpSelectDir, '¿Dónde tienes yt-dlp?', 'Cliptomaniac usa tu propio yt-dlp para descargar.',
    'Elige la carpeta donde está yt-dlp.exe y pulsa Siguiente. Si guardas ffmpeg.exe en esa misma carpeta, también lo usará.', False, '');
  PaginaYt.Add('');
  PaginaYt.Values[0] := CarpetaInicial;

  Enlace := TNewStaticText.Create(PaginaYt);
  Enlace.Parent := PaginaYt.Surface;
  Enlace.Top := PaginaYt.Edits[0].Top + PaginaYt.Edits[0].Height + ScaleY(16);
  Enlace.Caption := 'Todavía no lo tengo: abrir la página de yt-dlp';
  Enlace.Font.Color := $C76000;
  Enlace.Font.Style := [fsUnderline];
  Enlace.Cursor := crHand;
  Enlace.OnClick := @AbrirYt;
end;

function NextButtonClick(Pagina: Integer): Boolean;
begin
  Result := True;
  if (Pagina = PaginaYt.ID) and not EstaEn(PaginaYt.Values[0]) then
    Result := SuppressibleMsgBox('En esa carpeta no está yt-dlp.exe.' + #13#10#13#10 +
      '¿Instalar igualmente? La app te lo volverá a preguntar al abrirla.', mbConfirmation, MB_YESNO or MB_DEFBUTTON2, IDYES) = IDYES;
end;

function UpdateReadyMemo(Space, NewLine, Usuario, Destino, Tipo, Componentes, Grupo, Tareas: String): String;
begin
  Result := Destino + NewLine + NewLine + 'Carpeta de yt-dlp:' + NewLine + Space + PaginaYt.Values[0];
  if Tareas <> '' then
    Result := Result + NewLine + NewLine + Tareas;
end;

procedure CurStepChanged(Paso: TSetupStep);
var
  Lineas: TArrayOfString;
begin
  if (Paso = ssPostInstall) and EstaEn(PaginaYt.Values[0]) then
  begin
    SetArrayLength(Lineas, 1);
    Lineas[0] := RemoveBackslashUnlessRoot(PaginaYt.Values[0]);
    if not (ForceDirectories(ExtractFilePath(ArchivoAjuste)) and SaveStringsToUTF8File(ArchivoAjuste, Lineas, False)) then
      Log('No se pudo guardar la carpeta de yt-dlp; la app la preguntará');
  end;
end;
