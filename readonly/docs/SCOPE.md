# 能力拆分表（相对完整包）

本包是 `dsh-skill-dotnet-can-re` 的**只读拆分版**。目的：让只需要「读懂工具发了什么、返回怎么解析」的用户，
拿到一个不包含车辆写入、安全访问与工厂模式内容的发布包；完整包保留全部能力。

## 1. 能力对照

| 能力 | `dsh-skill-dotnet-can-re`（完整包） | `dsh-skill-dotnet-can-readonly`（本包） |
|---|---|---|
| 字符串堆导出（`#US` / `#Strings`） | 有 | 有 |
| IL 反汇编（反射、不执行业务代码） | 有 | 有 |
| 定位方法（功能名 / 列名 / 服务码） | 有（读 + 写分支） | 仅读分支 |
| 帧复原（`TPCANMsg.DATA[i] = 常量`） | 有 | 有，且只保留读帧 |
| 私有通道帧格式与多帧应答解析 | 有 | 有 |
| 回显过滤、首帧/续帧数据起点规则 | 有 | 有 |
| `.trc` → ISO-TP → UDS 交叉验证 | 有 | 有 |
| 只读参数表（车辆类型、零件号、版本等） | 有 | 有 |
| **写参数帧格式与拼帧** | 有 | **无** |
| **写重试与写后回读** | 有 | **无** |
| **安全访问 `0x27` 解锁流程** | 有 | **无** |
| **进入/退出工厂模式握手帧** | 有 | **无** |
| **工厂通道实战复盘**（`references/factory-channel-case.md`） | 有 | **无**（替换为 `references/readonly-case.md`） |
| **侧栏页面里的写按钮 / 5 步工厂流程表** | 有 | **无**（纯读取流程） |

## 2. 文件级变化

| 完整包 | 本包 | 说明 |
|---|---|---|
| `skills/dotnet-can-re/` | `skills/dotnet-can-readonly/` | 技能名独立，可与完整包共存 |
| `references/factory-channel-case.md` | `references/readonly-case.md` | 去掉握手帧、写帧、写流程与写后回读；只保留读帧、只读参数表、应答解析、`22 F1CB` 交叉验证 |
| `references/method.md` | `references/method.md` | 去掉「定位写分支」「写重试」；移植检查表改为只读版，新增「实现里不得包含写服务调用」一项 |
| `client.js`（页面 id `dotnet-can-re`） | `client.js`（页面 id `dotnet-can-readonly`） | 文案与表格改为只读；徽章写明「不含写入与工厂模式」；侧栏图标改为空心节点 + 放大镜 |
| `index.js`（注册 `dotnet-can-re`） | `index.js`（注册 `dotnet-can-readonly`） | 注册的技能名不同 |
| `cordis.patch.yml`（row id `dsh-skill-dotnet-can-re`） | `cordis.patch.yml`（row id `dsh-skill-dotnet-can-readonly`） | Loader 行独立 |
| `locale/{zh,en}.json` | `locale/{zh,en}.json` | 标题与描述改为只读版；不再声明 `meta.detail`，详情页回落到本包 README |
| `scripts/*.py`、`scripts/il_dump.ps1` | 同左 | 纯静态分析脚本，与完整包一致 |

## 3. 共存性

两包可以同时安装，互不覆盖：

- 技能名：`dotnet-can-re` / `dotnet-can-readonly`
- 侧栏面板 id：`dotnet-can-re` / `dotnet-can-readonly`（order 30 / 31）
- Loader 行 id 与包名：各自独立
- locale 命名空间：各自独立

## 4. 复核要点

用于回应审核、也用于自查：

1. 只读包内**不存在**写服务码、工厂模式握手帧字节、写流程与写后回读的说明；
2. 技能正文与页面文案**主动声明**边界，而不是默默省略；
3. 只读包不改变完整包的任何文件；
4. 两包的 `package.json`、patch、locale、icon 均自洽，`files` 覆盖全部运行期文件；
5. 复核记录（逐条命令与输出）见 [`REVIEW.md`](REVIEW.md)。
