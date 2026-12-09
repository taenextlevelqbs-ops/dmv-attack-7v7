const origin = new URL(process.argv[2] ?? "https://www.dmvattack.com");
const loopback = origin.hostname === "127.0.0.1";

if (origin.origin !== "https://www.dmvattack.com" && !(loopback && origin.protocol === "http:")) {
  throw new Error("Expected the production origin or a local test origin.");
}

const routes = ["/", "/family-access", "/api/status"];
const checks = await Promise.all(routes.map(async (route) => {
  const start = performance.now();
  try {
    const response = await fetch(new URL(route, origin), {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { Accept: route === "/api/status" ? "application/json" : "text/html" },
    });
    let valid = response.status === 200;
    if (route === "/api/status" && valid) {
      const status = await response.json();
      valid = status.service === "DMV Attack" && Boolean(status.release);
    } else {
      valid &&= Boolean(response.headers.get("content-type")?.startsWith("text/html"));
      await response.body?.cancel();
    }
    return { route, status: response.status, valid, milliseconds: Math.round(performance.now() - start) };
  } catch (error) {
    return { route, valid: false, error: error.name, milliseconds: Math.round(performance.now() - start) };
  }
}));

console.log(JSON.stringify({ checkedAt: new Date().toISOString(), origin: origin.origin, checks }, null, 2));
if (checks.some((check) => !check.valid)) process.exitCode = 1;
