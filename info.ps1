Add-Type -AssemblyName System.Drawing
$file = Join-Path $PSScriptRoot "frames\ezgif-frame-001.jpg"
$img = [System.Drawing.Image]::FromFile($file)
Write-Output "Dimensions: $($img.Width) x $($img.Height)"
$img.Dispose()
