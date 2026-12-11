# Service Étudiants (M2). Construit depuis services/etudiants :
#   docker build -t dap417/student-service:dev services/etudiants
FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /workspace
# Dépendances d'abord : la couche est réutilisée tant que pom.xml ne change pas. Le cache Maven (/root/.m2)
# est conservé entre deux constructions : après une coupure réseau, la relance reprend où elle s'était arrêtée.
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
# Utilisateur sans privilèges (durcissement, cahier §9).
RUN useradd --system --uid 10001 --no-create-home app \
  && mkdir -p /app/uploads/students && chown -R 10001:10001 /app/uploads
COPY --from=build /workspace/target/student-service.jar /app/app.jar
USER 10001
EXPOSE 8082
HEALTHCHECK --interval=10s --timeout=3s --start-period=40s --retries=5 \
  CMD curl -fsS http://localhost:8082/actuator/health || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
