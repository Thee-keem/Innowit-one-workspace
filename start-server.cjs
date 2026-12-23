process.env.DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:5432/innowit_one_qa";
process.env.PORT = "3001";
process.env.HOST = "127.0.0.1";
process.env.FRONTEND_URL = "http://localhost:3002";

import("tsx").then(() => {
  require("./server/index.ts");
}).catch(console.error);