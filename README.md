# 词芽 LeafWords 1.3.0

纸笔听写每行一题，整组结束后再拍照。结果可编辑，确认交卷才会记入错题和复习进度。

先创建相邻的 `../outputs` 目录。使用 Python 3.12，安装 Pillow、lameenc，运行 `python words.py build` 生成 HTML。测试使用 Node.js、Playwright 和 Windows Edge，运行 `node test13.cjs`。

Windows 运行 `python build.py` 构建全部平台。设置 `LEAF_TOOLCHAINS` 指向含 `jdk/jdk-21.0.7+6` 和 `android-sdk`（平台 36、build-tools 36.0.0）的目录。另需 .NET Framework 4、解压至 `wv` 的 WebView2 SDK、解压至 `wix` 的 WiX 3、`ios-tools` 下的 ziglang 0.13、LLVM 19 的 `llvm/Library/bin/ld64.lld.exe` 和 `rcodesign.exe`。IPA 需另行签名；Android 升级须沿用原签名，切勿上传密钥或密码文件。

默认更新源为 Gitee 的 `LZHHenry/LeafWords` 和 GitHub 的 `LZHHenry123456/LeafWords`。可在设置 → 检查更新中单独配置。两个仓库使用相同版本标签 `v1.3.0`，将 HTML、EXE、MSI、APK、IPA 作为正式发行版附件上传。仅推送源代码不会生成更新下载链接。公开分发前请核实词表、图片和录音授权。
