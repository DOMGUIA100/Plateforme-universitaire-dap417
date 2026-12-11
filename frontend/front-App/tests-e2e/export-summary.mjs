// Résumé du dernier passage Playwright pour le rapport de tests :
// lit tests-e2e/report-data/results.json et écrit docs/tests/e2e-resultats.md.
// Utilisation : npm run e2e:summary (après npm run e2e).
import { readFileSync, writeFileSync } from 'node:fs';

const report = JSON.parse(readFileSync('tests-e2e/report-data/results.json', 'utf8'));
const rows = [];

function walk(suite, file) {
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests) {
      const result = test.results.at(-1);
      const status =
        test.status === 'skipped' ? 'ignoré' : test.status === 'expected' ? 'réussi' : 'ÉCHOUÉ';
      rows.push({ file: file ?? spec.file, title: spec.title, project: test.projectName, status, ms: result?.duration ?? 0 });
    }
  }
  for (const child of suite.suites ?? []) walk(child, file ?? suite.file);
}
report.suites.forEach((suite) => walk(suite, suite.file));

const { expected, unexpected, skipped, flaky } = report.stats;
const date = new Date(report.stats.startTime).toLocaleString('fr-FR', { timeZone: 'Africa/Douala' });
const lines = [
  '# Résultats des tests de bout en bout (Playwright)',
  '',
  `Passage du ${date}, ${Math.round(report.stats.duration / 1000)} s. ` +
    `**${expected} réussis, ${unexpected} échoués, ${flaky} instables, ${skipped} ignorés.**`,
  '',
  'Fichier généré par `npm run e2e:summary` : ne pas modifier à la main.',
  '',
  '| Fichier | Test | Appareil | Statut | Durée |',
  '|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.file} | ${r.title} | ${r.project} | ${r.status} | ${(r.ms / 1000).toFixed(1)} s |`),
  '',
];
writeFileSync('../../docs/tests/e2e-resultats.md', lines.join('\n'), 'utf8');
console.log(`docs/tests/e2e-resultats.md : ${rows.length} tests`);
