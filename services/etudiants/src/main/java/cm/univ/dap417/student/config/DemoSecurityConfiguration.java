
package cm.univ.dap417.student.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import cm.univ.dap417.student.common.SecurityProblemHandlers;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;

@Configuration
@Profile("demo")
public class DemoSecurityConfiguration {
    @Bean SecurityFilterChain demoFilterChain(HttpSecurity http, SecurityProblemHandlers problems) throws Exception {
        http.csrf(csrf -> csrf.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .requestMatchers("/actuator/health", "/v3/api-docs/**", "/swagger-ui/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/students/internal/**", "/api/etudiants/internal/**").permitAll()
                .anyRequest().authenticated())
            .exceptionHandling(e -> e.authenticationEntryPoint(problems.authenticationEntryPoint()).accessDeniedHandler(problems.accessDeniedHandler()))
            .addFilterBefore(new DemoHeaderAuthenticationFilter(), AnonymousAuthenticationFilter.class);
        return http.build();
    }
}
