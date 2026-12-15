package cm.univ.paiements;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Service Paiements (M3) : frais d'inscription, opérateur simulé, rappels signés, alertes financières. */
@SpringBootApplication
@EnableScheduling
public class PaiementsApplication {
    public static void main(String[] args) {
        SpringApplication.run(PaiementsApplication.class, args);
    }
}
