FROM node:22-slim
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/ ./
COPY web/ ../web/
RUN mkdir /data && chown node:node /data
ENV NODE_ENV=production DB_FILE=/data/tasy.sqlite
USER node
VOLUME /data
EXPOSE 3000
CMD ["node", "--disable-warning=ExperimentalWarning", "index.js"]
