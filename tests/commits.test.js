import { expect, it } from 'vitest'
import { checkCommit, checkHeader, checkPullRequest } from '../scripts/check-commits.mjs'

it.each([
  'fix: corrige le total', 'feat(recettes): ajoute un filtre', 'chore(main): release 2.0.2',
  'feat!: remplace les rôles\n\nBREAKING CHANGE: exécuter le script SQL',
  'fix(recettes)!: change les montants\n\nBREAKING CHANGE: convertir les montants',
])('accepts %j', (message) => expect(checkCommit(message)).toEqual([]))

it.each([
  'flat: ajoute un filtre', 'feature: ajoute un filtre', 'feat : ajoute un filtre', 'feat:ajoute un filtre', 'Feat: ajoute un filtre',
  'feat!(recettes): ajoute un filtre', 'feat(mes recettes): ajoute un filtre', 'ajoute un filtre', 'Revert "feat: ajoute un filtre"', 'fix: ',
  'fix: corrige le total.', `fix: ${'a'.repeat(70)}`, 'fix: corrige\nsans ligne vide',
  'feat!: remplace les rôles', 'feat: remplace les rôles\n\nBREAKING CHANGE: exécuter le script', 'feat!: remplace\n\nbreaking change: exécuter',
])('refuses %j', (message) => expect(checkCommit(message)).toHaveLength(1))

it('requires the title to have the same effect as the biggest commit', () => {
  const commits = ['docs: explique le filtre', 'feat: ajoute un filtre', 'fix: corrige le total']
  expect(checkPullRequest('feat: ajoute un filtre', commits)).toEqual([])
  expect(checkPullRequest('docs: explique le filtre', commits)).toHaveLength(1)
  expect(checkPullRequest('feat!: ajoute un filtre', commits)).toHaveLength(1)
  expect(checkHeader('un titre libre')).toHaveLength(1)
})
