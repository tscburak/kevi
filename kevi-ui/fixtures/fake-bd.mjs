const args = process.argv.slice(2);

if (args[0] === "serve") {
  console.log("bd serve: listening on http://127.0.0.1:43210");
  process.on("SIGTERM", () => process.exit(0));
  setInterval(() => {}, 1000);
} else {
  console.log(JSON.stringify({ args, cwd: process.cwd() }));
}
