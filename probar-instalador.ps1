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
function Exigir($bien, $mensaje) { if (-not $bien) { throw $mensaje } else { "bien: $mensaje" } }
function Desinstalar {
  Start-Sleep 2
  Start-Process "$dir\unins000.exe" -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES' -Wait
  Start-Sleep 3
  Exigir (-not (Test-Path "$dir\Cliptomaniac.exe") -and -not (Test-Path "$dir\herramientas")) 'desinstalar no deja restos'
}

# 1. Quien no tiene nada: el instalador lo descarga todo
Exigir ((Instalar '/DESCARGAR') -eq 0) 'instala descargando lo necesario'
foreach ($x in 'yt-dlp', 'ffmpeg', 'ffprobe', 'deno') {
  $v = & "$dir\herramientas\$x.exe" $(if ($x -like 'ff*') { '-version' } else { '--version' }) | Select-Object -First 1
  Exigir ($LASTEXITCODE -eq 0) "funciona $v"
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

# 2. Con la app abierta, solo /ACTUALIZAR espera a que se cierre, y luego la vuelve a abrir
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

# 3. Quien ya tiene yt-dlp, en una carpeta con espacios y tildes; la segunda vez tiene que recordarla
$yt = 'C:\mi yt-dlp ñ'
New-Item -ItemType Directory -Force $yt | Out-Null
Invoke-WebRequest https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe -OutFile "$yt\yt-dlp.exe"
foreach ($opciones in "/YTDLP=`"$yt`"", $null) {
  Exigir ((Instalar $opciones) -eq 0) 'instala con yt-dlp propio'
  Exigir ((Get-Content $ajuste -Encoding utf8).Trim() -eq $yt) 'guarda la carpeta elegida'
}
Desinstalar
Exigir (Test-Path "$yt\yt-dlp.exe") 'no toca el yt-dlp del usuario'
