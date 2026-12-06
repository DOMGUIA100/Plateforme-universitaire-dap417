# Service Authentification (M1). Construit depuis services/auth :
#   docker build -t dap417/auth-service:dev services/auth
FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /workspace
# Dépendances d'abord : la couche est réutilisée tant que pom.xml ne change pas.
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
# Utilisateur sans privilèges (durcissement, cahier §9).
RUN useradd --system --uid 10001 --no-create-home app
COPY --from=build /workspace/target/auth-service.jar /app/app.jar
USER 10001
EXPOSE 8081
HEALTHCHECK --interval=10s --timeout=3s --start-period=40s --retries=5 \
  CMD curl -fsS http://localhost:8081/actuator/health/readiness || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
