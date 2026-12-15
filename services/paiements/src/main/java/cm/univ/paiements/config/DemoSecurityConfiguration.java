
package cm.univ.paiements.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;

@Configuration
@Profile("demo")
public class DemoSecurityConfiguration {

    @Bean
    SecurityFilterChain demoFilterChain(
            HttpSecurity http,
            SecurityProblemHandlers securityProblemHandlers
    ) throws Exception {

        http.csrf(csrf -> csrf.disable())
            .sessionManagement(session ->
                    session.sessionCreationPolicy(SessionCreationPolicy.STATELESS)
            )
            .exceptionHandling(exceptions -> exceptions
                    .authenticationEntryPoint(
                            securityProblemHandlers.authenticationEntryPoint()
                    )
                    .accessDeniedHandler(
                            securityProblemHandlers.accessDeniedHandler()
                    )
            )
            .authorizeHttpRequests(auth -> auth
                    .requestMatchers(
                            "/actuator/health",
                            "/v3/api-docs/**",
                            "/swagger-ui/**"
                    ).permitAll()
                    .requestMatchers(
                            HttpMethod.POST,
                            "/api/payments/callback"
                    ).permitAll()
                    .requestMatchers(
                            HttpMethod.GET,
                            "/api/payments/internal/by-enrollment/*"
                    ).permitAll()
                    .requestMatchers(
                            HttpMethod.POST,
                            "/api/payments/internal/flag-rejected-enrollment"
                    ).permitAll()
                    .anyRequest().authenticated()
            )
            .addFilterBefore(
                    new DemoHeaderAuthenticationFilter(),
                    AnonymousAuthenticationFilter.class
            );

        return http.build();
    }
}
