/**
 * Page à rouvrir après la connexion (paramètre `retour`, posé par l'intercepteur après un 401).
 * N'accepte qu'un chemin interne (`/…`), jamais une adresse externe (`//site`, `https:`) :
 * sinon la page de connexion servirait de redirection ouverte vers un site d'hameçonnage.
 */
export function safeReturnUrl(value: string | undefined | null): string | null {
  if (
    !value ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.startsWith('/\\') ||
    value.startsWith('/connexion') ||
    value.startsWith('/inscription')
  ) {
    return null;
  }
  return value;
}
