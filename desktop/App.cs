using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyProduct("Kj-OR")]
[assembly: System.Reflection.AssemblyVersion("1.0.0.0")]
sealed class Workspace : Form {
    const string Host = "kj-or.example";
    readonly WebView2 view = new WebView2();
    readonly bool check;
    [STAThread]
    static void Main(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Workspace(args.Length == 1 && args[0] == "--check"));
    }
    Workspace(bool checking) {
        check = checking;
        if (check) { Opacity = 0; ShowInTaskbar = false; Environment.ExitCode = 1; }
        Text = "Kj-OR  ·  OR agent for Keji‘s group";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Size = new Size(1250, 830);
        StartPosition = FormStartPosition.CenterScreen;
        view.Dock = DockStyle.Fill;
        Controls.Add(view);
        Shown += Boot;
    }
    async void Boot(object sender, EventArgs args) {
        try {
            string profile = check ? Path.Combine(Path.GetTempPath(), Path.GetRandomFileName()) :
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Kj-OR", "Profile");
            var env = await CoreWebView2Environment.CreateAsync(null, profile);
            await view.EnsureCoreWebView2Async(env);
            var web = view.CoreWebView2;
            web.Settings.IsPasswordAutosaveEnabled = false;
            web.Settings.IsGeneralAutofillEnabled = false;
            web.SetVirtualHostNameToFolderMapping(Host, Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"web"),
                CoreWebView2HostResourceAccessKind.DenyCors);
            web.NavigationStarting += (o,e) => {
                if (!e.Uri.StartsWith("https://" + Host + "/", StringComparison.Ordinal)) e.Cancel = true;
            };
            web.NewWindowRequested += (o,e) => {
                e.Handled = true;
                if (e.IsUserInitiated && (e.Uri == "https://agi.tongji.edu.cn/" || e.Uri == "https://hpc.tongji.edu.cn/"))
                    Process.Start(new ProcessStartInfo(e.Uri) { UseShellExecute = true });
            };
            if (check) {
                web.NavigationCompleted += async (o,e) => {
                    try {
                        if (e.IsSuccess && await web.ExecuteScriptAsync("document.getElementById('connect')?.open && !document.querySelector('.installer')") == "true") {
                            await web.ExecuteScriptAsync("window.health='pending'; const w=new Worker('./solver.js',{type:'module'}); w.onerror=()=>window.health='error';w.onmessage=e=>{window.health=e.data.error==='目标方向或常数项错误'?'ready':'error';w.terminate()};w.postMessage({})");
                            for (int i=0;i<60;i++) {
                                await System.Threading.Tasks.Task.Delay(100);
                                var result = await web.ExecuteScriptAsync("window.health");
                                if (result == "\"ready\"") { Environment.ExitCode = 0; break; }
                                if (result == "\"error\"") { Environment.ExitCode = 2; break; }
                            }
                        }
                    } finally { Close(); }
                };
            }
            web.Navigate("https://" + Host + "/index.html");
        } catch (Exception) {
            if (!check) MessageBox.Show("请检查 Microsoft Edge WebView2 运行时是否已安装，并尝试修复 Kj-OR。", "Kj-OR");
            Close();
        }
    }
}
