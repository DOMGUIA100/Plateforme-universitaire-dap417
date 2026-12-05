
package cm.univ.dap417.enrollment.common;

import java.time.Instant;
import java.util.List;

public record ApiError(Instant timestamp, int status, String error, String message,
                       String path, String correlationId, List<FieldErrorItem> fieldErrors) {
    public record FieldErrorItem(String field, String message) {}
}
