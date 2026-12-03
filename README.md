# CAN 工具逆向 · dotnet-can-re

一个 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）插件：**给 Harness 增加一个技能，把只有 EXE 的 .NET CAN/UDS 诊断工具还原成可实现的帧格式。**

装上之后，左边栏多一个「CAN 工具逆向」页；同时在会话里多一个同名技能 `dotnet-can-re`。

## 它解决什么

OEM 诊断工具常常只给一个 EXE：私有 CAN 通道、专有参数号、没有协议文档。凭界面点几下猜不出“到底发了什么帧”，凭抓包又看不出“什么时候该发”。这个插件给出一条可复现的路径：

**字符串侦察 → 导出 IL → 定位方法 → 复原帧**

四步都有现成脚本，输出是可读的十六进制帧，最后与 `.trc` 抓包交叉验证。

## 安装

```bash
dsh plugin --profile desktop add dsh-skill-dotnet-can-re
```

或在 DSH 里 **插件 → 添加插件**，填入包名 `dsh-skill-dotnet-can-re`。

## 使用

技能会被自动加载，也可以显式唤起：

```
/dotnet-can-re 用 C:\path\to\Vendor.exe 还原它读零件号的帧，并移植到我的工具
```

加载后可用 `scripts/` 下的四个命令：

| 脚本 | 作用 |
|---|---|
| `dotnet_us_strings.py` | 导出 .NET `#US` 字符串堆（功能名、列名、按钮名、字段长度） |
| `dotnet_strings.py` | 同上 + `#Strings` 标识符堆 |
| `il_dump.ps1` | IL 反汇编（PowerShell + 反射，需 `-ExecutionPolicy Bypass`） |
| `il_frames.py` | 从 IL 复原 CAN 帧 |
| `trc_uds_decode.py` | `.trc` → ISO-TP 重组 → UDS 消息，与逆向结果交叉验证 |

典型流程：

```powershell
python scripts\dotnet_us_strings.py "C:\path\to\tool.exe" us.txt
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\il_dump.ps1 `
    -AssemblyPath "C:\path\to\tool.exe" -OutFile il.txt
Select-String -Path il.txt -Pattern '"facBtnR"|读车辆类型'
python scripts\il_frames.py il.txt > frames.txt
```

## 插件里有什么

- `skills/dotnet-can-re/SKILL.md` —— 技能入口：四步流程 + 五条易踩的坑
- `skills/dotnet-can-re/references/method.md` —— 判定、定位技巧、帧复原、排错表、移植检查表
- `skills/dotnet-can-re/references/factory-channel-case.md` —— 某 OEM 工具的工厂通道完整复盘（进入/退出握手、`0x0317` 车辆类型、`0x0312` 零件号、多帧应答解析、实机验证）
- `index.js` —— Host 半：把技能注册进 Harness 的 skill registry
- `client.js` —— Client 半：侧边栏页面

## 适用与限制

- 只适合 **.NET 程序集**（PE + CLR 头）；原生 C/C++ 或加壳程序集需要 IDA/Ghidra 一类工具；
- 载荷来自用户输入时（写操作的具体数值），常量只给出帧头，仍需阅读 IL 里的转换函数确定编码；
- 私有通道（非 ISO-TP）的帧只能按字节在 `.trc` 里搜索，脚本不会自动重组；
- 仅用于**互操作分析**：只读原工具，不修改、不重打包、不二次分发。

## 开发

```bash
# 校验包清单与补丁
python tools/validate_bundle.py

# 离线预览插件注册的技能（用 DSH 自带 Electron 的 Node 模式）
ELECTRON_RUN_AS_NODE=1 "<DeepSeek Harness.exe>" tools/preview_bundle.mjs
```

## 许可证

[MIT](LICENSE)
