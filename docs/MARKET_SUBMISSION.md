# 市场收录申请（可直接复制）

提交地址：<https://github.com/polang233/dsh-plugin-index/issues/new?template=plugin-add.yml>

审核为人工，索引每 6 小时重建一次。

以下四段按模板字段一一对应，直接粘贴即可。

---

## 标题

```
[plugin-add] dsh-skill-dotnet-can-re
```

## 插件地址 / Plugin link

```
dsh-skill-dotnet-can-re
```

填 npm 包名比填仓库地址更好：索引按包名抓取版本与发布时间。

## 简短说明 / Summary

```
给 DSH 增加一个 dotnet-can-re 技能和同名侧边栏页面：把只有 EXE、没有协议文档的 .NET CAN/UDS 诊断工具逆向成可实现的帧格式 —— 字符串侦察 → 导出 IL → 定位方法 → 复原 CAN 帧，并与 .trc 抓包交叉验证。

内置 OEM 工厂私有通道的完整复盘（帧结构、参数表、多帧应答解析规则，数值已用示例值替换），以及 5 个可复用脚本（字符串堆导出、IL 反汇编、帧复原、.trc 解码、bundle 校验）。

适用于任何 .NET 程序集的 OEM 诊断工具；原生 C/C++ 或加壳程序会明确提示改用 IDA/Ghidra。仅做只读互操作分析。
```

## 插件实际效果 / Plugin screenshots

可选，1–6 张真实使用截图。建议拍这两张：

1. 侧边栏「CAN 工具逆向」页面（能看到标题与说明卡片）；
2. 会话里执行 `/dotnet-can-re` 后被加载、并输出帧列表的过程。

注意事项：

- 不要放 logo、装饰边框或广告图；
- 提交前遮掉 token、密钥、个人路径与真实报文数据。

## 补充信息 / Additional details

```
- npm：dsh-skill-dotnet-can-re@1.1.2（MIT）
- 源码：https://github.com/nancao-mac/dsh-skill-dotnet-can-re
- Logo：仓库内 icon.svg（原创）
- 建议分类：Skills（技能）
- 已实测：DeepSeek Harness 0.2.2-rc.5 / Windows 11 x64
  - 技能可被目录发现并通过 skill 工具加载；显式 /dotnet-can-re 调用可用
  - 侧边栏页面渲染正常，中英文案随 locale 切换（10 项渲染自检通过）
  - 脚本可对 .NET 诊断工具跑通，能复原读/写/进入工厂模式帧
- package.json 已声明 engines.dsh: >=0.2.2-rc.5、repository、homepage
```

---

## 提交前自检

| 项 | 状态 |
|---|---|
| 公开源码仓库 | ✅ github.com/nancao-mac/dsh-skill-dotnet-can-re |
| 可安装的 npm 版本 | ✅ 1.1.2（latest） |
| 明确许可证 | ✅ MIT（仓库含 LICENSE 文件） |
| 自有 Logo | ✅ icon.svg |
| 描述完整（中英） | ✅ locale/zh.json + locale/en.json + README |
| engines.dsh | ✅ >=0.2.2-rc.5 |
| 已脱敏 | ✅ 无供应商名、工具文件名、内部项目名与真实协议值 |

## 若被要求补充材料

常见反馈与应对：

| 反馈 | 应对 |
|---|---|
| 要更多截图 | 补侧边栏页 + 会话调用的实际界面，别用示意图 |
| 描述太抽象 | 加一句「装完后会看到什么」，例如「左栏多一个 CAN 工具逆向页，会话里可直接 `/dotnet-can-re`」 |
| 分类不合适 | skills（技能）为主，若模板允许多选可加 development |
| 版本抓不到 | 确认 `dist-tags.latest` 指向 1.1.2，`npm view dsh-skill-dotnet-can-re version` |

## 审核通过后

索引里会出现一条 `dsh-skill-dotnet-can-re`，可在 README 顶部加徽章：

```md
[![开放插件市场](https://img.shields.io/endpoint?url=https%3A%2F%2Fdshopen.org%2Fbadge%2Fdsh-skill-dotnet-can-re.json)](https://dshopen.org/zh/plugins/dsh-skill-dotnet-can-re/)
```

## 需要下架时

用另一个模板：<https://github.com/polang233/dsh-plugin-index/issues/new?template=plugin-remove.yml>
