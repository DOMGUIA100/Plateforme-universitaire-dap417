package cm.univ.dap417.auth.token;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.KeyUse;
import com.nimbusds.jose.jwk.RSAKey;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateCrtKey;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.RSAPublicKeySpec;
import java.util.Base64;

/**
 * Paire de clés RSA qui signe les JWT (RS256, cahier §9).
 * Seul ce service connaît la clé privée ; la clé publique est publiée sur {@code /.well-known/jwks.json}
 * pour la Gateway et les autres services : aucun secret partagé.
 */
@Component
public class RsaKeyProvider {

    private static final Logger log = LoggerFactory.getLogger(RsaKeyProvider.class);

    private final RSAKey rsaKey;

    public RsaKeyProvider(JwtProperties properties) {
        this.rsaKey = load(properties.privateKeyPath());
    }

    /** Clé complète (privée et publique), pour signer. */
    public RSAKey signingKey() {
        return rsaKey;
    }

    /** Clé publique seule, pour vérifier et pour publier. */
    public RSAKey publicKey() {
        return rsaKey.toPublicJWK();
    }

    private static RSAKey load(String path) {
        try {
            RSAPrivateCrtKey privateKey;
            RSAPublicKey publicKey;
            if (path == null || path.isBlank()) {
                log.warn("JWT_PRIVATE_KEY_PATH absent : clé RSA éphémère générée (développement uniquement ; "
                        + "les jetons émis deviennent invalides au redémarrage du service).");
                KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
                generator.initialize(2048);
                var pair = generator.generateKeyPair();
                privateKey = (RSAPrivateCrtKey) pair.getPrivate();
                publicKey = (RSAPublicKey) pair.getPublic();
            } else {
                privateKey = readPkcs8(Path.of(path));
                publicKey = (RSAPublicKey) KeyFactory.getInstance("RSA")
                        .generatePublic(new RSAPublicKeySpec(privateKey.getModulus(), privateKey.getPublicExponent()));
            }
            RSAKey key = new RSAKey.Builder(publicKey)
                    .privateKey(privateKey)
                    .keyUse(KeyUse.SIGNATURE)
                    .algorithm(JWSAlgorithm.RS256)
                    .build();
            // Identifiant de clé (kid) = empreinte de la clé publique : il change si la clé change.
            return new RSAKey.Builder(key).keyID(key.computeThumbprint().toString()).build();
        } catch (GeneralSecurityException | IOException | JOSEException e) {
            throw new IllegalStateException("Clé RSA de signature des JWT illisible : " + path, e);
        }
    }

    private static RSAPrivateCrtKey readPkcs8(Path file) throws IOException, GeneralSecurityException {
        String pem = Files.readString(file, StandardCharsets.US_ASCII);
        if (!pem.contains("BEGIN PRIVATE KEY")) {
            throw new GeneralSecurityException("format attendu : PEM PKCS#8 (-----BEGIN PRIVATE KEY-----)");
        }
        String base64 = pem.replaceAll("-----(BEGIN|END) PRIVATE KEY-----", "").replaceAll("\\s", "");
        byte[] der = Base64.getDecoder().decode(base64);
        return (RSAPrivateCrtKey) KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(der));
    }
}
