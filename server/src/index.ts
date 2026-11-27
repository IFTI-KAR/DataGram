import { createApp } from './app.js';

const PORT = Number(process.env.PORT ?? 3001);
const app = createApp();

app.listen(PORT, () => {
  console.log(`Datagram API listening on http://localhost:${PORT}`);
});
