import { app } from "./app.js";
import { config } from "./config.js";

const server = app.listen(config.port, config.host, () => {
  console.log(`SmartLine API listening on http://${config.host}:${config.port}`);
});

server.on("error", (error) => {
  console.error("SmartLine API failed to start:", error);
  process.exit(1);
});
