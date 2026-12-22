# Instala, abre la app, actualiza y desinstala. Pensado para GitHub Actions, no para tu PC.
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'Esta prueba instala y desinstala la app: ejecútala solo en GitHub Actions' }
$instalador = Get-Item target/instalador/*.exe
$dir = "$env:LOCALAPPDATA\Programs\Cliptomaniac"
$ajuste = "$env:APPDATA\local.centro-de-descargas\carpeta-yt-dlp.txt"

function Instalar([string[]]$opciones) {
  $p = Start-Process $instalador -ArgumentList (@('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART') + @($opciones | Where-Object { $_ })) -Wait -PassThru
  $p.ExitCode
}
# Ventana de la barra rápida
Add-Type -Name Win -Namespace Api -MemberDefinition @'
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string clase, string titulo);
[DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr v);
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
[DllImport("user32.dll")] public static extern void mouse_event(uint que, uint x, uint y, uint dato, IntPtr extra);
'@
function Capsula { [Api.Win]::FindWindow([NullString]::Value, 'Descarga rápida') }
function Visible { [Api.Win]::IsWindowVisible((Capsula)) }
function Esperar([scriptblock]$que, $segundos = 15) { for ($n = 0; $n -lt $segundos * 5; $n++) { if (& $que) { return $true }; Start-Sleep -Milliseconds 200 }; $false }
function Leer($ventana) {
  [Windows.Automation.AutomationElement]::FromHandle($ventana).FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition) | ForEach-Object {
    $_.Current.Name
    $valor = $null
    if ($_.TryGetCurrentPattern([Windows.Automation.ValuePattern]::Pattern, [ref]$valor)) { $valor.Current.Value }
  }
}
function Exigir($bien, $mensaje) { if (-not $bien) { throw $mensaje } else { "bien: $mensaje" } }
function Desinstalar {
  Start-Sleep 2
  Start-Process "$dir\unins000.exe" -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES' -Wait
  Start-Sleep 3
  Exigir (-not (Test-Path 'HKCU:\Software\Google\Chrome\NativeMessagingHosts\io.github.burgos100.cliptomaniac')) 'desinstalar quita el enlace con el navegador'
  Exigir (-not (Test-Path "$dir\Cliptomaniac.exe") -and -not (Test-Path "$dir\extension") -and -not (Test-Path "$dir\herramientas")) 'desinstalar no deja restos'
}

# 1. Quien no tiene nada: el instalador lo descarga todo
Exigir ((Instalar '/DESCARGAR') -eq 0) 'instala descargando lo necesario'
foreach ($x in 'yt-dlp', 'ffmpeg', 'ffprobe', 'deno') {
  $v = & "$dir\herramientas\$x.exe" $(if ($x -like 'ff*') { '-version' } else { '--version' })
  Exigir ($LASTEXITCODE -eq 0) "funciona $x $(@($v)[0])"
}
$app = Start-Process "$dir\Cliptomaniac.exe" -PassThru
# Lee la ventana con la accesibilidad de Windows: el puerto de depuración de WebView2 no funciona como administrador
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$todo = [Windows.Automation.Condition]::TrueCondition
for ($i = 0; $i -lt 30 -and -not $version; $i++) {
  Start-Sleep 2
  $app.Refresh()
  if (-not $app.MainWindowHandle) { continue }
  $textos = [Windows.Automation.AutomationElement]::FromHandle($app.MainWindowHandle).FindAll('Descendants', $todo) | ForEach-Object { $_.Current.Name }
  $version = $textos | Where-Object { $_ -match '^yt-dlp 20' } | Select-Object -First 1
}
Exigir $version "la app encuentra $version. En su ventana: $($textos -join ' | ')"
Exigir (-not ($textos -match 'No encuentro ffmpeg')) 'la app encuentra ffmpeg'

# 2. Enlaces copiados: avisa sin quitar el foco, y se va solo
$bloc = Start-Process notepad -PassThru
Start-Sleep 4
$delante = [Api.Win]::GetForegroundWindow()
Set-Clipboard 'https://www.youtube.com/watch?v=jNQXAC9IVRw'
Exigir (Esperar { Visible } 5) 'avisa al copiar un vídeo'
Start-Sleep 1
Exigir ([Api.Win]::GetForegroundWindow() -eq $delante) 'el aviso no quita el foco'
Exigir (Esperar { (Leer (Capsula)) -match 'Has copiado un enlace de youtube.com' } 5) 'el aviso dice de dónde es'
Exigir (Esperar { -not (Visible) } 12) 'el aviso se va solo'
Set-Clipboard 'https://github.com/yt-dlp/yt-dlp'
Exigir (-not (Esperar { Visible } 3)) 'no avisa de otros enlaces'
# Con clics de verdad: los de accesibilidad no dan el foco a la ventana, y la barra depende de él
function Pulsar($nombre) {
  $boton = [Windows.Automation.AutomationElement]::FromHandle((Capsula)).FindAll('Descendants', $todo) | Where-Object { $_.Current.Name -eq $nombre -and $_.Current.ControlType -eq [Windows.Automation.ControlType]::Button } | Select-Object -First 1
  $zona = $boton.Current.BoundingRectangle
  [void][Api.Win]::SetCursorPos($zona.X + $zona.Width / 2, $zona.Y + $zona.Height / 2)
  Start-Sleep -Milliseconds 200
  [Api.Win]::mouse_event(2, 0, 0, 0, 0)
  [Api.Win]::mouse_event(4, 0, 0, 0, 0)
}
Set-Clipboard 'https://vimeo.com/76979871'
Exigir (Esperar { (Visible) -and (Leer (Capsula)) -match 'Has copiado un enlace de vimeo.com' } 8) 'avisa de otro sitio'
Pulsar 'Elegir calidad'
Exigir (Esperar { -not ((Leer (Capsula)) -match 'Has copiado') } 5) 'Elegir calidad lee el enlace'
Start-Sleep 9
Exigir (Visible) 'y la barra ya no se va sola'
Pulsar 'Cerrar'
Exigir (Esperar { -not (Visible) } 3) 'Cerrar la oculta'
Start-Sleep 1
Exigir ([Api.Win]::GetForegroundWindow() -eq $delante) "y vuelve a la ventana de antes. Delante: $((Get-Process | Where-Object MainWindowHandle -eq ([Api.Win]::GetForegroundWindow())).Name)"
Set-Clipboard 'https://www.youtube.com/watch?v=jNQXAC9IVRw'
Exigir (Esperar { (Visible) -and (Leer (Capsula)) -contains 'No avisar más' } 8) 'vuelve a avisar'
Pulsar 'No avisar más'
Exigir (Esperar { -not (Visible) } 3) 'No avisar más la oculta'
Set-Clipboard 'https://vimeo.com/76979871'
Exigir (-not (Esperar { Visible } 3)) 'y ya no avisa'
Stop-Process $bloc.Id -ErrorAction SilentlyContinue

# 3. La extensión, con la app abierta y con la app cerrada
$navegadores = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
foreach ($n in 0, 1) {
  $enlace = "https://www.youtube.com/watch?v=jNQXAC9IVRw&t=$n"
  if ($n) { Stop-Process $app.Id; Start-Sleep 2 }
  $prueba = Start-Process node -ArgumentList 'probar-extension.mjs', "`"$($navegadores[$n])`"", "`"$dir\extension`"", $enlace -PassThru -NoNewWindow
  $null = $prueba.Handle
  Exigir (Esperar { Visible } 40) "la extensión abre la barra rápida desde $(Split-Path $navegadores[$n] -Leaf)"
  Exigir (Esperar { (Leer (Capsula)) -contains $enlace } 10) 'llega el enlace'
  Start-Sleep 3
  Exigir (Visible) 'la barra sigue abierta'
  Exigir ([Api.Win]::GetForegroundWindow() -eq (Capsula)) 'y está delante'
  $prueba.WaitForExit()
  Exigir ($prueba.ExitCode -eq 0) 'la extensión no da errores'
}
./empaquetar-extension.ps1
node probar-extension.mjs $navegadores[0] "$pwd\target\tienda" 'https://www.youtube.com/watch?v=jNQXAC9IVRw'
Exigir ($LASTEXITCODE -eq 0) 'el paquete de la tienda no envía YouTube'
$app = Get-Process Cliptomaniac
$principal = [Api.Win]::FindWindow('Tauri Window', 'Cliptomaniac')
Exigir ($principal -ne [IntPtr]::Zero -and -not [Api.Win]::IsWindowVisible($principal)) "si la abre la extensión, la ventana principal no molesta. Procesos: $(@($app).Count), título: $($app.MainWindowTitle)"

# 4. Con la app abierta, solo /ACTUALIZAR espera a que se cierre, y luego la vuelve a abrir
Exigir ((Instalar) -ne 0) 'no instala encima de la app abierta'
$p = Start-Process $instalador -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/ACTUALIZAR' -PassThru
Start-Sleep 4
Exigir (-not $p.HasExited) 'la actualización espera'
Stop-Process $app.Id
$null = $p.Handle; $p.WaitForExit(60000) | Out-Null
Exigir ($p.ExitCode -eq 0) 'actualiza'
Start-Sleep 3
$app = Get-Process Cliptomaniac -ErrorAction SilentlyContinue
Exigir $app 'la app se vuelve a abrir'
Exigir ((Get-Content $ajuste -Encoding utf8).Trim() -eq "$dir\herramientas") 'recuerda la carpeta'
$app | Stop-Process
Desinstalar

# 5. Quien ya tiene yt-dlp, en una carpeta con espacios y tildes; la segunda vez tiene que recordarla
$yt = 'C:\mi yt-dlp ñ'
New-Item -ItemType Directory -Force $yt | Out-Null
Invoke-WebRequest https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe -OutFile "$yt\yt-dlp.exe"
foreach ($opciones in "/YTDLP=`"$yt`"", $null) {
  Exigir ((Instalar $opciones) -eq 0) 'instala con yt-dlp propio'
  Exigir ((Get-Content $ajuste -Encoding utf8).Trim() -eq $yt) 'guarda la carpeta elegida'
}
Desinstalar
Exigir (Test-Path "$yt\yt-dlp.exe") 'no toca el yt-dlp del usuario'
