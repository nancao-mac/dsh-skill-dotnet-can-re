# 方法与判据（只读）

本文件只覆盖还原「读」所需的方法。写服务、安全访问、工厂模式握手不在本包，见 `docs/SCOPE.md`。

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
Select-String -Path us.txt -Pattern "读|版本|零件|VIN|DTC" | Select-Object -First 40
```

要找的三类东西：

| 类型 | 例子 | 用途 |
|---|---|---|
| 功能名/提示语 | `读车辆类型`、`读零件号` | 定位读发送函数 |
| 表格列名/控件名 | `facBtnR`、`facReadData`、`facDataType` | 定位点击分发与应答写回点 |
| 数据类型 + 字节数 | `HEX`/`ASCII`/`DEC` + `2`/`21`/`32` | 直接得到字段语义与长度 |

看到"可写"标记或 `facBtnW` 一类写按钮时**只记录、不实现**：它说明界面存在写路径，而写路径不属于本包。

## 3. 导出 IL

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\il_dump.ps1 `
    -AssemblyPath "C:\path\to\tool.exe" -OutFile il.txt
```

`il_dump.ps1` 的机制：`Assembly.LoadFrom`（只反射，不跑业务代码）→ 每个方法 `GetMethodBody().GetILAsByteArray()` → 用 `typeof(OpCodes)` 反射建表决定操作数宽度 → `ResolveString/ResolveMethod/ResolveField/ResolveType` 还原 token。

系统默认禁脚本时**必须**用 `-ExecutionPolicy Bypass` 调起；直接 `& .\script.ps1` 会报「禁止运行脚本」。

## 4. 定位读方法

| 想找 | 搜索 |
|---|---|
| 某个读按钮点了发什么 | `Select-String il.txt -Pattern '"读车辆类型"'` 往回看方法头 |
| 表格按钮列的分发 | `-Pattern '"facBtnR"'`（列 `Name` 用 `ldstr` 比较） |
| 私有读服务分支 | `-Pattern '0xA2'`（`ldc.i4 162 (0xA2)`） |
| 标准 UDS 读 | `-Pattern '22 '`、`-Pattern 'F1CB'`、`-Pattern '0xF1CB'` |
| 应答解析 | 搜 `ldstr "facReadData"`、`memcpy`、`ToString("X2")` |

`0xA2` 之类常量在 IL 里常以十进制+十六进制并列显示（`162 (0xA2)`），搜十六进制能命中注释，搜十进制能命中 `ldc.i4`。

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
```

**帧长不足 8 字节是正常的**：`DATA` 是预清零的 8 字节数组，脚本只记录被显式赋值的下标。

复原结果里还会出现界面「写」按钮对应方法产生的帧。**只保留读帧用于实现**，写帧不进入本包的交付物。

## 6. 与抓包交叉验证

```powershell
python scripts\trc_uds_decode.py trace.trc --did F1CB
```

私有通道（非 ISO-TP）的帧不会被这段脚本识别，用 `Select-String` 在 `.trc` 里直接搜字节：

```powershell
Select-String -Path trace.trc -Pattern "11 A2 02 03 A1" | Select-Object -First 5
```

真机读值与逆向结果对不上时，优先怀疑：

1. 读请求没落在可应答的会话里（按官方诊断规范确认会话，本包不提供私有握手）；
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
| 帧拼对但设备不回 | CAN-ID、波特率、会话不对，或 ECU 需要先满足其诊断规范里的前置条件 |
| 应答与请求完全相同 | 那是回显，过滤掉 |

## 8. 只读移植检查表

- [ ] 读请求落在 ECU 可应答的会话里（会话按官方诊断规范，不自行发明握手）
- [ ] 帧格式：帧号/服务/长度/参数号/数据，首帧与续帧的数据起点是否区分
- [ ] 多帧应答完整收齐（按最后一帧或长度判断），不要靠超时猜
- [ ] 回显过滤
- [ ] 值编码（HEX/ASCII/DEC）与字节序
- [ ] 私有读值与标准 UDS 读值交叉一致（例如 `22 F1CB` 与私有读零件号）
- [ ] 用**真实抓包帧**写回归测试，做到帧字节级断言
- [ ] 实现里不包含任何写服务调用；只读路径不得改变 ECU 状态
