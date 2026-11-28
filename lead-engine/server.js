const { openDb } = require('./src/db');
const { createApp } = require('./src/app');

const port = Number(process.env.PORT) || 3000;
const db = openDb();
const server = createApp({ db });

server.listen(port, () => {
  console.log(`Baraka Lead Engine running on http://localhost:${port}`);
  console.log(`Dashboard: http://localhost:${port}/admin`);
  if (!process.env.ADMIN_PASSWORD) console.warn('ADMIN_PASSWORD is not set, so the dashboard is disabled.');
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => server.close(() => { db.close(); process.exit(0); }));
}
