# Starts a program on a desktop of its own that nobody sees (a test must not cover the screen while somebody uses the computer), waits for it to end.
param([string]$Exe, [string]$Line)
Add-Type @'
using System; using System.Runtime.InteropServices;
public class H {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct SI { public int cb; public string a, desk, title; public int x, y, w, h, cx, cy, f, fl; public short sw, r2; public IntPtr r3, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] public struct PI { public IntPtr p, t; public int pid, tid; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktop(string n, IntPtr d, IntPtr m, int f, uint a, IntPtr s);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app, string cmd, IntPtr a, IntPtr b, bool inh, int fl, IntPtr env, string dir, ref SI si, out PI pi);
  [DllImport("kernel32.dll")] static extern int WaitForSingleObject(IntPtr h, int ms);
  public static int Run(string exe, string line) {
    IntPtr d = CreateDesktop("HearthenfellTest", IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero); if (d == IntPtr.Zero) throw new System.ComponentModel.Win32Exception();
    SI si = new SI(); si.cb = Marshal.SizeOf(typeof(SI)); si.desk = "winsta0\\HearthenfellTest"; PI pi;
    if (!CreateProcess(exe, "\"" + exe + "\" " + line, IntPtr.Zero, IntPtr.Zero, false, 0, IntPtr.Zero, null, ref si, out pi)) throw new System.ComponentModel.Win32Exception();
    Console.WriteLine("pid " + pi.pid); Console.Out.Flush(); WaitForSingleObject(pi.p, -1); return 0;
  }
}
'@
[void][H]::Run($Exe, $Line)
