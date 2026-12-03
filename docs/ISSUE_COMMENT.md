# Issue #966 补充评论（可直接粘贴）

Issue：<https://github.com/polang233/dsh-plugin-index/issues/966>

用途：给审核者补上可验证的发布凭证，减少他们自己核查的步骤。

---

## 评论正文

````markdown
补充发布状态与自测凭证。

**npm**
- `dsh-skill-dotnet-can-re@1.1.2`（latest，MIT）
- 版本列表：`1.1.2` 为当前唯一发布版本（早前的 `1.1.0` / `1.1.1` 已撤回）
- 源码：https://github.com/nancao-mac/dsh-skill-dotnet-can-re

```
$ npm view dsh-skill-dotnet-can-re version dist.fileCount dist.unpackedSize license
version = '1.1.2'
dist.fileCount = 20
dist.unpackedSize = 98581
license = 'MIT'

$ npm view dsh-skill-dotnet-can-re versions
[ '0.0.0-stage', '1.1.2' ]
```

**已从 npm 实际安装验证**（不是只看打包产物）：

```
$ npm i dsh-skill-dotnet-can-re@1.1.2
+ dsh-skill-dotnet-can-re 1.1.2     # 20 files

$ npm view dsh-skill-dotnet-can-re version
1.1.2
```

安装后确认：

- 技能 `dotnet-can-re` 进入技能目录，可被 `skill` 工具加载，也可用 `/dotnet-can-re` 显式调用；
- 侧边栏「CAN 工具逆向」页渲染正常，中英文案随 locale 切换（10 项渲染自检全部通过）；
- 插件行在 Plugins 中可见，`enabled: true`。

**分类**：Skills（技能）。

**关于内容**：技能里附的工厂通道案例已把帧字节、参数号、车型与零件号全部替换为示例值，只保留方法与解析规则，不包含任何第三方设备的真实协议数据。

谢谢审核 🙏
````

---

## 两个坑提醒

1. 上面用了四重反引号 ```` ```` ```` 包裹，避免和正文里的 ``` 代码块冲突；
2. 贴到 GitHub 后图片/代码块会自动渲染，不需要额外处理。

## 若审核要求补截图

在评论里追加 1–2 张：

1. 侧边栏「CAN 工具逆向」页整页；
2. 会话里 `/dotnet-can-re` 触发后的对话。

Win + Shift + S 截图，直接拖进评论框，遮掉个人路径。
