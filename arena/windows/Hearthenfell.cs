// HEARTHENFELL FOR WINDOWS: a window with no frame, over the whole screen, showing the game with the browser engine that's part of Windows
// (WebView2). The game is on the computer: it always opens from there, at once, internet or not (the first one is inside the .exe). It's shown
// under the address olympushunt.com/hearthenfell/, so accounts, online matches and saved progress work as on the site.
// While it's open it asks the site for the newest version: at the start, whenever the computer gets a connection, and every 20 minutes. A newer
// one is kept on the computer and the page is told ('new'); it loads again when nobody's in the middle of anything (news in src/client/itch.js).
// So a change to the game needs no new .exe, only a change to this file does.
//
// Built by build.ps1 (next to this file) with the C# compiler that comes with Windows, so nothing newer than C# 5 in here.
// For testing: Hearthenfell.exe --site http://127.0.0.1:8790/hearthenfell/ (this computer's own addresses only; saves go to a separate folder).

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Http;
using System.Net.NetworkInformation;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Hearthenfell")]
[assembly: AssemblyProduct("Hearthenfell")]
[assembly: AssemblyCompany("InspiraPixel")]
[assembly: AssemblyCopyright("InspiraPixel")]
[assembly: AssemblyVersion("2.0.0.0")]
[assembly: AssemblyFileVersion("2.0.0.0")]

static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        AppDomain.CurrentDomain.AssemblyResolve += FromInside;
        Run(args);                                         // (its own function: it names things that FromInside has to be ready for)
    }

    // The two WebView2 libraries are inside the .exe, so the game is one file.
    static Assembly FromInside(object sender, ResolveEventArgs e)
    {
        byte[] b = Inside(new AssemblyName(e.Name).Name + ".dll");
        return b == null ? null : Assembly.Load(b);
    }
    public static byte[] Inside(string name)
    {
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        {
            if (s == null) return null;
            using (MemoryStream m = new MemoryStream()) { s.CopyTo(m); return m.ToArray(); }
        }
    }

    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int how);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);

    static void Run(string[] args)
    {
        string site = "https://olympushunt.com/hearthenfell/", folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Hearthenfell");
        Uri test;
        if (args.Length == 2 && args[0] == "--site" && Uri.TryCreate(args[1], UriKind.Absolute, out test) && test.IsLoopback) { site = test.AbsoluteUri; folder = Path.Combine(Path.GetTempPath(), "HearthenfellTest"); }
        bool first;
        using (Mutex one = new Mutex(true, "Hearthenfell.InspiraPixel" + (folder.EndsWith("Test") ? ".Test" + new Uri(site).Port : ""), out first))
        {
            if (!first)                                    // already open: bring that one to the front
            {
                foreach (Process p in Process.GetProcessesByName(Process.GetCurrentProcess().ProcessName))
                    if (p.Id != Process.GetCurrentProcess().Id && p.MainWindowHandle != IntPtr.Zero) { if (IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle, 9); SetForegroundWindow(p.MainWindowHandle); }
                return;
            }
            Application.EnableVisualStyles();
            Application.Run(new Game(site, folder));
            GC.KeepAlive(one);
        }
    }
}

class Game : Form
{
    readonly string site, folder, copy, mark;
    readonly WebView2 web = new WebView2();
    readonly Label words = new Label();
    static readonly Color Dark = Color.FromArgb(11, 7, 6);
    CoreWebView2Environment env;
    bool full = true, ready, answers, kept;                // ready: the page listens; answers: the site did, the last time it was asked; kept: the newest game is on the disk
    byte[] page, showing, inside;                          // the newest game on this computer, the one on the screen, the one that came in the .exe
    TaskCompletionSource<bool> wake = new TaskCompletionSource<bool>();

    public Game(string site, string folder)
    {
        this.site = site; this.folder = folder; copy = Path.Combine(folder, "game.html"); mark = Path.Combine(folder, "game.from");
        Text = "Hearthenfell"; BackColor = Dark; KeyPreview = true; StartPosition = FormStartPosition.Manual;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        words.Dock = DockStyle.Fill; words.TextAlign = ContentAlignment.MiddleCenter; words.ForeColor = Color.FromArgb(185, 167, 139); words.BackColor = Dark; words.Font = new Font("Segoe UI", 14f); words.Text = "";
        web.Dock = DockStyle.Fill; web.DefaultBackgroundColor = Dark; web.Visible = false;
        Controls.Add(web); Controls.Add(words);
        Fit(Screen.FromPoint(Cursor.Position));
        page = Newest();
        Shown += async delegate { Updates(); await Open(); };   // (side by side: the newest version is often here before the window can show anything)
    }

    // Over the whole screen, or in a window (F11).
    void Fit(Screen s)
    {
        if (full) { FormBorderStyle = FormBorderStyle.None; WindowState = FormWindowState.Normal; Bounds = s.Bounds; }
        else
        {
            FormBorderStyle = FormBorderStyle.Sizable; Rectangle a = s.WorkingArea; int w = Math.Min(a.Width * 4 / 5, 1600), h = Math.Min(a.Height * 4 / 5, w * 9 / 16 + 40);
            Bounds = new Rectangle(a.Left + (a.Width - w) / 2, a.Top + (a.Height - h) / 2, w, h);
        }
    }

    async Task Open()
    {
        try
        {
            Directory.CreateDirectory(folder);
            CoreWebView2Environment.SetLoaderDllFolderPath(Loader());
            CoreWebView2EnvironmentOptions o = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
            env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(folder, "data"), o);
            await web.EnsureCoreWebView2Async(env);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            if (MessageBox.Show(this, "Hearthenfell needs Microsoft WebView2, a free part of Windows that this PC doesn't have yet.\n\nOpen Microsoft's download page?", "Hearthenfell", MessageBoxButtons.YesNo) == DialogResult.Yes) Out("https://developer.microsoft.com/microsoft-edge/webview2/consumer/");
            Close(); return;
        }
        catch (Exception e) { MessageBox.Show(this, "Hearthenfell couldn't start.\n\n" + e.Message, "Hearthenfell"); Close(); return; }

        CoreWebView2 w = web.CoreWebView2; CoreWebView2Settings s = w.Settings;
        s.UserAgent = s.UserAgent + " " + AppName;  // (how the game knows: src/client/itch.js)
        s.AreDefaultContextMenusEnabled = false; s.AreBrowserAcceleratorKeysEnabled = false; s.IsStatusBarEnabled = false; s.IsZoomControlEnabled = false; s.IsPinchZoomEnabled = false; s.IsSwipeNavigationEnabled = false; s.AreDevToolsEnabled = false;
        w.WebMessageReceived += Said;
        w.AddWebResourceRequestedFilter(site + "*", CoreWebView2WebResourceContext.Document);
        w.WebResourceRequested += Serve;
        w.NavigationStarting += delegate(object o, CoreWebView2NavigationStartingEventArgs e) { if (!e.Uri.StartsWith(site, StringComparison.OrdinalIgnoreCase)) { e.Cancel = true; Out(e.Uri); } };
        w.NewWindowRequested += delegate(object o, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; Out(e.Uri); };
        w.NavigationCompleted += Arrived;
        w.ProcessFailed += delegate(object o, CoreWebView2ProcessFailedEventArgs e) { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited || e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessUnresponsive) w.Reload(); };
        await w.AddScriptToExecuteOnDocumentCreatedAsync("addEventListener('keydown',function(e){if(e.key==='F11'||(e.key==='Enter'&&e.altKey)){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)chrome.webview.postMessage('full')}},true)");
        w.Navigate(site);
    }

    // The game says: quit, full (screen or window), or ready (to be told about a newer version). Only its own page is listened to.
    void Said(object o, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!e.Source.StartsWith(site, StringComparison.OrdinalIgnoreCase)) return;
        string m; try { m = e.TryGetWebMessageAsString(); } catch (ArgumentException) { return; }
        if (m == "quit") Close();
        else if (m == "ready") { ready = true; Tell(); }
        else if (m == "full") { full = !full; Fit(Screen.FromControl(this)); }
    }

    void Arrived(object o, CoreWebView2NavigationCompletedEventArgs e)
    {
        if (e.IsSuccess) { web.Visible = true; web.BringToFront(); web.Focus(); }
        else if (!web.Visible) words.Text = "Hearthenfell couldn't open. Close it (Alt and F4) and open it again.";
    }

    // ---- the game on this computer ----
    // The page itself comes from here, never from the site; everything else (accounts, matches) goes to the site as always.
    void Serve(object o, CoreWebView2WebResourceRequestedEventArgs e)
    {
        if (e.Request.Uri.Split('?', '#')[0] != site) return;
        showing = page; ready = false;
        e.Response = env.CreateWebResourceResponse(new MemoryStream(page), 200, "OK", "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
    }
    // The copy that was kept, or the one inside the .exe. A copy kept by this same .exe is always the newer of the two (it came from the site
    // later); one kept by another .exe may be older than what this one brought along.
    byte[] Newest()
    {
        inside = Unzip(Program.Inside("game.html.gz"));
        try
        {
            if (!File.Exists(copy)) return inside;
            byte[] had = File.ReadAllBytes(copy); if (!Whole(had)) return inside;
            if (File.Exists(mark) && File.ReadAllText(mark) == Print(inside)) { kept = true; return had; }
            return Number(had) >= Number(inside) ? had : inside;
        }
        catch (IOException) { return inside; }
        catch (UnauthorizedAccessException) { return inside; }
    }
    static Version Number(byte[] b)
    {
        const string sign = "const ARENA_VERSION = \""; string t = Encoding.UTF8.GetString(b); int i = t.IndexOf(sign, StringComparison.Ordinal); Version v;
        if (i < 0) return new Version(0, 0); i += sign.Length; int j = t.IndexOf('"', i);
        return j > i && Version.TryParse(t.Substring(i, j - i), out v) ? v : new Version(0, 0);
    }
    static string Print(byte[] b) { using (SHA256 h = SHA256.Create()) return BitConverter.ToString(h.ComputeHash(b)); }
    static bool Same(byte[] a, byte[] b) { if (a == b) return true; if (a == null || b == null || a.Length != b.Length) return false; for (int i = 0; i < a.Length; i++) if (a[i] != b[i]) return false; return true; }

    // ---- the newest one, while it's open ----
    const string AppName = "HearthenfellApp/2.0";          // (how the game knows, and which one: src/client/itch.js)
    HttpClient http;
    async void Updates()
    {
        ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072;   // TLS 1.2 (older .NET doesn't ask for it by itself)
        http = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false, AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate }) { Timeout = TimeSpan.FromSeconds(60) };
        http.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", AppName); http.DefaultRequestHeaders.TryAddWithoutValidation("Cache-Control", "no-cache");
        http.DefaultRequestHeaders.TryAddWithoutValidation("Accept", "*/*");   // (the page exactly as it was built: asked for as text/html, or without this, Cloudflare adds its visitor counter, and a change to that would look like a new version)
        NetworkChange.NetworkAddressChanged += delegate { wake.TrySetResult(true); };   // (a cable, a Wi-Fi: ask at once)
        int often = new Uri(site).IsLoopback ? 4 : 20 * 60; DateTime last = DateTime.MinValue;
        while (!IsDisposed)
        {
            if (!answers || (DateTime.UtcNow - last).TotalSeconds >= Math.Min(often, 60))   // (a computer whose network keeps changing: once a minute is plenty)
            {
                answers = await Ask(); if (IsDisposed) return;
                if (answers) { last = DateTime.UtcNow; Tell(); if (!kept) { byte[] b = page; kept = await Task.Run(() => Keep(b)); } }
            }
            wake = new TaskCompletionSource<bool>();
            await Task.WhenAny(wake.Task, Task.Delay(TimeSpan.FromSeconds(answers ? often : Math.Min(often, 10))));
            if (wake.Task.IsCompleted) await Task.Delay(1000);   // (a connection that just came up needs a moment)
        }
    }
    async Task<bool> Ask()
    {
        byte[] b;
        try { b = await Task.Run(() => http.GetAsync(site).ContinueWith(t => t.Result.StatusCode == HttpStatusCode.OK ? t.Result.Content.ReadAsByteArrayAsync() : Task.FromResult<byte[]>(null)).Unwrap()); }
        catch (Exception) { return false; }                // (no internet, or the site is down: the game goes on, and it asks again)
        if (!Whole(b)) return false;                       // (half a page, or a hotel's "log in to the Wi-Fi" page)
        if (!Same(b, page)) { page = b; kept = false; }
        return true;
    }
    // Onto the disk, in one step: the old copy stays whole until the new one takes its place. A virus scanner looking at a file that was just
    // written holds it for a moment (seen in a test: the new version was gone the next time), so it tries for about 20 seconds.
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool MoveFileEx(string from, string to, int how);
    bool Keep(byte[] b)
    {
        string part = copy + ".new", sign = Print(inside); bool there = false;
        for (int i = 0; i < 12; i++)
        {
            if (i > 0) Thread.Sleep(Math.Min(250 * i, 2500));
            try
            {
                if (!there) { Directory.CreateDirectory(folder); File.WriteAllBytes(part, b); there = MoveFileEx(part, copy, 1 | 8); }   // (1: over the old one, 8: really on the disk)
                if (there) { File.WriteAllText(mark, sign); return true; }
            }
            catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        return false;                                      // (a full disk, say: this one plays now, and it's kept the next time the site is asked)
    }
    // To the page: a newer game is here, or: the site answers (it may have started without).
    void Tell()
    {
        if (!ready || !answers || web.CoreWebView2 == null) return;
        try { web.CoreWebView2.PostWebMessageAsString(Same(page, showing) ? "online" : "new"); } catch (Exception) { }
    }
    static bool Whole(byte[] b)
    {
        if (b == null || b.Length < 200000) return false;
        return Encoding.UTF8.GetString(b, b.Length - 200, 200).Contains("</html>") && Encoding.UTF8.GetString(b).Contains("ARENA_VERSION");
    }
    static byte[] Unzip(byte[] b) { using (GZipStream z = new GZipStream(new MemoryStream(b), CompressionMode.Decompress)) using (MemoryStream m = new MemoryStream()) { z.CopyTo(m); return m.ToArray(); } }

    // The one part Windows has to load from a file.
    string Loader()
    {
        string dir = Path.Combine(folder, "bin"), file = Path.Combine(dir, "WebView2Loader.dll"); byte[] b = Program.Inside("WebView2Loader.dll");
        Directory.CreateDirectory(dir);
        if (!File.Exists(file) || new FileInfo(file).Length != b.Length) File.WriteAllBytes(file, b);
        return dir;
    }
    static void Out(string url)                            // other sites open in the person's own browser
    {
        Uri u; if (!Uri.TryCreate(url, UriKind.Absolute, out u) || (u.Scheme != "https" && u.Scheme != "http")) return;
        try { Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true }); } catch (Exception) { }
    }
}
