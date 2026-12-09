# dsh-skill-dotnet-can-readonly

给 DeepSeek Harness 增加一个**只读**技能 `dotnet-can-readonly` 和一个侧栏页面「CAN 只读分析」：
把只有 EXE、没有协议文档的 .NET 诊断工具，还原成可实现的**读帧**规格 —— 字符串侦察 → 导出 IL → 定位读方法 → 复原读帧与应答解析，再与 `.trc` 抓包交叉验证。

这是 `dsh-skill-dotnet-can-re` 的**只读拆分版**：方法学相同，但**不包含**车辆写入、安全访问与工厂模式相关内容。能力拆分见 [`docs/SCOPE.md`](docs/SCOPE.md)。

## 这个包做什么

| 能力 | 说明 |
|---|---|
| 字符串侦察 | 导出 .NET `#US` / `#Strings` 堆，拿到读类功能名、列名、字段语义（只读 + 字节数） |
| IL 导出 | 反射加载、逐方法解码，不执行业务代码 |
| 定位读方法 | 按读功能名、读服务码（`0xA2`、`22`）与列名 `ldstr` 定位发送/分发函数 |
| 复原读帧 | 重放 `TPCANMsg.DATA[i] = 常量`，得到读帧；私有通道自带头长度也能读出来 |
| 应答解析 | 首帧/续帧数据起点、`len` 语义、多帧拼接、回显过滤 |
| 交叉验证 | `.trc` → ISO-TP → UDS 解码；私有读值与标准 `22 F1CB` 比对 |

## 这个包不做什么

明确不含，也不提供实现路径：

- 写服务：`0x2E`、`0x2F`、`0x31`、`0x2D`、`0x3D`；
- 刷写：`0x34`–`0x37`；
- 安全访问解锁：`0x27` 与种子/密钥流程；
- 工厂 / 工程 / 产线模式的进入与退出握手；
- 故障码清除：`0x14`。

技能与页面在遇到这些需求时会说明「超出只读范围」。需要完整读写能力请用 `dsh-skill-dotnet-can-re`。

## 安装

```
dsh plugin add dsh-skill-dotnet-can-readonly
```

或在 **Plugins** 页安装本包。装好后：

- 左侧栏多一个 **CAN 只读分析** 入口（标题与页面文案随界面语言切换）；
- 技能 `dotnet-can-readonly` 可被 `skill` 工具发现，也可用 `/dotnet-can-readonly` 显式调用。

只取技能、不装插件也可以：把 `skills/dotnet-can-readonly/` 复制到 `.dsh/skills/`、`.agents/skills/` 或 `~/.dsh/skills/`（这条路没有侧栏页面）。

## 用法

```powershell
python scripts\dotnet_us_strings.py tool.exe us.txt
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\il_dump.ps1 -AssemblyPath tool.exe -OutFile il.txt
Select-String -Path il.txt -Pattern '"读|0xA2|22 F1CB'
python scripts\il_frames.py il.txt > frames.txt
python scripts\trc_uds_decode.py trace.trc --did F1CB
```

脚本在 `skills/dotnet-can-readonly/scripts/`，依赖 Python 3 与 Windows PowerShell 5.1（Win10/11 自带）。

包内 `tools/` 另带两条自检脚本，装好后可直接跑：

```powershell
python tools\validate_bundle.py    # 清单、patch、locale、技能、图标是否自洽
python tools\review_readonly.py    # 运行期文件里有没有混入写服务码或握手帧
```

## 兼容性

- `engines.dsh`: `>=0.2.2-rc.5`
- 平台：Web 客户端（侧栏页面）；技能本身与平台无关

## 边界与免责

- 仅适用于 .NET 程序集；原生 C/C++、加壳或混淆的目标请用 IDA/Ghidra。
- 只做互操作分析：**只读**原工具，不修改、不重打包、不二次分发。
- 样例中的帧字节、参数号、车型值与零件号均为示例值，不代表任何真实设备协议。
- 读取前 ECU 所处的会话、以及是否需要其他前置条件，按你方 ECU 的官方诊断规范执行；本包不提供任何私有握手。

## 许可证

MIT
