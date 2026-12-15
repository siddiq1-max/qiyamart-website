# frontend/Dockerfile
# Stage 1: Build the React application
FROM node:20-alpine as build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . ./
RUN npm run build

# Stage 2: Serve with Nginx
FROM nginx:alpine
# Remove default nginx static assets
RUN rm -rf /usr/share/nginx/html/*
# Copy the built Vite assets
COPY --from=build /app/dist /usr/share/nginx/html
# Copy custom Nginx configuration (handled via docker-compose volume)
CMD ["nginx", "-g", "daemon off;"]