app.get("/health", (req, res) => res.json({ status: "ok" }));
app.post("/login", (req, res) => res.json({ token: "session-token" }));
app.get("/me", (req, res) => res.json({ user: "ada" }));
