// HEARTHENFELL FOR WINDOWS: a window with no frame, over the whole screen, showing the game with the browser engine that's part of Windows
// (WebView2). It opens olympushunt.com/hearthenfell/, so the newest version is there every time it's opened: a change to the game needs no new
// .exe, only a change to this file does. It keeps a copy of the last version it got. No internet: that copy plays, against bots, with the same
// saved progress (it's shown under the same address). The very first time, before it has a copy, there's one inside the .exe.
//
// Built by build.ps1 (next to this file) with the C# compiler that comes with Windows, so nothing newer than C# 5 in here.
// For testing: Hearthenfell.exe --site http://127.0.0.1:8790/hearthenfell/ (this computer's own addresses only; saves go to a separate folder).

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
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
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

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
        using (Mutex one = new Mutex(true, "Hearthenfell.InspiraPixel" + (folder.EndsWith("Test") ? ".Test" : ""), out first))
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
    readonly string site, folder, copy;
    readonly WebView2 web = new WebView2();
    readonly System.Windows.Forms.Timer slow = new System.Windows.Forms.Timer();
    readonly Label words = new Label();
    static readonly Color Dark = Color.FromArgb(11, 7, 6);
    CoreWebView2Environment env;
    bool full = true, shown, offline;

    public Game(string site, string folder)
    {
        this.site = site; this.folder = folder; copy = Path.Combine(folder, "game.html");
        Text = "Hearthenfell"; BackColor = Dark; KeyPreview = true; StartPosition = FormStartPosition.Manual;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        words.Dock = DockStyle.Fill; words.TextAlign = ContentAlignment.MiddleCenter; words.ForeColor = Color.FromArgb(185, 167, 139); words.BackColor = Dark; words.Font = new Font("Segoe UI", 14f); words.Text = "";
        web.Dock = DockStyle.Fill; web.DefaultBackgroundColor = Dark; web.Visible = false;
        Controls.Add(web); Controls.Add(words);
        Fit(Screen.FromPoint(Cursor.Position));
        Shown += async delegate { await Open(); };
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
        s.UserAgent = s.UserAgent + " HearthenfellApp/1.0";  // (how the game knows: src/client/itch.js)
        s.AreDefaultContextMenusEnabled = false; s.AreBrowserAcceleratorKeysEnabled = false; s.IsStatusBarEnabled = false; s.IsZoomControlEnabled = false; s.IsPinchZoomEnabled = false; s.IsSwipeNavigationEnabled = false; s.AreDevToolsEnabled = false;
        w.WebMessageReceived += Said;
        w.NavigationStarting += delegate(object o, CoreWebView2NavigationStartingEventArgs e) { if (!e.Uri.StartsWith(site, StringComparison.OrdinalIgnoreCase)) { e.Cancel = true; Out(e.Uri); } };
        w.NewWindowRequested += delegate(object o, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; Out(e.Uri); };
        w.ContentLoading += delegate { slow.Stop(); };
        w.NavigationCompleted += Arrived;
        w.WebResourceResponseReceived += Keep;
        w.ProcessFailed += delegate(object o, CoreWebView2ProcessFailedEventArgs e) { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited || e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessUnresponsive) w.Reload(); };
        w.DocumentTitleChanged += delegate { };
        await w.AddScriptToExecuteOnDocumentCreatedAsync("addEventListener('keydown',function(e){if(e.key==='F11'||(e.key==='Enter'&&e.altKey)){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)chrome.webview.postMessage('full')}},true)");
        words.Text = "Getting the newest version…";
        slow.Interval = 9000; slow.Tick += delegate { slow.Stop(); if (!shown) { w.Stop(); Offline(); } }; slow.Start();
        w.Navigate(site);
    }

    // The game says: quit, or full (screen or window). Only its own page is listened to.
    void Said(object o, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!e.Source.StartsWith(site, StringComparison.OrdinalIgnoreCase)) return;
        string m; try { m = e.TryGetWebMessageAsString(); } catch (ArgumentException) { return; }
        if (m == "quit") Close();
        else if (m == "full") { full = !full; Fit(Screen.FromControl(this)); }
    }

    void Arrived(object o, CoreWebView2NavigationCompletedEventArgs e)
    {
        slow.Stop();
        if (e.IsSuccess) { shown = true; web.Visible = true; web.BringToFront(); web.Focus(); return; }
        if (e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled && (shown || offline)) return;
        if (!shown) Offline();
    }

    // No answer from the site: the copy from last time (or the one that came inside the .exe), under the same address, so the progress is the same.
    void Offline()
    {
        if (offline) return; offline = true;
        web.CoreWebView2.AddWebResourceRequestedFilter(site + "*", CoreWebView2WebResourceContext.Document);
        web.CoreWebView2.WebResourceRequested += delegate(object o, CoreWebView2WebResourceRequestedEventArgs e)
        {
            byte[] page = null; try { if (File.Exists(copy)) page = File.ReadAllBytes(copy); } catch (IOException) { }
            if (!Whole(page)) page = Unzip(Program.Inside("game.html.gz"));
            e.Response = env.CreateWebResourceResponse(new MemoryStream(page), 200, "OK", "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
        };
        words.Text = "No connection. Opening the copy on this PC…";
        web.CoreWebView2.Navigate(site);
    }

    // The newest version came in: keep it for a day without internet.
    async void Keep(object o, CoreWebView2WebResourceResponseReceivedEventArgs e)
    {
        if (offline || e.Request.Uri != site || e.Response.StatusCode != 200) return;
        try
        {
            byte[] page;
            using (Stream s = await e.Response.GetContentAsync()) using (MemoryStream m = new MemoryStream()) { if (s == null) return; await s.CopyToAsync(m); page = m.ToArray(); }
            if (!Whole(page)) return;
            string part = copy + ".new"; File.WriteAllBytes(part, page); if (File.Exists(copy)) File.Delete(copy); File.Move(part, copy);
        }
        catch (Exception) { }                              // (nothing kept this time: the copy from before stays)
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
