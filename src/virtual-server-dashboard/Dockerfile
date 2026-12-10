FROM node:20-alpine
WORKDIR /app
COPY src/virtual-server-dashboard/package.json /app/src/virtual-server-dashboard/package.json
RUN cd /app/src/virtual-server-dashboard && npm install --omit=dev
COPY src/virtual-server-dashboard/server.js /app/src/virtual-server-dashboard/server.js
COPY src/cors.js /app/src/cors.js
COPY src/ip.js /app/src/ip.js
COPY src/dns.js /app/src/dns.js
COPY virtual-server-dashboard.html /app/virtual-server-dashboard.html
COPY virtual-server-dashboard.css /app/virtual-server-dashboard.css
COPY virtual-server-dashboard.js /app/virtual-server-dashboard.js
COPY hosted-localization.js /app/hosted-localization.js
COPY locales/en.json /app/locales/en.json
COPY src/i18n/pagesBuilder.json /app/src/i18n/pagesBuilder.json
COPY src/virtual-server-dashboard/oscillator.js /app/src/virtual-server-dashboard/oscillator.js
WORKDIR /app/src/virtual-server-dashboard
ENV HOST=0.0.0.0 PORT=8787
EXPOSE 8787
CMD ["node", "server.js"]
