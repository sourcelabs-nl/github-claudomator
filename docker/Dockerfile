FROM node:22-slim

# Install system dependencies
RUN apt-get update && apt-get install -y \
    git \
    jq \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install GitHub CLI
RUN curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      -o /usr/share/keyrings/githubcli-archive-keyring.gpg \
    && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list \
    && apt-get update && apt-get install -y gh \
    && rm -rf /var/lib/apt/lists/*

# Install Claude Code CLI
RUN npm install -g @anthropic-ai/claude-code

WORKDIR /app

# Copy project files
COPY dashboard/package.json dashboard/package-lock.json ./dashboard/
RUN cd dashboard && npm ci --no-audit --no-fund

COPY dashboard/ ./dashboard/
RUN cd dashboard && npx next build

COPY scripts/ ./scripts/
COPY openspec/ ./openspec/
COPY config.yaml.template ./config.yaml.template
COPY start.sh stop.sh ./
COPY docker/entrypoint.sh ./entrypoint.sh
RUN chmod +x entrypoint.sh start.sh stop.sh scripts/*.sh

# Copy Claude skills if present
COPY .claude/ ./.claude/

EXPOSE 3000

ENTRYPOINT ["./entrypoint.sh"]
