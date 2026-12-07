// P01 (cahier §12.2, exigence N5) : 500 étudiants connectés consultent leur espace à travers la Gateway.
// Critère : 95 % des consultations en moins de 2 s, aucune erreur serveur (5xx), moins de 1 % d'échecs.
//
// Chaque utilisateur virtuel est un vrai étudiant : compte créé par le service Authentification (jeton RS256),
// profil (Étudiants) et demande d'inscription (Inscriptions) créés pendant la préparation.
// Une itération = ce qu'affiche le tableau de bord : compte, profil, dernière demande ; puis 1 à 3 s de lecture.
//
// Lancement : voir tests-perf/README.md (tests-perf/run-p01.ps1).
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://api-gateway:8080';
const USERS = Number(__ENV.USERS || 500);
const HOLD = __ENV.HOLD || '3m';

const serverErrors = new Counter('erreurs_serveur_5xx');

export const options = {
  setupTimeout: '10m',
  scenarios: {
    consultation: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '1m', target: USERS }, // montée progressive
        { duration: HOLD, target: USERS }, // 500 utilisateurs simultanés
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    'http_req_duration{type:consultation}': ['p(95)<2000'],
    'http_req_failed{type:consultation}': ['rate<0.01'],
    'http_reqs{type:consultation}': ['count>0'],
    erreurs_serveur_5xx: ['count==0'],
    checks: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

const json = { headers: { 'Content-Type': 'application/json' } };

/** Crée USERS étudiants (par lots parallèles) : compte, profil, demande. Renvoie leurs jetons. */
export function setup() {
  const run = Date.now().toString(36);
  const tokens = [];
  const batch = 25;
  for (let start = 0; start < USERS; start += batch) {
    const ids = [...Array(Math.min(batch, USERS - start)).keys()].map((i) => start + i);
    const registered = http.batch(
      ids.map((i) => [
        'POST',
        `${BASE}/api/auth/register`,
        JSON.stringify({
          email: `p01-${run}-${i}@univ.test`,
          password: 'Motdepasse2026!',
          firstName: 'Charge',
          lastName: `ETUDIANT${i}`,
        }),
        { ...json, tags: { type: 'preparation' } },
      ]),
    );
    const batchTokens = registered.map((r) => (r.status === 201 ? r.json('accessToken') : null));
    if (batchTokens.some((t) => !t)) {
      throw new Error(`création des comptes : ${registered.map((r) => r.status).join(',')}`);
    }
    const auth = (t) => ({ headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, tags: { type: 'preparation' } });
    http.batch(
      batchTokens.map((t, k) => [
        'POST',
        `${BASE}/api/students/profile`,
        JSON.stringify({
          firstName: 'Charge',
          lastName: `ETUDIANT${ids[k]}`,
          birthDate: '2004-03-12',
          phone: '+237 6 90 00 00 00',
          address: 'Bonamoussadi, Douala',
        }),
        auth(t),
      ]),
    );
    http.batch(
      batchTokens.map((t) => [
        'POST',
        `${BASE}/api/enrollments`,
        JSON.stringify({ formationId: '11111111-1111-4111-8111-111111111111', academicYear: '2026-2027', type: 'INSCRIPTION' }),
        auth(t),
      ]),
    );
    tokens.push(...batchTokens);
  }
  return { tokens };
}

export default function (data) {
  const token = data.tokens[(__VU - 1) % data.tokens.length];
  const params = { headers: { Authorization: `Bearer ${token}` }, tags: { type: 'consultation' } };
  const responses = http.batch([
    ['GET', `${BASE}/api/auth/me`, null, { ...params, tags: { ...params.tags, name: 'GET /api/auth/me' } }],
    ['GET', `${BASE}/api/students/me`, null, { ...params, tags: { ...params.tags, name: 'GET /api/students/me' } }],
    ['GET', `${BASE}/api/enrollments/my?page=0&size=20`, null, { ...params, tags: { ...params.tags, name: 'GET /api/enrollments/my' } }],
  ]);
  for (const r of responses) {
    if (r.status >= 500) serverErrors.add(1);
  }
  check(responses, {
    'compte : 200': (r) => r[0].status === 200,
    'profil : 200': (r) => r[1].status === 200,
    'demandes : 200': (r) => r[2].status === 200,
  });
  sleep(1 + Math.random() * 2);
}

/** Date lisible en français, heure de Douala (UTC+1) : k6 ne gère pas les locales. */
function douala(date) {
  const d = new Date(date.getTime() + 3600 * 1000);
  const two = (n) => String(n).padStart(2, '0');
  return `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} à ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}

export function handleSummary(data) {
  const m = data.metrics;
  const d = m['http_req_duration{type:consultation}'].values;
  const failed = m['http_req_failed{type:consultation}'].values.rate;
  const reqs = m['http_reqs'].values;
  const ok = Object.entries(data.metrics)
    .filter(([, v]) => v.thresholds)
    .every(([, v]) => Object.values(v.thresholds).every((t) => t.ok));
  const ms = (v) => `${Math.round(v)} ms`;
  const lines = [
    `# P01 : ${USERS} utilisateurs simultanés consultent leur espace`,
    '',
    `Exécuté le ${douala(new Date())} (heure de Douala) avec \`tests-perf/p01-consultation.js\` (k6), à travers la Gateway.`,
    '',
    '| Mesure | Résultat | Seuil (N5) |',
    '|---|---|---|',
    `| Utilisateurs simultanés (palier) | ${USERS} pendant ${HOLD} | 500 |`,
    `| Consultations (requêtes) | ${m['http_reqs{type:consultation}'] ? m['http_reqs{type:consultation}'].values.count : '—'} | — |`,
    `| Débit moyen (toutes requêtes) | ${reqs.rate.toFixed(0)} requêtes/s | — |`,
    `| Temps de réponse médian | ${ms(d.med)} | — |`,
    `| Temps de réponse p95 | **${ms(d['p(95)'])}** | < 2 000 ms |`,
    `| Temps de réponse p99 / max | ${ms(d['p(99)'])} / ${ms(d.max)} | — |`,
    `| Requêtes en échec | ${(failed * 100).toFixed(2)} % | < 1 % |`,
    `| Erreurs serveur (5xx) | ${m.erreurs_serveur_5xx ? m.erreurs_serveur_5xx.values.count : 0} | 0 |`,
    `| Vérifications réussies | ${(m.checks.values.rate * 100).toFixed(2)} % | > 99 % |`,
    '',
    `**Verdict : ${ok ? 'RÉUSSI, tous les seuils sont respectés' : 'ÉCHEC, au moins un seuil est dépassé'}.**`,
    '',
  ];
  return {
    stdout: lines.join('\n'),
    '/results/p01-resultats.md': lines.join('\n'),
    '/results/p01-summary.json': JSON.stringify(data, null, 2),
  };
}
