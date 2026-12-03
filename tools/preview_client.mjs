#!/usr/bin/env node
/**
 * Load the bundle's Client half outside the browser and check what it registers.
 *
 * It substitutes a tiny React (createElement plus inert hooks), a stub slot
 * registry and a stub locale service, so the module's own `apply()` runs for
 * real: registrations, both dictionaries, the sidebar label, and a full render
 * of the page in every locale. Run it with any modern Node:
 *
 *   node tools/preview_client.mjs
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const CLIENT = new URL('../client.js', import.meta.url)
const PACKAGE = new URL('../package.json', import.meta.url)
const FAILURES = []

function check(condition, message) {
  if (condition) {
    console.log('ok   ' + message)
  } else {
    console.log('FAIL ' + message)
    FAILURES.push(message)
  }
}

/** Theme tokens this host declares; the extra ones were confirmed against the installed theme. */
const TOKENS = new Set([
  '--dsw-alias-bg-base',
  '--dsw-alias-bg-layer-1',
  '--dsw-alias-bg-layer-2',
  '--dsw-alias-bg-overlay',
  '--dsw-alias-border-l1',
  '--dsw-alias-border-l2',
  '--dsw-alias-brand-primary',
  '--dsw-alias-label-caption',
  '--dsw-alias-label-primary',
  '--dsw-alias-label-secondary',
  '--dsw-alias-label-tertiary',
  '--dsw-alias-settings-card-fill',
  '--dsw-alias-settings-card-stroke',
  '--dsw-alias-state-error-primary',
  '--dsw-alias-state-idle-primary',
  '--dsw-alias-state-success-primary',
  '--dsw-alias-state-warn-primary',
  '--dsw-font-mono',
  '--dsw-radius-lg',
  '--dsw-radius-sm',
  '--dsw-radius-xl',
  '--dsw-specific-sidebar-fill',
])

// --- module loader stub -----------------------------------------------------
const packages = []
globalThis.window = {
  __ModuleLoader__: {
    load(entry) {
      packages.push(entry)
    },
  },
}

// --- React stub -------------------------------------------------------------
const React = {
  createElement(type, props, ...children) {
    return { type, props: props ?? {}, children: children.flat(Number.POSITIVE_INFINITY) }
  },
  useState(initial) {
    return [typeof initial === 'function' ? initial() : initial, () => {}]
  },
  useEffect() {},
}

function render(node) {
  if (node === null || node === undefined || node === false || node === true) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(render).join('')
  if (typeof node === 'function') return render(node({}))
  if (typeof node !== 'object') return ''
  if (node.type === 'style') return ''
  if (typeof node.type === 'function') {
    return render(node.type({ ...node.props, children: node.children }))
  }
  return node.children.map(render).join('')
}

/** Flatten the tree into host elements, expanding function components. */
function elements(node, out) {
  const list = out ?? []
  const visit = (current) => {
    if (current === null || current === undefined || current === false) return
    if (Array.isArray(current)) {
      current.forEach(visit)
      return
    }
    if (typeof current !== 'object') return
    if (typeof current.type === 'function') {
      visit(current.type({ ...current.props, children: current.children }))
      return
    }
    list.push(current)
    ;(current.children ?? []).forEach(visit)
  }
  visit(node)
  return list
}

// --- service stubs ----------------------------------------------------------
function createContext(localeId) {
  const registrations = []
  const dictionaries = []
  const ctx = {
    effect(callback) {
      const off = callback()
      return typeof off === 'function' ? off : () => {}
    },
    locale: {
      getSnapshot: () => ({ active: localeId }),
      subscribe: () => () => {},
      bind(namespace) {
        return (key) => {
          const entry = dictionaries.find((item) => item.namespace === namespace)
          if (entry === undefined) return key
          // The host resolves a regional id through its base language, then English.
          const chain = [localeId, String(localeId).split('-')[0], 'en']
          for (const candidate of chain) {
            const dict = entry.dicts[candidate]
            if (dict !== undefined && typeof dict[key] === 'string') return dict[key]
          }
          return key
        }
      },
      register(namespace, dicts) {
        dictionaries.push({ namespace, dicts })
        return () => {}
      },
    },
    slots: {
      injections: [],
      inject(name, callback) {
        ctx.slots.injections.push(name)
        const off = callback()
        return typeof off === 'function' ? off : () => {}
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
  }
  return { ctx, registrations, dictionaries }
}

const manifest = JSON.parse(readFileSync(PACKAGE, 'utf8'))
check(packages.length === 0, 'client.js has no top-level side effect before the loader')
await import(CLIENT.href)

const pluginId = manifest.name
check(packages.length === 1, 'client.js registers exactly one loader package')
const entry = packages[0]
check(entry.id === pluginId, 'loader id equals the package name (' + entry.id + ')')
check(typeof entry.factory === 'function', 'the package declares a factory')

const plugin = entry.factory((id) => {
  if (id === 'react') return React
  throw new Error('unexpected module request: ' + id)
})
check(plugin.name === 'dotnet-can-re', 'client plugin name is dotnet-can-re')
check(['slots', 'locale'].every((service) => plugin.inject.includes(service)), 'client injects slots and locale')

// --- zh run -----------------------------------------------------------------
const zh = createContext('zh')
plugin.apply(zh.ctx)

const slots = zh.registrations.map((item) => item.options.name).sort()
check(slots.join(',') === 'main,sidebar.panellist', 'registers main and sidebar.panellist (' + slots.join(',') + ')')
check(
  zh.ctx.slots.injections.sort().join(',') === 'main,sidebar.panellist',
  'registers through ctx.slots.inject for both owners',
)

const panel = zh.registrations.find((item) => item.options.name === 'main')
const entryRow = zh.registrations.find((item) => item.options.name === 'sidebar.panellist')
check(panel !== undefined && panel.options.key === 'dotnet-can-re', 'main panel key is dotnet-can-re')
check(
  entryRow !== undefined && entryRow.options.id === panel.options.key,
  'the sidebar id addresses the same main panel',
)
check(entryRow !== undefined && entryRow.options.order === 30, 'sidebar row sits at order 30')
check(
  entryRow !== undefined && typeof entryRow.options.label === 'function' && entryRow.options.label() === 'CAN 工具逆向',
  'sidebar label resolves through the registered dictionary',
)

const dicts = zh.dictionaries[0]
check(dicts !== undefined && dicts.namespace === 'dotnet-can-re', 'locale dictionaries register under dotnet-can-re')
const zhDict = dicts.dicts.zh
const enDict = dicts.dicts.en
check(Object.values(zhDict).every((value) => typeof value === 'string'), 'zh dictionary is flat strings')

const zhKeys = Object.keys(zhDict).sort()
const enKeys = Object.keys(enDict).sort()
const missingInEn = zhKeys.filter((key) => !enKeys.includes(key))
const missingInZh = enKeys.filter((key) => !zhKeys.includes(key))
check(missingInEn.length === 0, 'every zh key exists in en' + (missingInEn.length === 0 ? '' : ': ' + missingInEn.join(', ')))
check(missingInZh.length === 0, 'every en key exists in zh' + (missingInZh.length === 0 ? '' : ': ' + missingInZh.join(', ')))

// --- render -----------------------------------------------------------------
const iconElements = elements(entryRow.component({ size: 16, active: false }))
check(
  iconElements.length === 8 && iconElements[0].type === 'svg',
  'the sidebar icon renders one SVG with seven shapes (' + iconElements.length + ')',
)

const page = panel.component({})
const zhText = render(page)
check(zhText.includes('CAN 工具逆向'), 'page renders the title')
check(zhText.includes('四步流程'), 'page renders the four-step section')
check(zhText.includes('AA BB CC DD EE FF 00 11'), 'page renders the factory-mode frame')
check(zhText.includes('dotnet_us_strings.py'), 'page lists the shipped scripts')
check(!zhText.includes('undefined'), 'no undefined leaked into the Chinese page')
check(!zhText.includes('[object Object]'), 'no raw object stringified into the page')
check(zhText.length > 1500, 'Chinese page carries the full content (' + zhText.length + ' chars)')

const buttons = elements(page).filter(
  (element) => typeof element.props.className === 'string' && element.props.className.includes('dcr-btn'),
)
check(buttons.length === 8, 'every prompt, step, and check command has a copy button (' + buttons.length + ')')
check(
  buttons.every((button) => button.type === 'button' && button.props.type === 'button'),
  'copy controls are real buttons',
)

const en = createContext('en')
plugin.apply(en.ctx)
const enText = render(en.registrations.find((item) => item.options.name === 'main').component({}))
check(enText.includes('Get started'), 'English page renders in English')
check(enText.includes('CAN tool reverse engineering'), 'English page renders its title')
check(!enText.includes('undefined'), 'no undefined leaked into the English page')
const enRow = en.registrations.find((item) => item.options.name === 'sidebar.panellist')
check(enRow.options.label() === 'CAN tool reverse engineering', 'English sidebar label follows the locale')

const regional = createContext('zh-Hant')
plugin.apply(regional.ctx)
const regionalRow = regional.registrations.find((item) => item.options.name === 'sidebar.panellist')
check(regionalRow.options.label() === 'CAN 工具逆向', 'a regional Chinese locale still reads the Chinese page')

// --- styles -----------------------------------------------------------------
const source = readFileSync(fileURLToPath(CLIENT), 'utf8')
const usedTokens = new Set(source.match(/--[a-z0-9-]+/g) ?? [])
const unknownTokens = [...usedTokens].filter((token) => token.startsWith('--dsw-') && !TOKENS.has(token))
const allowedLocal = [...usedTokens].filter((token) => token.startsWith('--dsh-'))
check(
  unknownTokens.length === 0,
  'only declared theme tokens are used' + (unknownTokens.length === 0 ? '' : ': ' + unknownTokens.join(', ')),
)
check(allowedLocal.every((token) => token === '--dsh-frame-top-clearance'), 'no ad-hoc custom properties')
check(!/require\(['"]@deepseek-ai\/dsh-client-/.test(source), 'imports no Harness Client package')
check(!/document\.body/.test(source), 'never appends to document.body')
check(/\.dcr-[a-z-]+\{/.test(source) && !/(^|[},])\s*(div|span|table|th|td|button)\s*\{/.test(source), 'styles stay under the dcr- prefix')

console.log('')
if (FAILURES.length > 0) {
  console.error(FAILURES.length + ' check(s) failed')
  process.exit(1)
}
console.log('OK — client half loads, registers, and renders in every locale')
