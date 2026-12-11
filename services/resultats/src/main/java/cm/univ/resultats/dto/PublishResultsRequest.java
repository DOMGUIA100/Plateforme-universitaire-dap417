
package cm.univ.resultats.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.util.List;

public record PublishResultsRequest(

        @NotEmpty(message = "La liste des résultats à publier ne peut pas être vide")
        List<
                @NotNull(message = "Un identifiant de résultat ne peut pas être nul")
                @Positive(message = "Chaque identifiant doit être positif")
                Long
        > resultIds

) {
}
