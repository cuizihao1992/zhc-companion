import { books, sampleBible } from "./data/bible.sample.js";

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

function getBook() {
  return books.find((item) => item.id === state.book) || books[0];
}

function getChapter(bookId = state.book, chapter = state.chapter) {
  return sampleBible[bookId]?.[chapter] || [];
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
    const book = books.find((item) => item.id === bookId);
    state.marks.unshift({ id, bookId, chapter, verse, text, ref: `${book.shortName} ${chapter}:${verse}` });
  }
  saveState();
  renderReader();
  renderMarks();
}

function renderReader() {
  const book = getBook();
  const verses = getChapter();
  els.bookPicker.textContent = `${book.shortName}`;
  els.chapterPicker.textContent = `第 ${state.chapter} 章`;
  els.screenTitle.textContent = `${book.name} ${state.chapter}`;
  els.screenSubtitle.textContent = `${book.testament} · ${verses.length || 0} 节`;

  if (!verses.length) {
    els.chapterBody.innerHTML = `<div class="empty">这个 MVP 目前只内置部分示例经文。把完整授权 JSON 放入 data 目录后，可扩展为全本离线阅读。</div>`;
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
        <span>${book.testament} · ${book.chapters} 章 · ${book.available ? "有示例经文" : "待导入"}</span>
      </button>
    `)
    .join("");

  els.bookGrid.querySelectorAll("[data-book]").forEach((button) => {
    button.addEventListener("click", () => {
      state.book = button.dataset.book;
      state.chapter = 1;
      saveState();
      showView("readerView");
      renderReader();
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
    button.addEventListener("click", () => {
      state.chapter = Number(button.dataset.chapter);
      saveState();
      els.chapterDialog.close();
      renderReader();
    });
  });
}

function renderSearch() {
  const q = els.searchInput.value.trim();
  if (!q) {
    els.searchResults.innerHTML = `<div class="empty">输入关键词后搜索已内置的经文数据。</div>`;
    return;
  }
  const results = [];
  for (const book of books) {
    const chapters = sampleBible[book.id] || {};
    for (const [chapter, verses] of Object.entries(chapters)) {
      verses.forEach((text, index) => {
        if (text.includes(q)) {
          results.push({ book, chapter: Number(chapter), verse: index + 1, text });
        }
      });
    }
  }
  els.searchResults.innerHTML = results.length
    ? results.map(resultItem).join("")
    : `<div class="empty">没有找到“${escapeHtml(q)}”。</div>`;
  bindResultClicks(els.searchResults);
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
    button.addEventListener("click", () => {
      const [bookId, chapter] = button.dataset.open.split(".");
      state.book = bookId;
      state.chapter = Number(chapter);
      saveState();
      showView("readerView");
      renderReader();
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
els.searchInput.addEventListener("input", renderSearch);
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
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js"));
}

applySettings();
renderBooks();
renderReader();
renderSearch();
renderMarks();

