
const http = require("node:http");

const PORT = process.env.PORT || 10000;
const UPSTREAM = process.env.UPSTREAM_BASE_URL;

const server = http.createServer(async (req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, {
      "Content-Type": "text/plain"
    });
    return res.end("OK");
  }

  if (!UPSTREAM || !["GET", "HEAD"].includes(req.method)) {
    res.writeHead(404);
    return res.end("Not found");
  }

  let incoming;

  try {
    incoming = new URL(req.url, "http://localhost");
  } catch {
    res.writeHead(400);
    return res.end("Bad request");
  }

  if (!incoming.pathname.startsWith("/sub/") ||
      incoming.pathname.length > 4096) {
    res.writeHead(404);
    return res.end("Not found");
  }

  try {
    const target = new URL(
      incoming.pathname + incoming.search,
      UPSTREAM
    );

    const upstream = await fetch(target, {
      method: req.method,
      redirect: "manual",
      headers: {
        "User-Agent": req.headers["user-agent"] || "Mozilla/5.0",
        "Accept": req.headers.accept || "*/*"
      },
      signal: AbortSignal.timeout(20000)
    });

    const headers = new Headers();

    for (const name of [
      "content-type",
      "cache-control",
      "subscription-userinfo",
      "profile-title",
      "profile-update-interval"
    ]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }

    res.writeHead(upstream.status, Object.fromEntries(headers));

    if (req.method === "HEAD" || !upstream.body) {
      return res.end();
    }

    const body = Buffer.from(await upstream.arrayBuffer());
    res.end(body);

  } catch {
    res.writeHead(502);
    res.end("Subscription upstream unavailable");
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("Subscription proxy started");
});
