FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY api ./api

EXPOSE 4006

CMD ["node", "api/server.js"]
