import { getStore } from "@netlify/blobs";

const STORE = "axiom-progress";

export default async (req) => {
  const store = getStore(STORE);

  if (req.method === "POST") {
    let body;
    try {
      body = await req.json();
    } catch {
      return new Response("Bad JSON", { status: 400 });
    }
    const name = String(body?.name || "").trim();
    if (!name) return new Response("Missing name", { status: 400 });
    if (name.length > 80) return new Response("Name too long", { status: 400 });

    const key = encodeURIComponent(`${(body.org || "default").toLowerCase()}/${name.toLowerCase()}`);
    const record = {
      name,
      org: String(body.org || "Independent").slice(0, 80),
      xp: Math.max(0, Math.min(1_000_000, Number(body.xp) || 0)),
      level: Math.max(1, Math.min(99, Number(body.level) || 1)),
      rank: String(body.rank || "Apprentice").slice(0, 40),
      streak: Math.max(0, Math.min(3650, Number(body.streak) || 0)),
      tracks: typeof body.tracks === "object" && body.tracks ? body.tracks : {},
      updated: Number(body.updated) || Date.now(),
    };
    await store.setJSON(key, record);
    return Response.json({ ok: true });
  }

  if (req.method === "GET") {
    const url = new URL(req.url);
    const name = url.searchParams.get("name");
    const org = url.searchParams.get("org") || "default";
    if (!name) return new Response("Missing name", { status: 400 });
    const key = encodeURIComponent(`${org.toLowerCase()}/${name.toLowerCase()}`);
    const data = await store.get(key, { type: "json" });
    return Response.json(data || null);
  }

  return new Response("Method not allowed", { status: 405 });
};

export const config = { path: "/.netlify/functions/progress" };
