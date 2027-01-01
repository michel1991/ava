// Vérifie le titre et les commits d'une pull request selon CONTRIBUTING.md.
// Usage : PR_TITLE='fix: ...' node scripts/check-commits.mjs <base> <head>
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const TYPES = ['fix', 'perf', 'feat', 'docs', 'ci', 'build', 'refactor', 'test', 'style', 'chore', 'revert']
const HEADER = new RegExp(`^(${TYPES.join('|')})(\\([a-z0-9-]+\\))?(!)?: (\\S.*)$`)
const MAX = 72
const EFFECTS = ['aucune version', 'une version corrective', 'une version mineure', 'une version majeure']

export function effect(header) {
  const [, type, , bang] = HEADER.exec(header) || []
  if (bang) return 3
  if (type === 'feat') return 2
  return type === 'fix' || type === 'perf' ? 1 : 0
}

export function checkHeader(header) {
  const match = HEADER.exec(header)
  if (!match) return [`format attendu « type(domaine): description », avec un type parmi ${TYPES.join(', ')}`]
  const errors = []
  if ([...header].length > MAX) errors.push(`première ligne trop longue (${[...header].length} caractères, ${MAX} au maximum)`)
  if (/[^.]\.$/.test(match[4])) errors.push('pas de point à la fin de la première ligne')
  return errors
}

export function checkCommit(message) {
  const [header, ...rest] = message.trim().split(/\r?\n/)
  const errors = checkHeader(header)
  if (rest[0]) errors.push('laissez une ligne vide après la première ligne')
  const footer = rest.some((line) => /^BREAKING[ -]CHANGE: \S/.test(line))
  if (!footer && rest.some((line) => /^breaking[ -]change\b/i.test(line))) {
    errors.push('écrivez « BREAKING CHANGE: » en majuscules, suivi de ce qu’il faut faire')
  } else if (!errors.length && footer !== (effect(header) === 3)) {
    errors.push(footer ? 'ajoutez « ! » avant les deux-points, car le message contient BREAKING CHANGE' : 'ajoutez un pied « BREAKING CHANGE: ce qu’il faut faire », car le message contient « ! »')
  }
  return errors
}

export function checkPullRequest(title, messages) {
  const problems = []
  const add = (label, errors) => errors.forEach((error) => problems.push(`${label} : ${error}`))
  add(`Titre « ${title} »`, checkHeader(title))
  for (const message of messages) add(`Commit « ${message.trim().split(/\r?\n/)[0]} »`, checkCommit(message))
  if (!problems.length && messages.length) {
    const wanted = Math.max(...messages.map((message) => effect(message.trim().split(/\r?\n/)[0])))
    if (effect(title) !== wanted) {
      problems.push(`Titre « ${title} » : il donne ${EFFECTS[effect(title)]}, mais les commits donnent ${EFFECTS[wanted]}`)
    }
  }
  return problems
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base, head] = process.argv.slice(2)
  const log = execFileSync('git', ['log', '--no-merges', '--format=%B%x00', `${base}..${head}`], { encoding: 'utf8' })
  const problems = checkPullRequest(process.env.PR_TITLE || '', log.split('\0').filter((message) => message.trim()))
  // Une ligne par erreur, sans « :: » : un message de commit ne doit pas pouvoir donner d'ordre à GitHub Actions.
  for (const problem of problems) console.log(`- ${problem}`)
  console.log(problems.length ? '\nRègles et exemples : CONTRIBUTING.md' : 'Titre et commits conformes.')
  process.exitCode = problems.length ? 1 : 0
}
