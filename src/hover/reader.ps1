# Watches where the mouse rests in the game and reads the text around it with the text recognition built into Windows.
# While somebody walks or flies the game hides the mouse. What counts then is the middle of its window, where the player looks: readings of that say "aims".
# The inventory doesn't write the name of an item beside the mouse, but in a box beside the character, near the middle of the window: readings of that say "box".
# It only looks at the picture on screen, and by itself only at that part of the game's window: it never opens the game's process, memory or files, and never sends input.
# Pictures stay in memory, and nothing here writes them down. Only "crop" hands a part of the last page out, and only of one that was read with "keep". One JSON line goes out per event: "read", "moved" once that reading no longer counts ("near" if only the mouse went on, inside the game), and "front" when the game comes
# to the front, leaves it, moves to another screen (with the middle of that screen), or hides the mouse or shows it again ("aims").
# These come in: "scan" (or "scan x y" for another spot), "again 500" (read the same spot once more after 500 ms), "again 0 box" (or that box), "follow 100" (read where the mouse is after 100 ms, although it moves, and "box" goes behind that too),
# "whole" (read all of the game's window once, answered by one reading), "page" (read the whole screen the game is on, answered by one "page" line), "page game" (the same, but only the game's window and only while it is in front; "keep" behind it holds on to the picture for ten seconds, until the next page, or until the game leaves the front, and "small" reads in another size),
# "crop x y w h" (that part of the kept picture as a JPG, answered by one "crop" line, and then the picture is gone), "auto on", "auto off" and "quit".
# "keys scan:3:75 page:3:82" names the helper's own keys. A game can keep Windows from handing those out, so while it is in front this looks whether one of them is down, and says "key" with its name. It looks at no other key.
param(
  [string]$ProcessName = 'StarCitizen',
  [int]$Delay = 500,  # how long the view has to rest while the game hides the mouse: a head stops all the time
  [int]$Quick = 180,  # and how long the mouse has to rest while it can be seen
  [switch]$AutoOff,
  [string]$Image = '',  # test mode: read one picture file, print the result, stop
  [int]$ScreenHeight = 2160  # test mode: how tall the screen was that the picture came from
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class Screenside {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int Size; public RECT Monitor; public RECT Work; public uint Flags; }
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(POINT p, uint flags);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr window, uint flags);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr monitor, ref MONITORINFO info);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out RECT r);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
  [StructLayout(LayoutKind.Sequential)] struct CURSORINFO { public int Size, Flags; public IntPtr Handle; public POINT At; }
  [DllImport("user32.dll")] static extern bool GetCursorInfo(ref CURSORINFO info);

  // --- The helper's own windows over the game ---
  // They can be seen in pictures of the screen, or nobody who watches a stream would see them. Here they are blackened, so the helper never reads itself.
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")] static extern bool GetWindowDisplayAffinity(IntPtr window, out uint affinity);
  static IntPtr[] own = new IntPtr[0];
  public static void Own(string list) { own = Array.ConvertAll(list.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries), one => new IntPtr(long.Parse(one))); }
  public static List<RECT> OwnPlaces() {
    var all = new List<RECT>();
    foreach (var w in own) { uint veil; if (IsWindowVisible(w) && !(GetWindowDisplayAffinity(w, out veil) && veil != 0)) all.Add(PlaceOf(w)); } // one that Windows leaves out hides nothing
    return all;
  }
  // `before` is where they stood just before the picture was taken. One can have come, gone or moved meanwhile.
  public static void Blacken(Graphics g, int left, int top, List<RECT> before) {
    before.AddRange(OwnPlaces());
    foreach (var r in before) g.FillRectangle(Brushes.Black, r.Left - left, r.Top - top, r.Right - r.Left, r.Bottom - r.Top);
  }

  public static void RealPixels() { SetThreadDpiAwarenessContext(new IntPtr(-4)); }
  public static POINT Cursor() { POINT p; GetCursorPos(out p); return p; }
  public static bool Apart(POINT a, POINT b, int pixels) { return Math.Abs(a.X - b.X) > pixels || Math.Abs(a.Y - b.Y) > pixels; }
  // Hidden by the game, the mouse still wanders about, and its place says nothing.
  public static bool PointerShown() { var i = new CURSORINFO(); i.Size = Marshal.SizeOf(i); return !GetCursorInfo(ref i) || (i.Flags & 1) != 0; }
  public static bool Inside(POINT p, RECT r) { return p.X >= r.Left && p.X < r.Right && p.Y >= r.Top && p.Y < r.Bottom; }
  public static POINT Middle(RECT r) { var p = new POINT(); p.X = (r.Left + r.Right) / 2; p.Y = (r.Top + r.Bottom) / 2; return p; }
  public static long FrontWindow() { return GetForegroundWindow().ToInt64(); }
  static RECT Area(IntPtr monitor) { var i = new MONITORINFO(); i.Size = Marshal.SizeOf(i); GetMonitorInfo(monitor, ref i); return i.Monitor; }
  public static RECT MonitorAt(POINT p) { return Area(MonitorFromPoint(p, 2)); }
  public static string FrontScreen() { var r = Area(MonitorFromWindow(GetForegroundWindow(), 2)); return "\"x\":" + N((r.Left + r.Right) / 2.0) + ",\"y\":" + N((r.Top + r.Bottom) / 2.0); }

  static uint lastPid; static string lastName = "";
  // The name comes from Windows' own list of programs; nothing is opened.
  public static string FrontProgram() {
    uint pid; GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    if (pid == lastPid) return lastName;
    try { lastName = Process.GetProcessById((int)pid).ProcessName; } catch { lastName = ""; }
    lastPid = pid; return lastName;
  }

  // The game's window: the one in front if that is the game, otherwise the one Windows' own list has for it. Again nothing is opened.
  public static IntPtr WindowOf(string program) {
    if (string.Equals(FrontProgram(), program, StringComparison.OrdinalIgnoreCase)) return GetForegroundWindow();
    foreach (var p in Process.GetProcessesByName(program)) using (p) if (p.MainWindowHandle != IntPtr.Zero) return p.MainWindowHandle;
    return IntPtr.Zero;
  }
  public static bool Minimized(IntPtr window) { return IsIconic(window); }
  public static RECT ScreenOf(IntPtr window) { return Area(MonitorFromWindow(window, 2)); }
  public static RECT PlaceOf(IntPtr window) { RECT r; GetWindowRect(window, out r); return r; }
  public static RECT FrontPlace() { return PlaceOf(GetForegroundWindow()); }

  // --- The helper's own keys, while the game is in front ---
  sealed class Combo { public string Name; public int Held, Key; public bool Down; }
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  static bool IsDown(int key) { return GetAsyncKeyState(key) < 0; }
  static volatile Combo[] combos = new Combo[0]; static volatile bool playing;
  public static void Playing(bool on) { playing = on; }
  public static void Keys(string list) {
    var all = new List<Combo>();
    foreach (var one in list.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries)) { var p = one.Split(':'); all.Add(new Combo { Name = p[0], Held = int.Parse(p[1]), Key = int.Parse(p[2]), Down = true }); } // down now is no press yet
    combos = all.ToArray();
  }
  // By itself, because a reading takes longer than a short press.
  public static void LookOut() {
    var t = new Thread(() => { while (true) {
      Thread.Sleep(15);
      if (!playing) { foreach (var c in combos) c.Down = true; continue; }
      foreach (var c in combos) {
        bool down = IsDown(c.Key), press = down && !c.Down;
        c.Down = down;
        if (press && ((IsDown(17) ? 1 : 0) | (IsDown(18) ? 2 : 0) | (IsDown(16) ? 4 : 0)) == c.Held) Console.Out.WriteLine("{\"type\":\"key\",\"name\":\"" + c.Name + "\"}");
      }
    } });
    t.IsBackground = true; t.Start();
  }

  static readonly ConcurrentQueue<string> commands = new ConcurrentQueue<string>();
  // "quit", or the app going away, ends this program at once, even in the middle of a reading.
  public static void Listen() {
    var t = new Thread(() => { string line; while ((line = Console.In.ReadLine()) != null && line.Trim() != "quit") commands.Enqueue(line.Trim()); Environment.Exit(0); });
    t.IsBackground = true; t.Start();
  }
  public static string Next() { string c; return commands.TryDequeue(out c) ? c : null; }

  static readonly StringBuilder json = new StringBuilder();
  static bool firstLine, firstWord;
  static string N(double v) { return Math.Round(v).ToString(CultureInfo.InvariantCulture); }
  public static void Begin() { json.Clear(); firstLine = true; }
  public static void Line() { if (!firstLine) json.Append("],"); json.Append('['); firstLine = false; firstWord = true; }
  public static void Word(string text, double x, double y, double w, double h) {
    if (!firstWord) json.Append(','); firstWord = false;
    json.Append("[\"");
    foreach (var c in text) { if (c == '"' || c == '\\') json.Append('\\').Append(c); else if (c < ' ') json.Append(' '); else json.Append(c); }
    json.Append("\",").Append(N(x)).Append(',').Append(N(y)).Append(',').Append(N(w)).Append(',').Append(N(h)).Append(']');
  }
  public static string End() { return "[" + json + (firstLine ? "" : "]") + "]"; }

  // The picture as plain bytes, which saves the way through a file format in memory.
  public static byte[] Raw(Bitmap picture) {
    var data = picture.LockBits(new Rectangle(0, 0, picture.Width, picture.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppRgb);
    try { var all = new byte[picture.Width * picture.Height * 4]; Marshal.Copy(data.Scan0, all, 0, all.Length); return all; } finally { picture.UnlockBits(data); }
  }
  static int[] Pixels(Bitmap picture) {
    var data = picture.LockBits(new Rectangle(0, 0, picture.Width, picture.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppRgb);
    var px = new int[picture.Width * picture.Height];
    Marshal.Copy(data.Scan0, px, 0, px.Length);
    picture.UnlockBits(data);
    return px;
  }
  // A game that has the whole screen to itself hands out nothing but black.
  public static bool IsBlack(Bitmap picture) {
    var px = Pixels(picture); int seen = 0;
    foreach (var p in px) if ((p & 0xF0F0F0) != 0 && ++seen > px.Length / 20000) return false;
    return true;
  }

  // --- The bars of the reputation page ---
  // Above every rank stands a level bar: bright as far as the player has come, dim after that. The names are all equally white, so only the bars tell the rank.
  // Each one comes out as [x, y of its middle, length, bright part from the left, where a small marker stands above it or -1].
  public static string Bars(Bitmap picture, int left, int top, int screenHeight) {
    int w = picture.Width, h = picture.Height;
    var px = Pixels(picture); var g = new byte[w * h];
    for (int i = 0; i < px.Length; i++) g[i] = (byte)(px[i] >> 8); // green says the most about them
    int far = Math.Max(3, (int)Math.Round(screenHeight * 0.0075)), near = far / 2 + 1, slope = Math.Max(1, screenHeight / 720);
    // Along the line a bar is even and noise is not, so each point is taken together with its neighbours.
    var even = new byte[w * h]; int side = Math.Max(2, screenHeight / 240);
    for (int y = 0; y < h; y++) {
      int sum = 0, row = y * w;
      for (int x = -side; x < w + side; x++) {
        if (x + side < w) sum += g[row + x + side];
        if (x - side - 1 >= 0) sum -= g[row + x - side - 1];
        if (x >= 0 && x < w) even[row + x] = (byte)(sum / (Math.Min(w - 1, x + side) - Math.Max(0, x - side) + 1));
      }
    }
    // A point of a bar is brighter than what is a little above and a little below it.
    var line = new bool[w * h];
    for (int y = far; y < h - far; y++) for (int x = 0, i = y * w; x < w; x++, i++)
      line[i] = even[i] - Math.Max(Math.Min(even[i - near * w], even[i - far * w]), Math.Min(even[i + near * w], even[i + far * w])) >= 6;
    int shortest = (int)(screenHeight * 0.05), longest = (int)(screenHeight * 0.5), gap = Math.Max(3, (int)(screenHeight * 0.012));
    var found = new List<int[]>(); // x from, x to, y from, y to
    for (int y = far + slope; y < h - far - slope; y++) {
      int from = -1, last = -1, count = 0, row = y * w, up = row - slope * w, down = row + slope * w;
      for (int x = 0; x <= w; x++) {
        bool on = x < w && (line[row + x] || line[up + x] || line[down + x]);
        if (on) { if (from < 0) { from = x; count = 0; } last = x; count++; }
        else if (from >= 0 && (x == w || x - last > gap)) {
          int length = last - from + 1;
          if (length >= shortest && length <= longest && count >= length * 0.93) Put(found, from, last, y, slope);
          from = -1;
        }
      }
    }
    var text = new StringBuilder("[");
    int thick = (int)(screenHeight * 0.0085) + 2 * slope;
    foreach (var b in found) {
      if (b[3] - b[2] + 1 > thick) continue; // a row of text
      b[0] += side; b[1] -= side; // taking neighbours together made it longer
      int middle = (b[2] + b[3]) / 2, half = Math.Max(1, (b[3] - b[2]) / 2), length = b[1] - b[0] + 1, solid = 0, start = -1, bright = -1, level = 0;
      if (length < shortest) continue;
      for (int x = b[0]; x <= b[1]; x++) {
        int peak = 0, i = middle * w + x;
        for (int y = middle - half; y <= middle + half; y++) { int c = g[y * w + x]; if (c > peak) peak = c; }
        int above = Math.Min(g[i - near * w], g[i - far * w]), below = Math.Min(g[i + near * w], g[i + far * w]);
        if (peak - Math.Max(above, below) >= 4) solid++;
        // The bright part begins at the left end and goes on as long as the bar stays about as bright as it began.
        if (start < 0) { if (x - b[0] <= slope * 4 && peak >= 160 && peak - below >= 80) { start = bright = x; level = peak; } }
        else if (x - bright <= slope * 4) { if (x - start < side) level = Math.Max(level, peak); if (peak >= level * 0.75) bright = x; }
      }
      if (solid < length * 0.85) continue; // letters, not a bar
      if (text.Length > 1) text.Append(',');
      text.Append('[').Append(left + b[0]).Append(',').Append(top + middle).Append(',').Append(length).Append(',').Append(bright < 0 ? 0 : bright - b[0] + 1).Append(',').Append(Marker(g, w, b, middle - half, screenHeight)).Append(']');
    }
    return text.Append(']').ToString();
  }
  // The rows of one bar come one after the other. The longest of them says where it begins and ends.
  static void Put(List<int[]> found, int from, int to, int y, int slope) {
    for (int i = found.Count - 1; i >= 0; i--) {
      var b = found[i];
      if (y - b[3] > slope + 1 || Math.Min(to, b[1]) - Math.Max(from, b[0]) < Math.Min(to - from, b[1] - b[0]) / 2) continue;
      if (to - from > b[1] - b[0]) { b[0] = from; b[1] = to; }
      b[3] = y;
      return;
    }
    found.Add(new[] { from, to, y, y });
  }
  // A small bright triangle stands above the place where the bright part ends.
  static int Marker(byte[] g, int w, int[] b, int edge, int screenHeight) {
    int tall = Math.Max(4, (int)Math.Round(screenHeight * 0.0125)), from = -1, best = -1, widest = 0;
    int skip = Math.Max(1, screenHeight / 720);
    if (edge - tall < 0) return -1;
    for (int x = b[0]; x <= b[1] + 1; x++) {
      int high = 0, low = 255;
      if (x <= b[1]) for (int y = edge - tall; y <= edge - skip; y++) { int c = g[y * w + x]; if (c > high) high = c; if (c < low) low = c; }
      if (high - low >= 60) { if (from < 0) from = x; }
      else if (from >= 0) { if (x - from > widest) { widest = x - from; best = (from + x - 1) / 2; } from = -1; }
    }
    return widest >= screenHeight * 0.002 && widest <= screenHeight * 0.02 ? best - b[0] : -1;
  }
}
'@

[void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
[void][Windows.Graphics.Imaging.SoftwareBitmap, Windows.Foundation, ContentType = WindowsRuntime]
[void][Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Wait-Result($operation, [type]$type) { $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation)); [void]$task.Wait(-1); $task.Result }

$english = New-Object Windows.Globalization.Language 'en-US'
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($english)
if ($null -eq $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if ($null -eq $engine) { [Console]::Out.WriteLine('{"type":"error","message":"Windows has no text recognition language installed. Add English in Windows Settings, Time & language."}'); exit 2 }

# Reads a picture and gives back its words with their place on the real screen.
function Read-Picture([System.Drawing.Bitmap]$picture, [double]$zoom, [int]$left, [int]$top) {
  $bytes = [System.Runtime.InteropServices.WindowsRuntime.WindowsRuntimeBufferExtensions]::AsBuffer([Screenside]::Raw($picture))
  $soft = [Windows.Graphics.Imaging.SoftwareBitmap]::CreateCopyFromBuffer($bytes, [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, $picture.Width, $picture.Height, [Windows.Graphics.Imaging.BitmapAlphaMode]::Ignore)
  try {
    $found = Wait-Result ($engine.RecognizeAsync($soft)) ([Windows.Media.Ocr.OcrResult])
    [Screenside]::Begin()
    foreach ($line in $found.Lines) {
      [Screenside]::Line()
      foreach ($word in $line.Words) { $r = $word.BoundingRect; [Screenside]::Word($word.Text, $left + $r.X / $zoom, $top + $r.Y / $zoom, $r.Width / $zoom, $r.Height / $zoom) }
    }
    [Screenside]::End()
  } finally { $soft.Dispose() }
}

# Small text reads better enlarged. Screens below 4K get up to twice the size.
function Get-Zoom([int]$screenHeight) { [Math]::Min(2.0, [Math]::Max(1.0, 2160.0 / $screenHeight)) }

function Resize-Picture([System.Drawing.Bitmap]$picture, [double]$zoom) {
  if ([Math]::Abs($zoom - 1) -le 0.01) { return $picture }
  $big = New-Object System.Drawing.Bitmap ([int]($picture.Width * $zoom)), ([int]($picture.Height * $zoom)), ([System.Drawing.Imaging.PixelFormat]::Format32bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($big)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($picture, 0, 0, $big.Width, $big.Height)
  $g.Dispose(); $picture.Dispose()
  $big
}

if ($Image) {
  $picture = New-Object System.Drawing.Bitmap $Image
  $bars = [Screenside]::Bars($picture, 0, 0, $ScreenHeight)
  $zoom = Get-Zoom $ScreenHeight
  $picture = Resize-Picture $picture $zoom
  $words = Read-Picture $picture $zoom 0 0
  [Console]::Out.WriteLine('{"type":"read","cursor":{"x":0,"y":0},"words":' + $words + ',"bars":' + $bars + '}')
  exit 0
}

[Screenside]::RealPixels()
[Screenside]::Listen()
[Screenside]::LookOut()
[Console]::Out.WriteLine('{"type":"ready"}')

# `$box: where the inventory opens the box of an item, on either side of the middle and at any size the player's field of view gives it.
# `$size: the same misreading hardly comes back in another size, so each further look at a spot takes the other of two.
function Read-Around($at, [string]$why, [bool]$box) {
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $m = if ($null -ne $view) { $view } else { [Screenside]::MonitorAt($at) } # beside the game's window other programs show what is none of our business
  $sw = $m.Right - $m.Left; $sh = $m.Bottom - $m.Top
  $whole = $why -eq 'whole'
  if ($whole) { $w = $sw; $h = $sh; $x = $m.Left; $y = $m.Top }
  elseif ($box) { $w = [Math]::Min($sw, [int]($sh * 1.06)); $h = [int]($sh * 0.38); $x = $m.Left + [int](($sw - $w) / 2); $y = $m.Top + [int]($sh * 0.08) }
  else { # wide enough for a card in a shop or a row of a list, wherever on it the mouse is
    $w = [Math]::Min($sw, $sh); $h = [int]($sh * 0.40)
    $x = [Math]::Max($m.Left, [Math]::Min($at.X - [int]($w / 2), $m.Right - $w))
    $y = [Math]::Max($m.Top, [Math]::Min($at.Y - [int]($h / 2), $m.Bottom - $h))
  }
  $picture = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($picture)
  $own = [Screenside]::OwnPlaces()
  try { $g.CopyFromScreen($x, $y, 0, 0, $picture.Size); [Screenside]::Blacken($g, $x, $y, $own) } finally { $g.Dispose() }
  $black = $whole -and [Screenside]::IsBlack($picture)
  $zoom = [Math]::Min((Get-Zoom $sh) * $(if ($whole) { 0.8 } else { $size }), [Windows.Media.Ocr.OcrEngine]::MaxImageDimension / [Math]::Max($w, $h))
  $picture = Resize-Picture $picture $zoom
  try { $words = Read-Picture $picture $zoom $x $y } finally { $picture.Dispose() }
  Write-Reading $at $why $words $watch.ElapsedMilliseconds ($(if ($box) { ',"box":true' }) + $(if ($black) { ',"black":true' }) + ',"area":[' + ($x, $y, $w, $h -join ',') + ']')
}
function Write-Reading($at, [string]$why, [string]$words, [long]$took, [string]$more) {
  [Console]::Out.WriteLine('{"type":"read","why":"' + $why + '"' + $(if ($aims) { ',"aims":true' }) + $more + ',"ms":' + $took + ',"cursor":{"x":' + $at.X + ',"y":' + $at.Y + '},"words":' + $words + '}')
}

# The player's money stands at the bottom left of every page. A wrong digit in it would not show, so that place is read three times more, in other sizes.
# The same mistake can come back in sizes that are close to each other, so one of them is much smaller.
function Read-Again([System.Drawing.Bitmap]$picture, $m, $window, [int]$tall) {
  $wide = [Math]::Min($window.Right - $window.Left, $tall * 16 / 9)
  $place = New-Object System.Drawing.Rectangle ([int](($window.Left + $window.Right) / 2 - $m.Left - $wide * 0.36)), ([int]($window.Bottom - $m.Top - $tall * 0.14)), ([int]($wide * 0.24)), ([int]($tall * 0.11))
  $place.Intersect((New-Object System.Drawing.Rectangle 0, 0, $picture.Width, $picture.Height))
  if ($place.Width -lt 40 -or $place.Height -lt 10) { return }
  foreach ($size in 0.6, 0.75, 1) {
    $zoom = (Get-Zoom $tall) * $size
    $strip = Resize-Picture ($picture.Clone($place, $picture.PixelFormat)) $zoom
    try { Read-Picture $strip $zoom ($m.Left + $place.X) ($m.Top + $place.Y) } finally { $strip.Dispose() }
  }
}

$kept = $null; $keptAt = $null; $keptSince = 0
function Clear-Kept { if ($null -ne $script:kept) { $script:kept.Dispose(); $script:kept = $null } }
# A part of the picture that was read last, for the player to send along with prices. It loses quality until it is below a megabyte.
function Send-Crop([int]$x, [int]$y, [int]$w, [int]$h) {
  $answer = ''; $part = $null
  try {
    if ($null -ne $script:kept) {
      $place = New-Object System.Drawing.Rectangle ($x - $script:keptAt.Left), ($y - $script:keptAt.Top), $w, $h
      $place.Intersect((New-Object System.Drawing.Rectangle 0, 0, $script:kept.Width, $script:kept.Height))
      if ($place.Width -ge 40 -and $place.Height -ge 40) {
        $part = $script:kept.Clone($place, $script:kept.PixelFormat)
        $jpg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
        foreach ($quality in 85, 60, 35) {
          $how = New-Object System.Drawing.Imaging.EncoderParameters 1
          $how.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]$quality)
          $memory = New-Object System.IO.MemoryStream
          try { $part.Save($memory, $jpg, $how); if ($memory.Length -le 1000000) { $answer = [Convert]::ToBase64String($memory.ToArray()); break } } finally { $memory.Dispose(); $how.Dispose() }
        }
      }
    }
  } catch { $answer = '' }
  finally {
    if ($null -ne $part) { $part.Dispose() }
    Clear-Kept
    [Console]::Out.WriteLine('{"type":"crop","jpg":"' + $answer + '"}')
  }
}

# One picture of the whole screen the game is on. Whatever happens, there is exactly one answer.
function Read-Page([bool]$quiet, [bool]$keep, [bool]$small) {
  $watch = [Diagnostics.Stopwatch]::StartNew()
  Clear-Kept
  $picture = $null; $answer = '"problem":"failed"'
  try {
    $window = [Screenside]::WindowOf($ProcessName)
    if ($window -eq [IntPtr]::Zero) { $answer = '"problem":"closed"'; return }
    if ([Screenside]::Minimized($window)) { $answer = '"problem":"minimized"'; return }
    $m = [Screenside]::ScreenOf($window)
    if ($quiet) { # nobody pressed for it, and beside the game's window other programs show what is none of our business
      if ($null -eq $view) { return }
      $m.Left = [Math]::Max($m.Left, $view.Left); $m.Top = [Math]::Max($m.Top, $view.Top); $m.Right = [Math]::Min($m.Right, $view.Right); $m.Bottom = [Math]::Min($m.Bottom, $view.Bottom)
    }
    $w = $m.Right - $m.Left; $h = $m.Bottom - $m.Top
    $picture = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($picture)
    $own = [Screenside]::OwnPlaces()
    try { $g.CopyFromScreen($m.Left, $m.Top, 0, 0, $picture.Size); [Screenside]::Blacken($g, $m.Left, $m.Top, $own) } finally { $g.Dispose() }
    if ([Screenside]::IsBlack($picture)) { $answer = '"problem":"black"'; return }
    # The game draws its pages as large as its window, so that says how small the text is.
    $place = [Screenside]::PlaceOf($window)
    $tall = [Math]::Max(480, [Math]::Min($h, $place.Bottom - $place.Top))
    $bars = [Screenside]::Bars($picture, $m.Left, $m.Top, $tall)
    $again = @(Read-Again $picture $m $place $tall)
    if ($keep -and $quiet) { $script:kept = $picture.Clone(); $script:keptAt = $m; $script:keptSince = $clock.ElapsedMilliseconds }
    $zoom = [Math]::Min((Get-Zoom $tall) * $(if ($small) { 0.8 } else { 1 }), [Windows.Media.Ocr.OcrEngine]::MaxImageDimension / [Math]::Max($w, $h))
    $picture = Resize-Picture $picture $zoom
    $words = Read-Picture $picture $zoom $m.Left $m.Top
    $answer = '"ms":' + $watch.ElapsedMilliseconds + ',"screen":{"x":' + $m.Left + ',"y":' + $m.Top + ',"w":' + $w + ',"h":' + $h + '},"words":' + $words + ',"bars":' + $bars + ',"again":[' + ($again -join ',') + ']'
  } catch { }
  finally {
    if ($null -ne $picture) { $picture.Dispose() }
    [Console]::Out.WriteLine('{"type":"page",' + $answer + '}')
    [GC]::Collect() # a whole screen is a lot of memory, and the game wants it back
  }
}

$auto = -not $AutoOff
$told = ''
$clock = [Diagnostics.Stopwatch]::StartNew()
$anchor = [Screenside]::Cursor(); $restSince = 0; $done = $true
$view = $null; $aims = $false # the game's window while it is in front, and whether it hides the mouse
# The last reading: its spot, where the mouse was, whether the game hid it, and which window was in front. It counts until one of them changes.
$spot = $null; $mouse = $null; $aimed = $false; $front = 0; $lookAt = $null; $lookBox = $false; $size = 1
$followAt = $null; $followBox = $false # a look where the mouse is by then
$answers = 0 # a reading is often answered by a wish for the next one, so for a moment it listens more often

function Clear-Reading([bool]$near) { $script:spot = $null; $script:lookAt = $null; $script:followAt = $null; if ($near) { $script:answers = 8 }; [Console]::Out.WriteLine($(if ($near) { '{"type":"moved","near":true}' } else { '{"type":"moved"}' })) }
function Read-Spot($at, [string]$why, [bool]$box) {
  if ($why -notin 'again', 'follow') { $script:size = 1 }
  $script:answers = 8; $script:lookAt = $null; $script:followAt = $null; $script:mouse = [Screenside]::Cursor(); $script:aimed = $aims; $script:front = [Screenside]::FrontWindow()
  try { Read-Around $at $why $box; $script:spot = $at }
  catch { Clear-Reading; [Console]::Out.WriteLine('{"type":"problem","message":"The screen could not be read."}') }
}

# Everything in the game's window, for the key. Of another program it says nothing.
function Read-Whole($at) {
  $words = '[]'
  try { if ($null -ne $view) { Read-Around $at 'whole'; $words = $null } } catch { }
  if ($null -ne $words) { Write-Reading $at 'whole' $words 0 '' }
  [GC]::Collect() # that much of the screen is a lot of memory, and the game wants it back
}

while ($true) {
  Start-Sleep -Milliseconds $(if ($answers -gt 0) { $answers--; 10 } elseif ($null -ne $view -and $auto -and -not $done -and -not $aims) { 15 } else { 60 }) # it must not miss when the mouse stops
  $now = [Screenside]::Cursor(); $time = $clock.ElapsedMilliseconds
  $inFront = [Screenside]::FrontProgram() -eq $ProcessName
  [Screenside]::Playing($inFront)
  $view = if ($inFront) { [Screenside]::FrontPlace() } else { $null }
  $before = $aims; $aims = $inFront -and -not [Screenside]::PointerShown()
  if ($aims -ne $before) { $anchor = $now; $restSince = $time; $done = $false } # a page was opened or closed, and that is as good as a move
  $news = if ($inFront) { '{"type":"front","game":true,"aims":' + $(if ($aims) { 'true,' } else { 'false,' }) + [Screenside]::FrontScreen() + '}' } else { '{"type":"front","game":false}' }
  if ($news -ne $told) { $told = $news; [Console]::Out.WriteLine($news) }
  if (-not $inFront -or $time - $keptSince -gt 10000) { Clear-Kept }
  while ($null -ne ($command = [Screenside]::Next())) {
    $now = [Screenside]::Cursor() # the command before may have taken a while
    if ($command -eq 'auto on') { $auto = $true; $done = $false }
    elseif ($command -eq 'auto off') { $auto = $false; $spot = $null; $lookAt = $null; $followAt = $null }
    elseif ($command -match '^again (\d+)( box)?$') {
      if ($null -ne $spot) { $lookAt = $time + [int]$Matches[1]; $lookBox = [bool]$Matches[2]; if ($lookAt -gt $time) { $size = if ($size -eq 1) { 0.8 } else { 1 } } }
    }
    elseif ($command -match '^follow (\d+)( box)?$') { if ($auto) { $followAt = $time + [int]$Matches[1]; $followBox = [bool]$Matches[2]; $size = if ($size -eq 1) { 0.8 } else { 1 } } }
    elseif ($command -eq 'whole') { Read-Whole $(if ($aims) { [Screenside]::Middle($view) } else { $now }) }
    elseif ($command -match '^scan(?: (-?\d+) (-?\d+))?$') {
      $at = if ($aims) { [Screenside]::Middle($view) } else { $now }
      if ($Matches[1]) { $at = New-Object Screenside+POINT; $at.X = [int]$Matches[1]; $at.Y = [int]$Matches[2] }
      Read-Spot $at 'key'; $done = $true
    }
    elseif ($command -match '^page( game)?( keep)?( small)?$') { Read-Page ([bool]$Matches[1]) ([bool]$Matches[2]) ([bool]$Matches[3]) }
    elseif ($command -match '^crop (-?\d+) (-?\d+) (\d+) (\d+)$') { Send-Crop ([int]$Matches[1]) ([int]$Matches[2]) ([int]$Matches[3]) ([int]$Matches[4]) }
    elseif ($command -match '^own((?: \d+)*)$') { [Screenside]::Own($Matches[1]) }
    elseif ($command -match '^keys((?: \w+:\d+:\d+)*)$') { [Screenside]::Keys($Matches[1]) }
  }
  # A hand is never quite still, and a head even less.
  $within = $inFront -and ($aims -or [Screenside]::Inside($now, $view))
  if (($null -ne $spot -or $null -ne $followAt) -and ($aims -ne $aimed -or [Screenside]::FrontWindow() -ne $front)) { Clear-Reading }
  elseif ($null -ne $spot -and [Screenside]::Apart($now, $mouse, $(if ($aimed) { 60 } else { 14 }))) { Clear-Reading $within }
  if ($null -ne $followAt -and $time -ge $followAt) { if ($within) { Read-Spot $(if ($aims) { [Screenside]::Middle($view) } else { $now }) 'follow' $followBox } else { Clear-Reading }; continue }
  if ([Screenside]::Apart($now, $anchor, 3)) { $anchor = $now; $restSince = $time; $done = $false; continue }
  # In another program one look is all that was asked for.
  if ($null -ne $lookAt -and $time -ge $lookAt) { if ($inFront) { Read-Spot $spot 'again' $lookBox } else { Clear-Reading }; continue }
  if ($done -or -not $auto -or ($time - $restSince) -lt $(if ($aims) { $Delay } else { $Quick })) { continue }
  $done = $true
  if ($aims) { Read-Spot ([Screenside]::Middle($view)) 'rest' }
  elseif ($inFront -and [Screenside]::Inside($now, $view)) { Read-Spot $now 'rest' } # a mouse on another screen is not in the game
}
