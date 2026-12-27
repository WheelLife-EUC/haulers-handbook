# Draws the Freight Manager as far as it is known, level and at the angle at which one stands before it. The words are those of a picture of the real screen. How a row of its list looks is made up. No game footage is used.
param([string]$Folder)
Add-Type -AssemblyName System.Drawing
$C = [System.Drawing.Color]
function T([string]$text, [double]$x, [double]$y, [double]$size, [string]$color = 'FFE0B0') {
  $f = New-Object System.Drawing.Font 'Bahnschrift', ([single]$size), ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
  $brush = New-Object System.Drawing.SolidBrush ($C::FromArgb([Convert]::ToInt32("FF$color", 16)))
  $g.DrawString($text, $f, $brush, [single]$x, [single]$y); $f.Dispose(); $brush.Dispose()
}
function New-Picture([string]$name, [double]$angle, [scriptblock]$draw) {
  $b = New-Object System.Drawing.Bitmap 2560, 1440; $script:g = [System.Drawing.Graphics]::FromImage($b)
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias
  $g.Clear($C::FromArgb(62, 40, 18))
  $g.TranslateTransform(1280, 720); $g.RotateTransform([single]$angle); $g.TranslateTransform(-1280, -720)
  & $draw
  $g.Dispose(); $b.Save((Join-Path $Folder "$name.png")); $b.Dispose()
}
$head = { T 'FREIGHT MANAGER' 300 180 52 'FFFFFF'; T 'Search' 1700 190 26 'FFFFFF'; T 'SELECTED: 0' 1800 290 26; T '0/896 SCU' 380 330 26; T 'PERSONAL INVENTORY' 300 390 24; T 'LOCATION' 300 430 34; T 'UNSELECT ALL SHOWN' 1000 290 26; T 'RAISED' 340 1220 28 }
$rows = { & $head; T '50/10000 SCU' 1800 330 26; $y = 520; foreach ($r in @(@('Elespo', '34 SCU'), @('Agricium (Ore)', '12 SCU'), @('Recycled Material Composite', '4 SCU'))) { T $r[0] 900 $y 32 'FFFFFF'; T $r[1] 1800 $y 30; $y += 90 } }
$tiles = { & $head; T '56/10000 SCU' 1800 330 26; $x = 800; foreach ($r in @(@('Elespo', '34 SCU', ''), @('Medical Supplies', '6 SCU', 'Cargo Retrieval'), @('Agricium', '16 SCU', ''))) { T $r[0] $x 760 30 'FFFFFF'; $y = 800; if ($r[2]) { T $r[2] $x $y 26; $y += 36 }; T $r[1] $x $y 28; $x += 420 } }
$refused = { T 'FREIGHT MANAGER' 300 180 52 'FFFFFF'; T 'Search' 1700 190 26 'FFFFFF'; T 'FREIGHT ITEM VALIDATION FAILED. PLEASE RETRY.' 600 420 50; T 'UNABLE TO STORE MISSION ITEM(S) AT THIS LOCATION' 780 760 36; $y = 850; foreach ($i in 1..2) { T 'Medical Supplies' 1120 $y 28 'FFFFFF'; T 'Cargo Retrieval' 1135 ($y + 32) 24; $y += 74 }; T 'EXIT KIOSK' 1130 1100 36 }
foreach ($way in @(@('level', 0), @('angle', 5.2), @('other', -4))) { New-Picture "rows-$($way[0])" $way[1] $rows; New-Picture "tiles-$($way[0])" $way[1] $tiles; New-Picture "refused-$($way[0])" $way[1] $refused }
