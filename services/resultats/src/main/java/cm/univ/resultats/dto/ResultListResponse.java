package cm.univ.resultats.dto;

import java.util.List;

public record ResultListResponse(
        List<ResultResponse> content
) {
}