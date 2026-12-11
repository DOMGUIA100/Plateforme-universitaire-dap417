package cm.univ.dap417.enrollment.dto;

import com.fasterxml.jackson.annotation.JsonAlias;

/** Accepte les noms du contrat français et ceux utilisés par l'ancien simulateur. */
public record PaymentInfo(
        @JsonAlias({"reference"}) String paymentRef,
        @JsonAlias({"statut"}) String status) { }
