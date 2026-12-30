FROM node:22-slim
ENV NODE_ENV=production NODE_OPTIONS=--disable-warning=ExperimentalWarning BANK_DB_FILE=/data/bank.sqlite BANK_BACKUP_DIR=/backups
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY *.js ./
COPY public ./public
RUN mkdir /data /backups && chown node:node /data /backups
USER node
EXPOSE 3100
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD ["node", "-e", "fetch('http://127.0.0.1:3100/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "index.js"]
