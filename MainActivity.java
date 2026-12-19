package cn.leafwords.study;
import android.app.Activity;
import android.net.Uri;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.Manifest;
import android.os.Bundle;
import android.webkit.*;
import android.view.View;
import android.view.WindowInsets;
public class MainActivity extends Activity {
    private WebView browser;
    private PermissionRequest pending;
    private ValueCallback<Uri[]> picker;
    private class StudyChrome extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest req){
            String[] resources=req.getResources();
            if(pending!=null||resources.length!=1||!"file:///android_asset/index.html".equals(browser.getUrl())||!"file".equals(req.getOrigin().getScheme())){req.deny();return;}
            String permission;
            if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0]))permission=Manifest.permission.RECORD_AUDIO;
            else if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0]))permission=Manifest.permission.CAMERA;
            else {req.deny();return;}
            if(checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED){req.grant(resources);return;}
            pending=req;requestPermissions(new String[]{permission},19);
        }
        @Override public void onPermissionRequestCanceled(PermissionRequest request){if(pending==request)pending=null;}
        @Override public boolean onShowFileChooser(WebView web,ValueCallback<Uri[]> callback,FileChooserParams params){
            if(picker!=null)picker.onReceiveValue(null);
            picker=callback;
            Intent choose=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
            try{startActivityForResult(choose,18);}catch(Exception error){picker.onReceiveValue(null);picker=null;}return true;
        }
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==19&&pending!=null){if(results.length==1&&results[0]==PackageManager.PERMISSION_GRANTED)pending.grant(pending.getResources());else pending.deny();pending=null;}
    }
    @Override protected void onActivityResult(int code,int result,Intent intent){
        super.onActivityResult(code,result,intent);
        if(code==18&&picker!=null){Uri selected=result==RESULT_OK&&intent!=null?intent.getData():null;
            picker.onReceiveValue(selected!=null&&"content".equals(selected.getScheme())?new Uri[]{selected}:null);picker=null;}
    }
    @Override protected void onCreate(Bundle saved){
        super.onCreate(saved);
        browser=new WebView(this);
        browser.setBackgroundColor(0xfff6f8f3);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        setContentView(browser);
        if(android.os.Build.VERSION.SDK_INT>=35)browser.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){public WindowInsets onApplyWindowInsets(View view,WindowInsets insets){view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;}});
        WebSettings prefs=browser.getSettings();prefs.setJavaScriptEnabled(true);prefs.setDomStorageEnabled(true);prefs.setAllowFileAccess(false);prefs.setAllowContentAccess(false);prefs.setMediaPlaybackRequiresUserGesture(false);
        browser.setWebChromeClient(new StudyChrome());
        browser.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request){
                Uri url=request.getUrl();
                if("https".equals(url.getScheme()) && ("github.com".equals(url.getHost())||"gitee.com".equals(url.getHost()))){
                    try{startActivity(new Intent(Intent.ACTION_VIEW,url));}catch(android.content.ActivityNotFoundException missing){android.widget.Toast.makeText(MainActivity.this,"请安装浏览器",android.widget.Toast.LENGTH_SHORT).show();}
                }
                return true;
            }
        });
        browser.loadUrl("file:///android_asset/index.html");
    }
    @Override public void onBackPressed(){browser.evaluateJavascript("if(modal.open)modal.close();else if(session)go(screen);else if(screen!=='home')go('home');else 'exit'",new ValueCallback<String>(){ public void onReceiveValue(String value){if("\"exit\"".equals(value))finish();}});}
    @Override protected void onPause(){browser.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();browser.onResume();}
    @Override protected void onDestroy(){browser.destroy();super.onDestroy();}
}
