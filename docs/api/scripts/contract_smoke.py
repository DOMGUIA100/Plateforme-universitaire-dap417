"""
Test de conformité des services réels au contrat consolidé (lot M4, étape 5).

Joue un parcours réaliste avec de vrais JWT HS256 (clé de développement) et vérifie, pour chaque appel :
  1. que le code HTTP reçu est celui attendu et qu'il est documenté pour l'opération ;
  2. que le corps respecte le schéma du contrat (JSON Schema 2020-12) ;
  3. qu'il ne contient pas de champ absent du contrat (le front ne le verrait pas dans ses types).

Utilisation (pile d'intégration démarrée par infra/integration/start.ps1) :
  python docs/api/scripts/contract_smoke.py
  python docs/api/scripts/contract_smoke.py --report docs/tests/conformite-contrat.md
Les URL par défaut visent les services directement ; --gateway http://localhost:8080 les remplace toutes.

Parcours (--scenario) : « m2 » (Étudiants et Inscriptions, défaut), « auth » (service Authentification de M1,
vrais jetons RS256 obtenus par la connexion), « gateway » (parcours auth à travers la Gateway, puis ses règles propres :
S04, 503, santé ; avec --gateway), « integration » (parcours m2 avec de vrais jetons RS256 à travers la Gateway,
puis les règles de la Gateway : pile infra/integration/start.ps1), « security » (S01 à S04 à travers la Gateway :
jetons piégés, rôles, données d'un autre étudiant, routes internes déguisées), « all » (m2 et auth).
"""
import argparse
import base64
import datetime as dt
import hashlib
import hmac
import json
import pathlib
import sys
import time
import urllib.error
import urllib.request
import uuid

import yaml
from jsonschema import Draft202012Validator, FormatChecker

DEV_SECRET = "local-demo-secret-change-this-to-at-least-32-bytes"
CONTRACT = pathlib.Path(__file__).resolve().parent.parent / "openapi.yaml"

# Préfixe de chemin -> service (ports du cahier). Les plus longs d'abord.
SERVICES = [
    ("/api/admin", "gateway", 8080),
    ("/api/auth", "auth", 8081),
    ("/api/payments", "payments", 8084),
    ("/api/results", "results", 8085),
    ("/api/notifications", "notifications", 8086),
    ("/api/students", "students", 8082),
    ("/api/formations", "enrollments", 8083),
    ("/api/enrollments", "enrollments", 8083),
]


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def make_jwt(user_id: str, email: str, role: str, secret: str) -> str:
    now = int(time.time())
    header = b64url(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    payload = b64url(
        json.dumps({"sub": user_id, "email": email, "role": role, "iat": now, "exp": now + 3600}).encode()
    )
    signature = hmac.new(secret.encode(), f"{header}.{payload}".encode(), hashlib.sha256).digest()
    return f"{header}.{payload}.{b64url(signature)}"


class Contract:
    def __init__(self, path):
        self.doc = yaml.safe_load(path.read_text(encoding="utf-8"))
        self.checker = FormatChecker()

    def resolve(self, node):
        while isinstance(node, dict) and "$ref" in node:
            target = self.doc
            for part in node["$ref"][2:].split("/"):
                target = target[part]
            node = target
        return node

    def response_schema(self, template, method, status):
        operation = self.doc["paths"][template][method.lower()]
        response = operation["responses"].get(str(status))
        if response is None:
            return False, None
        response = self.resolve(response)
        content = (response.get("content") or {})
        for media, entry in content.items():
            if "json" in media:
                return True, entry.get("schema")
        return True, None

    def errors(self, schema, value):
        wrapper = dict(schema)
        wrapper["components"] = self.doc["components"]
        validator = Draft202012Validator(wrapper, format_checker=self.checker)
        return [
            f"{'/'.join(str(p) for p in e.absolute_path) or '(racine)'} : {e.message}"
            for e in validator.iter_errors(value)
        ]

    def extra_fields(self, schema, value, where="(racine)"):
        """Champs renvoyés mais absents du contrat (non signalés par JSON Schema sans additionalProperties)."""
        schema = self.resolve(schema)
        found = []
        if isinstance(value, dict) and "properties" in schema:
            for key, item in value.items():
                if key not in schema["properties"]:
                    found.append(f"{where}.{key}")
                else:
                    found += self.extra_fields(schema["properties"][key], item, f"{where}.{key}")
        elif isinstance(value, list) and "items" in schema:
            for item in value[:3]:
                found += self.extra_fields(schema["items"], item, f"{where}[]")
        return sorted(set(found))


class Runner:
    def __init__(self, contract, bases, secret):
        self.contract = contract
        self.bases = bases
        self.secret = secret
        self.results = []

    def base_for(self, path):
        for prefix, service, _ in SERVICES:
            if path.startswith(prefix):
                return service, self.bases[service]
        raise ValueError(path)

    def call(self, title, method, path, template, expected, token=None, body=None, rule=None, headers=None):
        service, base = self.base_for(path)
        extra = headers or {}
        headers = {"Accept": "application/json", "X-Correlation-Id": str(uuid.uuid4())}
        headers.update(extra)
        data = None
        if token:
            headers["Authorization"] = f"Bearer {token}"
        if body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(base + path, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=15) as response:
                status, raw = response.status, response.read()
        except urllib.error.HTTPError as error:
            status, raw = error.code, error.read()
        except OSError as error:
            self.results.append((service, title, method, template, expected, None, ["service injoignable : " + str(error)], []))
            return None
        try:
            payload = json.loads(raw) if raw else None
        except ValueError:
            payload = raw.decode(errors="replace")[:200]

        problems = []
        if status not in expected:
            problems.append(f"code {status} reçu, attendu {'/'.join(map(str, sorted(expected)))}")
        documented, schema = self.contract.response_schema(template, method, status)
        extras = []
        if not documented:
            problems.append(f"code {status} non documenté pour {method} {template}")
        elif schema is not None:
            if payload is None:
                problems.append("corps vide alors que le contrat en décrit un")
            else:
                problems += self.contract.errors(schema, payload)[:6]
                extras = self.contract.extra_fields(schema, payload)
        if rule is not None and status in expected and isinstance(payload, dict):
            field, wanted = rule
            if payload.get(field) != wanted:
                problems.append(f"{field} = {payload.get(field)!r}, attendu {wanted!r}")
        self.results.append((service, title, method, template, expected, status, problems, extras))
        return payload

    def report(self):
        lines = [
            "# Conformité des services réels au contrat",
            "",
            f"Exécuté le {dt.datetime.now().strftime('%d/%m/%Y à %H:%M')} avec `docs/api/scripts/contract_smoke.py`.",
            "",
            "| Service | Cas | Appel | Attendu | Reçu | Verdict |",
            "|---|---|---|---|---|---|",
        ]
        details = []
        for service, title, method, template, expected, status, problems, extras in self.results:
            behaviour = [p for p in problems if is_behaviour(p)]
            if behaviour or status is None:
                verdict = "**comportement en écart**"
            elif problems:
                verdict = "code correct, **format en écart**"
            elif extras:
                verdict = "conforme, champs en plus"
            else:
                verdict = "conforme"
            lines.append(
                f"| {service} | {title} | `{method} {template}` | {'/'.join(map(str, sorted(expected)))} "
                f"| {status if status is not None else '—'} | {verdict} |"
            )
            if problems or extras:
                details.append(f"### {title} — `{method} {template}`")
                details += [f"- {p}" for p in problems]
                if extras:
                    details.append(f"- champs absents du contrat : {', '.join(f'`{e}`' for e in extras)}")
                details.append("")
        ok = sum(1 for r in self.results if not r[6])
        right = sum(1 for r in self.results if r[5] is not None and not any(is_behaviour(p) for p in r[6]))
        lines += [
            "",
            f"**Comportement (code HTTP et règle métier) : {right} appels corrects sur {len(self.results)}.**  ",
            f"**Conformité complète (code et format) : {ok} sur {len(self.results)}.**",
            "",
        ]
        if details:
            lines += ["## Écarts constatés", ""] + details
        return "\n".join(lines)


def is_behaviour(problem: str) -> bool:
    """Écart de comportement (mauvais code, règle métier) par opposition à un écart de format du corps."""
    return problem.startswith("code ") or problem.startswith("service injoignable") or " = " in problem


def dev_identities(run: Runner):
    """Jetons HS256 fabriqués avec la clé de développement (services de M2 seuls, ancien mode)."""
    student_id, other_id, agent_id = (str(uuid.uuid4()) for _ in range(3))
    return (student_id, make_jwt(student_id, "integration.etudiant@univ.test", "STUDENT", run.secret),
            other_id, make_jwt(other_id, "integration.autre@univ.test", "STUDENT", run.secret),
            make_jwt(agent_id, "integration.agent@univ.test", "INSCRIPTION_AGENT", run.secret))


def auth_identities(run: Runner, demo_password: str):
    """Vrais jetons RS256 : deux comptes étudiants créés par le service Authentification, et l'agent de démonstration."""
    identities = []
    for label in ("étudiant", "2e étudiant"):
        account = {"email": f"m2-{uuid.uuid4().hex[:8]}@univ.test", "password": "Motdepasse2026!",
                   "firstName": "Amina", "lastName": "MANGA"}
        created = run.call(f"Compte {label} (service Authentification)", "POST", "/api/auth/register",
                           "/api/auth/register", {201}, body=account)
        created = created if isinstance(created, dict) else {}
        identities += [created.get("userId", str(uuid.uuid4())), created.get("accessToken")]
    agent = run.call("Connexion de l'agent des inscriptions (démonstration)", "POST", "/api/auth/login",
                     "/api/auth/login", {200}, body={"email": "agent.inscriptions@univ.test", "password": demo_password},
                     rule=("role", "INSCRIPTION_AGENT"))
    identities.append(agent.get("accessToken") if isinstance(agent, dict) else None)
    return tuple(identities)


def scenario(run: Runner, identities, real_tokens: bool = False):
    student_id, student, other_id, other, agent = identities
    examples = run.contract.doc["paths"]

    # Les identifiants entre crochets renvoient au catalogue du cahier (§12.2) et au rapport de tests.
    run.call("Catalogue public", "GET", "/api/formations", "/api/formations", {200})
    run.call("[S01] Sans jeton", "GET", "/api/enrollments/my", "/api/enrollments/my", {401})
    run.call("[S01] Jeton falsifié (autre clé)", "GET", "/api/enrollments/my", "/api/enrollments/my", {401},
             token=make_jwt(student_id, "x@univ.test", "STUDENT", "une-autre-cle-de-32-octets-minimum!!"))
    if real_tokens:
        # Ancien jeton HS256 accepté par M2 avant le passage au RS256 : il doit maintenant être refusé.
        run.call("[S01] Jeton HS256 de développement refusé", "GET", "/api/students/me", "/api/students/me", {401},
                 token=make_jwt(student_id, "x@univ.test", "STUDENT", DEV_SECRET))
    run.call("Profil absent", "GET", "/api/students/me", "/api/students/me", {404}, token=student)
    profile = examples["/api/students/profile"]["post"]["requestBody"]["content"]["application/json"]["example"]
    run.call("[N3] Profil incomplet refusé", "POST", "/api/students/profile", "/api/students/profile", {422},
             token=other, body={})
    run.call("Création du profil", "POST", "/api/students/profile", "/api/students/profile", {201}, token=student, body=profile)
    run.call("Création du profil (2e étudiant)", "POST", "/api/students/profile", "/api/students/profile", {201},
             token=other, body=profile)
    run.call("Lecture du profil", "GET", "/api/students/me", "/api/students/me", {200}, token=student)
    run.call("[S03] Profil d'un autre étudiant", "GET", f"/api/students/{other_id}", "/api/students/{userId}", {403},
             token=student)
    run.call("[A01] Mes demandes (aucune)", "GET", "/api/enrollments/my?page=0&size=1", "/api/enrollments/my", {200},
             token=student)
    submit = examples["/api/enrollments"]["post"]["requestBody"]["content"]["application/json"]["example"]
    created = run.call("[RG1/RG2] Demande sans pièces : créée INCOMPLET", "POST", "/api/enrollments", "/api/enrollments",
                       {201}, token=student, body=submit, rule=("status", "INCOMPLET"))
    run.call("[A05] Seconde demande la même année (RG6)", "POST", "/api/enrollments", "/api/enrollments", {409},
             token=student, body=submit)
    enrollment_id = created.get("id") if isinstance(created, dict) else str(uuid.uuid4())
    run.call("[S03] Demande d'un autre étudiant (RG3)", "GET", f"/api/enrollments/{enrollment_id}",
             "/api/enrollments/{id}", {403}, token=other)
    decision = examples["/api/enrollments/{id}/decide"]["patch"]["requestBody"]["content"]["application/json"]
    decision = decision.get("example") or next(iter(decision.get("examples", {}).values()))["value"]
    run.call("[S02] Étudiant qui décide d'une demande", "PATCH", f"/api/enrollments/{enrollment_id}/decide",
             "/api/enrollments/{id}/decide", {403}, token=student, body=decision)
    run.call("[S02] Liste des demandes réservée aux agents", "GET", "/api/enrollments", "/api/enrollments", {403},
             token=student)
    run.call("Liste des demandes (agent)", "GET", "/api/enrollments?page=0&size=5", "/api/enrollments", {200}, token=agent)
    run.call("Demande inexistante", "GET", f"/api/enrollments/{uuid.uuid4()}", "/api/enrollments/{id}", {404}, token=agent)

def auth_scenario(run: Runner, demo_password: str):
    """Service Authentification (M1) : les jetons viennent de la vraie connexion (RS256)."""
    email = f"contrat-{uuid.uuid4().hex[:8]}@univ.test"
    account = {"email": email, "password": "Motdepasse2026!", "firstName": "Amina", "lastName": "MANGA"}
    created = run.call("[BF1] Création de compte", "POST", "/api/auth/register", "/api/auth/register", {201},
                       body=account, rule=("role", "STUDENT"))
    run.call("[BF1] Adresse déjà utilisée", "POST", "/api/auth/register", "/api/auth/register", {409}, body=account)
    run.call("[BF1] Champs invalides", "POST", "/api/auth/register", "/api/auth/register", {422},
             body={"email": "x", "password": "court", "firstName": "", "lastName": ""})
    run.call("[BF1] Connexion", "POST", "/api/auth/login", "/api/auth/login", {200},
             body={"email": email, "password": "Motdepasse2026!"})
    run.call("[S01] Mauvais mot de passe", "POST", "/api/auth/login", "/api/auth/login", {401},
             body={"email": email, "password": "mauvais-mot-de-passe"})
    student = created.get("accessToken") if isinstance(created, dict) else None
    student_id = created.get("userId") if isinstance(created, dict) else str(uuid.uuid4())
    run.call("Utilisateur connecté", "GET", "/api/auth/me", "/api/auth/me", {200}, token=student)
    run.call("[S01] Sans jeton", "GET", "/api/auth/me", "/api/auth/me", {401})
    run.call("[S01] Jeton HS256 de développement refusé", "GET", "/api/auth/me", "/api/auth/me", {401},
             token=make_jwt(student_id, email, "ADMIN", DEV_SECRET))
    run.call("[S02] Étudiant qui liste les comptes", "GET", "/api/auth/users", "/api/auth/users", {403}, token=student)
    admin_login = run.call("Connexion administrateur (compte de démonstration)", "POST", "/api/auth/login",
                           "/api/auth/login", {200}, body={"email": "admin@univ.test", "password": demo_password},
                           rule=("role", "ADMIN"))
    admin = admin_login.get("accessToken") if isinstance(admin_login, dict) else None
    admin_id = admin_login.get("userId") if isinstance(admin_login, dict) else str(uuid.uuid4())
    run.call("[BF13] Liste des comptes", "GET", "/api/auth/users?page=0&size=5&role=STUDENT", "/api/auth/users",
             {200}, token=admin)
    run.call("[BF13/RG5] Changement de rôle", "PATCH", f"/api/auth/users/{student_id}/role",
             "/api/auth/users/{userId}/role", {200}, token=admin, body={"role": "INSCRIPTION_AGENT"},
             rule=("role", "INSCRIPTION_AGENT"))
    run.call("[BF13] Propre rôle de l'administrateur", "PATCH", f"/api/auth/users/{admin_id}/role",
             "/api/auth/users/{userId}/role", {422}, token=admin, body={"role": "STUDENT"})
    run.call("[BF13] Compte inconnu", "PATCH", f"/api/auth/users/{uuid.uuid4()}/role",
             "/api/auth/users/{userId}/role", {404}, token=admin, body={"role": "STUDENT"})


def jwt_part(token: str, index: int) -> dict:
    part = token.split(".")[index]
    return json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))


def forged_rs256(claims: dict, kid: str) -> str:
    """Jeton RS256 bien formé, avec le kid du vrai service, mais signé par une AUTRE clé RSA."""
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding, rsa
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    header = b64url(json.dumps({"alg": "RS256", "typ": "JWT", "kid": kid}).encode())
    payload = b64url(json.dumps(claims).encode())
    signature = key.sign(f"{header}.{payload}".encode(), padding.PKCS1v15(), hashes.SHA256())
    return f"{header}.{payload}.{b64url(signature)}"


def tampered(token: str, **changes) -> str:
    """Vrai jeton dont la partie centrale est modifiée, signature d'origine conservée."""
    header, _, signature = token.split(".")
    claims = jwt_part(token, 1)
    claims.update(changes)
    return f"{header}.{b64url(json.dumps(claims).encode())}.{signature}"


def unsigned(claims: dict) -> str:
    """Jeton « alg: none », sans signature."""
    return f"{b64url(json.dumps({'alg': 'none', 'typ': 'JWT'}).encode())}.{b64url(json.dumps(claims).encode())}."


def security_scenario(run: Runner, demo_password: str):
    """S01 à S04 (cahier §12.2) joués à travers la Gateway, sur la pile complète (Authentification + M2)."""
    a_id, a_token, b_id, b_token, agent = auth_identities(run, demo_password)
    login = run.call("Connexion administrateur", "POST", "/api/auth/login", "/api/auth/login", {200},
                     body={"email": "admin@univ.test", "password": demo_password})
    admin = login.get("accessToken") if isinstance(login, dict) else None
    examples = run.contract.doc["paths"]
    profile = examples["/api/students/profile"]["post"]["requestBody"]["content"]["application/json"]["example"]
    submit = examples["/api/enrollments"]["post"]["requestBody"]["content"]["application/json"]["example"]
    run.call("Profil de l'étudiant A", "POST", "/api/students/profile", "/api/students/profile", {201},
             token=a_token, body=profile)
    created = run.call("Demande de l'étudiant A", "POST", "/api/enrollments", "/api/enrollments", {201},
                       token=a_token, body=submit)
    enrollment_id = created.get("id") if isinstance(created, dict) else str(uuid.uuid4())

    # S01 : jeton absent, invalide ou falsifié -> 401, la requête n'atteint pas le service.
    claims = jwt_part(a_token, 1) if a_token else {"sub": a_id, "role": "STUDENT"}
    kid = jwt_part(a_token, 0).get("kid", "") if a_token else ""
    me, tpl = "/api/enrollments/my", "/api/enrollments/my"
    run.call("[S01] Sans jeton", "GET", me, tpl, {401})
    run.call("[S01] Jeton illisible", "GET", me, tpl, {401}, token="pas-un-jwt")
    run.call("[S01] Autre schéma d'authentification (Basic)", "GET", me, tpl, {401},
             headers={"Authorization": "Basic " + base64.b64encode(b"admin@univ.test:x").decode()})
    run.call("[S01] Jeton « alg: none » sans signature", "GET", me, tpl, {401}, token=unsigned(claims))
    run.call("[S01] Jeton RS256 signé par une autre clé (même kid)", "GET", me, tpl, {401},
             token=forged_rs256(claims, kid))
    run.call("[S01] Jeton HS256 de développement", "GET", me, tpl, {401},
             token=make_jwt(a_id, claims.get("email", "x@univ.test"), "STUDENT", DEV_SECRET))
    run.call("[S01] Vrai jeton dont le rôle est changé en ADMIN", "GET", "/api/admin/services/health",
             "/api/admin/services/health", {401}, token=tampered(a_token, role="ADMIN") if a_token else None)
    run.call("[S01] Vrai jeton dont l'expiration est repoussée", "GET", me, tpl, {401},
             token=tampered(a_token, exp=int(time.time()) + 10 * 365 * 86400) if a_token else None)
    run.call("[S01] Vrai jeton dont l'identité est changée (sub de B)", "GET", "/api/students/me",
             "/api/students/me", {401}, token=tampered(a_token, sub=b_id) if a_token else None)
    run.call("Témoin : vrai jeton intact accepté", "GET", me, tpl, {200}, token=a_token)

    # S02 : rôle insuffisant -> 403.
    run.call("[S02] Étudiant : santé des services (ADMIN)", "GET", "/api/admin/services/health",
             "/api/admin/services/health", {403}, token=a_token)
    run.call("[S02] Agent des inscriptions : santé des services (ADMIN)", "GET", "/api/admin/services/health",
             "/api/admin/services/health", {403}, token=agent)
    run.call("[S02] Étudiant : liste des comptes", "GET", "/api/auth/users", "/api/auth/users", {403}, token=a_token)
    run.call("[S02] Étudiant qui se donne le rôle ADMIN", "PATCH", f"/api/auth/users/{a_id}/role",
             "/api/auth/users/{userId}/role", {403}, token=a_token, body={"role": "ADMIN"})
    run.call("[S02] … son rôle est resté STUDENT", "GET", "/api/auth/me", "/api/auth/me", {200}, token=a_token,
             rule=("role", "STUDENT"))
    run.call("[S02] Étudiant : liste de toutes les demandes", "GET", "/api/enrollments", "/api/enrollments", {403},
             token=a_token)
    decision = examples["/api/enrollments/{id}/decide"]["patch"]["requestBody"]["content"]["application/json"]
    decision = decision.get("example") or next(iter(decision.get("examples", {}).values()))["value"]
    run.call("[S02] Étudiant qui valide sa propre demande", "PATCH", f"/api/enrollments/{enrollment_id}/decide",
             "/api/enrollments/{id}/decide", {403}, token=a_token, body=decision)

    # S03 : données d'un autre étudiant -> 403 (RG3).
    run.call("[S03] Étudiant B : profil de A", "GET", f"/api/students/{a_id}", "/api/students/{userId}", {403},
             token=b_token)
    run.call("[S03] Étudiant B : demande de A", "GET", f"/api/enrollments/{enrollment_id}", "/api/enrollments/{id}",
             {403}, token=b_token)
    run.call("Témoin : étudiant A, sa propre demande", "GET", f"/api/enrollments/{enrollment_id}",
             "/api/enrollments/{id}", {200}, token=a_token)

    # S04 : routes internes appelées de l'extérieur -> 403, quelle que soit l'écriture du chemin.
    internal_tpl = "/api/students/internal/{userId}/dossier-summary"
    variants = [
        ("jeton ADMIN", f"/api/students/internal/{a_id}/dossier-summary", admin, None),
        ("sans jeton", f"/api/students/internal/{a_id}/dossier-summary", None, None),
        ("avec un X-Internal-Service-Token deviné", f"/api/students/internal/{a_id}/dossier-summary", None,
         {"X-Internal-Service-Token": "dev-internal-token-change-me-32chars"}),
        ("encodé (%69nternal)", f"/api/students/%69nternal/{a_id}/dossier-summary", admin, None),
        ("doublement encodé (%2569nternal)", f"/api/students/%2569nternal/{a_id}/dossier-summary", admin, None),
        ("en majuscules (INTERNAL)", f"/api/students/INTERNAL/{a_id}/dossier-summary", admin, None),
        ("avec un paramètre de chemin (internal;x=1)", f"/api/students/internal;x=1/{a_id}/dossier-summary", admin, None),
        ("par un détour (x/../internal)", f"/api/students/x/../internal/{a_id}/dossier-summary", admin, None),
        ("barre oblique doublée (//internal)", f"/api/students//internal/{a_id}/dossier-summary", admin, None),
    ]
    for label, path, token, headers in variants:
        run.call(f"[S04] Route interne, {label}", "GET", path, internal_tpl, {403}, token=token, headers=headers)


def gateway_scenario(run: Runner, demo_password: str):
    """Règles propres à la Gateway (M1), jouées sur la pile docker compose."""
    login = run.call("Connexion administrateur", "POST", "/api/auth/login", "/api/auth/login", {200},
                     body={"email": "admin@univ.test", "password": demo_password})
    admin = login.get("accessToken") if isinstance(login, dict) else None
    student_login = run.call("Connexion étudiante", "POST", "/api/auth/login", "/api/auth/login", {200},
                             body={"email": "amina.manga@univ.test", "password": demo_password})
    student = student_login.get("accessToken") if isinstance(student_login, dict) else None
    run.call("[S04] Route interne appelée de l'extérieur, jeton ADMIN", "GET",
             f"/api/payments/internal/by-enrollment/{uuid.uuid4()}",
             "/api/payments/internal/by-enrollment/{enrollmentId}", {403}, token=admin)
    run.call("[S04] Route interne déguisée (%69nternal), sans jeton", "GET",
             f"/api/payments/%69nternal/by-enrollment/{uuid.uuid4()}",
             "/api/payments/internal/by-enrollment/{enrollmentId}", {403})
    run.call("[BF09] Mes paiements à travers la Gateway (service Paiements déployé)", "GET", "/api/payments/my",
             "/api/payments/my", {200}, token=student)
    run.call("[BF11] Mes résultats à travers la Gateway (service Résultats déployé)", "GET", "/api/results/my",
             "/api/results/my", {200}, token=student)
    run.call("[RG4] Saisie de note refusée à un étudiant", "POST", "/api/results", "/api/results", {403},
             token=student, body={"studentUserId": str(uuid.uuid4()), "academicYear": "2026-2027", "semester": "S1",
                                  "ueCode": "INF411", "ueTitle": "Architecture orientée services", "credits": 6,
                                  "grade": 20})
    run.call("[BF13] Santé des services (ADMIN)", "GET", "/api/admin/services/health",
             "/api/admin/services/health", {200}, token=admin)
    run.call("[S02] Santé des services refusée à un étudiant", "GET", "/api/admin/services/health",
             "/api/admin/services/health", {403}, token=student)
    run.call("[S01] Santé des services sans jeton", "GET", "/api/admin/services/health",
             "/api/admin/services/health", {401})


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--gateway", help="URL de la Gateway (remplace les URL de chaque service)")
    parser.add_argument("--scenario", choices=["m2", "auth", "gateway", "integration", "security", "all"], default="m2")
    parser.add_argument("--tokens", choices=["dev", "auth"], default="dev",
                        help="jetons du parcours m2 : HS256 fabriqués (dev) ou vrais RS256 du service Authentification (auth)")
    parser.add_argument("--auth", default="http://localhost:8081")
    parser.add_argument("--demo-password", default="Demo2026!", help="mot de passe des comptes de démonstration")
    parser.add_argument("--students", default="http://localhost:8082")
    parser.add_argument("--enrollments", default="http://localhost:8083")
    parser.add_argument("--secret", default=DEV_SECRET)
    parser.add_argument("--report", help="fichier Markdown où écrire le rapport")
    args = parser.parse_args()

    bases = {"auth": args.auth, "students": args.students, "enrollments": args.enrollments,
             "gateway": args.gateway or "http://localhost:8080", "payments": "http://localhost:8084",
             "results": "http://localhost:8085", "notifications": "http://localhost:8086"}
    if args.gateway:
        bases = {name: args.gateway for name in bases}
    run = Runner(Contract(CONTRACT), bases, args.secret)
    if args.scenario in ("auth", "all"):
        auth_scenario(run, args.demo_password)
    if args.scenario == "gateway":
        auth_scenario(run, args.demo_password)
        gateway_scenario(run, args.demo_password)
    if args.scenario in ("m2", "all"):
        if args.tokens == "auth":
            scenario(run, auth_identities(run, args.demo_password), real_tokens=True)
        else:
            scenario(run, dev_identities(run))
    if args.scenario == "security":
        security_scenario(run, args.demo_password)
    if args.scenario == "integration":
        scenario(run, auth_identities(run, args.demo_password), real_tokens=True)
        gateway_scenario(run, args.demo_password)
    text = run.report()
    sys.stdout.reconfigure(encoding="utf-8")
    print(text)
    if args.report:
        pathlib.Path(args.report).write_text(text + "\n", encoding="utf-8")
    return 0 if all(not r[6] for r in run.results) else 1


if __name__ == "__main__":
    sys.exit(main())
