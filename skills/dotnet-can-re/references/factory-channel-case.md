# .NET 诊断工具逆向使用指导（含本次实战复盘）

> 目标：拿到一个只有 EXE、没有协议文档的 OEM 诊断工具时，**用可复现的流程**把它的
> CAN 帧格式、参数表、应答解析规则还原出来，并移植进自己的测试工具。
>
> 所有命令都在自己的工程目录里执行；下文的案例来自
> 一个 OEM UDS 工具的「工厂诊断测试」页，品牌与文件名已隐去。

> **示例值声明**：下文出现的帧字节、参数号、车型值与零件号均为**替换后的示例**，不代表任何真实设备的协议；方法与解析规则可直接套用到你自己的目标。

---

## 1. 适用前提与边界

| 项 | 说明 |
|---|---|
| 目标形态 | **.NET 程序集**（`PE32`/`PE32+` + CLR 头，通常 C#/WinForms 或 WPF） |
| 不适用 | 原生 C/C++（需 IDA/Ghidra 之类反汇编器）、加壳/混淆过的程序集 |
| 只读原则 | 只读取分析，**不修改、不重打包、不二次分发**原工具与其反编译内容 |
| 用途 | 仅为与自家 ECU 联调、复刻已购工具的功能而做的互操作分析；请确认你对该软件的使用授权 |

判定是否为 .NET 程序集（无需任何工具）：

```powershell
$p = "C:\path\to\tool.exe"
$b = [IO.File]::ReadAllBytes($p)
$pe = [BitConverter]::ToInt32($b, 0x3C)
$dir = $pe + 4 + 20 + 96          # PE32：可选头固定部分 96 字节
"CLR 目录 RVA = 0x{0:X}" -f [BitConverter]::ToUInt32($b, $dir + 14 * 8)
# 非 0 → 是 .NET 程序集
```

---

## 2. 工具清单

| 工具 | 作用 | 输出 |
|---|---|---|
| `tools/dotnet_us_strings.py` | 解析 PE/CLI/元数据头，导出 `#US` 用户字符串堆（**字面量**） | 每行一条字符串 |
| `tools/dotnet_strings.py` | 同上 + `#Strings` 标识符堆（类名/方法名/字段名） | 两个段落 |
| `tools/il_dump.ps1` | 反射加载程序集，把**每个方法体**解码成人可读 IL | 1~2 MB 文本 |
| `tools/il_frames.py` | 从 IL 里重放 `TPCANMsg.DATA[i] = 常量`，**复原能发出的每一帧** | 方法 → 帧列表 |

依赖：Python 3（仓库 venv 即可）、Windows PowerShell（`il_dump.ps1` 用 `Add-Type` 编译小段 C#，需 .NET Framework 4.x，Win10/11 自带）。

---

## 3. 标准流程（四步）

### 第 1 步：字符串侦察（1 分钟，先建立"词汇表"）

```powershell
python tools\dotnet_us_strings.py "C:\...\VendorTool.exe" us.txt
python tools\dotnet_strings.py   "C:\...\VendorTool.exe" all.txt
```

```powershell
# 找功能名、提示语、列名、按钮名
Select-String -Path us.txt -Pattern "车辆类型|零件号|工厂|读|写" | Select-Object -First 30
```

本次拿到的关键信息（`#US` 共 1101 条）：

```
'车辆类型（veh_type）'  '2'  '可写'
'零件号（part num）'    '21' '只读'
'读车辆类型'  '读零件号'  '工厂诊断测试'
'tpFactoryDiag'  'dgvFacDiag'  'facBtnR'  'facBtnW'  'facReadData'  'facDataType'
'已进入工厂测试模式!'  '已退出工厂测试模式!'
'友情提示  :当前行输入的字符长度小于最大长度，剩余填充默认值0x00! 请谨慎填写'
```

**要点**：`可写/只读 + 字节数` 直接给出字段语义；`facBtnR`/`facBtnW` 是 `DataGridViewButtonColumn` 的
`Name`，IL 里会用 `ldstr "facBtnR"` 比较列名 —— 这是定位"读/写按钮点击处理函数"的路标。

### 第 2 步：导出 IL（约 10 秒）

```powershell
# 系统默认禁止运行脚本，必须用 Bypass 调起
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\il_dump.ps1 `
    -AssemblyPath "C:\...\VendorTool.exe" -OutFile il.txt
```

`il_dump.ps1` 做的事：

1. `Assembly.LoadFrom` 载入（**只反射、不执行业务代码**）；
2. 遍历所有类型/方法，`GetMethodBody().GetILAsByteArray()` 取 IL；
3. 用 `typeof(OpCodes)` 反射建 opcode 表（免手写指令表），按 `OperandType` 决定操作数宽度；
4. `ldstr`/`call`/`ldfld`/`ldtoken` 等操作数用 `Module.ResolveString/ResolveMethod/...` 还原成可读文本；
5. 输出形如：

```
### Form1::FacDiag_ReadData_Send
  IL_0000: nop
  IL_0085: ldarg.0
  IL_0086: ldflda       Form1::ManualSendMsg
  IL_008B: ldfld        TPCANMsg::DATA
  IL_0090: ldc.i4.0
  IL_0091: ldc.i4.s     0x11 (17)
  IL_0093: stelem.i1
```

### 第 3 步：定位关键方法

```powershell
# 3.1 谁引用了功能名 → 找到读数据发送函数
Select-String -Path il.txt -Pattern "读车辆类型"        # → FacDiag_ReadData_Send
# 3.2 谁引用了按钮列名 → 找到点击分发
Select-String -Path il.txt -Pattern '"facBtnR"'        # → dgvFacDiag_CellContentClick
# 3.3 谁写了 0xA1（写服务）→ 找到写分支
Select-String -Path il.txt -Pattern "0xA1"             # → dgvFacDiag_CellContentClick / ProcessMessage
# 3.4 进出工厂模式
Select-String -Path il.txt -Pattern "btnEnterFacDiag|btnExitFacDiag"
```

### 第 4 步：复原协议帧（最省事的一步）

手工读 IL 拼字节很容易错，直接让脚本重放：

```powershell
python tools\il_frames.py il.txt > frames.txt
```

它识别下面这种"逐字节赋值"模式，并按方法把帧还原成十六进制：

```
ldarg.0 / ldflda Form1::ManualSendMsg / ldfld TPCANMsg::DATA
ldc.i4  <下标>
ldc.i4  <值>
stelem.i1
```

本次输出（节选，完整见 `frames.txt`）：

```
=== Form1::FacDiag_ReadData_Send
    [5]  11 A2 02 03 A1        ← 读车辆类型
    [5]  11 A2 02 03 A2        ← 读零件号
    [5]  11 A2 02 03 A3        ← 读第二个代码
    ...
=== Form1::btnEnterFacDiag_Click
    [8]  AA BB CC DD EE FF 00 11     ← 进入工厂测试模式
=== Form1::btnExitFacDiag_Click
    [8]  11 00 FF EE DD CC BB AA     ← 退出工厂测试模式
```

**写**帧的载荷来自用户输入，所以只有帧头是常量。回到 `dgvFacDiag_CellContentClick`
的写分支可以看到它如何拼帧：

```csharp
packet_buf[0] = 0x03;  packet_buf[1] = 0x17;          // 参数号
memcpy(packet_buf, 2, data, 0, 2);                    // 2 字节值
send_packet_data(0xA1, packet_buf, 4);                // → 11 A1 04 03 A1 v0 v1 00
```

而值的编码来自 `string_to_Hex("3413") → 34 13`（**HEX 文本**，不是十进制、不是 BCD）。
同理零件号是 ASCII（`Encoding.UTF8.GetBytes`）。

---

## 4. 本次逆向结果（可直接对照实现）

### 4.1 通道

| 项 | 值 |
|---|---|
| 请求 / 应答 ID | `0x700` / `0x701` |
| 链路层 | **无 ISO-TP**，固定 8 字节经典 CAN 帧 |
| 请求格式 | `11 <服务> <len> <载荷…> 00…` |
| 应答格式 | `<帧号> <服务> <len> <seq> <id_hi> <id_lo> <数据…>` |

### 4.2 服务与帧

| 动作 | 帧（8 字节） |
|---|---|
| 进入工厂模式 | `AA BB CC DD EE FF 00 11` |
| 退出工厂模式 | `11 00 FF EE DD CC BB AA` |
| 读参数 | `11 A2 02 <id_hi> <id_lo> 00 00 00` |
| 写参数 | `11 A1 04 <id_hi> <id_lo> <b0> <b1> 00` |

### 4.3 参数表（读分支顺序即可）

| 参数 | 含义 | 长度/编码 |
|---|---|---|
| `0x03A1` | 车辆类型 veh_type | 2 字节，界面按 **HEX**（`34 12` → “3412”） |
| `0x03A2` | 零件号 part num | 21 字节 ASCII（`20250101`） |
| `0x03A3` | 第二个代码 | ASCII |
| `0x03B3` | 五菱定义软件版本 | ASCII |
| `0x03A4` `0x03A5` `0x03A6` `0x03A7` `0x03A8` `0x03A9` `0x03AA` `0x03AB` `0x03AC` `0x03AD` `0x03AE` `0x03AF` `0x03B0` `0x03B1` `0x03B2` | 其余条目（硬件/软件版本、PDSN、供应商代码、VIN 等） | 见字符串堆里的字节数 |

### 4.4 应答解析（关键，极易搞错）

```
首帧: 11 A2 05 00 03 A1 34 12
      └┬┘ └┬┘ └┬┘ └┬┘ └──┬──┘ └─┬─┘
      帧号 服务 len seq  id    数据(2 字节 → "3412")
       len = 3 + 数据长度，数据从**第 6 字节**开始
续帧: 32 A2 32 35 30 31 30 31     数据从**第 2 字节**开始（无 seq/id 头）
```

零件号多帧实测：

```
31 A2 0D 00 03 A2 32 30 | 32 A2 32 35 30 31 30 31 | 33 A2 00 00 00 00 00 00
→ body = 00 03 A2 + "20250101"
```

### 4.5 实测流程（数值为示例）

| 步骤 | 帧 | 结果 |
|---|---|---|
| 进入工厂模式 | `AA BB CC DD EE FF 00 11` | 回显 |
| 读车型 | `11 A2 02 03 A1 …` | `11 A2 05 00 03 A1 34 12` → **3412** |
| 读零件号 | `11 A2 02 03 A2 …` | `…32 30 / 32 35 30 31 30 31…` → **20250101** |
| 标准 UDS 交叉验证 | `22 F1CB` | `62 F1 CB 01 34 A4 C5` = **20250101** ✓ 同一零件号 |
| 写车型 | `11 A1 04 03 A1 34 13 00` | 首次无应答，重试 → `11 A1 01 …` |
| 回读车型 | `11 A2 02 03 A1 …` | `…34 13` → **3413** ✓ |
| 回读零件号 | `11 A2 02 03 A2 …` | `…32 35 30 32 30 32…` → **20250202** ✓ 随车型变化 |

结论：**车型→零件号由 ECU 内部换算**，工具只需写 `0x03A1` 再读 `0x03A2`/`F1CB` 验证。

---

## 5. 移植到本项目

| 位置 | 内容 |
|---|---|
| `src/vehicle_config.py` | 2 字节编解码、C101 配置字字段表（`ADC_ID_TIP.txt` 的 30 个字段） |
| `gui_uds.py` | 私有通道实现：`_factory_send_raw` / `_factory_exchange` / `_factory_payload` / `factory_enter_mode` / `factory_exit_mode` / `factory_read_vehicle_type` / `factory_write_vehicle_type`；常量 `FACTORY_*` |
| `gui_uds_factory.py` | 「工厂诊断测试」窗口：`当前值` + `结果解读`（深底白字）+ `工厂流程表`（5 步：进入工厂模式 → 解锁 → 读取 → 写入 → 退出，每步一行按钮/报文/状态）+ `F1CB 零件号` 行 + `诊断记录` |
| `tests/test_factory_veh_type.py` | 用**真实抓包帧**做回放断言（帧字节级） |

移植时踩过并已修复的坑（照抄结论可少走弯路）：

1. **必须先进入工厂模式**，否则 ECU 回 `11 A2 01 06` 这种"空应答"，被误读成全 0；
2. 应答要用 **`len-3` + 首帧第 6 字节 / 续帧第 2 字节** 的规则取数据，不能固定偏移；
3. **过滤自身回声**：ECU 会在 `0x701` 原样回显请求帧，要丢弃；
4. **写要重试**：ECU 偶尔吞掉第一帧（等 0.4 s 重发，最多 3 次）；
5. 写成功后**自动回读** `0x03A1` + `0x03A2`，界面值只认 ECU 应答，不认本地缓存；
6. 车辆类型输入是 **HEX**（`3413` → 字节 `34 13`），不是十进制。

---

### 5.1 界面与逆向结果的对应关系

打开 UDS 页 →「诊断服务」最后一行「工厂诊断测试…」，窗口从上到下就是逆向出来的执行顺序：

| 表格行 | 按钮 | 报文（列中直接标出） | 逆向来源 |
|---|---|---|---|
| 1 进入工厂模式 | 进入工厂模式 | `AA BB CC DD EE FF 00 11` | `btnEnterFacDiag_Click` |
| 2 解锁（安全访问） | 解锁（安全访问 27） | `10 60 → 10 02/03 → 27 01/02` | `btnEnterFacDiag_Click` + `service_27_*` |
| 3 读取车辆类型 + 零件号 | 读取车辆类型 / 零件号 | `11 A2 02 03 A1 …` / `11 A2 02 03 A2 …` | `FacDiag_ReadData_Send` case 0/1 |
| 4 写入车辆类型 | 写入车辆类型（右侧输入框填 4 位 HEX） | `11 A1 04 03 A1 <b0> <b1> 00` | `dgvFacDiag_CellContentClick` 写分支 |
| 5 退出工厂模式 | 退出工厂模式 | `11 00 FF EE DD CC BB AA` | `btnExitFacDiag_Click` |
| （附加） | 读取零件号 F1CB | 标准 UDS `22 F1CB` | 与 `0x03A2` 同一数值，用于交叉验证 |

“状态”列会实时变成 `✔ 3412` / `✗ 失败`；「诊断记录」逐行输出 `700 … → 701 …`，方便与抓包对照。

## 6. 复用清单（换个工具照着做）

```powershell
# 0) 准备
$exe = "C:\path\to\VendorTool.exe"
$out = "C:\work\re"
New-Item -ItemType Directory -Force $out | Out-Null

# 1) 字符串（找功能名/列名/按钮名/提示语）
python tools\dotnet_us_strings.py $exe "$out\us.txt"
python tools\dotnet_strings.py   $exe "$out\all.txt"

# 2) IL
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\il_dump.ps1 `
    -AssemblyPath $exe -OutFile "$out\il.txt"

# 3) 帧复原
python tools\il_frames.py "$out\il.txt" > "$out\frames.txt"

# 4) 定位
Select-String -Path "$out\il.txt" -Pattern 'ldstr\s+"(读|写|发送|进入)' | Select-Object -First 40
Select-String -Path "$out\frames.txt" -Pattern '^\s+\[8\]' | Select-Object -First 60
```

再配合仓库里已有的抓包工具做交叉验证：

```powershell
# 若需确认线上真实帧，可用本项目自带解码器看 .trc
python tools\trc_uds_decode.py "C:\Users\...\Trace1130.trc" --did F1CB
```

---

## 7. 常见问题

| 现象 | 原因 / 处理 |
|---|---|
| `Add-Type` 报语法错误 | `il_dump.ps1` 是 PS 脚本，用 `powershell -ExecutionPolicy Bypass -File` 调，别直接双击 |
| `GetTypes()` 抛 `ReflectionTypeLoadException` | 依赖 DLL 不在同目录；脚本已回退为"能加载的类型都列"，缺失类型的 IL 可跳过 |
| `#US` 解析出 0 条 | 压缩长度前缀处理错（0x80/0xC0/0xE0 三档）；用仓库里的实现即可 |
| IL 里看不到字节常量 | 帧是运行时拼的（来自用户输入/DLL）；找 `packet_buf`、`memcpy`、`send_packet_data` 一类调用即可还原帧头 |
| 帧拼出来了但设备不响应 | 少了一步前置握手（如进入工厂模式）、CAN-ID 或波特率不对、或 ECU 需要先解锁 |
| `0x701` 收到的和发出去的一样 | 那是 ECU 回显，不是应答；要过滤 |

---

## 8. 交付物索引

| 文件 | 说明 |
|---|---|
| `tools/dotnet_us_strings.py` | `#US` 字符串堆导出器 |
| `tools/dotnet_strings.py` | 字符串 + 标识符导出器（复用上者的解析） |
| `tools/il_dump.ps1` | IL 反汇编器（PowerShell + 反射） |
| `tools/il_frames.py` | 从 IL 复原 CAN 帧 |
| `tools/trc_uds_decode.py` | PCAN `.trc` → ISO-TP 重组 → UDS 消息（交叉验证用） |
| `docs/REVERSE_ENGINEERING.md` | 本文件 |
