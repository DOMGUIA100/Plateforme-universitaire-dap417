package cm.univ.dap417.auth.token;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Duration;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RsaKeyProviderTest {

    @Test
    void chargeUneClePrivePemEtEnDeduitLaClePublique(@TempDir Path dir) throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        var pair = generator.generateKeyPair();
        Path pem = dir.resolve("jwt-private.pem");
        Files.writeString(pem, "-----BEGIN PRIVATE KEY-----\n"
                + Base64.getMimeEncoder(64, "\n".getBytes()).encodeToString(pair.getPrivate().getEncoded())
                + "\n-----END PRIVATE KEY-----\n");

        var first = new RsaKeyProvider(new JwtProperties("dap417-auth", Duration.ofMinutes(15), pem.toString()));
        var second = new RsaKeyProvider(new JwtProperties("dap417-auth", Duration.ofMinutes(15), pem.toString()));

        assertThat(first.publicKey().toRSAPublicKey().getModulus())
                .isEqualTo(((RSAPublicKey) pair.getPublic()).getModulus());
        assertThat(first.publicKey().isPrivate()).isFalse();
        // Même clé, même kid : les services qui ont mis la clé en cache continuent de vérifier après un redémarrage.
        assertThat(first.publicKey().getKeyID()).isEqualTo(second.publicKey().getKeyID());
    }

    @Test
    void genereUneCleEphemereSansFichier() {
        var provider = new RsaKeyProvider(new JwtProperties("dap417-auth", Duration.ofMinutes(15), ""));
        assertThat(provider.signingKey().isPrivate()).isTrue();
        assertThat(provider.publicKey().getKeyID()).isNotBlank();
    }

    @Test
    void refuseUnFichierQuiNEstPasUneClePkcs8(@TempDir Path dir) throws Exception {
        Path pem = dir.resolve("mauvais.pem");
        Files.writeString(pem, "-----BEGIN RSA PRIVATE KEY-----\nAAAA\n-----END RSA PRIVATE KEY-----\n");
        assertThatThrownBy(() -> new RsaKeyProvider(new JwtProperties("x", Duration.ofMinutes(15), pem.toString())))
                .isInstanceOf(IllegalStateException.class);
    }
}
