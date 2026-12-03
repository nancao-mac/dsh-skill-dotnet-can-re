# 方法与判据

## 1. 判定目标是不是 .NET 程序集

```powershell
$p = "C:\path\to\tool.exe"
$b = [IO.File]::ReadAllBytes($p)
$pe = [BitConverter]::ToInt32($b, 0x3C)
$dir = $pe + 4 + 20 + 96                      # PE32；PE32+ 用 112
"CLR 目录 RVA = 0x{0:X}" -f [BitConverter]::ToUInt32($b, $dir + 14 * 8)
```

非 0 即为 .NET。为 0 就别走这条路（改 IDA/Ghidra；加壳的先脱壳，通常也不值得）。

## 2. 字符串侦察

```powershell
python scripts\dotnet_us_strings.py tool.exe us.txt      # 字符串字面量（#US）
python scripts\dotnet_strings.py   tool.exe all.txt      # + 标识符（#Strings）
Select-String -Path us.txt -Pattern "读|写|工厂|模式|版本|零件|VIN" | Select-Object -First 40
```

要找的三类东西：

| 类型 | 例子 | 用途 |
|---|---|---|
| 功能名/提示语 | `读车辆类型`、`已进入工厂测试模式!` | 定位发送函数 |
| 表格列名/控件名 | `facBtnR`、`facBtnW`、`facReadData`、`facDataType` | 定位点击分发与回复写入点 |
| 数据类型 + 字节数 | `HEX`/`ASCII`/`DEC` + `2`/`21`/`32` | 直接得到字段语义与长度 |

## 3. 导出 IL

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\il_dump.ps1 `
    -AssemblyPath "C:\path\to\tool.exe" -OutFile il.txt
```

`il_dump.ps1` 的机制：`Assembly.LoadFrom`（只反射，不跑业务代码）→ 每个方法 `GetMethodBody().GetILAsByteArray()` → 用 `typeof(OpCodes)` 反射建表决定操作数宽度 → `ResolveString/ResolveMethod/ResolveField/ResolveType` 还原 token。

系统默认禁脚本时**必须**用 `-ExecutionPolicy Bypass` 调起；直接 `& .\script.ps1` 会报「禁止运行脚本」。

## 4. 定位关键方法

| 想找 | 搜索 |
|---|---|
| 某个按钮点了发什么 | `Select-String il.txt -Pattern '"读车辆类型"'` 往回看方法头 |
| 表格按钮列的分发 | `-Pattern '"facBtnR"'`（列 `Name` 用 `ldstr` 比较） |
| 写服务分支 | `-Pattern '0xA1'`（0x2E/0xA1 等写服务码常是 `ldc.i4 161 (0xA1)`） |
| 进入/退出特殊模式 | `-Pattern 'btnEnter|btnExit|FacDiag'` |
| 应答解析 | 搜 `ldstr "facReadData"`、`memcpy`、`ToString("X2")` |

`0xA1` 之类以十进制+十六进制并列显示（`161 (0xA1)`），直接搜十六进制能命中常量，搜十进制能命中 `ldc.i4`。

## 5. 复原帧

```powershell
python scripts\il_frames.py il.txt > frames.txt
```

它识别并重放这种模式（值一定是常量）：

```
ldflda / ldfld  TPCANMsg::DATA
ldc.i4   <下标>
ldc.i4   <值>
stelem.i1
```

输出按方法分组：

```
=== Form1::FacDiag_ReadData_Send
    [5]  11 A2 02 03 A1
=== Form1::btnEnterFacDiag_Click
    [8]  AA BB CC DD EE FF 00 11
```

**帧长不足 8 字节是正常的**：`DATA` 是预清零的 8 字节数组，脚本只记录被显式赋值的下标。

载荷来自输入时（写操作的数值、ASCII 文本），常量只有帧头，必须回 IL 看转换：

- `Encoding.UTF8.GetBytes(text)` → ASCII 文本
- `string_to_Hex(text, buf)` → HEX 文本按两字符一字节
- `Convert::ToByte` / `ldc.i4` 运算 → 数值

**不要假设是十进制或 BCD**，一定看转换函数名。

## 6. 与抓包交叉验证

```powershell
python scripts\trc_uds_decode.py trace.trc --did F1CB
```

私有通道（非 ISO-TP）的帧不会被这段脚本识别，用 `Select-String` 在 `.trc` 里直接搜字节：

```powershell
Select-String -Path trace.trc -Pattern "11 A2 02 03 A1" | Select-Object -First 5
```

真机日志与逆向结果对不上时，优先怀疑：

1. 少了前置握手（进入工厂/扩展会话）→ ECU 回空应答；
2. 应答是私有格式（自带头长度），不是 ISO-TP；
3. ECU 回显了请求帧，被当成应答；
4. 首帧静默（忙），需要重试。

## 7. 常见失败

| 现象 | 处理 |
|---|---|
| `Add-Type` 报语法错 | 用 `-ExecutionPolicy Bypass -File` 调脚本 |
| `GetTypes()` 抛 `ReflectionTypeLoadException` | 依赖 DLL 缺失；脚本已回退为"能加载的都列" |
| `#US` 解析出 0 条 | 压缩长度前缀三档（`0x80/0xC0/0xE0`）处理错；用本目录脚本 |
| IL 里找不到字节常量 | 帧运行时拼的；搜 `packet_buf`/`memcpy`/`send_packet_data`/`SendOneMessage` |
| 帧拼对但设备不回 | CAN-ID、波特率、前置握手、ECU 需要解锁 |
| 应答与请求完全相同 | 那是回显，过滤掉 |

## 8. 移植检查表

- [ ] 前置握手（进入模式）是否实现
- [ ] 帧格式：帧号/服务/长度/参数号/数据，首帧与续帧的数据起点是否区分
- [ ] 多帧应答完整收齐（按最后一帧或长度判断），不要靠超时猜
- [ ] 回显过滤
- [ ] 写重试 + 写后回读
- [ ] 值编码（HEX/ASCII/DEC）与字节序
- [ ] 用**真实抓包帧**写回归测试，做到帧字节级断言
