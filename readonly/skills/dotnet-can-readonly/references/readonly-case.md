# 只读逆向样例（含本次实战复盘）

> 目标：拿到一个只有 EXE、没有协议文档的 OEM 诊断工具时，用可复现的流程把它的
> **读**这一侧还原出来：CAN 帧格式、只读参数表、多帧应答解析规则，并移植进自己的测试工具。
>
> 所有命令都在自己的工程目录里执行；案例来自一个 OEM UDS 工具的「工厂诊断测试」页，
> 品牌与文件名已隐去。

> **示例值声明**：下文出现的帧字节、参数号、车型值与零件号均为**替换后的示例**，不代表任何真实设备的协议；方法与解析规则可直接套用到你自己的目标。

> **范围声明**：本包只覆盖读取。进入/退出工厂模式的握手、写参数帧、安全访问解锁与写入流程均不在本包，能力拆分见 `docs/SCOPE.md`。

---

## 1. 适用前提与边界

| 项 | 说明 |
|---|---|
| 目标形态 | **.NET 程序集**（`PE32`/`PE32+` + CLR 头，通常 C#/WinForms 或 WPF） |
| 不适用 | 原生 C/C++（需 IDA/Ghidra 之类反汇编器）、加壳/混淆过的程序集 |
| 只读原则 | 只读取分析，**不修改、不重打包、不二次分发**原工具与其反编译内容 |
| 能力边界 | 只还原读服务；不发送写服务、不做安全访问、不进入工厂/工程模式 |
| 用途 | 仅为与自家 ECU 联调、复刻已购工具的读取功能而做的互操作分析；请确认你对该软件的使用授权 |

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
| `scripts/dotnet_us_strings.py` | 解析 PE/CLI/元数据头，导出 `#US` 用户字符串堆（**字面量**） | 每行一条字符串 |
| `scripts/dotnet_strings.py` | 同上 + `#Strings` 标识符堆（类名/方法名/字段名） | 两个段落 |
| `scripts/il_dump.ps1` | 反射加载程序集，把**每个方法体**解码成人可读 IL | 1~2 MB 文本 |
| `scripts/il_frames.py` | 从 IL 里重放 `TPCANMsg.DATA[i] = 常量`，**复原能发出的每一帧** | 方法 → 帧列表 |

依赖：Python 3、Windows PowerShell（`il_dump.ps1` 用 `Add-Type` 编译小段 C#，需 .NET Framework 4.x，Win10/11 自带）。

---

## 3. 标准流程（四步）

### 第 1 步：字符串侦察（1 分钟，先建立"词汇表"）

```powershell
python scripts\dotnet_us_strings.py "C:\...\VendorTool.exe" us.txt
python scripts\dotnet_strings.py   "C:\...\VendorTool.exe" all.txt
```

```powershell
# 找读类功能名、提示语、列名、按钮名
Select-String -Path us.txt -Pattern "车辆类型|零件号|读|只读" | Select-Object -First 30
```

本次拿到的关键信息（`#US` 共 1101 条）：

```
'车辆类型（veh_type）'  '2'  '只读'
'零件号（part num）'    '21' '只读'
'读车辆类型'  '读零件号'  '工厂诊断测试'
'tpFactoryDiag'  'dgvFacDiag'  'facBtnR'  'facReadData'  'facDataType'
```

**要点**：`只读/可写 + 字节数` 直接给出字段语义；`facBtnR` 是 `DataGridViewButtonColumn` 的
`Name`，IL 里会用 `ldstr "facBtnR"` 比较列名 —— 这是定位"读按钮点击处理函数"的路标。
界面上标"可写"的字段只做记录，不进入本包的实现范围。

### 第 2 步：导出 IL（约 10 秒）

```powershell
# 系统默认禁止运行脚本，必须用 Bypass 调起
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\il_dump.ps1 `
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

### 第 3 步：定位读方法

```powershell
# 3.1 谁引用了读功能名 → 找到读数据发送函数
Select-String -Path il.txt -Pattern "读车辆类型"        # → FacDiag_ReadData_Send
# 3.2 谁引用了按钮列名 → 找到点击分发
Select-String -Path il.txt -Pattern '"facBtnR"'        # → dgvFacDiag_CellContentClick
# 3.3 谁解析了应答 → 找到回写点
Select-String -Path il.txt -Pattern '"facReadData"'
```

### 第 4 步：复原协议帧（最省事的一步）

手工读 IL 拼字节很容易错，直接让脚本重放：

```powershell
python scripts\il_frames.py il.txt > frames.txt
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
```

**挑选读帧**：同一份输出里也会列出界面"写"按钮对应方法产生的帧。只保留以读服务码开头、
且参数号在只读表里的帧；写帧不进入本包的交付物，也不实现。

---

## 4. 本次逆向结果（可直接对照实现）

### 4.1 通道

| 项 | 值 |
|---|---|
| 请求 / 应答 ID | `0x700` / `0x701` |
| 链路层 | **无 ISO-TP**，固定 8 字节经典 CAN 帧 |
| 请求格式 | `11 <服务> <len> <载荷…> 00…` |
| 应答格式 | `<帧号> <服务> <len> <seq> <id_hi> <id_lo> <数据…>` |

### 4.2 读帧

| 动作 | 帧（8 字节） |
|---|---|
| 读参数（私有） | `11 A2 02 <id_hi> <id_lo> 00 00 00` |
| 读零件号（标准 UDS） | `22 F1 CB 00 00 00 00 00` |

### 4.3 只读参数表（读分支顺序即可）

| 参数 | 含义 | 长度/编码 |
|---|---|---|
| `0x03A1` | 车辆类型 veh_type | 2 字节，界面按 **HEX**（`34 12` → “3412”） |
| `0x03A2` | 零件号 part num | 21 字节 ASCII（`20250101`） |
| `0x03A3` | 第二个代码 | ASCII |
| `0x03B3` | 软件版本 | ASCII |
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

### 4.5 只读验证流程（数值为示例）

| 步骤 | 帧 | 结果 |
|---|---|---|
| 读车型 | `11 A2 02 03 A1 …` | `11 A2 05 00 03 A1 34 12` → **3412** |
| 读零件号 | `11 A2 02 03 A2 …` | `…32 30 / 32 35 30 31 30 31…` → **20250101** |
| 标准 UDS 交叉验证 | `22 F1CB` | `62 F1 CB 01 34 A4 C5` = **20250101** ✓ 同一零件号 |

结论：两条读路径（私有读参数与标准 `22 F1CB`）给出同一零件号，说明私有读帧的
参数号、长度与多帧拼接规则都还原正确。整个过程只读，不需要改变 ECU 状态。

---

## 5. 移植到本项目（只读部分）

| 位置 | 内容 |
|---|---|
| `src/vehicle_config.py` | 2 字节编解码、配置字字段表（`ADC_ID_TIP.txt` 的 30 个字段） |
| `gui_uds.py` | 私有通道读取实现：`_factory_read_raw` / `_factory_exchange` / `_factory_payload` / `factory_read_vehicle_type`、常量 `FACTORY_*` |
| `gui_uds_read.py` | 只读窗口：`当前值` + `结果解读` + `读取流程表`（读取车辆类型 → 读取零件号 → `F1CB` 交叉验证，每步一行按钮/报文/状态）+ `诊断记录` |
| `tests/test_read_frames.py` | 用**真实抓包帧**做回放断言（帧字节级） |

移植时踩过并已修复的坑（照抄结论可少走弯路）：

1. **读请求要落在可应答的会话里**，否则 ECU 回 `11 A2 01 06` 这种"空应答"，被误读成全 0；会话按官方诊断规范进入。
2. 应答要用 **`len-3` + 首帧第 6 字节 / 续帧第 2 字节** 的规则取数据，不能固定偏移。
3. **过滤自身回声**：ECU 会在 `0x701` 原样回显请求帧，要丢弃。
4. 读值只认 ECU 应答，不认本地缓存；画面上的"当前值"必须是最近一次读回的结果。
5. 车辆类型读出来是 **HEX**（字节 `34 13` → “3413”），不是十进制。

---

## 6. 复用清单（换个工具照着做）

```powershell
# 0) 准备
$exe = "C:\path\to\VendorTool.exe"
$out = "C:\work\re"
New-Item -ItemType Directory -Force $out | Out-Null

# 1) 字符串（找读类功能名/列名/按钮名/提示语）
python scripts\dotnet_us_strings.py $exe "$out\us.txt"
python scripts\dotnet_strings.py   $exe "$out\all.txt"

# 2) IL
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\il_dump.ps1 `
    -AssemblyPath $exe -OutFile "$out\il.txt"

# 3) 帧复原
python scripts\il_frames.py "$out\il.txt" > "$out\frames.txt"

# 4) 定位
Select-String -Path "$out\il.txt" -Pattern 'ldstr\s+"(读|获取|查询)' | Select-Object -First 40
Select-String -Path "$out\frames.txt" -Pattern '^\s+\[5\]' | Select-Object -First 60
```

再配合自带的抓包工具做交叉验证：

```powershell
python scripts\trc_uds_decode.py "C:\Users\...\Trace1130.trc" --did F1CB
```

---

## 7. 常见问题

| 现象 | 原因 / 处理 |
|---|---|
| `Add-Type` 报语法错误 | `il_dump.ps1` 是 PS 脚本，用 `powershell -ExecutionPolicy Bypass -File` 调，别直接双击 |
| `GetTypes()` 抛 `ReflectionTypeLoadException` | 依赖 DLL 不在同目录；脚本已回退为"能加载的类型都列"，缺失类型的 IL 可跳过 |
| `#US` 解析出 0 条 | 压缩长度前缀处理错（0x80/0xC0/0xE0 三档）；用本包实现即可 |
| IL 里看不到字节常量 | 帧是运行时拼的（来自用户输入/DLL）；找 `packet_buf`、`memcpy`、`send_packet_data` 一类调用即可还原帧头 |
| 帧拼出来了但设备不响应 | 会话不对、CAN-ID 或波特率不对，或 ECU 需要先满足其诊断规范里的前置条件 |
| `0x701` 收到的和发出去的一样 | 那是 ECU 回显，不是应答；要过滤 |

---

## 8. 交付物索引

| 文件 | 说明 |
|---|---|
| `scripts/dotnet_us_strings.py` | `#US` 字符串堆导出器 |
| `scripts/dotnet_strings.py` | 字符串 + 标识符导出器（复用上者的解析） |
| `scripts/il_dump.ps1` | IL 反汇编器（PowerShell + 反射） |
| `scripts/il_frames.py` | 从 IL 复原 CAN 帧 |
| `scripts/trc_uds_decode.py` | PCAN `.trc` → ISO-TP 重组 → UDS 消息（交叉验证用） |
| `docs/SCOPE.md` | 与完整包的能力拆分表 |
