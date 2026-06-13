from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE_DIR = Path(r"E:/文档资料/个人文档/bible_web/book")
SAMPLE_FILE = ROOT / "data" / "bible.sample.js"
SOURCE_INDEX = SOURCE_DIR / "b2.js"
SOURCE_TEXT = SOURCE_DIR / "bible.js"
OUTPUT_FILE = ROOT / "data" / "bible.full.js"
BOOKS_FILE = ROOT / "data" / "books.js"
BOOKS_DIR = ROOT / "data" / "books"

BOOK_RE = re.compile(
    r'\{ id: "(?P<id>[^"]+)", name: "(?P<name>[^"]+)", shortName: "(?P<short>[^"]+)", testament: "(?P<testament>[^"]+)", chapters: (?P<chapters>\d+), available: (?P<available>true|false) \}'
)
ITEM_RE = re.compile(r'"([^"]+)"')
VERSE_RE = re.compile(r'^(?P<short>[^0-9]+)(?P<chapter>\d+):(?P<verse>\d+)\s+(?P<text>.*)$')


def load_book_meta() -> list[dict]:
    text = SAMPLE_FILE.read_text(encoding="utf-8")
    books = []
    for match in BOOK_RE.finditer(text):
        books.append(
            {
                "id": match.group("id"),
                "name": match.group("name"),
                "shortName": match.group("short"),
                "testament": match.group("testament"),
                "chapters": int(match.group("chapters")),
                "available": True,
            }
        )
    if len(books) != 66:
        raise RuntimeError(f"解析书卷元数据失败，得到 {len(books)} 卷")
    return books


def load_source_short_names() -> list[str]:
    text = SOURCE_TEXT.read_text(encoding="utf-16")
    items = ITEM_RE.findall(text)
    ordered: list[str] = []
    for raw in items:
        match = VERSE_RE.match(raw)
        if not match:
            raise RuntimeError(f"无法解析经文行: {raw[:80]}")
        short = match.group("short")
        if short not in ordered:
            ordered.append(short)
    if len(ordered) != 66:
        raise RuntimeError(f"解析来源书卷简称失败，得到 {len(ordered)} 项")
    return ordered


def load_verses(short_to_id: dict[str, str]) -> dict[str, dict[int, list[str]]]:
    text = SOURCE_TEXT.read_text(encoding="utf-16")
    items = ITEM_RE.findall(text)
    bible: dict[str, dict[int, list[str]]] = {}

    for raw in items:
        match = VERSE_RE.match(raw)
        if not match:
            raise RuntimeError(f"无法解析经文行: {raw[:80]}")
        short = match.group("short")
        book_id = short_to_id.get(short)
        if not book_id:
            raise RuntimeError(f"未知书卷简称: {short}")
        chapter = int(match.group("chapter"))
        verse = int(match.group("verse"))
        verse_text = match.group("text").strip()

        chapters = bible.setdefault(book_id, {})
        verses = chapters.setdefault(chapter, [])
        while len(verses) < verse - 1:
            verses.append("")
        if len(verses) == verse - 1:
            verses.append(verse_text)
        else:
            verses[verse - 1] = verse_text

    return bible


def validate(books: list[dict], bible: dict[str, dict[int, list[str]]]) -> None:
    missing_books = [book["id"] for book in books if book["id"] not in bible]
    if missing_books:
        raise RuntimeError(f"缺少书卷数据: {missing_books}")

    for book in books:
        chapters = bible[book["id"]]
        chapter_count = len(chapters)
        if chapter_count != book["chapters"]:
            raise RuntimeError(
                f'{book["name"]} 章节数不匹配: 期望 {book["chapters"]}，实际 {chapter_count}'
            )
        empty = [idx for idx, verses in chapters.items() if not verses or any(v == "" for v in verses)]
        if empty:
            raise RuntimeError(f'{book["name"]} 存在空白节: {empty[:10]}')


def module_banner() -> str:
    return (
        "// 由 scripts/import_bible_web.py 自动生成\n"
        "// 来源: E:/文档资料/个人文档/bible_web/book\n"
        "// 注意: 仅完成技术导入，授权状态需自行确认后再公开分发\n\n"
    )


def to_full_module(books: list[dict], bible: dict[str, dict[int, list[str]]]) -> str:
    books_json = json.dumps(books, ensure_ascii=False, indent=2)
    bible_json = json.dumps(bible, ensure_ascii=False, indent=2)
    return module_banner() + f"export const books = {books_json};\n\nexport const sampleBible = {bible_json};\n"


def to_books_module(books: list[dict]) -> str:
    return module_banner() + f"export const books = {json.dumps(books, ensure_ascii=False, indent=2)};\n"


def to_book_module(chapters: dict[int, list[str]]) -> str:
    normalized = {str(chapter): verses for chapter, verses in sorted(chapters.items())}
    return module_banner() + f"export default {json.dumps(normalized, ensure_ascii=False, indent=2)};\n"


def write_split_modules(books: list[dict], bible: dict[str, dict[int, list[str]]]) -> None:
    BOOKS_DIR.mkdir(parents=True, exist_ok=True)
    BOOKS_FILE.write_text(to_books_module(books), encoding="utf-8")
    for book in books:
        (BOOKS_DIR / f'{book["id"]}.js').write_text(to_book_module(bible[book["id"]]), encoding="utf-8")



def main() -> None:
    books = load_book_meta()
    source_short_names = load_source_short_names()
    short_to_id = {source: book["id"] for source, book in zip(source_short_names, books)}
    bible = load_verses(short_to_id)
    validate(books, bible)
    OUTPUT_FILE.write_text(to_full_module(books, bible), encoding="utf-8")
    write_split_modules(books, bible)
    total_verses = sum(len(verses) for chapters in bible.values() for verses in chapters.values())
    print(f"已生成: {OUTPUT_FILE}")
    print(f"已生成: {BOOKS_FILE}")
    print(f"已生成目录: {BOOKS_DIR}")
    print(f"书卷: {len(books)}")
    print(f"章节: {sum(book['chapters'] for book in books)}")
    print(f"节数: {total_verses}")


if __name__ == "__main__":
    main()
