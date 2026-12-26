# Draws pictures that look like game screens, for testing the text reader. No game footage is used.
param([string]$Folder)
Add-Type -AssemblyName System.Drawing
$C = [System.Drawing.Color]
function New-Picture([string]$name, [int]$w, [int]$h, [double]$scale, [scriptblock]$draw) {
  $b = New-Object System.Drawing.Bitmap $w, $h; $g = [System.Drawing.Graphics]::FromImage($b)
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias
  $area = New-Object System.Drawing.Rectangle 0, 0, $w, $h
  $back = New-Object System.Drawing.Drawing2D.LinearGradientBrush $area, ($C::FromArgb(9, 22, 33)), ($C::FromArgb(38, 48, 55)), 35.0
  $g.FillRectangle($back, $area)
  $script:g = $g; $script:scale = $scale
  & $draw
  $g.Dispose(); $b.Save((Join-Path $Folder "$name.png")); $b.Dispose()
}
function T([string]$text, [double]$x, [double]$y, [double]$size, [string]$color = 'D5F3FF', [string]$font = 'Segoe UI', [string]$style = 'Regular') {
  $f = New-Object System.Drawing.Font $font, ([single]($size * $scale)), ([System.Drawing.FontStyle]$style), ([System.Drawing.GraphicsUnit]::Pixel)
  $brush = New-Object System.Drawing.SolidBrush ($C::FromArgb([Convert]::ToInt32("FF$color", 16)))
  $g.DrawString($text, $f, $brush, [single]($x * $scale), [single]($y * $scale)); $f.Dispose(); $brush.Dispose()
}
function Box([double]$x, [double]$y, [double]$w, [double]$h) { $p = New-Object System.Drawing.Pen ($C::FromArgb(60, 120, 150)), ([single](2 * $scale)); $g.DrawRectangle($p, [single]($x * $scale), [single]($y * $scale), [single]($w * $scale), [single]($h * $scale)); $p.Dispose() }

# A tooltip over an inventory: name on top, details below
$tooltip = { Box 60 60 620 330; T 'Omnisky III Cannon' 84 78 34 'FFFFFF' 'Segoe UI' 'Bold'; T 'Manufacturer: Amon & Reese Co.' 84 132 24 '9FC4D4'; T 'Item Type: Laser Cannon    Size: 1' 84 168 24 '9FC4D4'; T 'Volume: 43,000 uSCU' 84 204 24 '9FC4D4'; T 'PERSONAL INVENTORY' 740 70 26 '66D9FF' 'Bahnschrift'; T 'Omnisky VI Cannon' 740 300 26 'C9D6DC' }
# A trade screen: a table with names, amounts and prices in columns
$cargo = { T 'COMMODITY' 60 40 22 '66D9FF' 'Bahnschrift'; T 'IN STOCK' 560 40 22 '66D9FF' 'Bahnschrift'; T 'PRICE / SCU' 800 40 22 '66D9FF' 'Bahnschrift'
  $rows = @(@('Agricium', '1,204 SCU', '9,900'), @('Quantainium (Raw)', '12 SCU', '55,000'), @('Recycled Material Composite', '96 SCU', '8,500'), @('Aluminum', '310 SCU', '1,302'), @('Medical Supplies', '44 SCU', '4,410'))
  $y = 90; foreach ($r in $rows) { T $r[0] 60 $y 30 'E8F4F8' 'Bahnschrift'; T $r[1] 560 $y 28 'A8C4CE' 'Bahnschrift'; T $r[2] 800 $y 28 'FFD27A' 'Bahnschrift'; $y += 72 } }
# A shop list in capitals, one long name on two lines
$shop = { T 'P4-AR "NIGHTSTALKER" RIFLE' 60 60 30 'FFFFFF' 'Bahnschrift'; T '4,138 aUEC' 60 100 24 'FFD27A' 'Bahnschrift'; T 'FIELD RECON SUIT' 560 60 30 'FFFFFF' 'Bahnschrift'; T 'HELMET' 560 98 30 'FFFFFF' 'Bahnschrift'; T 'MEDPEN (HEMOZAL)' 60 220 30 'FFFFFF' 'Bahnschrift'; T '265 aUEC' 60 260 24 'FFD27A' 'Bahnschrift' }
# Shop cards: a picture, the name under it (one runs over two lines), then the price
$cards = { $names = @(@('Field Recon Suit', 'Helmet'), @('MedPen (Hemozal)'), @('Omnisky IX Cannon')); $x = 30
  foreach ($n in $names) { Box $x 20 390 230; $y = 262; foreach ($part in $n) { T $part $x $y 26 'E4F0F6' 'Bahnschrift'; $y += 34 }; T '12,480 aUEC' $x ($y + 6) 22 'FFD27A' 'Bahnschrift'; $x += 436 } }
# An inventory of pictures with counts, and the item's own box opened above and to the left of the mouse
$box = { foreach ($r in 0..5) { foreach ($k in 0..8) { Box (20 + $k * 146) (20 + $r * 138) 132 124; if (($r + $k) % 2) { T ([string](8 + $r + $k)) (120 + $k * 146) (112 + $r * 138) 22 } } }
  $g.FillRectangle((New-Object System.Drawing.SolidBrush ($C::FromArgb(10, 20, 30))), [single](410 * $scale), [single](500 * $scale), [single](600 * $scale), [single](250 * $scale))
  T 'P4-AR Rifle' 424 512 30 'FFFFFF' 'Segoe UI' 'Bold'; $y = 560; foreach ($line in 'Item Type: Assault Rifle', 'Manufacturer: Behring', 'Magazine Size: 40', 'Made to last in rough places') { T $line 424 $y 22 '9FC4D4'; $y += 36 } }
New-Picture 'tooltip-4k' 1340 864 1 $tooltip
New-Picture 'cargo-4k' 1340 864 1 $cargo
New-Picture 'shop-4k' 1340 864 1 $shop
New-Picture 'tooltip-1080' 670 432 0.5 $tooltip
New-Picture 'cargo-1080' 670 432 0.5 $cargo
New-Picture 'shop-1440' 893 576 0.667 $shop
New-Picture 'cards-4k' 1340 864 1 $cards
New-Picture 'cards-1080' 670 432 0.5 $cards
New-Picture 'box-4k' 1340 864 1 $box
New-Picture 'box-1080' 670 432 0.5 $box
