# Tools

Helpers for development. Not part of the app itself.

## Making the app icons

`icon.html` draws the app icon (a green rounded square with lines of text, one word covered). The PNG files in `icons/` are screenshots of it. Re-make them whenever the icon changes.

1. Start the local server (see the main README), so `http://localhost:5173/tools/icon.html` works.
2. Run this in PowerShell from the project folder (adjust the Chrome path if needed):

```powershell
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$profile = "$env:TEMP\memorizer-icons"
$shots = @(
  @{ file = "icon-192.png";         size = 192; shape = "round" },
  @{ file = "icon-512.png";         size = 512; shape = "round" },
  @{ file = "maskable-512.png";     size = 512; shape = "maskable" },
  @{ file = "apple-touch-icon.png"; size = 180; shape = "square" }
)
foreach ($s in $shots) {
  & $chrome --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$profile" `
    --default-background-color=00000000 --window-size="$($s.size),$($s.size)" --virtual-time-budget=2000 `
    --screenshot="$PWD\icons\$($s.file)" "http://localhost:5173/tools/icon.html?size=$($s.size)&shape=$($s.shape)"
}
```
