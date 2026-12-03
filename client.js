/**
 * CAN 工具逆向 — sidebar entry and page for the bundled `dotnet-can-re` skill.
 *
 * The Host half of this package registers the skill; this half gives it a place
 * in the UI. The sidebar's global panel list addresses the `main` panel by the
 * same id, so one id (`dotnet-can-re`) wires the entry to its page.
 *
 * Visible text is driven by the Client locale service: both dictionaries are
 * registered under `dotnet-can-re`, the sidebar label is a thunk over the active
 * locale, and the page re-renders when the locale changes.
 */
window.__ModuleLoader__.load({
  id: 'dsh-skill-dotnet-can-re',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dotnet-can-re'
    const PANEL_ID = 'dotnet-can-re'
    const MONO = 'var(--dsw-font-mono,ui-monospace,SFMono-Regular,Consolas,monospace)'

    const CONTENT = {
      zh: {
        nav: 'CAN 工具逆向',
        kicker: '技能 · dotnet-can-re',
        title: 'CAN 工具逆向',
        lead:
          '把只有 EXE 的诊断工具还原成可实现的协议规格：字符串侦察 → 导出 IL → 定位方法 → 复原帧。' +
          '技能随插件提供，在对话里直接说要逆向哪个工具即可。',
        badges: ['随插件提供', '只读互操作分析'],
        promptsTitle: '怎么开始',
        promptsHint: '复制到对话里发送；发之前把尖括号里的占位换成你的真实路径。',
        prompts: [
          {
            title: '逆向一个新工具',
            text: '用 dotnet-can-re 逆向 "<你的 exe 路径>"，输出每个方法的 CAN 帧、参数表和应答解析规则。',
          },
          {
            title: '核对已有抓包',
            text: '用 dotnet-can-re 解析 "<你的 .trc 路径>"，与逆向出的帧逐字节对比，列出差异和可能原因。',
          },
          {
            title: '移植进自己的工程',
            text: '按 dotnet-can-re 的移植检查表，把 0x03A1 写车型 / 0x03A2 读零件号实现到我的工程里，并补一版帧级回归测试。',
          },
        ],
        flowTitle: '四步流程',
        flowNote: '在 PowerShell 里执行；下面的 scripts\\ 指插件内的 skills\\dotnet-can-re\\scripts\\ 目录。',
        steps: [
          {
            title: '字符串侦察',
            desc: '先建立「词汇表」：功能名、列名、按钮名、提示语。「可写/只读 + 字节数」直接给出字段语义。',
            cmd: 'python scripts\\dotnet_us_strings.py tool.exe us.txt',
          },
          {
            title: '导出 IL',
            desc: '只反射加载、只解码方法体，不执行业务代码。系统默认禁脚本，必须用 Bypass 调起。',
            cmd: 'powershell -NoProfile -ExecutionPolicy Bypass -File scripts\\il_dump.ps1 -AssemblyPath tool.exe -OutFile il.txt',
          },
          {
            title: '定位方法',
            desc: '用列名 ldstr 找点击分发，用 0xA1 一类服务码找写分支，用功能名定位发送函数。',
            cmd: 'Select-String -Path il.txt -Pattern \'"facBtnR"|0xA1\'',
          },
          {
            title: '复原帧',
            desc: '重放 TPCANMsg.DATA[i] = 常量，直接得到工具能发出的每一帧。',
            cmd: 'python scripts\\il_frames.py il.txt > frames.txt',
          },
        ],
        verifyLabel: '交叉验证（可选）',
        verifyCmd: 'python scripts\\trc_uds_decode.py trace.trc --did F1CB',
        verifyDesc:
          '私有通道不走 ISO-TP，脚本不识别时直接在 .trc 里搜字节：Select-String -Path trace.trc -Pattern "11 A2 02 03 A1"',
        rulesTitle: '五条硬结论',
        rules: [
          '帧里只由常量拼成的部分能自动复原；载荷来自输入的，要回读 IL 里的转换函数（例如 string_to_Hex("3413") → 34 13，是 HEX 文本，不是十进制或 BCD）。',
          '私有通道常常没有 ISO-TP：固定 8 字节，<帧号> <服务> <len> … 自带头长度，首帧与续帧的数据起点不同。',
          'ECU 会把请求帧原样回显在应答 ID 上，必须过滤，否则把回声当应答。',
          '少一步前置握手（进入工厂模式/扩展会话）时，ECU 往往回「空应答」，极易被误读成全 0。',
          '写入偶发无应答是常态：写要重试，写完要回读校验。',
        ],
        caseTitle: '实战样例 · OEM 工厂通道',
        caseSub: 'VendorTool · 工厂诊断测试页',
        channelLabel: '通道',
        channelHead: ['项目', '取值'],
        channel: [
          ['请求 / 应答 ID', '0x700 / 0x701'],
          ['链路层', '无 ISO-TP，固定 8 字节经典 CAN'],
          ['请求格式', '11 <服务> <len> <载荷…> 00…'],
          ['应答格式', '<帧号> <服务> <len> <seq> <id_hi> <id_lo> <数据…>'],
        ],
        framesLabel: '服务与帧',
        framesHead: ['动作', '8 字节帧'],
        frames: [
          ['进入工厂模式', 'AA BB CC DD EE FF 00 11'],
          ['退出工厂模式', '11 00 FF EE DD CC BB AA'],
          ['读参数', '11 A2 02 <id_hi> <id_lo> 00 00 00'],
          ['写参数', '11 A1 04 <id_hi> <id_lo> <b0> <b1> 00'],
        ],
        replyTitle: '应答解析（最容易搞错的一步）',
        replyLines: [
          '首帧  11 A2 05 00 03 A1 34 12   → 数据从第 6 字节开始',
          '续帧  32 A2 32 35 30 31 30 31   → 数据从第 2 字节开始',
        ],
        replyNote: 'len = 3 + 数据长度；首帧带 seq 与参数号，续帧没有这两个头。',
        caseNote:
          '实测流程（数值为示例）：读车型 3412 → 写 3413 → 回读 3413；零件号随之变成 20250202（车型→件号由 ECU 内部换算）。标准 UDS 22 F1CB 给出同一零件号，可用来交叉验证。',
        scriptsTitle: '随插件交付的脚本',
        scriptsHead: ['脚本', '作用'],
        scripts: [
          ['dotnet_us_strings.py', '导出 .NET #US 字符串堆（字面量）'],
          ['dotnet_strings.py', '再加 #Strings 标识符堆（类/方法/字段名）'],
          ['il_dump.ps1', 'IL 反汇编：反射加载 + 逐方法解码'],
          ['il_frames.py', '从 IL 复原 CAN 帧'],
          ['trc_uds_decode.py', '.trc → ISO-TP 重组 → UDS 消息'],
        ],
        footer:
          '边界：只适用于 .NET 程序集；原生 C/C++、加壳或混淆的目标请直接用 IDA/Ghidra。仅做只读互操作分析：不修改、不重打包、不二次分发原工具。',
        copy: '复制',
        copied: '已复制',
        copyFail: '复制失败，请手动选中',
      },
      en: {
        nav: 'CAN tool reverse engineering',
        kicker: 'SKILL · dotnet-can-re',
        title: 'CAN tool reverse engineering',
        lead:
          'Turn a tool that ships only as an EXE into an implementable protocol spec: string recon → IL dump → locate methods → rebuild frames. ' +
          'The skill ships with this plugin; just say which tool to reverse in the chat.',
        badges: ['Ships with this plugin', 'Read-only analysis'],
        promptsTitle: 'Get started',
        promptsHint: 'Copy one into the chat and send it; replace the bracketed placeholder with your real path first.',
        prompts: [
          {
            title: 'Reverse a new tool',
            text: 'Use dotnet-can-re to reverse "<your exe path>" and report every CAN frame per method, the parameter table, and the reply-parsing rules.',
          },
          {
            title: 'Cross-check a trace',
            text: 'Use dotnet-can-re to decode "<your .trc path>", compare it byte by byte with the reversed frames, and list the differences.',
          },
          {
            title: 'Port it into my project',
            text: 'Using the porting checklist in dotnet-can-re, implement write 0x03A1 and read 0x03A2 in my project and add a frame-level regression test.',
          },
        ],
        flowTitle: 'Four steps',
        flowNote: 'Run these in PowerShell; scripts\\ below means skills\\dotnet-can-re\\scripts\\ inside the plugin.',
        steps: [
          {
            title: 'String recon',
            desc: 'Build the vocabulary: feature names, column names, button names, prompts. Writable/read-only plus a byte count is the field semantics.',
            cmd: 'python scripts\\dotnet_us_strings.py tool.exe us.txt',
          },
          {
            title: 'Dump the IL',
            desc: 'Reflection-load and decode method bodies only; no business code runs. Scripts are blocked by default, so launch with Bypass.',
            cmd: 'powershell -NoProfile -ExecutionPolicy Bypass -File scripts\\il_dump.ps1 -AssemblyPath tool.exe -OutFile il.txt',
          },
          {
            title: 'Locate methods',
            desc: 'Find click dispatch by column-name ldstr, the write branch by service codes such as 0xA1, and send functions by feature names.',
            cmd: 'Select-String -Path il.txt -Pattern \'"facBtnR"|0xA1\'',
          },
          {
            title: 'Rebuild frames',
            desc: 'Replay TPCANMsg.DATA[i] = constant to get every frame the tool can send.',
            cmd: 'python scripts\\il_frames.py il.txt > frames.txt',
          },
        ],
        verifyLabel: 'Cross-check (optional)',
        verifyCmd: 'python scripts\\trc_uds_decode.py trace.trc --did F1CB',
        verifyDesc:
          'A private channel skips ISO-TP; when the script cannot decode it, search the .trc for raw bytes: Select-String -Path trace.trc -Pattern "11 A2 02 03 A1"',
        rulesTitle: 'Five hard-won findings',
        rules: [
          'Only frame parts built from constants rebuild automatically. When the payload comes from input, read the IL conversion: string_to_Hex("3413") → 34 13 is HEX text, not decimal or BCD.',
          'Private channels often skip ISO-TP: fixed 8 bytes, <frame no> <service> <len> … with their own length header, and the data start differs between the first and the continuation frame.',
          'An ECU echoes the request on the reply ID — filter it, or the echo is read as the answer.',
          'Without the prerequisite handshake (factory mode, extended session) the ECU answers empty, which is easily misread as all zeros.',
          'A missing reply to a write is normal: retry the write, then read back to verify.',
        ],
        caseTitle: 'Worked case · OEM factory channel',
        caseSub: 'VendorTool · factory diagnostic page',
        channelLabel: 'Channel',
        channelHead: ['Item', 'Value'],
        channel: [
          ['Request / reply ID', '0x700 / 0x701'],
          ['Link layer', 'No ISO-TP; fixed 8-byte classic CAN'],
          ['Request', '11 <service> <len> <payload…> 00…'],
          ['Reply', '<frame no> <service> <len> <seq> <id_hi> <id_lo> <data…>'],
        ],
        framesLabel: 'Services and frames',
        framesHead: ['Action', '8-byte frame'],
        frames: [
          ['Enter factory mode', 'AA BB CC DD EE FF 00 11'],
          ['Exit factory mode', '11 00 FF EE DD CC BB AA'],
          ['Read parameter', '11 A2 02 <id_hi> <id_lo> 00 00 00'],
          ['Write parameter', '11 A1 04 <id_hi> <id_lo> <b0> <b1> 00'],
        ],
        replyTitle: 'Reply parsing (the easiest step to get wrong)',
        replyLines: [
          'first frame  11 A2 05 00 03 A1 34 12   → data starts at byte 6',
          'continuation 32 A2 32 35 30 31 30 31   → data starts at byte 2',
        ],
        replyNote: 'len = 3 + data length; the first frame carries seq and the parameter id, the continuation frame does not.',
        caseNote:
          'Illustrative run: read 3412 → write 3413 → read back 3413; the part number followed to 20250202 (the ECU derives it from the vehicle type). Standard UDS 22 F1CB returns the same part number, which cross-checks the private channel.',
        scriptsTitle: 'Scripts shipped with the plugin',
        scriptsHead: ['Script', 'Purpose'],
        scripts: [
          ['dotnet_us_strings.py', 'Exports the .NET #US string heap (literals)'],
          ['dotnet_strings.py', 'Adds the #Strings identifier heap (type/method/field names)'],
          ['il_dump.ps1', 'IL disassembler: reflection load plus per-method decoding'],
          ['il_frames.py', 'Rebuilds CAN frames from the IL'],
          ['trc_uds_decode.py', '.trc → ISO-TP reassembly → UDS messages'],
        ],
        footer:
          'Scope: .NET assemblies only; for native C/C++, packed or obfuscated targets use IDA/Ghidra. Interoperability analysis only: do not modify, repack, or redistribute the original tool.',
        copy: 'Copy',
        copied: 'Copied',
        copyFail: 'Copy failed, select manually',
      },
    }

    /** Flatten a nested content object into `a.b.0.c` string entries for the locale registry. */
    function flatten(source, prefix, out) {
      const target = out === undefined ? {} : out
      const head = prefix === undefined ? '' : prefix
      for (const key of Object.keys(source)) {
        const path = head === '' ? key : head + '.' + key
        const value = source[key]
        if (typeof value === 'string') target[path] = value
        else if (Array.isArray(value)) {
          value.forEach((item, index) => flatten({ [String(index)]: item }, path, target))
        } else if (value !== null && typeof value === 'object') flatten(value, path, target)
      }
      return target
    }

    const FLAT = { zh: flatten(CONTENT.zh), en: flatten(CONTENT.en) }

    /** Regional and script variants of Chinese read the same dictionary. */
    function pick(localeId) {
      if (typeof localeId === 'string' && localeId.toLowerCase().startsWith('zh')) return CONTENT.zh
      return CONTENT.en
    }

    function createUseLocale(locale) {
      return function useLocale() {
        const read = () => locale.getSnapshot().active
        const [active, setActive] = React.useState(read)
        React.useEffect(() => locale.subscribe(() => setActive(read())), [])
        return active
      }
    }

    const CSS = [
      '.dcr-panel{box-sizing:border-box;height:100%;min-height:0;display:flex;flex-direction:column;',
      'color:var(--dsw-alias-label-primary,#1f2328);padding:calc(28px + var(--dsh-frame-top-clearance,0px)) 0 0}',
      '.dcr-scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}',
      '.dcr-wrap{max-width:960px;margin:0 auto;padding:0 clamp(16px,4vw,48px) 56px;',
      'display:flex;flex-direction:column;gap:26px}',
      '.dcr-head{display:flex;flex-direction:column;gap:7px;padding-top:4px}',
      '.dcr-kicker{font-size:11px;line-height:16px;letter-spacing:.08em;text-transform:uppercase;',
      'color:var(--dsw-alias-label-tertiary,#8b93a1)}',
      '.dcr-title{margin:0;font-size:17px;line-height:24px;font-weight:600}',
      '.dcr-lead{margin:0;max-width:64ch;font-size:12.5px;line-height:19px;',
      'color:var(--dsw-alias-label-secondary,#5c6570)}',
      '.dcr-badges{display:flex;flex-wrap:wrap;gap:8px;margin-top:2px}',
      '.dcr-badge{display:inline-flex;align-items:center;padding:2px 9px;border-radius:999px;',
      'border:1px solid var(--dsw-alias-border-l1,#e3e6ea);font-size:11px;line-height:16px;',
      'color:var(--dsw-alias-label-secondary,#5c6570)}',
      '.dcr-sec{display:flex;flex-direction:column;gap:10px}',
      '.dcr-sec-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px}',
      '.dcr-sec-title{margin:0;font-size:14px;line-height:20px;font-weight:600}',
      '.dcr-sec-note{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#8b93a1)}',
      '.dcr-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(232px,1fr));gap:10px}',
      '.dcr-card{display:flex;flex-direction:column;gap:8px;padding:13px 15px;',
      'border-radius:var(--dsw-radius-xl,14px);',
      'border:.5px solid var(--dsw-alias-settings-card-stroke,var(--dsw-alias-border-l2,#00000029));',
      'background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-2,#f9fafb))}',
      '.dcr-row{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}',
      '.dcr-card-title{font-size:13px;line-height:19px;font-weight:600}',
      '.dcr-card-text{margin:0;font-size:12px;line-height:19px;color:var(--dsw-alias-label-secondary,#5c6570)}',
      '.dcr-btn{flex:none;font:inherit;font-size:11px;line-height:16px;padding:3px 9px;',
      'border-radius:var(--dsw-radius-sm,8px);border:1px solid var(--dsw-alias-border-l1,#e3e6ea);',
      'background:transparent;cursor:pointer;color:var(--dsw-alias-label-secondary,#5c6570);',
      'white-space:nowrap;transition:background-color .12s,color .12s,border-color .12s}',
      '.dcr-btn:hover{background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2328)}',
      '.dcr-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4f6ef7);outline-offset:1px}',
      '.dcr-btn-done{color:var(--dsw-alias-state-success-primary,#1a7f37);',
      'border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#1a7f37) 34%,transparent)}',
      '.dcr-btn-fail{color:var(--dsw-alias-state-error-primary,#c4314b);',
      'border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#c4314b) 34%,transparent)}',
      '.dcr-code{margin:0;padding:8px 10px;overflow-x:auto;white-space:pre;tab-size:2;',
      'border-radius:var(--dsw-radius-sm,8px);border:1px solid var(--dsw-alias-border-l1,#e3e6ea);',
      'background:var(--dsw-alias-bg-base,#fff);font-family:' + MONO + ';',
      'font-size:11.5px;line-height:18px;color:var(--dsw-alias-label-primary,#1f2328)}',
      '.dcr-steps{display:flex;flex-direction:column;gap:16px}',
      '.dcr-step{display:grid;grid-template-columns:22px minmax(0,1fr);gap:8px 12px;align-items:start}',
      '.dcr-num{width:22px;height:22px;border-radius:999px;display:flex;align-items:center;justify-content:center;',
      'font-size:11px;font-weight:600;color:var(--dsw-alias-brand-primary,#4f6ef7);',
      'border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary,#4f6ef7) 26%,transparent);',
      'background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4f6ef7) 12%,transparent)}',
      '.dcr-step-body{display:flex;flex-direction:column;gap:6px;min-width:0}',
      '.dcr-step-title{font-size:13px;line-height:20px;font-weight:600}',
      '.dcr-step-desc{margin:0;font-size:12px;line-height:19px;color:var(--dsw-alias-label-secondary,#5c6570)}',
      '.dcr-rules{display:flex;flex-direction:column}',
      '.dcr-rule{display:grid;grid-template-columns:18px minmax(0,1fr);gap:8px;padding:9px 0;',
      'border-top:1px solid var(--dsw-alias-border-l1,#e3e6ea);font-size:12.5px;line-height:20px}',
      '.dcr-rule:first-child{border-top:0;padding-top:0}',
      '.dcr-rule-n{font-size:12px;color:var(--dsw-alias-label-tertiary,#8b93a1);font-variant-numeric:tabular-nums}',
      '.dcr-tablewrap{overflow-x:auto;border-radius:var(--dsw-radius-lg,10px);',
      'border:1px solid var(--dsw-alias-border-l1,#e3e6ea)}',
      '.dcr-table{width:100%;border-collapse:collapse;font-size:12.5px;line-height:19px}',
      '.dcr-table th{text-align:left;padding:8px 12px;white-space:nowrap;font-size:11px;font-weight:600;',
      'letter-spacing:.02em;color:var(--dsw-alias-label-tertiary,#8b93a1);',
      'background:var(--dsw-alias-bg-layer-2,#f3f4f6);border-bottom:1px solid var(--dsw-alias-border-l1,#e3e6ea)}',
      '.dcr-table td{padding:8px 12px;vertical-align:top;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e6ea)}',
      '.dcr-table tr:last-child td{border-bottom:0}',
      '.dcr-mono{font-family:' + MONO + ';font-size:12px;white-space:nowrap;letter-spacing:.01em}',
      '.dcr-case{display:flex;flex-direction:column;gap:12px}',
      '.dcr-case-label{font-size:11px;line-height:16px;letter-spacing:.04em;text-transform:uppercase;',
      'color:var(--dsw-alias-label-tertiary,#8b93a1)}',
      '.dcr-note{margin:0;font-size:12px;line-height:19px;color:var(--dsw-alias-label-secondary,#5c6570)}',
      '.dcr-footer{border-top:1px solid var(--dsw-alias-border-l1,#e3e6ea);padding-top:13px;',
      'font-size:12px;line-height:19px;color:var(--dsw-alias-label-tertiary,#8b93a1)}',
      '@media (prefers-reduced-motion:reduce){.dcr-btn{transition:none}}',
    ].join('')

    function CopyButton({ text, label, doneLabel, failLabel }) {
      const [state, setState] = React.useState('idle')
      React.useEffect(() => {
        if (state === 'idle') return undefined
        const timer = setTimeout(() => setState('idle'), 1600)
        return () => clearTimeout(timer)
      }, [state])
      const onCopy = () => {
        const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard
        if (clipboard === undefined || typeof clipboard.writeText !== 'function') {
          setState('fail')
          return
        }
        try {
          Promise.resolve(clipboard.writeText(text)).then(
            () => setState('done'),
            () => setState('fail'),
          )
        } catch (error) {
          setState('fail')
        }
      }
      const failed = state === 'fail'
      return h(
        'button',
        {
          type: 'button',
          className:
            'dcr-btn' + (state === 'done' ? ' dcr-btn-done' : failed ? ' dcr-btn-fail' : ''),
          onClick: onCopy,
          title: failed ? label + ' · ' + failLabel : text,
          'aria-label': label + ': ' + text,
        },
        h(
          'span',
          { role: 'status', 'aria-live': 'polite' },
          state === 'done' ? doneLabel : failed ? failLabel : label,
        ),
      )
    }

    function Row({ title, text, copy, copied, copyFail }) {
      return h(
        'div',
        { className: 'dcr-card' },
        h(
          'div',
          { className: 'dcr-row' },
          h('span', { className: 'dcr-card-title' }, title),
          h(CopyButton, { text, label: copy, doneLabel: copied, failLabel: copyFail }),
        ),
        h('p', { className: 'dcr-card-text' }, text),
      )
    }

    function CodeBlock({ lines }) {
      return h('pre', { className: 'dcr-code' }, (lines || []).join('\n'))
    }

    function Table({ head, rows, mono }) {
      return h(
        'div',
        { className: 'dcr-tablewrap' },
        h(
          'table',
          { className: 'dcr-table' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              (head || []).map((cell) => h('th', { key: cell, scope: 'col' }, cell)),
            ),
          ),
          h(
            'tbody',
            null,
            (rows || []).map((row, index) =>
              h(
                'tr',
                { key: String(index) },
                row.map((cell, column) =>
                  h(
                    'td',
                    {
                      key: String(column),
                      className: mono !== undefined && mono.includes(column) ? 'dcr-mono' : undefined,
                    },
                    cell,
                  ),
                ),
              ),
            ),
          ),
        ),
      )
    }

    function Section({ title, note, children }) {
      return h(
        'section',
        { className: 'dcr-sec' },
        h(
          'div',
          { className: 'dcr-sec-head' },
          h('h2', { className: 'dcr-sec-title' }, title),
          note === undefined ? null : h('p', { className: 'dcr-sec-note' }, note),
        ),
        children,
      )
    }

    function CanRePage({ useLocale }) {
      const d = pick(useLocale())
      return h(
        'div',
        { className: 'dcr-panel' },
        h('style', null, CSS),
        h(
          'div',
          { className: 'dcr-scroll' },
          h(
            'div',
            { className: 'dcr-wrap' },
            h(
              'header',
              { className: 'dcr-head' },
              h('div', { className: 'dcr-kicker' }, d.kicker),
              h('h1', { className: 'dcr-title' }, d.title),
              h('p', { className: 'dcr-lead' }, d.lead),
              h(
                'div',
                { className: 'dcr-badges' },
                (d.badges || []).map((badge) => h('span', { key: badge, className: 'dcr-badge' }, badge)),
              ),
            ),

            h(
              Section,
              { title: d.promptsTitle, note: d.promptsHint },
              h(
                'div',
                { className: 'dcr-cards' },
                (d.prompts || []).map((prompt) =>
                  h(Row, {
                    key: prompt.title,
                    title: prompt.title,
                    text: prompt.text,
                    copy: d.copy,
                    copied: d.copied,
                    copyFail: d.copyFail,
                  }),
                ),
              ),
            ),

            h(
              Section,
              { title: d.flowTitle, note: d.flowNote },
              h(
                'div',
                { className: 'dcr-steps' },
                (d.steps || []).map((step, index) =>
                  h(
                    'div',
                    { key: step.title, className: 'dcr-step' },
                    h('span', { className: 'dcr-num' }, String(index + 1)),
                    h(
                      'div',
                      { className: 'dcr-step-body' },
                      h(
                        'div',
                        { className: 'dcr-row' },
                        h('span', { className: 'dcr-step-title' }, step.title),
                        h(CopyButton, {
                          text: step.cmd,
                          label: d.copy,
                          doneLabel: d.copied,
                          failLabel: d.copyFail,
                        }),
                      ),
                      h('p', { className: 'dcr-step-desc' }, step.desc),
                      h(CodeBlock, { lines: [step.cmd] }),
                    ),
                  ),
                ),
              ),
              h(
                'div',
                { className: 'dcr-card' },
                h(
                  'div',
                  { className: 'dcr-row' },
                  h('span', { className: 'dcr-card-title' }, d.verifyLabel),
                  h(CopyButton, {
                    text: d.verifyCmd,
                    label: d.copy,
                    doneLabel: d.copied,
                    failLabel: d.copyFail,
                  }),
                ),
                h(CodeBlock, { lines: [d.verifyCmd] }),
                h('p', { className: 'dcr-card-text' }, d.verifyDesc),
              ),
            ),

            h(
              Section,
              { title: d.rulesTitle },
              h(
                'div',
                { className: 'dcr-rules' },
                (d.rules || []).map((rule, index) =>
                  h(
                    'div',
                    { key: String(index), className: 'dcr-rule' },
                    h('span', { className: 'dcr-rule-n' }, String(index + 1) + '.'),
                    h('span', null, rule),
                  ),
                ),
              ),
            ),

            h(
              Section,
              { title: d.caseTitle, note: d.caseSub },
              h(
                'div',
                { className: 'dcr-case' },
                h('span', { className: 'dcr-case-label' }, d.channelLabel),
                h(Table, { head: d.channelHead, rows: d.channel, mono: [1] }),
                h('span', { className: 'dcr-case-label' }, d.framesLabel),
                h(Table, { head: d.framesHead, rows: d.frames, mono: [1] }),
                h('span', { className: 'dcr-case-label' }, d.replyTitle),
                h(CodeBlock, { lines: d.replyLines }),
                h('p', { className: 'dcr-note' }, d.replyNote),
                h('p', { className: 'dcr-note' }, d.caseNote),
              ),
            ),

            h(
              Section,
              { title: d.scriptsTitle },
              h(Table, { head: d.scriptsHead, rows: d.scripts, mono: [0] }),
            ),

            h('p', { className: 'dcr-footer' }, d.footer),
          ),
        ),
      )
    }

    /** CAN bus rail with three nodes: one concept, legible at 16 px. */
    function CanIcon({ size }) {
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          style: { display: 'block' },
        },
        h('path', { d: 'M2.5 15.5h19' }),
        h('path', { d: 'M6.5 15.5V11' }),
        h('path', { d: 'M12 15.5V9' }),
        h('path', { d: 'M17.5 15.5V11' }),
        h('circle', { cx: 6.5, cy: 9.3, r: 1.9, fill: 'currentColor', stroke: 'none' }),
        h('circle', { cx: 12, cy: 7.3, r: 1.9, fill: 'currentColor', stroke: 'none' }),
        h('circle', { cx: 17.5, cy: 9.3, r: 1.9, fill: 'currentColor', stroke: 'none' }),
      )
    }

    const inject = ['slots', 'locale']

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh: FLAT.zh, en: FLAT.en }), NS + ': dictionaries')

      const locale = ctx.locale
      const t = locale.bind(NS)
      const useLocale = createUseLocale(locale)

      /**
       * The sidebar label reads the registered dictionary; when the active locale
       * has no entry in it (a regional variant this package does not ship), it
       * falls back to the content dictionary of the same page.
       */
      const navLabel = () => {
        const translated = t('nav')
        return typeof translated === 'string' && translated !== 'nav'
          ? translated
          : pick(locale.getSnapshot().active).nav
      }

      ctx.slots.inject('main', () =>
        ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS }, () => h(CanRePage, { useLocale })),
      )

      ctx.slots.inject('sidebar.panellist', () => {
        const off = ctx.slots.register(
          {
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 30,
            label: navLabel,
            locale: NS,
          },
          (owner) => h(CanIcon, { size: (owner && owner.size) || 16 }),
        )
        return typeof off === 'function' ? off : () => {}
      })
    }

    return { name: NS, inject, apply }
  },
})
