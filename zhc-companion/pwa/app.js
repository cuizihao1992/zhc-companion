import { books } from "./data/books.js";

const state = {
  book: localStorage.getItem("reader.book") || "John",
  chapter: Number(localStorage.getItem("reader.chapter") || 1),
  marks: JSON.parse(localStorage.getItem("reader.marks") || "[]"),
  fontSize: Number(localStorage.getItem("reader.fontSize") || 19),
  lineHeight: Number(localStorage.getItem("reader.lineHeight") || 178),
  darkMode: localStorage.getItem("reader.dark") === "1",
};

const els = {
  screenTitle: document.getElementById("screenTitle"),
  screenSubtitle: document.getElementById("screenSubtitle"),
  backButton: document.getElementById("backButton"),
  settingsButton: document.getElementById("settingsButton"),
  bookPicker: document.getElementById("bookPicker"),
  chapterPicker: document.getElementById("chapterPicker"),
  chapterBody: document.getElementById("chapterBody"),
  bookGrid: document.getElementById("bookGrid"),
  searchInput: document.getElementById("searchInput"),
  searchResults: document.getElementById("searchResults"),
  marksList: document.getElementById("marksList"),
  fontSize: document.getElementById("fontSize"),
  lineHeight: document.getElementById("lineHeight"),
  darkMode: document.getElementById("darkMode"),
  chapterDialog: document.getElementById("chapterDialog"),
  chapterGrid: document.getElementById("chapterGrid"),
  closeChapterDialog: document.getElementById("closeChapterDialog"),
};

const tabTitles = {
  readerView: ["微读经文", "离线阅读"],
  booksView: ["选择书卷", "旧约 / 新约"],
  searchView: ["搜索经文", "本地索引"],
  marksView: ["经文收藏", "本地保存"],
  settingsView: ["阅读设置", "字体 / 离线 / 安装"],
};

const bookMap = new Map(books.map((book) => [book.id, book]));
const chapterCache = new Map();
let searchIndexPromise = null;
let searchTimer = 0;
let readerRenderToken = 0;

function getBook() {
  return bookMap.get(state.book) || books[0];
}

async function loadBookData(bookId) {
  if (!chapterCache.has(bookId)) {
    chapterCache.set(
      bookId,
      import(`./data/books/${bookId}.js`).then((module) => module.default),
    );
  }
  return chapterCache.get(bookId);
}

async function getChapter(bookId = state.book, chapter = state.chapter) {
  const bookData = await loadBookData(bookId);
  return bookData[String(chapter)] || [];
}

function saveState() {
  localStorage.setItem("reader.book", state.book);
  localStorage.setItem("reader.chapter", String(state.chapter));
  localStorage.setItem("reader.marks", JSON.stringify(state.marks));
  localStorage.setItem("reader.fontSize", String(state.fontSize));
  localStorage.setItem("reader.lineHeight", String(state.lineHeight));
  localStorage.setItem("reader.dark", state.darkMode ? "1" : "0");
}

function applySettings() {
  document.documentElement.style.setProperty("--reader-size", `${state.fontSize}px`);
  document.documentElement.style.setProperty("--reader-line", String(state.lineHeight / 100));
  document.body.classList.toggle("dark", state.darkMode);
  els.fontSize.value = String(state.fontSize);
  els.lineHeight.value = String(state.lineHeight);
  els.darkMode.checked = state.darkMode;
}

function markId(bookId, chapter, verse) {
  return `${bookId}.${chapter}.${verse}`;
}

function isMarked(id) {
  return state.marks.some((item) => item.id === id);
}

function toggleMark(bookId, chapter, verse, text) {
  const id = markId(bookId, chapter, verse);
  if (isMarked(id)) {
    state.marks = state.marks.filter((item) => item.id !== id);
  } else {
    const book = bookMap.get(bookId);
    state.marks.unshift({ id, bookId, chapter, verse, text, ref: `${book.shortName} ${chapter}:${verse}` });
  }
  saveState();
  renderReader();
  renderMarks();
}

async function renderReader() {
  const token = ++readerRenderToken;
  const book = getBook();
  els.bookPicker.textContent = book.shortName;
  els.chapterPicker.textContent = `第 ${state.chapter} 章`;
  els.screenTitle.textContent = `${book.name} ${state.chapter}`;
  els.screenSubtitle.textContent = `${book.testament} · 加载中`;
  els.chapterBody.innerHTML = `<div class="empty">正在加载经文…</div>`;

  const verses = await getChapter();
  if (token !== readerRenderToken) return;

  els.screenSubtitle.textContent = `${book.testament} · ${verses.length || 0} 节`;
  if (!verses.length) {
    els.chapterBody.innerHTML = `<div class="empty">当前章节没有数据。</div>`;
    return;
  }

  els.chapterBody.innerHTML = verses
    .map((text, index) => {
      const verse = index + 1;
      const id = markId(state.book, state.chapter, verse);
      return `
        <article class="verse">
          <span class="verse-number">${verse}</span>
          <span class="verse-text">${escapeHtml(text)}</span>
          <button class="mark-button ${isMarked(id) ? "marked" : ""}" data-mark="${id}" aria-label="收藏">★</button>
        </article>
      `;
    })
    .join("");

  els.chapterBody.querySelectorAll("[data-mark]").forEach((button, index) => {
    button.addEventListener("click", () => {
      toggleMark(state.book, state.chapter, index + 1, verses[index]);
    });
  });
}

function renderBooks() {
  els.bookGrid.innerHTML = books
    .map((book) => `
      <button class="book-card" data-book="${book.id}">
        <strong>${book.name}</strong>
        <span>${book.testament} · ${book.chapters} 章 · 完整数据</span>
      </button>
    `)
    .join("");

  els.bookGrid.querySelectorAll("[data-book]").forEach((button) => {
    button.addEventListener("click", async () => {
      state.book = button.dataset.book;
      state.chapter = 1;
      saveState();
      showView("readerView");
      await renderReader();
    });
  });
}

function renderChapterDialog() {
  const book = getBook();
  els.chapterGrid.innerHTML = Array.from({ length: book.chapters }, (_, index) => {
    const chapter = index + 1;
    return `<button data-chapter="${chapter}">${chapter}</button>`;
  }).join("");
  els.chapterGrid.querySelectorAll("[data-chapter]").forEach((button) => {
    button.addEventListener("click", async () => {
      state.chapter = Number(button.dataset.chapter);
      saveState();
      els.chapterDialog.close();
      await renderReader();
    });
  });
}

async function buildSearchIndex() {
  if (!searchIndexPromise) {
    searchIndexPromise = (async () => {
      const allBooks = await Promise.all(
        books.map(async (book) => ({ book, chapters: await loadBookData(book.id) })),
      );
      const index = [];
      for (const { book, chapters } of allBooks) {
        for (const [chapter, verses] of Object.entries(chapters)) {
          verses.forEach((text, verseIndex) => {
            index.push({ book, chapter: Number(chapter), verse: verseIndex + 1, text });
          });
        }
      }
      return index;
    })();
  }
  return searchIndexPromise;
}

async function renderSearch() {
  const q = els.searchInput.value.trim();
  if (!q) {
    els.searchResults.innerHTML = `<div class="empty">输入关键词后搜索完整离线经文。</div>`;
    return;
  }

  els.searchResults.innerHTML = `<div class="empty">正在建立搜索索引…</div>`;
  const index = await buildSearchIndex();
  if (els.searchInput.value.trim() !== q) return;

  const results = [];
  for (const item of index) {
    if (item.text.includes(q)) {
      results.push(item);
      if (results.length >= 200) break;
    }
  }

  els.searchResults.innerHTML = results.length
    ? results.map(resultItem).join("")
    : `<div class="empty">没有找到“${escapeHtml(q)}”。</div>`;
  bindResultClicks(els.searchResults);
}

function scheduleSearch() {
  clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    renderSearch();
  }, 180);
}

function resultItem(item) {
  return `
    <button class="result-item" data-open="${item.book.id}.${item.chapter}">
      <strong>${item.book.shortName} ${item.chapter}:${item.verse}</strong>
      <p>${escapeHtml(item.text)}</p>
    </button>
  `;
}

function bindResultClicks(root) {
  root.querySelectorAll("[data-open]").forEach((button) => {
    button.addEventListener("click", async () => {
      const [bookId, chapter] = button.dataset.open.split(".");
      state.book = bookId;
      state.chapter = Number(chapter);
      saveState();
      showView("readerView");
      await renderReader();
    });
  });
}

function renderMarks() {
  if (!state.marks.length) {
    els.marksList.innerHTML = `<div class="empty">还没有收藏。阅读时点经文右侧星标即可收藏。</div>`;
    return;
  }
  els.marksList.innerHTML = state.marks
    .map((item) => `
      <button class="result-item" data-open="${item.bookId}.${item.chapter}">
        <strong>${item.ref}</strong>
        <p>${escapeHtml(item.text)}</p>
      </button>
    `)
    .join("");
  bindResultClicks(els.marksList);
}

function showView(id) {
  document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.id === id));
  document.querySelectorAll(".bottom-nav button").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === id);
  });
  const [title, subtitle] = tabTitles[id] || tabTitles.readerView;
  els.screenTitle.textContent = title;
  els.screenSubtitle.textContent = subtitle;
  if (id === "readerView") renderReader();
  if (id === "marksView") renderMarks();
  if (id === "searchView") renderSearch();
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[char]);
}

document.querySelectorAll(".bottom-nav button").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.tab));
});

els.settingsButton.addEventListener("click", () => showView("settingsView"));
els.backButton.addEventListener("click", () => showView("readerView"));
els.bookPicker.addEventListener("click", () => showView("booksView"));
els.chapterPicker.addEventListener("click", () => {
  renderChapterDialog();
  els.chapterDialog.showModal();
});
els.closeChapterDialog.addEventListener("click", () => els.chapterDialog.close());
els.searchInput.addEventListener("input", scheduleSearch);
els.fontSize.addEventListener("input", () => {
  state.fontSize = Number(els.fontSize.value);
  saveState();
  applySettings();
});
els.lineHeight.addEventListener("input", () => {
  state.lineHeight = Number(els.lineHeight.value);
  saveState();
  applySettings();
});
els.darkMode.addEventListener("change", () => {
  state.darkMode = els.darkMode.checked;
  saveState();
  applySettings();
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    const isLocalDev = ["127.0.0.1", "localhost"].includes(window.location.hostname);

    if (isLocalDev) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
      if (window.caches) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
      return;
    }

    const registration = await navigator.serviceWorker.register("./sw.js");
    registration.update();
  });
}

applySettings();
renderBooks();
renderReader();
renderSearch();
renderMarks();
loadBookData(state.book);
