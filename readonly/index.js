/**
 * Register the bundled `dotnet-can-readonly` skill with the Harness skill registry.
 *
 * A runtime registration is used instead of a filesystem provider so the skill
 * travels inside this package: the directory is resolved from `import.meta.url`,
 * which needs no environment variable and behaves the same on every platform.
 * The skill file stays the single source of truth — its frontmatter supplies the
 * catalog fields and its body is loaded verbatim, so editing `SKILL.md` is enough.
 *
 * This package is the read-only half of `dsh-skill-dotnet-can-re`: it ships the
 * static-analysis workflow and the read frame/reply knowledge only. Vehicle write,
 * security access and factory-mode material stays in the full bundle.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const packageDir = dirname(fileURLToPath(import.meta.url))
const skillDir = join(packageDir, 'skills', 'dotnet-can-readonly')
const instructionFile = join(skillDir, 'SKILL.md')

/** Split a skill file into its flat frontmatter fields and its body. */
function parseSkillFile(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text)
  if (match === null) return { meta: {}, body: text }
  const meta = {}
  for (const line of match[1].split(/\r?\n/)) {
    const entry = /^([A-Za-z0-9_-]+):[ \t]*(.*)$/.exec(line)
    if (entry !== null && entry[2] !== '') meta[entry[1]] = entry[2]
  }
  return { meta, body: text.slice(match[0].length) }
}

export const name = 'dsh-skill-dotnet-can-readonly'
export const inject = ['skills']

export function apply(ctx) {
  const { meta, body } = parseSkillFile(readFileSync(instructionFile, 'utf8'))
  ctx.skills.register({
    name: meta.name,
    description: meta.description,
    ...(meta.whenToUse === undefined ? {} : { whenToUse: meta.whenToUse }),
    source: 'bundled',
    provider: 'dsh-skill-dotnet-can-readonly',
    path: instructionFile,
    resourceBase: { kind: 'directory', path: skillDir },
    invocation: { modelInvocable: true, userInvocable: true },
    content: body,
  })
}
