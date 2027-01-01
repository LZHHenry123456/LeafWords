package cn.leafwords.study;
import android.app.Activity;
import android.net.Uri;
import android.content.Intent;
import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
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
    private static final Uri PHOTO=Uri.parse("content://cn.leafwords.study.capture/answer.jpg");
    private File photo(){return new File(getCacheDir(),"answer.jpg");}
    public static class CaptureProvider extends ContentProvider {
        private File file(){return new File(getContext().getCacheDir(),"answer.jpg");}
        @Override public boolean onCreate(){return true;}
        @Override public String getType(Uri uri){return PHOTO.equals(uri)?"image/jpeg":null;}
        @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException {
            if(!PHOTO.equals(uri))throw new FileNotFoundException();
            return ParcelFileDescriptor.open(file(),ParcelFileDescriptor.parseMode(mode));
        }
        @Override public Cursor query(Uri uri,String[] projection,String selection,String[] args,String order){
            if(!PHOTO.equals(uri))return null;
            String[] fields=projection!=null?projection:new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
            MatrixCursor cursor=new MatrixCursor(fields);
            MatrixCursor.RowBuilder row=cursor.newRow();
            for(String field:fields){
                if(OpenableColumns.DISPLAY_NAME.equals(field))row.add("answer.jpg");
                else if(OpenableColumns.SIZE.equals(field))row.add(file().length());
                else row.add(null);
            }
            return cursor;
        }
        @Override public int delete(Uri uri,String selection,String[] args){return 0;}
        @Override public Uri insert(Uri uri,ContentValues values){throw new UnsupportedOperationException();}
        @Override public int update(Uri uri,ContentValues values,String selection,String[] args){return 0;}
    }
    private class StudyChrome extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest req){
            String[] resources=req.getResources();
            if(pending!=null||resources.length!=1||!"file:///android_asset/index.html".equals(browser.getUrl())||!"file".equals(req.getOrigin().getScheme())){req.deny();return;}
            String permission;
            if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0]))permission=Manifest.permission.RECORD_AUDIO;
            else {req.deny();return;}
            if(checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED){req.grant(resources);return;}
            pending=req;requestPermissions(new String[]{permission},19);
        }
        @Override public void onPermissionRequestCanceled(PermissionRequest request){if(pending==request)pending=null;}
        @Override public boolean onShowFileChooser(WebView web,ValueCallback<Uri[]> callback,FileChooserParams params){
            if(picker!=null||!"file:///android_asset/index.html".equals(web.getUrl())){callback.onReceiveValue(null);return true;}
            if(params.isCaptureEnabled()){
                photo().delete();
                Intent camera=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,PHOTO);
                camera.setClipData(android.content.ClipData.newRawUri("answer",PHOTO));
                camera.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
                picker=callback;
                try{startActivityForResult(camera,20);return true;}
                catch(android.content.ActivityNotFoundException|SecurityException unavailable){
                    android.widget.Toast.makeText(MainActivity.this,"无法打开系统相机，请选择照片",android.widget.Toast.LENGTH_SHORT).show();
                }
            }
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
        if(code==20){
            revokeUriPermission(PHOTO,Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
            boolean ready=result==RESULT_OK&&photo().length()>0;
            if(!ready)photo().delete();
            if(picker!=null){picker.onReceiveValue(ready?new Uri[]{PHOTO}:null);picker=null;}
        }
        if(code==18&&picker!=null){Uri selected=result==RESULT_OK&&intent!=null?intent.getData():null;
            picker.onReceiveValue(selected!=null&&"content".equals(selected.getScheme())?new Uri[]{selected}:null);picker=null;}
    }
    @Override protected void onCreate(Bundle saved){
        super.onCreate(saved);
        if(saved==null)photo().delete();
        browser=new WebView(this);
        browser.setBackgroundColor(0xfff6f8f3);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        setContentView(browser);
        if(android.os.Build.VERSION.SDK_INT>=35)browser.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){public WindowInsets onApplyWindowInsets(View view,WindowInsets insets){view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;}});
        WebSettings prefs=browser.getSettings();prefs.setJavaScriptEnabled(true);prefs.setJavaScriptCanOpenWindowsAutomatically(true);prefs.setDomStorageEnabled(true);prefs.setAllowFileAccess(false);prefs.setAllowContentAccess(false);prefs.setMediaPlaybackRequiresUserGesture(false);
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
    @Override protected void onDestroy(){if(isFinishing())photo().delete();browser.destroy();super.onDestroy();}
}
