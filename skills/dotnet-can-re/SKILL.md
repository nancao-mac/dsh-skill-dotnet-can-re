---
name: dotnet-can-re
description: 逆向 .NET 写的 OEM 诊断工具（某 OEM/车厂 UDS 上位机等），还原其 CAN/UDS 帧格式与参数表，并移植进自家工具。当需要弄清某个只有 EXE 的诊断工具"到底发了什么帧"、复刻其功能、或解析它自有的私有协议时使用。
whenToUse: 手上有只有 EXE 没有协议文档的诊断工具（.NET 程序集），需要复刻其读写、工厂模式、专有参数等功能；或者已有 .trc 抓包但缺少对应发送逻辑。
---

# .NET 诊断工具逆向

把"只有 EXE"的 OEM 诊断工具还原成可实现的协议规格：**字符串 → IL → 帧**，四步可复现。

## 先判断值不值得走这条路

- 目标必须是 **.NET 程序集**（PE + CLR 头）。原生 C/C++ 或加壳程序集不适用。
- 只做互操作分析：**只读、不修改、不重打包、不二次分发**原工具。
- 有抓包（`.trc`/`.asc`）时优先看抓包，逆向只用来补"发什么、怎么解析"。

判定命令与完整流程见 `references/method.md` 第 1 节。

## 四步流程

```powershell
python scripts\dotnet_us_strings.py "C:\path\to\tool.exe" us.txt        # 1 字符串侦察
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\il_dump.ps1 `
    -AssemblyPath "C:\path\to\tool.exe" -OutFile il.txt                # 2 导出 IL
Select-String -Path il.txt -Pattern '"facBtnR"|读车辆类型'              # 3 定位方法
python scripts\il_frames.py il.txt > frames.txt                        # 4 复原帧
```

- **第 1 步**给出功能名、列名、按钮名、提示语 —— `可写/只读 + 字节数` 就是字段语义。
- **第 3 步**用列名/按钮名（`ldstr "facBtnR"`）定位点击分发，用 `0xA1`/`0x2E` 之类服务码定位写分支。
- **第 4 步**重放 `TPCANMsg.DATA[i] = 常量` 的 IL 模式，直接得到工具能发出的每一帧。

每步的判据、常见失败与绕过方式见 `references/method.md`。

## 关键结论（不要重复踩）

1. 帧只由常量拼出来的部分能自动复原；**载荷来自用户输入的那部分要回读 IL 的转换函数**（例如 `string_to_Hex("3413")` → 字节 `34 13`，是 HEX 文本而不是十进制/BCD）。
2. 私有通道常常**没有 ISO-TP**：固定 8 字节、`<帧号> <服务> <len> …` 自带头长度，数据起点首帧与续帧不同。
3. ECU 会把请求帧**原样回显**在应答 ID 上，必须过滤，否则把回声当应答。
4. 少一步前置握手（进入工厂模式/扩展会话）时，ECU 往往回"空应答"，极易被误读成全 0。
5. 写入偶发无应答是常态，**写要重试**、写完**回读校验**。

## 实战复盘

完整案例（某 OEM `VendorTool` 的工厂通道：进入/退出握手、`0x03A1` 车辆类型、`0x03A2` 零件号、多帧应答解析、实机验证日志）见 `references/factory-channel-case.md`，可直接当模板套到别的工具上。

## 交付物

| 文件 | 作用 |
|---|---|
| `scripts/dotnet_us_strings.py` | 导出 .NET `#US` 字符串堆 |
| `scripts/dotnet_strings.py` | 同上 + `#Strings` 标识符堆 |
| `scripts/il_dump.ps1` | IL 反汇编（PowerShell + 反射，需 `-ExecutionPolicy Bypass`） |
| `scripts/il_frames.py` | 从 IL 复原 CAN 帧 |
| `scripts/trc_uds_decode.py` | `.trc` → ISO-TP 重组 → UDS 消息（与逆向结果交叉验证） |

脚本依赖：Python 3；`il_dump.ps1` 用 PowerShell 5.1（Win10/11 自带）。
