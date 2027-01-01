using System;
using System.Windows.Forms;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
[assembly:AssemblyTitle("词芽 LeafWords")]
[assembly:AssemblyVersion("1.4.2.0")]
class Entry {
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern IntPtr LoadLibrary(string fileName);
    public static string root;
    public static bool smoke;
    static byte[] Read(string name){using(Stream source=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))using(MemoryStream buffer=new MemoryStream()){source.CopyTo(buffer);return buffer.ToArray();}}
    [STAThread] static int Main(string[] args){
        smoke=args.Length==1&&args[0]=="--self-test";
        try{
            SetProcessDPIAware(); Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
            root=smoke?Path.Combine(Environment.CurrentDirectory,"test-profile"):Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"LeafWords");
            string binary=Path.Combine(root,"runtime-1.0");Directory.CreateDirectory(binary);
            string loader=Path.Combine(binary,"WebView2Loader.dll");if(!File.Exists(loader)) File.WriteAllBytes(loader,Read("loader"));
            if(LoadLibrary(loader)==IntPtr.Zero)throw new Exception("无法加载 WebView2 组件。");
            string content=Path.Combine(root,"content");Directory.CreateDirectory(content);File.WriteAllBytes(Path.Combine(content,"index.html"),Read("web"));
            AppDomain.CurrentDomain.AssemblyResolve+=delegate(object sender,ResolveEventArgs ev){string name=new AssemblyName(ev.Name).Name;return name=="Microsoft.Web.WebView2.Core"||name=="Microsoft.Web.WebView2.WinForms"?Assembly.Load(Read(name)):null;};
            Application.Run(new LeafForm());return Environment.ExitCode;
        }catch(Exception error){Fail(error);return 1;}
    }
    public static void Fail(Exception error){Environment.ExitCode=1;if(smoke) File.WriteAllText("selftest.log",error.ToString());else MessageBox.Show("请检查是否已安装 Microsoft Edge WebView2 运行时。\n"+error.Message,"词芽");}
}
class LeafForm:Form {
    WebView2 browser=new WebView2();
    public LeafForm(){Text="词芽 · LeafWords";Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);Size=new Size(1200,845);MinimumSize=new Size(380,530);StartPosition=FormStartPosition.CenterScreen;browser.Dock=DockStyle.Fill;Controls.Add(browser);if(Entry.smoke){Opacity=0;ShowInTaskbar=false;}Shown+=Launch;}
    async void Launch(object sender,EventArgs args){try{
        var environment=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Entry.root,"profile"));await browser.EnsureCoreWebView2Async(environment);
        var core=browser.CoreWebView2;core.Settings.AreDefaultContextMenusEnabled=false;core.Settings.IsStatusBarEnabled=false;core.SetVirtualHostNameToFolderMapping("leafwords.local",Path.Combine(Entry.root,"content"),CoreWebView2HostResourceAccessKind.DenyCors);
        string installed=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","LeafWords","LeafWords.exe");
        if(!String.Equals(Application.ExecutablePath,installed,StringComparison.OrdinalIgnoreCase))core.Settings.UserAgent+=" LeafPortable";
        if(Entry.smoke)core.NavigationCompleted+=async delegate(object source,CoreWebView2NavigationCompletedEventArgs result){try{string actual=await core.ExecuteScriptAsync("[words.length,clips.length,document.querySelector('h1').innerText,document.querySelector('dialog').open]");File.WriteAllText("selftest.log",actual);if(!actual.StartsWith("[1300,1151"))Environment.ExitCode=2;}catch(Exception error){Entry.Fail(error);}Close();};
        core.Navigate("https://leafwords.local/index.html");
    }catch(Exception error){Entry.Fail(error);Close();}}
}
