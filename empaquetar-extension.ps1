# Crea target\cliptomaniac-tienda.zip para subirlo a Chrome Web Store.
$ErrorActionPreference = 'Stop'
$copia = "$PSScriptRoot\target\tienda"
$zip = "$PSScriptRoot\target\cliptomaniac-tienda.zip"
Remove-Item $copia, $zip -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$PSScriptRoot\target" | Out-Null
Copy-Item "$PSScriptRoot\extension" $copia -Recurse
# La tienda pone su propia clave
$m = Get-Content "$copia\manifest.json" -Raw -Encoding utf8 | ConvertFrom-Json
$m.PSObject.Properties.Remove('key')
[IO.File]::WriteAllText("$copia\manifest.json", ($m | ConvertTo-Json -Depth 9))
# Sus normas prohíben facilitar descargas de YouTube
$js = [IO.File]::ReadAllText("$copia\fondo.js")
$nuevo = $js -replace 'const EXCLUIDOS = \[\];.*', 'const EXCLUIDOS = ["youtube.com", "youtu.be", "youtube-nocookie.com"];'
if ($nuevo -eq $js) { throw 'No encuentro EXCLUIDOS en fondo.js' }
[IO.File]::WriteAllText("$copia\fondo.js", $nuevo)
& "$env:SystemRoot\System32\tar.exe" -a -cf $zip -C $copia *
if ($LASTEXITCODE) { throw 'No se pudo crear el zip' }
$zip
