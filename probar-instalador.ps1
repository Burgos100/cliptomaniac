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
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr v);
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
  Exigir (-not (Test-Path 'HKCU:\Software\Classes\AppUserModelId\local.centro-de-descargas')) 'desinstalar quita el nombre de los avisos'
  Exigir (-not (Test-Path "$dir\Cliptomaniac.exe") -and -not (Test-Path "$dir\extension") -and -not (Test-Path "$dir\herramientas")) 'desinstalar no deja restos'
}

# 1. Quien no tiene nada: el instalador lo descarga todo
Exigir ((Instalar '/DESCARGAR') -eq 0) 'instala descargando lo necesario'
foreach ($x in 'yt-dlp', 'ffmpeg', 'ffprobe', 'deno') {
  $v = & "$dir\herramientas\$x.exe" $(if ($x -like 'ff*') { '-version' } else { '--version' })
  Exigir ($LASTEXITCODE -eq 0) "funciona $x $(@($v)[0])"
}
$avisos = 'HKCU:\Software\Classes\AppUserModelId\local.centro-de-descargas'
Exigir (Test-Path (Get-ItemProperty $avisos).IconUri) 'los avisos de Windows tienen nombre e icono'
# Con un yt-dlp antiguo, para probar que la app lo actualiza
Invoke-WebRequest https://github.com/yt-dlp/yt-dlp/releases/download/2025.06.30/yt-dlp.exe -OutFile "$dir\herramientas\yt-dlp.exe"
$app = Start-Process "$dir\Cliptomaniac.exe" -PassThru
# Lee la ventana con la accesibilidad de Windows: el puerto de depuración de WebView2 no funciona como administrador
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$todo = [Windows.Automation.Condition]::TrueCondition
function Partes { $app.Refresh(); if ($app.MainWindowHandle -and $app.MainWindowHandle -ne [IntPtr]::Zero) { [Windows.Automation.AutomationElement]::FromHandle($app.MainWindowHandle).FindAll('Descendants', $todo) } }
function Textos { Partes | ForEach-Object { $_.Current.Name } }
function Invocar($patron) {
  $b = Partes | Where-Object { $_.Current.Name -match $patron -and $_.Current.ControlType -eq [Windows.Automation.ControlType]::Button } | Select-Object -First 1
  if (-not $b) { throw "No hay ningún botón $patron en: $((Textos) -join ' | ')" }
  # Los botones que se quedan marcados son conmutadores para Windows
  $p = $null
  if ($b.TryGetCurrentPattern([Windows.Automation.TogglePattern]::Pattern, [ref]$p)) { $p.Toggle() } else { $b.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke() }
  Start-Sleep 1
}
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$fotos = New-Item -ItemType Directory -Force target/fotos
function Foto($nombre) {
  [void][Api.Win]::SetForegroundWindow($app.MainWindowHandle)
  Start-Sleep 1
  $z = [Windows.Forms.Screen]::PrimaryScreen.Bounds
  $b = [Drawing.Bitmap]::new($z.Width, $z.Height)
  [Drawing.Graphics]::FromImage($b).CopyFromScreen($z.Location, [Drawing.Point]::Empty, $z.Size)
  $b.Save("$fotos\$nombre.png")
}
# El Windows de GitHub está en inglés: la app se abre en inglés y aquí se pasa a español para el resto
Exigir (Esperar { (Textos) -match '^Updates' } 60) "la app se abre en el idioma de Windows: $((Textos) -join ' | ')"
Exigir (Esperar { (Capsula) -eq [IntPtr]::Zero -and [Api.Win]::FindWindow([NullString]::Value, 'Quick download') -ne [IntPtr]::Zero } 10) 'la barra rápida también'
Foto 'ingles'
Invocar '^Settings$'
Foto 'ingles-ajustes'
[void][Api.Win]::SetForegroundWindow($app.MainWindowHandle)
(Partes | Where-Object { $_.Current.Name -eq 'Language' -and $_.Current.ControlType -eq [Windows.Automation.ControlType]::ComboBox } | Select-Object -First 1).SetFocus()
Start-Sleep 1
[Windows.Forms.SendKeys]::SendWait('E')
Exigir (Esperar { (Textos) -match '^Volver a Descargas' } 10) "cambia a español: $((Textos) -join ' | ')"
Exigir (Esperar { (Capsula) -ne [IntPtr]::Zero } 10) 'y la barra rápida también'
Invocar '^Volver a Descargas'
Exigir (Esperar { (Textos) -match '^Actualizaciones' } 10) 'enseña las descargas'
Foto 'descargas'
Invocar '^Actualizaciones'
Exigir (Esperar { (Textos) -match '^Disponible la 20' } 60) "ve que yt-dlp es antiguo: $((Textos) -join ' | ')"
Exigir ((Textos) -contains "Cliptomaniac $((Get-Content tauri.conf.json -Raw | ConvertFrom-Json).version)") 'enseña su propia versión'
Foto 'actualizaciones'
Invocar '^Actualizar yt-dlp$'
Exigir (Esperar { $t = Textos; ($t -match '^yt-dlp 20') -and -not ($t -match '^yt-dlp 2025\.06\.30|Instalando|Disponible la 20') } 120) "actualiza yt-dlp: $((Textos) -join ' | ')"
Exigir ((& "$dir\herramientas\yt-dlp.exe" --version) -ne '2025.06.30') 'el yt-dlp nuevo funciona'
Invocar '^General'
Invocar '^Oscuro'
Foto 'ajustes-oscuro'
Invocar '^Claro'
Foto 'ajustes-claro'
Invocar '^Volver a Descargas'
$textos = Textos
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

# Descarga un vídeo de verdad y avisa al terminar
$web = New-Item -ItemType Directory -Force "$env:TEMP\web"
& "$dir\herramientas\ffmpeg.exe" -v error -y -f lavfi -i testsrc=d=2 -pix_fmt yuv420p "$web\Prueba.mp4"
$servidor = Start-Process python -ArgumentList '-m', 'http.server', '8123', '--bind', '127.0.0.1', '--directory', "`"$web`"" -PassThru -WindowStyle Hidden
Exigir (Esperar { Test-Connection 127.0.0.1 -TcpPort 8123 -Quiet } 20) 'hay un vídeo que descargar'
$partes = Partes
function Pegar($enlace) { (Partes | Where-Object { $_.Current.Name -eq 'Enlaces' } | Select-Object -First 1).GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern).SetValue($enlace) }
Pegar 'http://127.0.0.1:8123/Prueba.mp4'
($partes | Where-Object { $_.Current.Name -eq 'Descargar' } | Select-Object -First 1).GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
[void][Api.Win]::SetForegroundWindow($delante)
# PowerShell 7 no lee las API de WinRT; el 5.1 sí
$leer = '[void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]; [Windows.UI.Notifications.ToastNotificationManager]::History.GetHistory("local.centro-de-descargas") | ForEach-Object { $_.Content.InnerText }'
$boton = $null
for ($n = 0; $n -lt 60 -and -not $boton; $n++) {
  Start-Sleep -Milliseconds 500
  $boton = [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $todo) | Where-Object { $_.Current.ClassName -eq 'Windows.UI.Core.CoreWindow' } |
    ForEach-Object { $_.FindAll('Descendants', $todo) } | Where-Object { $_.Current.Name -eq 'Ver en la carpeta' } | Select-Object -First 1
}
$avisado = powershell.exe -NoProfile -Command $leer
Exigir (Get-ChildItem "$([Environment]::GetFolderPath('MyVideos'))\Prueba*.mp4") 'descarga un vídeo'
Exigir ($boton -or $avisado -match 'Descarga terminada') "avisa al terminar: $avisado"
if ($boton) {
  $boton.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
  Exigir (Esperar { (New-Object -ComObject Shell.Application).Windows() | Where-Object { $_.LocationURL -like '*Videos*' } } 10) 'el botón del aviso abre la carpeta'
} else { 'sin comprobar: este Windows no enseña el aviso en pantalla, así que no se pulsa su botón' }

# Enlace repetido, cola programada y apagado: la cuenta atrás se cancela siempre, para no apagar esta máquina
Pegar 'http://127.0.0.1:8123/Prueba.mp4'
Exigir (Esperar { (Textos) -match '^Ya lo tienes: Prueba' } 5) "avisa de que ya lo tienes: $((Textos) -join ' | ')"
Exigir ((Textos) -contains 'Descargar otra vez') 'y ofrece descargarlo otra vez'
Foto 'repetido'
Invocar '^Programar$'
Invocar '^Apagar el PC al acabar'
Foto 'programar'
Invocar '^Guardar$'
Exigir (Esperar { (Textos) -match '^La cola empezará a las 3:00.*se apagará el PC' } 5) "programa la cola: $((Textos) -join ' | ')"
$antes = (Get-Item "$([Environment]::GetFolderPath('MyVideos'))\Prueba*.mp4").LastWriteTime
$creado = (Get-Item "$([Environment]::GetFolderPath('MyVideos'))\Prueba*.mp4").CreationTime
Invocar '^Descargar otra vez$'
Start-Sleep 4
Exigir ((Textos) -contains 'En cola') "la descarga espera su hora: $((Textos) -join ' | ')"
Foto 'programado'
Invocar '^Empezar ya$'
Exigir (Esperar { (Textos) -match '^El PC se apagará en \d+ s' } 40) "al acabar empieza la cuenta atrás: $((Textos) -join ' | ')"
Foto 'apagado'
Invocar '^No apagar$'
Exigir (Esperar { -not ((Textos) -match 'se apagará') } 5) 'No apagar lo cancela'
$ahora = Get-Item "$([Environment]::GetFolderPath('MyVideos'))\Prueba*.mp4"
Exigir (@($ahora).Count -eq 1 -and ($ahora.LastWriteTime -ne $antes -or $ahora.CreationTime -ne $creado)) 'descargar otra vez sustituye el archivo'
Stop-Process $servidor.Id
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

# 5. Se actualiza sola desde un servidor propio: rechaza lo que no lleva su firma, y lo demás lo instala al ocultarse o al salir
$raiz = New-Item -ItemType Directory -Force "$env:TEMP\futura"
$api = New-Item -ItemType Directory -Force "$raiz\repos\Burgos100\cliptomaniac\releases"
$bajada = New-Item -ItemType Directory -Force "$raiz\Burgos100\cliptomaniac\releases\download\v9.9.9"
'{"tag_name":"v9.9.9"}' | Set-Content "$api\latest"
Copy-Item target/futura/* $bajada
$firma = Get-Item "$bajada\*.firma"
$buena = Get-Content $firma
# Firmado de verdad, pero para otro número de versión
Copy-Item "$instalador.firma" $firma
Copy-Item $instalador "$bajada\Cliptomaniac-9.9.9-instalador.exe"
$servidor = Start-Process python -ArgumentList '-m', 'http.server', '8124', '--bind', '127.0.0.1', '--directory', "`"$raiz`"" -PassThru -WindowStyle Hidden
Exigir (Esperar { Test-Connection 127.0.0.1 -TcpPort 8124 -Quiet } 20) 'hay un servidor de versiones'
$env:CLIPTOMANIAC_PRUEBA = 'http://127.0.0.1:8124'
function Instalada { (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object DisplayName -like 'Cliptomaniac*').DisplayVersion }
$de = Instalada
$app = Start-Process "$dir\Cliptomaniac.exe" -PassThru
Exigir (Esperar { (Textos) -match '^Actualizaciones' } 60) 'se abre con el servidor de versiones'
Invocar '^Actualizaciones'
Exigir (Esperar { (Textos) -match 'no lleva la firma de Cliptomaniac' } 60) "rechaza un instalador antiguo con otro número: $((Textos) -join ' | ')"
Foto 'firma-mala'
Exigir (-not (Test-Path "$env:LOCALAPPDATA\local.centro-de-descargas\actualizacion")) 'y lo borra'
Copy-Item target/futura/* $bajada -Force
Invocar '^Buscar actualizaciones$'
Exigir (Esperar { (Textos) -match '^La 9\.9\.9 está lista' } 60) "acepta el que lleva su firma: $((Textos) -join ' | ')"
Foto 'actualizacion-lista'
Exigir ((Instalada) -eq $de) 'no se instala con la ventana abierta'
$viejo = $app.Id
$ventana = $app.MainWindowHandle
[void]([Windows.Automation.AutomationElement]::FromHandle($ventana).FindAll('Descendants', $todo) | Where-Object { $_.Current.Name -eq 'Cerrar' -and $_.Current.ControlType -eq [Windows.Automation.ControlType]::Button } | Select-Object -First 1).GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
Exigir (Esperar { (Instalada) -eq '9.9.9' } 150) "con la ventana cerrada se instala sola. Antes $de, ahora $(Instalada)"
Exigir (Esperar { Get-Process Cliptomaniac -ErrorAction SilentlyContinue | Where-Object Id -ne $viejo } 30) 'y vuelve junto al reloj'
Start-Sleep 5
$principal = [Api.Win]::FindWindow('Tauri Window', 'Cliptomaniac')
Exigir ($principal -ne [IntPtr]::Zero -and -not [Api.Win]::IsWindowVisible($principal)) 'sin enseñar la ventana'
Exigir ((Get-Content $ajuste -Encoding utf8).Trim() -eq "$dir\herramientas") 'y recuerda la carpeta de yt-dlp'
Remove-Item Env:CLIPTOMANIAC_PRUEBA
Stop-Process $servidor.Id
Get-Process Cliptomaniac | Stop-Process
Desinstalar

# 6. Quien ya tiene yt-dlp, en una carpeta con espacios y tildes; la segunda vez tiene que recordarla
$yt = 'C:\mi yt-dlp ñ'
New-Item -ItemType Directory -Force $yt | Out-Null
Invoke-WebRequest https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe -OutFile "$yt\yt-dlp.exe"
foreach ($opciones in "/YTDLP=`"$yt`"", $null) {
  Exigir ((Instalar $opciones) -eq 0) 'instala con yt-dlp propio'
  Exigir ((Get-Content $ajuste -Encoding utf8).Trim() -eq $yt) 'guarda la carpeta elegida'
}
# Con /COPIAR, el instalador lo trae a la carpeta de la app; lo ajeno se queda
'ajeno' | Set-Content "$yt\factura.pdf"
Exigir ((Instalar "/YTDLP=`"$yt`"", '/COPIAR') -eq 0) 'instala copiando yt-dlp'
Exigir ((Get-Content $ajuste -Encoding utf8).Trim() -eq "$dir\herramientas") 'usa la copia'
Exigir ((Get-ChildItem "$dir\herramientas").Name -join ',' -eq 'yt-dlp.exe') 'y solo copia las herramientas'
Desinstalar
Exigir (Test-Path "$yt\yt-dlp.exe") 'no toca el yt-dlp del usuario'
# El botón de Ajustes hace lo mismo
Exigir ((Instalar "/YTDLP=`"$yt`"") -eq 0) 'instala otra vez con yt-dlp propio'
$app = Start-Process "$dir\Cliptomaniac.exe" -PassThru
Exigir (Esperar { (Textos) -match '^Ajustes$' } 60) 'se abre'
Start-Sleep 8
Invocar '^Ajustes$'
Exigir (Esperar { (Textos) -contains 'Guardar yt-dlp junto a la app' } 20) "ofrece traer yt-dlp: $((Textos) -join ' | ')"
Foto 'traer'
Invocar '^Copiar$'
Exigir (Esperar { (Textos) -contains "$dir\herramientas" } 40) "enseña la carpeta nueva: $((Textos) -join ' | ')"
Exigir (-not ((Textos) -contains 'Guardar yt-dlp junto a la app')) 'y ya no lo ofrece'
Exigir ((Get-Content $ajuste -Encoding utf8).Trim() -eq "$dir\herramientas") 'y lo recuerda'
Stop-Process $app.Id
Desinstalar
Exigir ((Test-Path "$yt\yt-dlp.exe") -and (Test-Path "$yt\factura.pdf")) 'los originales siguen donde estaban'
