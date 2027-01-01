// comments.js
// Comments use the same Cloudflare service as likes (LIKES_URL in likes.js).
const COMMENTS_URL = LIKES_URL.replace(/\/+$/, "") + "/comments";

async function loadCommentCounts() {
  try {
    const res = await fetch(COMMENTS_URL);
    if (!res.ok) throw new Error("Failed to fetch comment counts");
    return (await res.json()).counts || {};
  } catch (err) {
    console.error("Error loading comment counts:", err);
    return {};
  }
}

// Justin opens the site with ?owner at the end of the address, once on each device, and
// enters the passcode. After that, comments from that device get the "Photographer" badge.
async function signInOwner() {
  if (!new URLSearchParams(location.search).has("owner")) return;
  history.replaceState(null, "", location.pathname);
  const passcode = prompt("Photographer passcode:");
  if (!passcode) return;
  try {
    const res = await fetch(LIKES_URL.replace(/\/+$/, "") + "/owner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || "That didn't work. Please try again.");
    localStorage.setItem("owner_token", data.token);
    alert("You're set. Comments from this device now show the Photographer badge.");
  } catch (err) {
    console.error("Error signing in:", err);
    alert("That didn't work. Please try again.");
  }
}
signInOwner();

// Runs the comments panel in the lightbox. onCount(photo, count) is called
// whenever a photo's number of comments is known to have changed.
function setupComments(onCount) {
  const panel = document.getElementById("commentsPanel");
  const list = document.getElementById("commentsList");
  const form = document.getElementById("commentForm");
  const status = document.getElementById("commentStatus");
  const button = form.querySelector("button");
  let photo = null; // the photo whose comments are showing
  let shown = 0;

  // Track which comments this browser has liked
  let likedComments = JSON.parse(localStorage.getItem("liked_comments") || "[]");

  form.name.value = localStorage.getItem("comment_name") || "";

  function addToList(c) {
    const item = document.createElement("div");
    item.className = "comment";
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.style.background = c.owner ? "#111" : avatarColor(c.name);
    const body = document.createElement("div");
    body.className = "comment-body";
    const name = document.createElement("strong");
    const date = document.createElement("time");
    const text = document.createElement("p");
    // textContent, so nothing a visitor types can run as code on the page
    avatar.textContent = [...c.name][0].toUpperCase();
    name.textContent = c.name;
    if (c.owner) {
      const badge = document.createElement("span");
      badge.className = "owner-badge";
      badge.textContent = "Photographer";
      name.append(" ", badge);
    }
    date.textContent = timeAgo(c.posted_at);
    date.title = new Date(c.posted_at).toLocaleString();
    text.textContent = c.comment;
    body.append(name, date, text);
    item.append(avatar, body, likeButton(c));
    list.appendChild(item);
  }

  // The same name always gets the same color
  function avatarColor(name) {
    const colors = ["#8a5a44", "#4f6d5a", "#3f6076", "#7a5577", "#a0562f", "#5b5f8a", "#7d6a2c", "#8c4a55"];
    let sum = 0;
    for (const letter of name.toLowerCase()) sum += letter.codePointAt(0);
    return colors[sum % colors.length];
  }

  function timeAgo(when) {
    const minutes = Math.floor((Date.now() - new Date(when)) / 60000);
    if (minutes < 1) return "just now";
    if (minutes < 60) return minutes + "m ago";
    if (minutes < 24 * 60) return Math.floor(minutes / 60) + "h ago";
    if (minutes < 7 * 24 * 60) return Math.floor(minutes / (24 * 60)) + "d ago";
    return new Date(when).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  // Shows a short message in place of the list
  function showNote(message) {
    const note = document.createElement("p");
    note.className = "comments-note";
    note.textContent = message;
    list.replaceChildren(note);
  }

  function likeButton(c) {
    const key = c.id + " " + c.posted_at;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "comment-like";
    let count = c.likes || 0;

    function draw() {
      const liked = likedComments.includes(key);
      btn.classList.toggle("liked", liked);
      btn.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8c0 6.2-8.5 11.3-8.5 11.3z"/></svg><span>${Number(count)}</span>`;
      btn.setAttribute("aria-pressed", liked);
      btn.setAttribute("aria-label", `Like this comment (${count})`);
    }
    function flip() {
      const liked = likedComments.includes(key);
      likedComments = liked ? likedComments.filter(k => k !== key) : [...likedComments, key];
      count = Math.max(count + (liked ? -1 : 1), 0);
      localStorage.setItem("liked_comments", JSON.stringify(likedComments));
      draw();
      return liked ? -1 : 1;
    }

    btn.onclick = async () => {
      btn.disabled = true; // one save at a time
      const change = flip();
      try {
        const res = await fetch(COMMENTS_URL + "/like", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: c.id, change })
        });
        if (!res.ok) throw new Error("Failed to save comment like");
        count = (await res.json()).count;
        c.likes = count;
        draw();
      } catch (err) {
        console.error("Error liking comment:", err);
        flip(); // it wasn't saved, so put it back
      } finally {
        btn.disabled = false;
      }
    };
    draw();
    return btn;
  }

  async function show(newPhoto) {
    if (newPhoto === photo) return;
    photo = newPhoto;
    shown = 0;
    status.textContent = "";
    showNote("Loading comments…");
    try {
      const res = await fetch(COMMENTS_URL + "?photo=" + encodeURIComponent(newPhoto));
      if (!res.ok) throw new Error("Failed to fetch comments");
      const { comments } = await res.json();
      if (photo !== newPhoto) return; // moved on to another photo meanwhile
      if (comments.length) list.textContent = "";
      else showNote("No comments yet. Be the first!");
      comments.forEach(addToList);
      shown = comments.length;
    } catch (err) {
      console.error("Error loading comments:", err);
      if (photo !== newPhoto) return;
      showNote("Comments couldn't be loaded.");
      photo = null; // try again next time
    }
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    const target = form.dataset.photo;
    button.disabled = true;
    status.textContent = "Posting…";
    try {
      const res = await fetch(COMMENTS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          photo: target,
          name: form.name.value,
          comment: form.comment.value,
          website: form.website.value,
          owner: localStorage.getItem("owner_token") || undefined
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        status.textContent = data.error || "Your comment couldn't be posted.";
        return;
      }
      localStorage.setItem("comment_name", data.comment.name);
      form.comment.value = "";
      status.textContent = "";
      onCount(target);
      if (photo === target) {
        if (!shown) list.textContent = "";
        shown++;
        addToList(data.comment);
        list.scrollTop = list.scrollHeight;
      }
    } catch (err) {
      console.error("Error posting comment:", err);
      status.textContent = "Your comment couldn't be posted. Please try again.";
    } finally {
      button.disabled = false;
    }
  };

  return {
    isOpen: () => !panel.hidden,
    open(p) { panel.hidden = false; form.dataset.photo = p; return show(p); },
    close() { panel.hidden = true; }
  };
}
