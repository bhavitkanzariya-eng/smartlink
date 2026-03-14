let appPromise;

function getApiApp() {
  if (!appPromise) {
    appPromise = import("../apps/api/dist/app.js").then((module) => module.app);
  }

  return appPromise;
}

module.exports = async function handler(req, res) {
  const host = req.headers.host ?? "localhost";
  const incomingUrl = new URL(req.url ?? "/", `https://${host}`);
  const rewrittenPath = (incomingUrl.searchParams.get("path") ?? "").replace(/^\/+/, "");

  incomingUrl.searchParams.delete("path");
  const query = incomingUrl.searchParams.toString();
  req.url = `/api/${rewrittenPath}${query ? `?${query}` : ""}`;

  const app = await getApiApp();
  return app(req, res);
};
