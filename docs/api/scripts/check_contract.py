"""Vérification locale minimale du contrat OpenAPI (sans dépendance npm).

Usage : python docs/api/scripts/check_contract.py docs/api/openapi.yaml
Contrôles : syntaxe YAML, $ref résolus, operationId uniques, chaque opération
a un tag, au moins une réponse 2xx, et une 401 si elle exige un JWT.
Ne remplace pas `npm run lint` (Redocly), qui reste la référence.
"""
import sys

import yaml

METHODS = {"get", "post", "put", "patch", "delete"}


def walk_refs(node, found):
    if isinstance(node, dict):
        ref = node.get("$ref")
        if isinstance(ref, str):
            found.append(ref)
        for value in node.values():
            walk_refs(value, found)
    elif isinstance(node, list):
        for value in node:
            walk_refs(value, found)


def resolve(doc, ref):
    if not ref.startswith("#/"):
        return False
    node = doc
    for part in ref[2:].split("/"):
        if not isinstance(node, dict) or part not in node:
            return False
        node = node[part]
    return True


def check_examples(doc):
    """Valide chaque exemple de requête/réponse JSON contre son schéma (JSON Schema 2020-12)."""
    try:
        from jsonschema import Draft202012Validator, FormatChecker
    except ImportError:
        print("(jsonschema absent : exemples non vérifiés)")
        return []

    problems = []
    components = doc.get("components", {})
    checker = FormatChecker()

    def validate(where, schema, value):
        wrapper = dict(schema)
        wrapper["components"] = components
        for error in Draft202012Validator(wrapper, format_checker=checker).iter_errors(value):
            location = "/".join(str(p) for p in error.absolute_path) or "(racine)"
            problems.append(f"{where} : exemple invalide en {location} : {error.message}")

    def resolve_node(node):
        while isinstance(node, dict) and "$ref" in node:
            target = doc
            for part in node["$ref"][2:].split("/"):
                target = target[part]
            node = target
        return node

    def check_content(where, content):
        for media, entry in (content or {}).items():
            if "json" not in media or "schema" not in entry:
                continue
            if "example" in entry:
                validate(f"{where} [{media}]", entry["schema"], entry["example"])
            for name, item in (entry.get("examples") or {}).items():
                validate(f"{where} [{media}:{name}]", entry["schema"], item.get("value"))

    for route, item in doc.get("paths", {}).items():
        for method, op in item.items():
            if method not in METHODS:
                continue
            where = f"{method.upper()} {route}"
            body = resolve_node(op.get("requestBody", {}))
            check_content(f"{where} requête", body.get("content"))
            for code, response in op.get("responses", {}).items():
                check_content(f"{where} {code}", resolve_node(response).get("content"))
    return problems


def main(path):
    with open(path, encoding="utf-8") as handle:
        doc = yaml.safe_load(handle)

    problems = []
    refs = []
    walk_refs(doc, refs)
    for ref in sorted(set(refs)):
        if not resolve(doc, ref):
            problems.append(f"$ref introuvable : {ref}")

    seen = {}
    operations = 0
    global_security = doc.get("security", [])
    for route, item in doc.get("paths", {}).items():
        for method, op in item.items():
            if method not in METHODS:
                continue
            operations += 1
            where = f"{method.upper()} {route}"
            op_id = op.get("operationId")
            if not op_id:
                problems.append(f"{where} : operationId manquant")
            elif op_id in seen:
                problems.append(f"{where} : operationId '{op_id}' déjà utilisé par {seen[op_id]}")
            else:
                seen[op_id] = where
            if not op.get("tags"):
                problems.append(f"{where} : aucun tag")
            codes = {str(code) for code in op.get("responses", {})}
            if not any(code.startswith("2") for code in codes):
                problems.append(f"{where} : aucune réponse 2xx")
            security = op.get("security", global_security)
            needs_jwt = any("bearerAuth" in entry for entry in security)
            if needs_jwt and "401" not in codes:
                problems.append(f"{where} : JWT exigé mais pas de réponse 401")

    problems.extend(check_examples(doc))

    for problem in problems:
        print("ERREUR", problem)
    schemas = len(doc.get("components", {}).get("schemas", {}))
    print(f"{operations} opérations, {len(doc.get('paths', {}))} chemins, {schemas} schémas, "
          f"{len(set(refs))} $ref distincts : {'OK' if not problems else f'{len(problems)} erreur(s)'}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "docs/api/openapi.yaml"))
