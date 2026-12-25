# Opens the finished exe the way a person does, takes a picture of its window, closes it, and checks nothing is left running.
param([string]$exe)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
New-Item -ItemType Directory -Force shots | Out-Null
$app = Start-Process (Resolve-Path $exe) -PassThru
$log = "$env:LOCALAPPDATA\ShowcaseAI\app.log"
for ($i = 0; $i -lt 90; $i++) { Start-Sleep 1; $app.Refresh(); if ($app.HasExited) { Get-Content $log; throw 'The app closed by itself' }; if ($app.MainWindowTitle -eq 'ShowcaseAI') { break } }
if ($app.MainWindowTitle -ne 'ShowcaseAI') { Get-Content $log; throw 'No window' }
Start-Sleep 12
$b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $p = New-Object Drawing.Bitmap $b.Width, $b.Height
[Drawing.Graphics]::FromImage($p).CopyFromScreen(0, 0, 0, 0, $p.Size); $p.Save("$pwd\shots\window.png")
$seen = @{}; for ($x = 0; $x -lt $b.Width; $x += 9) { for ($y = 0; $y -lt $b.Height; $y += 9) { $seen[$p.GetPixel($x, $y).ToArgb()] = 1 } }
if ($seen.Count -lt 8) { throw "The window looks empty: $($seen.Count) colours" }
$node = Get-CimInstance Win32_Process -Filter "ParentProcessId = $($app.Id) AND Name = 'node.exe'"
if (-not $node) { throw 'The service is not running' }
$app.CloseMainWindow() | Out-Null
if (-not $app.WaitForExit(20000)) { throw 'The app did not close' }
Start-Sleep 2
if (Get-Process -Id $node.ProcessId -ErrorAction SilentlyContinue) { throw 'The service outlived the window' }
if (-not (Test-Path "$env:LOCALAPPDATA\ShowcaseAI\device.sealed")) { throw 'No sealed key' }
Get-Content $log
Write-Host "Opened, drawn ($($seen.Count) colours) and closed cleanly"
