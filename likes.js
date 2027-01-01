// likes.js
// The JSONBin key lives in the likes service (a Cloudflare Worker), never here.
const LIKES_URL = "https://photosite.justinhiltonphotography.workers.dev";

async function loadLikes() {
  try {
    const res = await fetch(LIKES_URL);
    if (!res.ok) throw new Error("Failed to fetch likes");
    const data = await res.json();
    return data.likes || {};
  } catch (err) {
    console.error("Error loading likes:", err);
    return {};
  }
}

// Sends one like (1) or unlike (-1). Saves run one at a time, in order.
// Gives back true if it was saved, or false if it wasn't.
let lastSave = Promise.resolve();
function saveLike(photo, change) {
  lastSave = lastSave.then(async () => {
    try {
      const res = await fetch(LIKES_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photo, change })
      });
      if (!res.ok) throw new Error("Failed to save like");
      return true;
    } catch (err) {
      console.error("Error saving like:", err);
      return false;
    }
  });
  return lastSave;
}
