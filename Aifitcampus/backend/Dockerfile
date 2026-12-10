FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 4000
# El proyecto se ejecuta con tsx (node dist/index.js no funciona: imports sin extensión)
CMD ["node", "--import", "tsx", "src/index.ts"]