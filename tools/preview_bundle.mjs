#!/usr/bin/env node
/**
 * Load the bundle plugin outside the Harness and print what it would register.
 * Run with the app's Electron in Node mode:
 *   ELECTRON_RUN_AS_NODE=1 "<DeepSeek Harness.exe>" tools/preview_bundle.mjs
 */
import { readFileSync } from 'node:fs'

const registered = []

const ctx = {
  skills: {
    register(skill) {
      registered.push(skill)
      return () => {}
    },
  },
}

const plugin = await import('../index.js')
console.log('plugin name :', plugin.name)
console.log('inject      :', plugin.inject)

try {
  plugin.apply(ctx, {})
} catch (error) {
  console.error('apply failed:', error)
  process.exit(1)
}

if (registered.length !== 1) {
  console.error('expected exactly one registered skill, got', registered.length)
  process.exit(1)
}

const skill = registered[0]
console.log('skill name  :', skill.name)
console.log('source      :', skill.source, '| provider:', skill.provider)
console.log('description :', skill.description.slice(0, 60) + '…')
console.log('whenToUse   :', (skill.whenToUse ?? '(none)').slice(0, 60) + '…')
console.log('resourceBase:', JSON.stringify(skill.resourceBase))
console.log('path exists :', readFileSync(skill.path, 'utf8').length > 0)
console.log('content head:', JSON.stringify(skill.content.slice(0, 40)))

const expectedName = 'dotnet-can-re'
if (skill.name !== expectedName) {
  console.error('unexpected skill name')
  process.exit(1)
}
if (/^---/.test(skill.content)) {
  console.error('frontmatter leaked into the body')
  process.exit(1)
}
console.log('OK')
