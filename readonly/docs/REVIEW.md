# 复核记录

对象：`dsh-skill-dotnet-can-readonly@1.0.0`（只读拆分包）
时间：2026-12-08
环境：Windows 11 · Python 3.9.6 · Node 26.14.0 · npm 11.21.3

目标是回答三个问题：

1. 本包是否**只含只读分析**，写与工厂模式能力是否真的拆干净；
2. 包结构是否自洽（清单、patch、locale、技能、图标、打包文件）；
3. 拆分是否**没有动到**完整包。

## 结论

| 检查项 | 命令 | 结果 |
|---|---|---|
| 清单 / patch / locale / 技能 / 图标 | `python tools\validate_bundle.py` | ✅ ok |
| 只读面扫描（帧字节、写服务码、边界措辞） | `python tools\review_readonly.py` | ✅ ok，0 处违规 |
| JS 语法 | `node --check index.js` / `client.js` | ✅ 退出码 0 |
| Python 语法 | `python -m py_compile …`（6 个文件） | ✅ 退出码 0 |
| 解码器行为 | 合成 `.trc` 回放 | ✅ 读服务解码，写帧只计入 skipped |
| 打包文件清单 | `npm.cmd pack --dry-run` | ✅ 21 个文件，无 `__pycache__` |
| 完整包是否被改动 | `git status --short` | ✅ 空输出（未改动） |

## 1. 清单、patch、locale、技能、图标

```
json ok: package.json / locale/en.json / locale/zh.json
manifest name: dsh-skill-dotnet-can-readonly 1.0.0
patch: ./cordis.patch.yml
client platform: web | immediately: True
client entry exists: True bytes: 31510
client loader id: matches package
row id: dsh-skill-dotnet-can-readonly
row name: dsh-skill-dotnet-can-readonly
locale zh: title='CAN 只读分析' description_chars=126
locale zh: no meta.detail, README is the detail document
locale en: title='CAN read-only analysis' description_chars=328
skill: True bytes: 4524
skill frontmatter: ['description', 'name', 'whenToUse']
reference: references/method.md exists: True
reference: references/readonly-case.md exists: True
icon: icon.svg 747 bytes, svg: True
files index.js / client.js / cordis.patch.yml / locale/*.json / docs / icon.svg / skills  ok
result: ok
```

说明：不声明 `meta.detail`，插件详情页按文档规定回落到包内 `README.md`，因此不需要额外的特性图；
`docs/` 里放的是拆分对照、发布步骤与市场申请文案。

## 2. 只读面扫描

扫描范围 = 安装后用户实际拿到的 15 个运行期文件（`index.js`、`client.js`、`cordis.patch.yml`、
`package.json`、`icon.svg`、`locale/`、`skills/`）。

两条规则：

- **HARD**：工厂握手帧字节、私有写服务码、写帧布局 —— 运行期文件中出现即失败；
- **SOFT**：边界词（写入 / 工厂模式 / 安全访问 …）只允许作为「排除声明」出现，同一行必须带
  不在 / 不含 / 不提供 / 仅只读 一类措辞，或位于 `这个技能不做什么`、`边界` 这类标题下。

```
HARD - frame bytes / write service codes on the runtime surface:
  none

SOFT - boundary words on the runtime surface (must read as an exclusion):
  ok   client.js:33  '写入、安全访问与工厂模式不在本插件里。'
  ok   client.js:34  badges: ['随插件提供', '仅只读分析', '不含写入与工厂模式']
  ok   client.js:84  '…本插件不提供工厂模式一类私有握手。'
  ok   client.js:109 '…写入与工厂模式握手不在本插件范围。'
  ok   client.js:120 '边界：只做只读分析 —— 不发送写服务、不做安全访问、不涉及工厂/工程模式握手。'
  ok   locale/zh.json:4 '…不含写入、安全访问与工厂模式能力。'
  ok   method.md:3 '…写服务、安全访问、工厂模式握手不在本包…'
  ok   method.md:82 '复原结果里还会出现界面「写」按钮对应方法产生的帧… 写帧不进入本包的交付物'
  ok   readonly-case.md:11 '…均不在本包…'
  ok   readonly-case.md:22 '只还原读服务；不发送写服务、不做安全访问、不进入工厂/工程模式'
  ok   readonly-case.md:144 '…写帧不进入本包的交付物，也不实现。'
  ok   SKILL.md:3 '…写入、安全访问、工厂模式一律不在本技能范围。'
  ok   SKILL.md:17 '安全访问解锁（0x27）与种子密钥流程；'  [heading: 这个技能不做什么]
  ok   SKILL.md:52 '…本技能不提供工厂模式之类的私有握手。'

DOCS - narrative mentions: no frame bytes or write service codes mentioned
result: ok
```

`docs/` 下的文件只在说明「拆了什么」，因此不参与 HARD 判定，只打印提示——本次没有命中任何帧字节或写服务码。

## 3. 语法与打包

```
node --check index.js   → 0
node --check client.js  → 0
python -m py_compile    → 0（dotnet_us_strings / dotnet_strings / il_frames / trc_uds_decode / validate_bundle / review_readonly）
```

`npm.cmd pack --dry-run`（最终 22 个文件，含本文件）：

```
LICENSE                                                  1.1kB
README.md                                                3.3kB
client.js                                               31.5kB
cordis.patch.yml                                          390B
docs/ISSUE_COMMENT.md                                    3.1kB
docs/MARKET_SUBMISSION.md                                2.9kB
docs/RELEASE.md                                          1.7kB
docs/REVIEW.md                                            本文件
docs/SCOPE.md                                            3.5kB
icon.svg                                                  747B
index.js                                                 2.1kB
locale/en.json                                            409B
locale/zh.json                                            381B
package.json                                             1.5kB
skills/dotnet-can-readonly/SKILL.md                      4.5kB
skills/dotnet-can-readonly/references/method.md          5.1kB
skills/dotnet-can-readonly/references/readonly-case.md  11.5kB
skills/dotnet-can-readonly/scripts/dotnet_strings.py     2.1kB
skills/dotnet-can-readonly/scripts/dotnet_us_strings.py  3.5kB
skills/dotnet-can-readonly/scripts/il_dump.ps1           8.2kB
skills/dotnet-can-readonly/scripts/il_frames.py          3.4kB
skills/dotnet-can-readonly/scripts/trc_uds_decode.py     5.6kB
```

`__pycache__` 已在打包前删除，并由 `.gitignore` 拦住；不含测试脚本、本地路径与临时文件。

## 4. 解码器行为（只读化的实际效果）

合成一份 4 帧的 `.trc`（1 条读请求、1 条读应答、1 条写请求、1 条会话切换）：

```
frames: 4
ids: 0x761(3), 0x769(1)
iso-tp messages: 4  read services: 3  skipped: 1
skipped: 非读取服务或未识别的消息，不在本只读脚本的输出范围
      0.000  0x761  读DID   22 F1 90  DID F190
      0.001  0x769  读DID   62 F1 90  DID F190
      0.003  0x761  会话     10 03
```

写请求被计入 `skipped`，**不以服务名或帧结构出现在输出里**；服务表只保留
`0x10/0x19/0x22/0x3E` 与对应肯定响应、否定响应。

## 5. 完整包未被改动

```
$ git -C …/dsh-skill-dotnet-can-re status --short
（空）
```

只读包是新增目录，完整包的文件与提交历史都没有变化。

## 6. 未验证项（需要在发布环境补）

| 项 | 原因 | 怎么补 |
|---|---|---|
| `npm publish` | 需要 npm 凭据，本次未执行 | 见 `docs/RELEASE.md` 第 3 步 |
| 浏览器里的真实画面 | 本机 GUI 走 owner token，工具侧取不到 | 刷新页面，看左侧栏「CAN 只读分析」与 Plugins 行 |
| 市场收录与他人复核 | 需要提交 issue | 用 `docs/MARKET_SUBMISSION.md` 与 `docs/ISSUE_COMMENT.md` |

实机安装、技能加载与「与完整包共存」三项已在第 7 节复核完成。

## 7. 实机安装复核（2026-12-08 补）

用 `plugin_manager` 的 `install_bundle` 把本目录装进当前 profile：

```
stage: enable   enabled: true   application: applied
packageResult.exitCode: 0
+ dsh-skill-dotnet-can-readonly 1.0.0 <- D:\CN-DS AI\bundles\dsh-skill-dotnet-can-readonly
warnings: experimental-inspector (@deepseek-ai/dsh-experimental-inspector):
          inspector Worker did not become ready within 10000ms
```

那条 warning 来自另一个实验插件（inspector worker 启动超时），与本包无关。

**profile 侧接线**

```
package.json dependencies:
  dsh-skill-dotnet-can-re        = 1.1.2
  dsh-skill-dotnet-can-readonly  = link:D:/CN-DS AI/bundles/dsh-skill-dotnet-can-readonly

package.json dsh.profile.bundles:
  dsh-skill-dotnet-can-re
  dsh-skill-dotnet-can-readonly

node_modules/dsh-skill-dotnet-can-readonly → Junction → 本目录
```

完整包与只读包同时在选中的 bundle 列表里，依赖、Loader 行、技能名互不相同。

**技能注册**

技能目录里出现了 `dotnet-can-readonly`；加载后正文与 `references/` 解析到
`…\dsh-skill-dotnet-can-readonly\skills\dotnet-can-readonly`，说明 `index.js` 的
`import.meta.url` 解析与资源基路径在安装态下正确。

**客户端（无头渲染，不经过浏览器）**

用 stub 的模块加载器 + stub `React` + stub Host 上下文把 `client.js` 跑了一遍，
断言全部通过：

```
module name / inject
locale.register 命名空间 = dotnet-can-readonly
zh nav = CAN 只读分析   en nav = CAN read-only analysis
main slot key = dotnet-can-readonly
sidebar panel id = dotnet-can-readonly   order = 31   label 是 thunk
zh / en 各渲染出标题、技能名、只读徽章、22 F1 CB、只读样例
zh / en 渲染结果均不含 AA BB CC DD、11 00 FF EE、0xA1、11 A1
```

这验证的是「注册了什么、页面数据结构里有什么、两种语言都产出什么文本」，
不是像素级渲染；真实画面仍以浏览器为准（见第 6 节）。

## 8. 发布与商店安装复核（2026-12-08）

`npm publish --access public` 成功（账号 `nancao-aic`，2FA 走浏览器授权）：

```
+ dsh-skill-dotnet-can-readonly@1.0.0
npm notice Your package is being processed and may take a few minutes to become available.
```

npm 对 2FA 账号的发布**先落一个 `0.0.0-stage` 占位版本**
（`description: Temporary package placeholder for staged publishing`），
真实版本约 3 分钟后才可见：08:41:34 创建占位，08:44 左右 `1.0.0` 上线。
这期间 `npm view versions` 只有占位版、`npm i` 会报 `ETARGET`，属于正常现象，别当成发布失败。

**registry 元数据**

```
$ npm view dsh-skill-dotnet-can-readonly version license dist.fileCount dist.unpackedSize dist-tags.latest
version = '1.0.0'
license = 'MIT'
dist.fileCount = 22
dist.unpackedSize = 107842
dist-tags.latest = '1.0.0'
```

**从 registry 真实安装**

```
$ npm i dsh-skill-dotnet-can-readonly@1.0.0
added 1 package, and audited 2 packages in 2s
```

装出来的文件与仓库副本**逐字节一致**：对比 25 个文件，0 处内容差异；
包内没有的 3 个是 `.gitignore` 与 `tools/` 下的两个开发期脚本（预期）。

对装出来的副本再跑一遍：`node --check` 两个 JS 文件通过、无头渲染断言全过、
`package.json`、两个 locale、`SKILL.md` frontmatter 均正常。

`tools/` 是开发期校验脚本，**不随 npm 包发布**；要复跑请用仓库里的
`readonly/tools/validate_bundle.py` 与 `readonly/tools/review_readonly.py`。

## 9. 1.0.1（2026-12-09）

1.0.0 发布后留下的两处收尾，不改功能面：

| 改动 | 说明 |
|---|---|
| README 措辞 | 「README 与中英文案随 locale 切换」→「标题与页面文案随界面语言切换」 |
| `tools/` 纳入 `files` | 两个自检脚本随包发布，第 8 节引用的命令安装后即可复跑 |

技能内容、侧栏页面、脚本与只读边界与 1.0.0 完全一致；文件数 22 → 24
（多出 `tools/validate_bundle.py`、`tools/review_readonly.py`）。

发布后核对：`npm view dsh-skill-dotnet-can-readonly dist.fileCount` 应为 24。

**发布结果（2026-12-09）**

```
$ npm view dsh-skill-dotnet-can-readonly version dist.fileCount dist.unpackedSize license dist-tags.latest
version = '1.0.1'
dist.fileCount = 24
dist.unpackedSize = 122027
license = 'MIT'
dist-tags.latest = '1.0.1'
```

从 registry 安装 `@1.0.1` 后核对：24 个文件与仓库副本逐字节一致（SHA256，0 处差异），
`node --check` 两个 JS 文件通过、无头渲染断言全过，且包内 `tools/` 两个脚本在安装目录
直接跑通（`validate_bundle.py`、`review_readonly.py` 均 `result: ok`）。

