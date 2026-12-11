package cm.univ.dap417.auth.token;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

/**
 * @param issuer         valeur du claim {@code iss}, vérifiée par les autres services
 * @param ttl            durée de vie du jeton (cahier §9 : 15 min)
 * @param privateKeyPath clé privée RSA PEM (PKCS#8) ; vide : clé éphémère générée au démarrage
 */
@ConfigurationProperties("auth.jwt")
public record JwtProperties(String issuer, Duration ttl, String privateKeyPath) {
}
