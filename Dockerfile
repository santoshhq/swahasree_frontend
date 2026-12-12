FROM node:22-alpine AS build

WORKDIR /app

COPY my-react-app/package*.json ./
RUN npm ci

COPY my-react-app/ ./

# No build arguments: the site calls /api, which nginx.conf forwards to the backend.
RUN npm run build

FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]