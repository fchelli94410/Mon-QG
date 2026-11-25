# Lecture d'un scan (PDF sans texte ou image) avec l'OCR integre a Windows (gratuit, local, rien n'est envoye dehors).
# Usage : powershell -NoProfile -File pc\ocr.ps1 "chemin\du\fichier.pdf" [nombre de pages, 2 par defaut]
# Sortie : le texte reconnu (UTF-8).
param([Parameter(Mandatory = $true)][string]$Fichier, [int]$Pages = 2)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Attendre($op, [Type]$type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
function AttendreAction($op) { $m = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1; $m.Invoke($null, @($op)).Wait(-1) | Out-Null }
[void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
[void][Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
[void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
[void][Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]

$moteur = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
$chemin = (Resolve-Path -LiteralPath $Fichier).Path
$file = Attendre ([Windows.Storage.StorageFile]::GetFileFromPathAsync($chemin)) ([Windows.Storage.StorageFile])

function LireBitmap($stream) {
  $dec = Attendre ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bmp = Attendre ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  (Attendre ($moteur.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])).Text
}

if ($chemin -match '\.pdf$') {
  $doc = Attendre ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
  $n = [Math]::Min($Pages, [int]$doc.PageCount)
  for ($i = 0; $i -lt $n; $i++) {
    $page = $doc.GetPage($i)
    $opt = New-Object Windows.Data.Pdf.PdfPageRenderOptions
    $opt.DestinationWidth = 2000  # assez net pour l'OCR
    $s = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
    AttendreAction ($page.RenderToStreamAsync($s, $opt))
    LireBitmap $s
  }
} else {
  $s = Attendre ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  LireBitmap $s
}
