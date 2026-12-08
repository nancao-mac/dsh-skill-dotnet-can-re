---
name: dotnet-can-readonly
description: 逆向 .NET 写的 OEM 诊断工具，只还原「读」这一侧：字符串侦察、IL 导出、读帧与参数表复原、多帧应答解析、抓包交叉验证。用于只有 EXE、没有协议文档，但只需要读懂或复刻读取类功能的场景；写入、安全访问、工厂模式一律不在本技能范围。
whenToUse: 手上有只有 EXE 的 .NET 诊断工具，只需要还原读取类功能（读参数、读版本、读零件号、读 DTC）及其帧格式与应答解析；或已有 .trc 抓包，但缺少读请求的发送与解析逻辑。
---

# .NET 诊断工具只读逆向

把"只有 EXE"的 OEM 诊断工具还原成**读**这一侧的可实现规格：**字符串 → IL → 读帧 → 应答解析**，四步可复现。

## 这个技能不做什么

本技能只做**只读分析**，以下能力明确不在范围内，遇到时直接说明并停手，不要自行补实现：

- 任何写服务（`0x2E` 写 DID、`0x2F` 输入输出控制、`0x31` 例程、`0x2D` 按地址写、`0x3D` 按地址写数据）；
- 刷写相关（`0x34`–`0x37` 请求下载 / 传输数据 / 退出传输）；
- 安全访问解锁（`0x27`）与种子密钥流程；
- 工厂 / 工程 / 产线模式的进入与退出握手；
- 故障码清除（`0x14`）等会改变 ECU 状态的服务。

需要这些能力时，说明"超出只读分析范围"，交给具备相应授权与流程的内部途径处理。完整的读写版见 `dsh-skill-dotnet-can-re`，本包与其共享方法、不共享上述能力。

## 先判断值不值得走这条路

- 目标必须是 **.NET 程序集**（PE + CLR 头）。原生 C/C++ 或加壳程序集不适用。
- 只做互操作分析：**只读、不修改、不重打包、不二次分发**原工具。
- 有抓包（`.trc`/`.asc`）时优先看抓包，逆向只用来补"读请求发什么、应答怎么解析"。

判定命令与完整流程见 `references/method.md` 第 1 节。

## 四步流程

```powershell
python scripts\dotnet_us_strings.py "C:\path\to\tool.exe" us.txt        # 1 字符串侦察
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\il_dump.ps1 `
    -AssemblyPath "C:\path\to\tool.exe" -OutFile il.txt                # 2 导出 IL
Select-String -Path il.txt -Pattern '"读|0xA2|22 F1CB'                 # 3 定位读方法
python scripts\il_frames.py il.txt > frames.txt                        # 4 复原帧
```

- **第 1 步**给出功能名、列名、按钮名、提示语 —— `只读/可写 + 字节数` 就是字段语义。看到标"可写"的字段只做记录，不实现。
- **第 3 步**用读类功能名与读服务码（如 `0xA2`、`22`）定位发送函数，用列名（`ldstr "facBtnR"`）定位点击分发。
- **第 4 步**重放 `TPCANMsg.DATA[i] = 常量` 的 IL 模式，得到工具发出的每一帧；再按"只读"过滤出读帧。

每步的判据、常见失败与绕过方式见 `references/method.md`。

## 关键结论（不要重复踩）

1. 帧只由常量拼出来的部分能自动复原；**载荷来自用户输入的那部分要回读 IL 的转换函数**（例如 `string_to_Hex("3413")` → 字节 `34 13`，是 HEX 文本而不是十进制/BCD）——只读侧主要用于确认读请求里的参数号与长度。
2. 私有通道常常**没有 ISO-TP**：固定 8 字节、`<帧号> <服务> <len> …` 自带头长度，数据起点首帧与续帧不同。
3. ECU 会把请求帧**原样回显**在应答 ID 上，必须过滤，否则把回声当应答。
4. 读请求要落在 ECU 可应答的会话里，否则常回"空应答"，极易被误读成全 0。会话怎么进、要不要前置握手，**按你方 ECU 的官方诊断规范**执行，本技能不提供工厂模式之类的私有握手。

## 只读样例

读参数与多帧应答的完整样例（示例值：通道参数、读帧、参数表、首帧/续帧解析、`22 F1CB` 交叉验证）见 `references/readonly-case.md`，可直接当模板套到别的工具上。

## 交付物

| 文件 | 作用 |
|---|---|
| `scripts/dotnet_us_strings.py` | 导出 .NET `#US` 字符串堆 |
| `scripts/dotnet_strings.py` | 同上 + `#Strings` 标识符堆 |
| `scripts/il_dump.ps1` | IL 反汇编（PowerShell + 反射） |
| `scripts/il_frames.py` | 从 IL 复原 CAN 帧 |
| `scripts/trc_uds_decode.py` | `.trc` → ISO-TP 重组 → UDS 消息（与逆向结果交叉验证） |

脚本依赖：Python 3；`il_dump.ps1` 用 PowerShell 5.1（Win10/11 自带）。
