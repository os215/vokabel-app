# Multi-stage build for Forge: Maven build -> slim JRE runtime
FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -B -q dependency:go-offline || true
COPY src ./src
RUN mvn -B -DskipTests package && cp target/vokabel-server-*.jar /app.jar

# Test stage: runs the Maven test phase. Not offline: Surefire resolves its JUnit provider/launcher lazily,
# which go-offline does not prefetch (everything else is already cached in the image).
FROM build AS test
CMD ["mvn", "-B", "test"]

FROM eclipse-temurin:25-jre-jammy AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends curl \
      tesseract-ocr tesseract-ocr-eng tesseract-ocr-deu tesseract-ocr-fra tesseract-ocr-spa tesseract-ocr-ita tesseract-ocr-lat \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd -r appuser -g 1001 && useradd -r -u 1001 -g appuser appuser \
 && mkdir -p /app/exports && chown -R appuser:appuser /app
WORKDIR /app
COPY --from=build /app.jar /app/app.jar
USER appuser
EXPOSE 8080
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75"
ENTRYPOINT ["sh","-c","exec java $JAVA_OPTS -jar /app/app.jar"]
