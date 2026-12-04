FROM node:22-slim
WORKDIR /app
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev
COPY server ./server
COPY public ./public
ENV NODE_ENV=production PORT=3000 STORAGE_DIR=/data/storage
EXPOSE 3000
CMD ["node", "server/index.js"]
