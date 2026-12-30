# Optional: laedt three.js einmalig nach web\vendor\three herunter,
# danach funktioniert die Seite auch ohne Internet.
# Ausfuehren in PowerShell im Ordner "web":
#   powershell -ExecutionPolicy Bypass -File .\setup_offline.ps1

$ErrorActionPreference = 'Stop'
$version = '0.170.0'
$base = "https://cdn.jsdelivr.net/npm/three@$version"
$target = Join-Path $PSScriptRoot 'vendor\three'

$files = @(
  'build/three.module.js',
  'examples/jsm/controls/OrbitControls.js',
  'examples/jsm/loaders/GLTFLoader.js',
  'examples/jsm/utils/BufferGeometryUtils.js'
)

foreach ($f in $files) {
  $dest = Join-Path $target ($f -replace '/', '\')
  New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
  Write-Host "Lade $f ..."
  Invoke-WebRequest -Uri "$base/$f" -OutFile $dest
}

# Neuere three.js-Versionen lagern den Kern in three.core.js aus – falls vorhanden mitladen
try {
  Invoke-WebRequest -Uri "$base/build/three.core.js" -OutFile (Join-Path $target 'build\three.core.js')
  Write-Host 'three.core.js geladen.'
} catch { }

Write-Host "Fertig. three.js liegt in $target"
