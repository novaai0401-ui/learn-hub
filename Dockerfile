# LearnHub in one container: Node 24 for the app, JDK 21 + Maven 3.9 for Java, Spring, Hibernate and the workbench.
#   docker compose up --build      then open http://localhost:3000
FROM maven:3.9.9-eclipse-temurin-21

ARG NODE_VERSION=24.13.0
RUN set -eux; \
    arch="$(dpkg --print-architecture)"; case "$arch" in amd64) n=x64 ;; arm64) n=arm64 ;; *) echo "unsupported arch $arch"; exit 1 ;; esac; \
    apt-get update; apt-get install -y --no-install-recommends ca-certificates curl xz-utils git; rm -rf /var/lib/apt/lists/*; \
    curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${n}.tar.xz" | tar -xJ -C /usr/local --strip-components=1; \
    node --version; npm --version; \
    # PowerShell 7 for PowerShell cells (Microsoft's apt repo publishes it for x86-64 Ubuntu).
    if [ "$arch" = amd64 ]; then \
      . /etc/os-release; \
      curl -fsSL "https://packages.microsoft.com/config/ubuntu/${VERSION_ID}/packages-microsoft-prod.deb" -o /tmp/ms.deb; \
      dpkg -i /tmp/ms.deb; rm /tmp/ms.deb; \
      apt-get update; apt-get install -y --no-install-recommends powershell; rm -rf /var/lib/apt/lists/*; \
      pwsh -NoLogo -NoProfile -Command '$PSVersionTable.PSVersion.ToString()'; \
    fi

WORKDIR /app

# Dependencies first, so code changes do not reinstall them.
COPY package.json package-lock.json ./
RUN npm ci

# Download the workbench's Maven dependencies and record the classpath Java cells use.
COPY workbench/spring-lab/pom.xml workbench/spring-lab/pom.xml
RUN mvn -q -f workbench/spring-lab/pom.xml dependency:go-offline \
 && mvn -q -f workbench/spring-lab/pom.xml dependency:build-classpath -Dmdep.outputFile=target/sandbox-classpath.txt

COPY . .
RUN npx next build

ENV NODE_ENV=production \
    LEARNHUB_HOST=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
EXPOSE 3000 8080
CMD ["node", "scripts/start.mjs", "--prod", "--prebuilt", "--no-open"]
