import { books } from "./data/books.js";

const state = {
  book: localStorage.getItem("reader.book") || "John",
  chapter: Number(localStorage.getItem("reader.chapter") || 1),
  marks: readJson("reader.marks", []),
  recent: readJson("reader.recent", []),
  fontSize: Number(localStorage.getItem("reader.fontSize") || 19),
  lineHeight: Number(localStorage.getItem("reader.lineHeight") || 178),
  theme: localStorage.getItem("reader.theme") || (localStorage.getItem("reader.dark") === "1" ? "dark" : "paper"),
  fontFamily: localStorage.getItem("reader.fontFamily") || "system",
  searchScope: localStorage.getItem("reader.searchScope") || "all",
};

const els = {
  screenTitle: document.getElementById("screenTitle"),
  screenSubtitle: document.getElementById("screenSubtitle"),
  backButton: document.getElementById("backButton"),
  settingsButton: document.getElementById("settingsButton"),
  bookPicker: document.getElementById("bookPicker"),
  chapterPicker: document.getElementById("chapterPicker"),
  chapterMeta: document.getElementById("chapterMeta"),
  chapterProgress: document.getElementById("chapterProgress"),
  chapterBody: document.getElementById("chapterBody"),
  prevChapter: document.getElementById("prevChapter"),
  nextChapter: document.getElementById("nextChapter"),
  bookSearchInput: document.getElementById("bookSearchInput"),
  bookGrid: document.getElementById("bookGrid"),
  searchInput: document.getElementById("searchInput"),
  searchResults: document.getElementById("searchResults"),
  marksCount: document.getElementById("marksCount"),
  marksList: document.getElementById("marksList"),
  recentList: document.getElementById("recentList"),
  fontSize: document.getElementById("fontSize"),
  fontSizeValue: document.getElementById("fontSizeValue"),
  lineHeight: document.getElementById("lineHeight"),
  lineHeightValue: document.getElementById("lineHeightValue"),
  fontFamily: document.getElementById("fontFamily"),
  themeMode: document.getElementById("themeMode"),
  clearRecent: document.getElementById("clearRecent"),
  clearMarks: document.getElementById("clearMarks"),
  chapterDialog: document.getElementById("chapterDialog"),
  chapterDialogTitle: document.getElementById("chapterDialogTitle"),
  chapterDialogSubtitle: document.getElementById("chapterDialogSubtitle"),
  chapterGrid: document.getElementById("chapterGrid"),
  closeChapterDialog: document.getElementById("closeChapterDialog"),
};

const tabTitles = {
  readerView: ["微读经文", "离线阅读"],
  booksView: ["选择书卷", "旧约 / 新约"],
  searchView: ["搜索经文", "本地索引"],
  marksView: ["经文收藏", "本地保存"],
  recentView: ["最近阅读", "自动记录"],
  settingsView: ["阅读设置", "字体 / 主题 / 离线"],
};

const bookMap = new Map(books.map((book) => [book.id, book]));
const chapterCache = new Map();
let searchIndexPromise = null;
let searchTimer = 0;
let readerRenderToken = 0;

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch {
    return fallback;
  }
}

function getBook(bookId = state.book) {
  return bookMap.get(bookId) || books[0];
}

function getBookIndex(bookId = state.book) {
  return Math.max(0, books.findIndex((book) => book.id === bookId));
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
  localStorage.setItem("reader.recent", JSON.stringify(state.recent));
  localStorage.setItem("reader.fontSize", String(state.fontSize));
  localStorage.setItem("reader.lineHeight", String(state.lineHeight));
  localStorage.setItem("reader.theme", state.theme);
  localStorage.setItem("reader.fontFamily", state.fontFamily);
  localStorage.setItem("reader.searchScope", state.searchScope);
}

function applySettings() {
  document.documentElement.style.setProperty("--reader-size", `${state.fontSize}px`);
  document.documentElement.style.setProperty("--reader-line", String(state.lineHeight / 100));
  document.body.dataset.theme = state.theme;
  document.body.dataset.font = state.fontFamily;
  els.fontSize.value = String(state.fontSize);
  els.fontSizeValue.textContent = `${state.fontSize}px`;
  els.lineHeight.value = String(state.lineHeight);
  els.lineHeightValue.textContent = `${Math.round(state.lineHeight / 10) / 10}`;
  els.fontFamily.value = state.fontFamily;
  els.themeMode.value = state.theme;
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
    const book = getBook(bookId);
    state.marks.unshift({
      id,
      bookId,
      chapter,
      verse,
      text,
      ref: `${book.shortName} ${chapter}:${verse}`,
      createdAt: Date.now(),
    });
  }
  saveState();
  renderReader();
  renderMarks();
}

function pushRecent(book, chapter, verseCount) {
  const id = `${book.id}.${chapter}`;
  state.recent = [
    {
      id,
      bookId: book.id,
      chapter,
      ref: `${book.name} ${chapter}`,
      summary: `${book.testament} · ${verseCount} 节`,
      updatedAt: Date.now(),
    },
    ...state.recent.filter((item) => item.id !== id),
  ].slice(0, 20);
  saveState();
}

function getPrevTarget() {
  const book = getBook();
  if (state.chapter > 1) return { bookId: book.id, chapter: state.chapter - 1 };
  const index = getBookIndex();
  if (index <= 0) return null;
  const prevBook = books[index - 1];
  return { bookId: prevBook.id, chapter: prevBook.chapters };
}

function getNextTarget() {
  const book = getBook();
  if (state.chapter < book.chapters) return { bookId: book.id, chapter: state.chapter + 1 };
  const index = getBookIndex();
  if (index >= books.length - 1) return null;
  const nextBook = books[index + 1];
  return { bookId: nextBook.id, chapter: 1 };
}

async function goToChapter(bookId, chapter) {
  state.book = bookId;
  state.chapter = chapter;
  saveState();
  showView("readerView");
  await renderReader();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function renderReader() {
  const token = ++readerRenderToken;
  const book = getBook();
  els.bookPicker.textContent = book.name;
  els.chapterPicker.textContent = `第 ${state.chapter} 章`;
  els.screenTitle.textContent = `${book.name} ${state.chapter}`;
  els.screenSubtitle.textContent = `${book.testament} · 加载中`;
  els.chapterMeta.textContent = `${book.testament} · ${book.name}`;
  els.chapterProgress.textContent = `${state.chapter}/${book.chapters}`;
  els.chapterBody.innerHTML = `<div class="empty">正在加载经文...</div>`;

  const verses = await getChapter();
  if (token !== readerRenderToken) return;

  els.screenSubtitle.textContent = `${book.testament} · ${verses.length || 0} 节`;
  els.chapterMeta.textContent = `${book.name} 第 ${state.chapter} 章`;
  els.chapterProgress.textContent = `${verses.length || 0} 节`;
  els.prevChapter.disabled = !getPrevTarget();
  els.nextChapter.disabled = !getNextTarget();

  if (!verses.length) {
    els.chapterBody.innerHTML = `<div class="empty">当前章节没有数据。</div>`;
    return;
  }

  pushRecent(book, state.chapter, verses.length);
  renderRecent();

  els.chapterBody.innerHTML = verses
    .map((text, index) => {
      const verse = index + 1;
      const id = markId(state.book, state.chapter, verse);
      return `
        <article class="verse" data-verse="${verse}">
          <button class="verse-number" data-select="${verse}" aria-label="选择第 ${verse} 节">${verse}</button>
          <span class="verse-text">${escapeHtml(text)}</span>
          <button class="mark-button ${isMarked(id) ? "marked" : ""}" data-mark="${id}" aria-label="收藏">★</button>
        </article>
      `;
    })
    .join("");

  els.chapterBody.querySelectorAll("[data-mark]").forEach((button, index) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleMark(state.book, state.chapter, index + 1, verses[index]);
    });
  });

  els.chapterBody.querySelectorAll(".verse").forEach((verseEl) => {
    verseEl.addEventListener("click", () => {
      verseEl.classList.toggle("selected");
    });
  });
}

function renderBooks() {
  const q = els.bookSearchInput.value.trim();
  const filtered = books.filter((book) => {
    if (!q) return true;
    return book.name.includes(q) || book.shortName.includes(q) || book.id.toLowerCase().includes(q.toLowerCase());
  });

  const oldBooks = filtered.filter((book) => book.testament === "旧约");
  const newBooks = filtered.filter((book) => book.testament === "新约");
  els.bookGrid.innerHTML = `${bookSection("旧约", oldBooks)}${bookSection("新约", newBooks)}`;

  els.bookGrid.querySelectorAll("[data-book]").forEach((button) => {
    button.addEventListener("click", async () => {
      await goToChapter(button.dataset.book, 1);
    });
  });
}

function bookSection(title, list) {
  if (!list.length) return "";
  return `
    <div class="testament-divider"><span>${title}</span></div>
    ${list.map(bookCard).join("")}
  `;
}

function bookCard(book) {
  const active = book.id === state.book ? "active" : "";
  return `
    <button class="book-card ${active}" data-book="${book.id}">
      <strong>${book.name}</strong>
      <span>${book.testament} · ${book.chapters} 章 · 完整数据</span>
    </button>
  `;
}

function renderChapterDialog() {
  const book = getBook();
  els.chapterDialogTitle.textContent = `${book.name}`;
  els.chapterDialogSubtitle.textContent = `${book.testament} · 共 ${book.chapters} 章`;
  els.chapterGrid.innerHTML = Array.from({ length: book.chapters }, (_, index) => {
    const chapter = index + 1;
    const active = chapter === state.chapter ? "active" : "";
    return `<button class="${active}" data-chapter="${chapter}">${chapter}</button>`;
  }).join("");
  els.chapterGrid.querySelectorAll("[data-chapter]").forEach((button) => {
    button.addEventListener("click", async () => {
      els.chapterDialog.close();
      await goToChapter(state.book, Number(button.dataset.chapter));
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
  setSearchScopeButtons();
  if (!q) {
    els.searchResults.innerHTML = `<div class="empty">输入关键词后搜索完整离线经文。</div>`;
    return;
  }

  els.searchResults.innerHTML = `<div class="empty">正在建立搜索索引...</div>`;
  const index = await buildSearchIndex();
  if (els.searchInput.value.trim() !== q) return;

  const results = [];
  for (const item of index) {
    if (!matchesScope(item)) continue;
    if (item.text.includes(q)) {
      results.push(item);
      if (results.length >= 200) break;
    }
  }

  els.searchResults.innerHTML = results.length
    ? results.map((item) => resultItem(item, q)).join("")
    : `<div class="empty">没有找到“${escapeHtml(q)}”。</div>`;
  bindResultClicks(els.searchResults);
}

function matchesScope(item) {
  if (state.searchScope === "old") return item.book.testament === "旧约";
  if (state.searchScope === "new") return item.book.testament === "新约";
  if (state.searchScope === "current") return item.book.id === state.book;
  return true;
}

function setSearchScopeButtons() {
  document.querySelectorAll("[data-search-scope]").forEach((button) => {
    button.classList.toggle("active", button.dataset.searchScope === state.searchScope);
  });
}

function scheduleSearch() {
  clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    renderSearch();
  }, 160);
}

function resultItem(item, keyword = "") {
  return `
    <button class="result-item" data-open="${item.book.id}.${item.chapter}">
      <strong>${item.book.shortName} ${item.chapter}:${item.verse}</strong>
      <p>${highlightKeyword(item.text, keyword)}</p>
    </button>
  `;
}

function bindResultClicks(root) {
  root.querySelectorAll("[data-open]").forEach((button) => {
    button.addEventListener("click", async () => {
      const [bookId, chapter] = button.dataset.open.split(".");
      await goToChapter(bookId, Number(chapter));
    });
  });
}

function renderMarks() {
  els.marksCount.textContent = `${state.marks.length} 条`;
  if (!state.marks.length) {
    els.marksList.innerHTML = `<div class="empty">还没有收藏。阅读时点经文右侧星标即可收藏。</div>`;
    return;
  }
  els.marksList.innerHTML = state.marks
    .map((item) => `
      <div class="saved-item">
        <button class="result-item" data-open="${item.bookId}.${item.chapter}">
          <strong>${item.ref}</strong>
          <p>${escapeHtml(item.text)}</p>
        </button>
        <button class="remove-button" data-remove-mark="${item.id}">取消收藏</button>
      </div>
    `)
    .join("");
  bindResultClicks(els.marksList);
  els.marksList.querySelectorAll("[data-remove-mark]").forEach((button) => {
    button.addEventListener("click", () => {
      state.marks = state.marks.filter((item) => item.id !== button.dataset.removeMark);
      saveState();
      renderMarks();
      renderReader();
    });
  });
}

function renderRecent() {
  if (!state.recent.length) {
    els.recentList.innerHTML = `<div class="empty">开始阅读后，这里会显示最近打开的章节。</div>`;
    return;
  }
  els.recentList.innerHTML = state.recent
    .map((item) => `
      <button class="result-item" data-open="${item.bookId}.${item.chapter}">
        <strong>${item.ref}</strong>
        <p>${item.summary}</p>
      </button>
    `)
    .join("");
  bindResultClicks(els.recentList);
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
  if (id === "booksView") renderBooks();
  if (id === "marksView") renderMarks();
  if (id === "recentView") renderRecent();
  if (id === "searchView") renderSearch();
}

function highlightKeyword(value, keyword) {
  const escaped = escapeHtml(value);
  if (!keyword) return escaped;
  const safeKeyword = escapeRegExp(escapeHtml(keyword));
  return escaped.replace(new RegExp(safeKeyword, "g"), "<mark>$&</mark>");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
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

document.querySelectorAll("[data-search-scope]").forEach((button) => {
  button.addEventListener("click", () => {
    state.searchScope = button.dataset.searchScope;
    saveState();
    renderSearch();
  });
});

els.settingsButton.addEventListener("click", () => showView("settingsView"));
els.backButton.addEventListener("click", () => showView("readerView"));
els.bookPicker.addEventListener("click", () => showView("booksView"));
els.chapterPicker.addEventListener("click", () => {
  renderChapterDialog();
  els.chapterDialog.showModal();
});
els.closeChapterDialog.addEventListener("click", () => els.chapterDialog.close());
els.bookSearchInput.addEventListener("input", renderBooks);
els.searchInput.addEventListener("input", scheduleSearch);
els.prevChapter.addEventListener("click", async () => {
  const target = getPrevTarget();
  if (target) await goToChapter(target.bookId, target.chapter);
});
els.nextChapter.addEventListener("click", async () => {
  const target = getNextTarget();
  if (target) await goToChapter(target.bookId, target.chapter);
});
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
els.fontFamily.addEventListener("change", () => {
  state.fontFamily = els.fontFamily.value;
  saveState();
  applySettings();
});
els.themeMode.addEventListener("change", () => {
  state.theme = els.themeMode.value;
  saveState();
  applySettings();
});
els.clearRecent.addEventListener("click", () => {
  state.recent = [];
  saveState();
  renderRecent();
});
els.clearMarks.addEventListener("click", () => {
  state.marks = [];
  saveState();
  renderMarks();
  renderReader();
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
setSearchScopeButtons();
renderBooks();
renderReader();
renderSearch();
renderMarks();
renderRecent();
loadBookData(state.book);
