# 市场收录申请（可直接复制）

提交地址：<https://github.com/polang233/dsh-plugin-index/issues/new?template=plugin-add.yml>

审核为人工，索引每 6 小时重建一次。

---

## 标题

```
[plugin-add] dsh-skill-dotnet-can-readonly
```

## 插件地址 / Plugin link

```
dsh-skill-dotnet-can-readonly
```

## 简短说明 / Summary

```
给 DSH 增加一个只读技能 dotnet-can-readonly 和侧栏「CAN 只读分析」页：把只有 EXE、没有协议文档的 .NET CAN/UDS 诊断工具，还原成可实现的读帧、只读参数表与应答解析规则 —— 字符串侦察 → 导出 IL → 定位读方法 → 复原读帧，并与 .trc 抓包交叉验证。

这是 dsh-skill-dotnet-can-re 的只读拆分版：保留方法与脚本，去掉车辆写入、安全访问（0x27）与工厂模式握手相关内容。技能与页面都明确声明边界，遇到写/工厂类需求会说明超出范围。

适用于任何 .NET 程序集的 OEM 诊断工具；原生 C/C++ 或加壳程序会提示改用 IDA/Ghidra。仅做只读互操作分析。
```

## 插件实际效果 / Plugin screenshots

可选，1–6 张真实使用截图。建议：

1. 侧栏「CAN 只读分析」页面整页；
2. 会话里执行 `/dotnet-can-readonly` 后的读帧输出。

注意：遮掉 token、密钥、个人路径与真实报文数据。

## 补充信息 / Additional details

```
- npm：dsh-skill-dotnet-can-readonly@1.0.1（MIT）
- 源码目录：https://github.com/nancao-mac/dsh-skill-dotnet-can-re/tree/main/readonly
- Logo：包内 icon.svg（原创）
- 建议分类：Skills（技能）
- engines.dsh: >=0.2.2-rc.5
- 能力范围：只读分析。写入、安全访问、工厂模式相关内容不在本包内
- 与 dsh-skill-dotnet-can-re 的关系：同一方法学的只读拆分版，技能名、面板 id、Loader 行均独立，可共存
```

## 关于能力范围的说明（可附在评论里）

本包是为回应「把车辆写入与工厂模式能力拆开」而单独发布的只读包。拆分边界见包内
`docs/SCOPE.md`：读帧、只读参数表、应答解析、抓包交叉验证保留；写服务帧格式、写重试与
回读、`0x27` 安全访问、工厂模式进入/退出握手、工厂通道复盘全部移除。

原包 `dsh-skill-dotnet-can-re` 继续保持完整版。若市场只接受只读能力，请只收录本包。

## 提交前自检

| 项 | 状态 |
|---|---|
| 公开源码目录 | ✅ `readonly/`（main 分支） |
| 可安装的 npm 版本 | ✅ `dsh-skill-dotnet-can-readonly@1.0.1`（MIT，24 个文件） |
| 明确许可证 | ✅ MIT（含 LICENSE） |
| 自有 Logo | ✅ icon.svg |
| 描述完整（中英） | ✅ locale/zh.json + locale/en.json + README |
| engines.dsh | ✅ >=0.2.2-rc.5 |
| 只读边界声明 | ✅ README / SKILL.md / 页面文案 / docs/SCOPE.md |
| 已脱敏 | ✅ 无供应商名、工具文件名、内部项目名与真实协议值 |
