FROM node:22-alpine

WORKDIR /app

# better-sqlite3 needs python3 and build tools for native compile
RUN apk add --no-cache python3 make g++

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .
RUN npm run build

VOLUME ["/app/data"]

CMD ["npm", "start"]
