# Service Notifications (M1). Construit depuis services/notifications :
#   docker build -t dap417/notification-service:dev services/notifications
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
RUN useradd --system --uid 10001 --no-create-home app
COPY --from=build /workspace/target/notification-service.jar /app/app.jar
USER 10001
EXPOSE 8086
HEALTHCHECK --interval=10s --timeout=3s --start-period=40s --retries=5 \
  CMD curl -fsS http://localhost:8086/actuator/health || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
