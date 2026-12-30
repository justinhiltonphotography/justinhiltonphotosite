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

  form.name.value = localStorage.getItem("comment_name") || "";

  function addToList(c) {
    const item = document.createElement("div");
    item.className = "comment";
    const name = document.createElement("strong");
    const date = document.createElement("time");
    const text = document.createElement("p");
    // textContent, so nothing a visitor types can run as code on the page
    name.textContent = c.name;
    date.textContent = new Date(c.posted_at).toLocaleDateString();
    text.textContent = c.comment;
    item.append(name, date, text);
    list.appendChild(item);
  }

  async function show(newPhoto) {
    if (newPhoto === photo) return;
    photo = newPhoto;
    shown = 0;
    status.textContent = "";
    list.textContent = "Loading comments…";
    try {
      const res = await fetch(COMMENTS_URL + "?photo=" + encodeURIComponent(newPhoto));
      if (!res.ok) throw new Error("Failed to fetch comments");
      const { comments } = await res.json();
      if (photo !== newPhoto) return; // moved on to another photo meanwhile
      list.textContent = comments.length ? "" : "No comments yet. Be the first!";
      comments.forEach(addToList);
      shown = comments.length;
    } catch (err) {
      console.error("Error loading comments:", err);
      if (photo !== newPhoto) return;
      list.textContent = "Comments couldn't be loaded.";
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
          website: form.website.value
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
