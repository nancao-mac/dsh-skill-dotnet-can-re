# Issue #966 回复（可直接粘贴）

Issue：<https://github.com/polang233/dsh-plugin-index/issues/966>

用途：说明「只读分析已单独成包、写入与工厂模式已拆开」，并附上可自行核验的凭证。

## 发在哪、怎么发

1. 打开 issue 页面，滚到底部 **Add a comment** 输入框；
2. 粘贴下面「评论正文」里的内容（外面那层四重反引号不要粘）；
3. 如果这是回复某条具体评论，先在评论右上角 **Quote reply**，再粘正文，开头会带 `>` 引用；
4. 有截图就**直接拖进输入框**，GitHub 会自动上传；
5. 提交后要改：评论右上角 `...` → **Edit**。

注意：正文里有代码块，外层用四重反引号包裹，复制时只取中间部分。

---

## 评论正文（中文）

````markdown
收到，已按「只读分析单独成包、写入与工厂模式拆开」处理。

**新增只读包**

- 包名：`dsh-skill-dotnet-can-readonly`
- npm 版本：`1.0.1`（2026-12-09 发布，`dist.fileCount` 24）
- 技能名：`dotnet-can-readonly`；侧栏入口：「CAN 只读分析」
- 源码：https://github.com/nancao-mac/dsh-skill-dotnet-can-re/tree/main/readonly

拆分边界（详见包内 `docs/SCOPE.md`）：

| 保留（只读侧） | 移除（不进本包） |
|---|---|
| 字符串侦察、IL 导出、定位读方法、读帧复原 | 写参数帧格式与拼帧、写重试、写后回读 |
| 私有通道帧格式、首帧/续帧数据起点、多帧拼接、回显过滤 | `0x27` 安全访问解锁流程 |
| 只读参数表（车型 / 零件号 / 版本等）、`22 F1CB` 交叉验证 | 工厂 / 工程模式进入与退出握手帧 |
| 5 个静态分析脚本（含 `.trc` 解码） | 工厂通道复盘 `factory-channel-case.md`（换成 `readonly-case.md`） |

边界是**写出来**的，不是省略：`SKILL.md` 开头「这个技能不做什么」逐条列了 `0x2E/0x2F/0x31/0x2D/0x3D`、
`0x34–0x37`、`0x27`、工厂模式握手、`0x14`；页面徽章写着「不含写入与工厂模式」。
`.trc` 解码器也一并只读化：服务表只留 `0x10/0x19/0x22/0x3E`，写请求只计入 skipped，不输出服务名。

**已发布，并从 npm 实际安装验证**（不是只看打包产物）

```
$ npm view dsh-skill-dotnet-can-readonly version dist.fileCount license
version = '1.0.1'
dist.fileCount = 24
license = 'MIT'

$ npm i dsh-skill-dotnet-can-readonly@1.0.1
added 1 package in 2s
# 24 个文件，与仓库副本逐字节一致（SHA256 对比，0 处差异）
```

安装后再确认：

- 技能 `dotnet-can-readonly` 可被 `skill` 工具加载，`references/` 路径解析正确；
- 与完整包**同时安装**：两条依赖、两个 Loader 行、两个侧栏入口，互不覆盖；
- 只读面扫描：运行期 15 个文件，0 处握手帧字节 / 写服务码；
- `node --check` 与无头渲染断言全过，中英双语页面均渲染正常。

**关于原包**

`dsh-skill-dotnet-can-re` 保持完整版（含读写与工厂模式案例），本次未改动。如果市场侧只接受只读能力，
请只收录 `dsh-skill-dotnet-can-readonly`；需要下架或改写完整包描述的话，我按你的要求处理。

谢谢 🙏
````

---

## 英文短版（可选，附在中文后面）

````markdown
Split completed: read-only analysis is now a separate package.

- `dsh-skill-dotnet-can-readonly@1.0.1` (MIT, 24 packed files) — skill `dotnet-can-readonly`, sidebar page "CAN read-only analysis"
- Kept: string/IL analysis, read-frame recovery, parameter table, reply parsing, `.trc` cross-check
- Removed: write frames and write-retry/read-back, `0x27` security access, factory-mode handshake, factory case study
- Scope table: `docs/SCOPE.md`; the boundary is stated in `SKILL.md`, the page badges and the `.trc` decoder (read services only)
- Verified from the registry: installed `@1.0.1` with 24 files byte-identical to the repo, `node --check` and headless render pass, coexists with `dsh-skill-dotnet-can-re`, 0 forbidden patterns on the runtime surface

`dsh-skill-dotnet-can-re` stays as the full variant and is unchanged. If the index only accepts read-only capability, please list `dsh-skill-dotnet-can-readonly` alone.
````

---

## 常见追问

| 追问 | 回答要点 |
|---|---|
| 只读包为什么还留「读帧复原」 | 复原是静态分析产物；读帧不改变 ECU 状态，写帧与握手不进包 |
| 两个包会不会冲突 | 技能名、面板 id、Loader 行、locale 命名空间都不同，已实测共存 |
| 会不会被用来推导写协议 | 不含写服务帧格式、不含握手帧；写路径无从推导 |
| 版本策略 | 只读包独立版本线（1.0.0 起），与完整包解耦 |
| 要截图 | 「CAN 只读分析」整页 + 会话里 `/dotnet-can-readonly` 的读帧输出 |

## 发布状态

- npm：`dsh-skill-dotnet-can-readonly@1.0.1`，`latest`，MIT，24 个文件，2026-12-09
- 仓库：`readonly/` 在 `main` 分支
- 市场：见 `docs/MARKET_SUBMISSION.md`

评论里的版本号已按实际发布填好；以后发新版本，改「npm 版本」这一行和本节即可。
