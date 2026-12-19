import os, plistlib, struct, subprocess, zipfile, io
from pathlib import Path
from PIL import Image

def build_ipa(html, output):
    staging = Path('ios-build')
    staging.mkdir(exist_ok=True)
    zig = Path('ios-tools/ziglang/zig.exe').resolve()
    if not zig.exists():
        raise RuntimeError('Install ziglang==0.13.0 in work/ios-tools')
    os.environ['ZIG_LOCAL_CACHE_DIR'] = str((staging/'cache').resolve())
    os.environ['ZIG_GLOBAL_CACHE_DIR'] = str((staging/'global').resolve())
    obj = staging / 'LeafIOS.o'
    executable = staging / 'LeafWords'
    subprocess.run([zig,'cc','-target','aarch64-ios.16.0.0','-fobjc-arc','-fno-stack-protector','-Oz','-c','LeafIOS.m','-o',obj],check=True)
    libraries = {
        '/usr/lib/libSystem.B.dylib':['dyld_stub_binder','___stack_chk_fail','___stack_chk_guard','_memcpy','_memset'],
        '/usr/lib/libobjc.A.dylib':['_objc_msgSend','_objc_retain','_objc_release','_objc_storeStrong','_objc_autoreleasePoolPush','_objc_autoreleasePoolPop','_objc_retainAutoreleasedReturnValue','_objc_claimAutoreleasedReturnValue','_objc_autoreleaseReturnValue','_objc_setProperty_nonatomic','_objc_getProperty','_objc_retainAutoreleaseReturnValue','_objc_unsafeClaimAutoreleasedReturnValue','__objc_empty_cache'],
        '/System/Library/Frameworks/Foundation.framework/Foundation':['___CFConstantStringClassReference','_OBJC_CLASS_$_NSBundle','_OBJC_METACLASS_$_NSObject'],
        '/System/Library/Frameworks/UIKit.framework/UIKit':['_UIApplicationMain','_OBJC_CLASS_$_UIResponder','_OBJC_METACLASS_$_UIResponder','_OBJC_CLASS_$_UIWindow','_OBJC_CLASS_$_UIViewController','_OBJC_CLASS_$_UIScreen'],
        '/System/Library/Frameworks/WebKit.framework/WebKit':['_OBJC_CLASS_$_WKWebView','_OBJC_CLASS_$_WKWebViewConfiguration']}
    libraries['/usr/lib/libobjc.A.dylib'].extend(['_objc_alloc','_objc_alloc_init'])
    libraries['/System/Library/Frameworks/UIKit.framework/UIKit'].append('_OBJC_CLASS_$_UIApplication')
    stubs=[]
    for name, symbols in libraries.items():
        basename=name.rsplit('/',1)[-1].split('.')[0].removeprefix('lib')
        stub=staging/('lib'+basename+'.tbd')
        stub.write_text('--- !tapi-tbd\ntbd-version: 4\ntargets: [ arm64-ios ]\ninstall-name: '+name+'\nexports:\n  - targets: [ arm64-ios ]\n    symbols: [ '+', '.join(symbols)+' ]\n...\n',encoding='ascii')
        stubs.append('-l'+basename)
    linker = Path('ios-tools/llvm/Library/bin/ld64.lld.exe').resolve()
    if not linker.is_file():
        raise RuntimeError('Install conda-forge lld 19.1.7 and dependencies in work/ios-tools/llvm')
    subprocess.run([linker, '-arch', 'arm64', '-platform_version', 'ios', '16.0', '16.0',
                    '-headerpad', '4000', '-no_adhoc_codesign', '-o', executable,
                    obj, '-L'+str(staging), *stubs], check=True)
    binary=executable.read_bytes()
    assert struct.unpack_from('<4I',binary)==(0xfeedfacf,0x100000c,0,2)
    offset=32
    commands={}
    for index in range(struct.unpack_from('<I',binary,16)[0]):
        command,size=struct.unpack_from('<II',binary,offset)
        commands[command]=binary[offset:offset+size]
        offset+=size
    assert 0x80000028 in commands
    if 0x32 in commands:
        assert struct.unpack_from('<II',commands[0x32],8)==(2,16<<16)
    else:
        assert struct.unpack_from('<I',commands[0x25],8)[0]==16<<16
    assert all(name.encode() in binary for name in libraries)
    icons={'CFBundlePrimaryIcon':{'CFBundleIconFiles':['AppIcon60x60']}}
    info={'CFBundleIdentifier':'cn.leafwords.study','CFBundleName':'LeafWords','CFBundleDisplayName':'词芽','CFBundleExecutable':'LeafWords','CFBundlePackageType':'APPL','CFBundleInfoDictionaryVersion':'6.0','CFBundleShortVersionString':'1.0.0','CFBundleVersion':'1','CFBundleDevelopmentRegion':'zh_CN','CFBundleSupportedPlatforms':['iPhoneOS'],'UIDeviceFamily':[1,2],'LSRequiresIPhoneOS':True,'MinimumOSVersion':'16.0','UIRequiredDeviceCapabilities':['arm64'],'UILaunchScreen':{},'CFBundleIcons':icons,'CFBundleIcons~ipad':{'CFBundlePrimaryIcon':{'CFBundleIconFiles':['AppIcon76x76','AppIcon83.5x83.5']}},'UISupportedInterfaceOrientations':['UIInterfaceOrientationPortrait','UIInterfaceOrientationPortraitUpsideDown','UIInterfaceOrientationLandscapeLeft','UIInterfaceOrientationLandscapeRight']}
    info.update(NSCameraUsageDescription='拍摄本题的纸笔听写答案，仅在设备上识别。',NSPhotoLibraryUsageDescription='选择本题的听写照片，仅在设备上识别。',NSMicrophoneUsageDescription='录制跟读并在设备上计算相似度。')
    prefix='Payload/LeafWords.app/'
    info.update(CFBundleShortVersionString='1.3.0',CFBundleVersion='5')
    ipa=output/'LeafWords-1.3.0.ipa'
    temp=staging/'LeafWords.ipa'
    logo=Image.open('res/drawable-nodpi/leaf.png').convert('RGBA')
    base=Image.new('RGB',logo.size,'#197455');base.paste(logo,mask=logo.getchannel('A'))
    with zipfile.ZipFile(temp,'w',zipfile.ZIP_DEFLATED) as package:
        entry=zipfile.ZipInfo(prefix+'LeafWords');entry.create_system=3;entry.external_attr=0o100755<<16
        package.writestr(entry,binary)
        package.writestr(prefix+'Info.plist',plistlib.dumps(info,fmt=plistlib.FMT_BINARY))
        package.write(html,prefix+'index.html')
        for name,width in [('60x60@2x',120),('60x60@3x',180),('76x76@2x',152),('83.5x83.5@2x',167)]:
            buffer=io.BytesIO();base.resize((width,width),Image.Resampling.LANCZOS).save(buffer,'PNG')
            package.writestr(prefix+'AppIcon'+name+'.png',buffer.getvalue())
    with zipfile.ZipFile(temp) as package:
        assert package.testzip() is None
        assert plistlib.loads(package.read(prefix+'Info.plist'))==info
        assert package.getinfo(prefix+'LeafWords').external_attr>>16==0o100755
        assert package.read(prefix+'index.html')==html.read_bytes()
    from signing_check import resign_test
    resign_test(temp,staging)
    temp.replace(ipa)
    print('Verified re-signable layout:',ipa,ipa.stat().st_size)

if __name__=='__main__':
    build_ipa(Path('../outputs/LeafWords.html'),Path('../outputs'))
