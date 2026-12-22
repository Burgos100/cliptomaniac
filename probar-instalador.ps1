# Instala, abre la app, comprueba que encuentra yt-dlp y desinstala. Pensado para GitHub Actions, no para tu PC.
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'Esta prueba instala y desinstala la app: ejecútala solo en GitHub Actions' }
$yt = 'C:\mi yt-dlp ñ'
New-Item -ItemType Directory -Force $yt | Out-Null
Invoke-WebRequest https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe -OutFile "$yt\yt-dlp.exe"

$instalador = Get-Item target/instalador/*.exe
$ajuste = "$env:APPDATA\local.centro-de-descargas\carpeta-yt-dlp.txt"
# La segunda vez, como en una actualización, tiene que recordar la carpeta
foreach ($carpeta in @("/YTDLP=`"$yt`""), @()) {
  $p = Start-Process $instalador -ArgumentList (@('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART') + $carpeta) -Wait -PassThru
  if ($p.ExitCode) { throw "El instalador terminó con $($p.ExitCode)" }
  $guardada = (Get-Content $ajuste -Encoding utf8).Trim()
  if ($guardada -ne $yt) { throw "Carpeta guardada: $guardada" }
}

$dir = "$env:LOCALAPPDATA\Programs\Cliptomaniac"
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
Stop-Process $app.Id
if (-not $version) { throw "La app instalada no encuentra yt-dlp. En su ventana: $($textos -join ' | ')" }
"La app encuentra $version"

Start-Sleep 2
Start-Process "$dir\unins000.exe" -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES' -Wait
Start-Sleep 3
if (Test-Path "$dir\Cliptomaniac.exe") { throw 'La desinstalación dejó el programa' }
'Instalar, abrir y desinstalar: bien'
