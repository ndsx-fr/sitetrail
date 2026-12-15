const base = document.body.dataset.base;

for (const block of document.querySelectorAll(".codeblock")) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "copy";
  button.textContent = "Copy";
  button.addEventListener("click", async () => {
    await navigator.clipboard.writeText(block.querySelector("code").textContent);
    button.textContent = "Copied";
    setTimeout(() => {
      button.textContent = "Copy";
    }, 1500);
  });
  block.append(button);
}

const menu = document.querySelector(".menu");
const sidebar = document.getElementById("sidebar");
menu.addEventListener("click", () => {
  const open = sidebar.classList.toggle("open");
  menu.setAttribute("aria-expanded", String(open));
});

const tocLinks = [...document.querySelectorAll(".onpage a")];
if (tocLinks.length) {
  const byId = new Map(tocLinks.map((a) => [a.hash.slice(1), a]));
  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries.find((e) => e.isIntersecting);
      if (!visible) return;
      for (const a of tocLinks) a.classList.remove("active");
      byId.get(visible.target.id)?.classList.add("active");
    },
    { rootMargin: "-72px 0px -70% 0px" },
  );
  for (const id of byId.keys()) {
    const heading = document.getElementById(id);
    if (heading) observer.observe(heading);
  }
}

const input = document.getElementById("q");
const results = document.getElementById("results");
let index = null;
let selected = -1;

async function loadIndex() {
  index ??= fetch(`${base}search.json`).then((r) => r.json());
  return index;
}

const pageHref = (slug, id) => `${base}${slug ? `${slug}/` : ""}${id ? `#${id}` : ""}`;

function score(entry, terms) {
  let total = 0;
  const title = entry.title.toLowerCase();
  const text = entry.text.toLowerCase();
  for (const term of terms) {
    if (title.includes(term)) total += 10;
    else if (entry.headings.some((h) => h.text.toLowerCase().includes(term))) total += 5;
    else if (text.includes(term)) total += 1;
    else return 0;
  }
  return total;
}

function show(items) {
  selected = -1;
  results.hidden = false;
  if (!items.length) {
    results.innerHTML = '<li class="empty">No results</li>';
    return;
  }
  results.innerHTML = "";
  for (const item of items) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = item.href;
    a.textContent = item.label;
    const small = document.createElement("small");
    small.textContent = item.context;
    a.append(small);
    li.append(a);
    results.append(li);
  }
}

input.addEventListener("input", async () => {
  const query = input.value.trim().toLowerCase();
  if (!query) {
    results.hidden = true;
    return;
  }
  const terms = query.split(/\s+/);
  const entries = await loadIndex();
  const items = [];
  for (const entry of entries) {
    const s = score(entry, terms);
    if (!s) continue;
    items.push({ s, href: pageHref(entry.slug), label: entry.title, context: entry.group });
    for (const h of entry.headings) {
      if (terms.every((t) => h.text.toLowerCase().includes(t))) {
        items.push({ s: s + 3, href: pageHref(entry.slug, h.id), label: h.text, context: entry.title });
      }
    }
  }
  show(items.sort((a, b) => b.s - a.s).slice(0, 10));
});

input.addEventListener("keydown", (event) => {
  const links = [...results.querySelectorAll("a")];
  if (event.key === "Escape") {
    results.hidden = true;
    input.blur();
    return;
  }
  if (!links.length) return;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    selected = (selected + (event.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
    links.forEach((a, i) => a.setAttribute("aria-selected", String(i === selected)));
  } else if (event.key === "Enter") {
    location.href = links[Math.max(selected, 0)].href;
  }
});

input.addEventListener("focus", loadIndex);
document.addEventListener("click", (event) => {
  if (!event.target.closest(".search")) results.hidden = true;
});
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && document.activeElement !== input) {
    event.preventDefault();
    input.focus();
  }
});
