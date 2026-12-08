# 发布步骤

按顺序做，前一步没过就不要继续。

## 1. 放进仓库并提交

```powershell
# 本目录内容放到完整包仓库的子目录 readonly/
robocopy "D:\CN-DS AI\bundles\dsh-skill-dotnet-can-readonly" `
         "D:\CN-DS AI\bundles\dsh-skill-dotnet-can-re\readonly" /MIR /XD .git node_modules
```

`package.json` 的 `repository.directory` 已写成 `readonly`。推完代码再 publish，索引抓取时才拿得到 README 与图标。

## 2. 本地校验

```powershell
cd D:\CN-DS AI\bundles\dsh-skill-dotnet-can-readonly
python tools\validate_bundle.py
node --check index.js
node --check client.js
npm.cmd pack --dry-run
```

期望：JSON 全部可解析、patch 行 id 与本包同名、`client entry exists: True`、`files` 各项 `ok`、
实际上包文件不含测试脚本或本地路径。

## 3. 发布 npm

```powershell
npm.cmd publish --access public
npm.cmd view dsh-skill-dotnet-can-readonly version dist.fileCount license
```

## 4. 实际安装验证

```powershell
dsh plugin add dsh-skill-dotnet-can-readonly
```

装完确认：

- **Plugins** 里出现一行，`enabled: true`；
- 左侧栏多出 **CAN 只读分析**，中英文案随 locale 切换；
- 会话里 `skill("dotnet-can-readonly")` 能加载，`/dotnet-can-readonly` 可用；
- 与完整包同时安装时两个入口都在、互不覆盖。

## 5. 提交市场

按 `docs/MARKET_SUBMISSION.md` 填 issue 模板，并附 1–2 张真实截图。

## 6. 同步完整包

在 `dsh-skill-dotnet-can-re` 的 README 与市场描述里加一行：只读场景可直接用
`dsh-skill-dotnet-can-readonly`。完整包本身不改动。

## 7. 2FA 与暂存发布（本次实测）

- 账号开了 2FA 时，`npm publish` 需要 OTP。**在真终端里跑**：CLI 会打印浏览器授权链接
  （或提示 `Enter OTP:`）；后台/无 TTY 进程会直接报
  `This operation requires a one-time password`，只能人工过这一步。
- 发布成功后 registry 先出现 `0.0.0-stage` 占位版本，真实版本约 **3 分钟**后才可见；
  这段时间 `npm view versions` 只有占位版、`npm i <pkg>@<version>` 报 `ETARGET`。
  别急着判定失败，等 3–5 分钟再查。
- 校验点：`npm view <pkg> dist.fileCount dist.unpackedSize dist-tags.latest` 与本地
  `npm pack --dry-run` 的数字应一致（本次 22 / 107842 / 1.0.0）。
