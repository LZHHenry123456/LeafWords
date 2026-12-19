from pathlib import Path
import subprocess,os,zipfile,secrets,shutil
def run(*args):
    subprocess.run([str(arg) for arg in args],check=True)
tools=Path(os.environ.get('LEAF_TOOLCHAINS','toolchains'))
jdk=tools/'jdk/jdk-21.0.7+6/bin'; sdk=tools/'android-sdk';build=sdk/'build-tools/36.0.0'; android=sdk/'platforms/android-36/android.jar'
output=Path('../outputs'); apk=output/'LeafWords.apk'; html=output/'LeafWords.html';exe=output/'LeafWords.exe'
for folder in ('classes','dex','assets','res/drawable-nodpi'):Path(folder).mkdir(parents=True,exist_ok=True)
from PIL import Image,ImageDraw
image=Image.new('RGBA',(528,528));draw=ImageDraw.Draw(image);draw.rounded_rectangle((0,0,527,527),radius=160,fill='#197455')
def shape(points,color):draw.polygon([(round(left*12),round(top*12)) for left,top in points],fill=color)
shape([(21,35),(19,29),(15,25),(8,23),(8,12),(14,14),(19,18),(22,25),(24,18),(29,11),(36,8),(36,15),(33,21),(25,26),(24,35)],'#deff94');shape([(8,26),(15,28),(22,35),(29,28),(36,26),(36,31),(28,33),(22,38),(16,33),(8,31)],'white');image.resize((192,192),Image.Resampling.LANCZOS).save('res/drawable-nodpi/leaf.png');image.save('leaf.ico',sizes=[(size,size) for size in (16,32,48,64,128,256)])
lib=Path('wv/lib/net462'); dlls=['Microsoft.Web.WebView2.Core','Microsoft.Web.WebView2.WinForms']
run(Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe','/nologo','/codepage:65001','/target:winexe','/platform:x64','/optimize+','/win32icon:leaf.ico','/out:'+str(exe),'/resource:'+str(html)+',web','/resource:wv/runtimes/win-x64/native/WebView2Loader.dll,loader',*['/reference:'+str(lib/(dll+'.dll')) for dll in dlls],*['/resource:'+str(lib/(dll+'.dll'))+','+dll for dll in dlls],'Leaf.cs')
print('Desktop built')
shutil.copyfile(html,'assets/index.html')
run(jdk/'javac.exe','-encoding','UTF-8','-source','8','-target','8','-bootclasspath',android,'-d','classes','MainActivity.java')
run(jdk/'java.exe','-cp',build/'lib/d8.jar','com.android.tools.r8.D8','--min-api','26','--lib',android,'--output','dex',*Path('classes').rglob('*.class'))
run(build/'aapt2.exe','compile','--dir','res','-o','resources.zip')
run(build/'aapt2.exe','link','-o','unsigned.apk','-I',android,'--manifest','AndroidManifest.xml','-A','assets','resources.zip')
with zipfile.ZipFile('unsigned.apk','a') as package:package.write('dex/classes.dex','classes.dex')
run(build/'zipalign.exe','-f','4','unsigned.apk','aligned.apk')
keyfile=Path('leafwords.p12');password=Path('signing.local');
if not keyfile.exists():
    password.write_text(secrets.token_urlsafe(28),encoding='ascii');os.environ['LEAF_SIGNING']=password.read_text()
    run(jdk/'keytool.exe','-genkeypair','-storetype','PKCS12','-keystore',keyfile,'-alias','leafwords','-storepass:env','LEAF_SIGNING','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=LeafWords, O=LeafWords')
os.environ['LEAF_SIGNING']=password.read_text();signer=[jdk/'java.exe','-jar',build/'lib/apksigner.jar'];run(*signer,'sign','--v4-signing-enabled','false','--ks',keyfile,'--ks-pass','env:LEAF_SIGNING','--out',apk,'aligned.apk');run(*signer,'verify','--verbose',apk);run(build/'zipalign.exe','-c','4',apk)
with zipfile.ZipFile(apk) as package:assert package.read('assets/index.html')==html.read_bytes() and len(package.read('classes.dex'))>2000
print('Android verified')
from ios import build_ipa
build_ipa(html,output)
if list(Path('wix').rglob('candle.exe')):
    wix=next(Path('wix').rglob('candle.exe')).parent
    run(wix/'candle.exe','-nologo','-arch','x64','installer.wxs');run(wix/'light.exe','-nologo','-sval','-spdb','-out',output/'LeafWords-Setup.msi','installer.wixobj')
