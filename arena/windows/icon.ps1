# The icon, every size Windows asks for, from the game's own 512 px one.
param([string]$From, [string]$To)
Add-Type -AssemblyName System.Drawing
$big = [Drawing.Image]::FromFile($From); $pics = @()
foreach ($n in 16, 24, 32, 48, 64, 128, 256) {
  $b = New-Object Drawing.Bitmap $n, $n; $g = [Drawing.Graphics]::FromImage($b); $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.DrawImage($big, 0, 0, $n, $n); $g.Dispose()
  $m = New-Object IO.MemoryStream; $b.Save($m, [Drawing.Imaging.ImageFormat]::Png); $pics += , @($n, $m.ToArray()); $b.Dispose()
}
$big.Dispose(); $w = New-Object IO.BinaryWriter([IO.File]::Create($To)); $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$pics.Count); $at = 6 + 16 * $pics.Count
foreach ($p in $pics) { $s = [byte]($p[0] % 256); $w.Write($s); $w.Write($s); $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$p[1].Length); $w.Write([uint32]$at); $at += $p[1].Length }
foreach ($p in $pics) { $w.Write([byte[]]$p[1]) }
$w.Dispose()
