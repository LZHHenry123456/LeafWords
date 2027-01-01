# 词芽 LeafWords 1.4.3

纸笔听写整组结束后，系统拍照或选择整页图片。可乱序写，单词留空、短语独占一行。先定位浅色纸面上的文字区域，过滤空白、彩色背景和汉字，再分离笔迹并对齐字母，使用离线 OCR；低把握或缺答时请核对后再交卷，可切换分字英文模型。

离线模型：安装 NumPy 和 Pillow 后运行 `python train_hand.py 数据集根目录`，从两个英语目录读取标注和原图，排除镜像、标点和数字，保留每类两张 EMNIST 真人字母用于验证。模型不含汉字识别，连笔和真人小写仍有局限。结果可编辑，确认交卷才会记入错题和复习进度。

先创建相邻的 `../outputs` 目录。使用 Python 3.12，安装 Pillow、lameenc，运行 `python words.py build` 生成 HTML。测试使用 Node.js、Playwright 和 Windows Edge，运行 `node test13.cjs` 和 `node test-regions.cjs`。中文检测使用 Tesseract tessdata_fast 的 chi_sim.traineddata（解压 SHA-256：a5fcb6f0db1e1d6d8522f39db4e848f05984669172e584e8d76b6b3141e1f730）。

Windows 运行 `python build.py` 构建全部平台。设置 `LEAF_TOOLCHAINS` 指向含 `jdk/jdk-21.0.7+6` 和 `android-sdk`（平台 36、build-tools 36.0.0）的目录。另需 .NET Framework 4、解压至 `wv` 的 WebView2 SDK、解压至 `wix` 的 WiX 3、`ios-tools` 下的 ziglang 0.13、LLVM 19 的 `llvm/Library/bin/ld64.lld.exe` 和 `rcodesign.exe`。IPA 需另行签名；Android 升级须沿用原签名，切勿上传密钥或密码文件。

默认更新源为 Gitee 的 `LZHHenry/LeafWords` 和 GitHub 的 `LZHHenry123456/LeafWords`。在设置 → 检查更新中，点“发布源”切换官方来源，不支持自定义地址。发现新版会请求下载对应设备的文件，点“更多”可选其他格式。安装需按系统提示操作，IPA 仍需自行签名。两个仓库使用相同版本标签 `v1.4.3`，将 HTML、EXE、MSI、APK、IPA 作为正式发行版附件上传。仅推送源代码不会生成更新下载链接。公开分发前请核实词表、图片和录音授权。
