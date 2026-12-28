# Makes dist\windows\Hearthenfell.exe (one file) and dist\Hearthenfell-Windows.zip for itch.io. Needs only Windows and Node:
#   node build.mjs
#   powershell -ExecutionPolicy Bypass -File windows\build.ps1 [-Sdk folder]
# -Sdk: Microsoft's WebView2 package, unpacked (nuget.org, Microsoft.Web.WebView2). Left out: it's downloaded into windows\.sdk once.
param([string]$Sdk = '')
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path; $root = Split-Path -Parent $here; $out = Join-Path $root 'dist\windows'; $tmp = Join-Path $out 'parts'
New-Item -ItemType Directory -Force $tmp | Out-Null
if (-not $Sdk) {
  $ver = '1.0.4443.33'; $Sdk = Join-Path $here '.sdk'
  if (-not (Test-Path "$Sdk\lib\net462")) { New-Item -ItemType Directory -Force $Sdk | Out-Null; Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$ver/microsoft.web.webview2.$ver.nupkg" -OutFile "$Sdk\sdk.zip" -UseBasicParsing; Expand-Archive "$Sdk\sdk.zip" $Sdk -Force }
}
$core = "$Sdk\lib\net462\Microsoft.Web.WebView2.Core.dll"; $forms = "$Sdk\lib\net462\Microsoft.Web.WebView2.WinForms.dll"; $loader = "$Sdk\runtimes\win-x64\native\WebView2Loader.dll"
foreach ($f in $core, $forms, $loader) { $sig = Get-AuthenticodeSignature $f; if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'Microsoft Corporation') { throw "$f isn't signed by Microsoft" } }

# the game itself: what opens until the first update
$gz = Join-Path $tmp 'game.html.gz'; $in = [IO.File]::ReadAllBytes((Join-Path $root 'public\index.html')); $fs = [IO.File]::Create($gz); $z = New-Object IO.Compression.GZipStream($fs, [IO.Compression.CompressionLevel]::Optimal); $z.Write($in, 0, $in.Length); $z.Dispose(); $fs.Dispose()

# the icon, every size Windows asks for, from the game's own 512 px one
Add-Type -AssemblyName System.Drawing
$big = [Drawing.Image]::FromFile((Join-Path $root 'public\icons\icon-512.png')); $pics = @()
foreach ($n in 16, 24, 32, 48, 64, 128, 256) {
  $b = New-Object Drawing.Bitmap $n, $n; $g = [Drawing.Graphics]::FromImage($b); $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.DrawImage($big, 0, 0, $n, $n); $g.Dispose()
  $m = New-Object IO.MemoryStream; $b.Save($m, [Drawing.Imaging.ImageFormat]::Png); $pics += , @($n, $m.ToArray()); $b.Dispose()
}
$big.Dispose(); $ico = Join-Path $tmp 'game.ico'; $w = New-Object IO.BinaryWriter([IO.File]::Create($ico)); $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$pics.Count); $at = 6 + 16 * $pics.Count
foreach ($p in $pics) { $s = [byte]($p[0] % 256); $w.Write($s); $w.Write($s); $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$p[1].Length); $w.Write([uint32]$at); $at += $p[1].Length }
foreach ($p in $pics) { $w.Write([byte[]]$p[1]) }
$w.Dispose()

$exe = Join-Path $out 'Hearthenfell.exe'; $csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$exe" "/win32icon:$ico" "/win32manifest:$here\app.manifest" "/r:$core" "/r:$forms" /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Net.Http.dll "/resource:$core,Microsoft.Web.WebView2.Core.dll" "/resource:$forms,Microsoft.Web.WebView2.WinForms.dll" "/resource:$loader,WebView2Loader.dll" "/resource:$gz,game.html.gz" "$here\Hearthenfell.cs"
if ($LASTEXITCODE) { throw 'The C# compiler said no' }
$zip = Join-Path $root 'dist\Hearthenfell-Windows.zip'; if (Test-Path $zip) { Remove-Item $zip }; Compress-Archive $exe $zip
'{0}: {1:N0} KB, zip {2:N0} KB' -f $exe, ((Get-Item $exe).Length / 1KB), ((Get-Item $zip).Length / 1KB)
