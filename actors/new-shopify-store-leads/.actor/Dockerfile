FROM apify/actor-node:20

COPY --chown=myuser package*.json ./
RUN npm install --omit=dev --omit=optional \
  && npm list --omit=dev --omit=optional \
  || echo "npm list failed, continuing"

COPY --chown=myuser . ./

# Node fetch resolves hosts on the libuv pool (4 threads default); see main.js.
ENV UV_THREADPOOL_SIZE=64

CMD npm start --silent
