package cm.univ.dap417.gateway.web;

import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

/**
 * Seau à jetons en mémoire, un seau par clé (utilisateur ou adresse IP).
 * Suffisant pour une Gateway unique (prototype) ; plusieurs instances demanderaient un stockage partagé (Redis).
 */
public class TokenBucketLimiter {

    /** Au-delà de ce nombre de clés, les seaux pleins (clients inactifs) sont oubliés. */
    private static final int MAX_KEYS = 50_000;

    private final double capacity;
    private final double tokensPerNano;
    private final LongSupplier clock;
    private final ConcurrentHashMap<String, Bucket> buckets = new ConcurrentHashMap<>();

    public TokenBucketLimiter(double capacity, double tokensPerSecond) {
        this(capacity, tokensPerSecond, System::nanoTime);
    }

    TokenBucketLimiter(double capacity, double tokensPerSecond, LongSupplier clock) {
        this.capacity = capacity;
        this.tokensPerNano = tokensPerSecond / 1_000_000_000d;
        this.clock = clock;
    }

    /** @return 0 si la requête passe, sinon le nombre de secondes à attendre (Retry-After, au moins 1). */
    public long tryAcquire(String key) {
        if (buckets.size() > MAX_KEYS) {
            long now = clock.getAsLong();
            buckets.values().removeIf(b -> b.isFull(now));
        }
        return buckets.computeIfAbsent(key, k -> new Bucket(clock.getAsLong())).tryAcquire(clock.getAsLong());
    }

    private final class Bucket {
        private double tokens = capacity;
        private long updatedAt;

        Bucket(long now) {
            this.updatedAt = now;
        }

        synchronized long tryAcquire(long now) {
            refill(now);
            if (tokens >= 1) {
                tokens -= 1;
                return 0;
            }
            double missing = 1 - tokens;
            return Math.max(1, (long) Math.ceil(missing / tokensPerNano / 1_000_000_000d));
        }

        synchronized boolean isFull(long now) {
            refill(now);
            return tokens >= capacity;
        }

        private void refill(long now) {
            tokens = Math.min(capacity, tokens + (now - updatedAt) * tokensPerNano);
            updatedAt = now;
        }
    }
}
