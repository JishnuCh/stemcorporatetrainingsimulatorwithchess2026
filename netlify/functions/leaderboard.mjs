import { getStore } from "@netlify/blobs";

const STORE = "axiom-progress";

export default async () => {
  const store = getStore(STORE);
  const { blobs } = await store.list();
  const users = [];
  for (const entry of blobs.slice(0, 200)) {
    try {
      const data = await store.get(entry.key, { type: "json" });
      if (data && data.name) {
        users.push({
          name: data.name,
          org: data.org,
          xp: data.xp || 0,
          level: data.level || 1,
          rank: data.rank || "Apprentice",
          streak: data.streak || 0,
          tracks: data.tracks || {},
          updated: data.updated || 0,
        });
      }
    } catch {
      /* skip malformed entries */
    }
  }
  users.sort((a, b) => b.xp - a.xp);
  return Response.json(
    { users: users.slice(0, 50) },
    {
      headers: {
        "cache-control": "public, max-age=15, stale-while-revalidate=60",
      },
    },
  );
};

export const config = { path: "/.netlify/functions/leaderboard" };
