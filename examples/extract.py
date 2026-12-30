"""Extract structured workshop sessions from the embedded fixture or your own UTF-8 export."""
import argparse
import csv
import json
from pathlib import Path
import re
import sys
from urllib.parse import urljoin, urlsplit

from bs4 import BeautifulSoup
from soupsieve import SelectorSyntaxError

DEFAULT_SELECTOR = "article.session"
DEFAULT_MODE = "unique"
BASE = "https://studio.example/workshops/"
FIELDS = ("id", "title", "starts", "state", "price_cents", "url")
SAMPLE = """<main>
  <aside class="spotlight">
    <article class="session" data-id="W10" data-state="open">
      <h3><a href="riso">Two-colour <em>Riso</em></a></h3>
      <time datetime="2027-01-09T10:00">Sat · 10 am</time>
      <data value="1850">$18.50</data>
    </article>
  </aside>
  <section class="schedule">
    <article class="session" data-id="W10" data-state="open">
      <h3><a href="riso">Two-colour <em>Riso</em></a></h3>
      <time datetime="2027-01-09T10:00">Sat · 10 am</time>
      <data value="1850">$18.50</data>
    </article>
    <article class="session free" data-id="W11" data-state="open">
      <h3><a href="ink">Ink &amp; paper</a></h3>
      <time datetime="2027-01-09T13:00">Sat · 1 pm</time>
      <data value="0">Free</data>
    </article>
    <article class="session" data-id="W12" data-state="full">
      <h3><a href="riso">Two-colour <em>Riso</em></a></h3>
      <time datetime="2027-01-09T15:00">Sat · 3 pm</time>
      <data value="1850">$18.50</data>
    </article>
    <article class="session" data-id="W13" data-state="open">
      <h3><a href="binding">Bookbinding</a></h3>
      <time datetime="2027-01-10T09:00">Sun · 9 am</time>
    </article>
    <article class="notice"><h3>Studio holiday</h3></article>
  </section>
</main>"""


def read_card(card):
    """Read fields inside a single card, never from parallel arrays."""
    sid = card.get("data-id")
    link = card.select_one("h3 a[href]")
    time = card.select_one("time[datetime]")
    price = card.select_one("data[value]")
    if not sid or not link or not time or not time["datetime"].strip():
        raise ValueError("Missing id, link or time")
    title = " ".join(link.get_text(" ", strip=True).split())
    href = link["href"].strip()
    url = urljoin(BASE, href)
    target = urlsplit(url)
    if not title or not href or target.scheme != "https" or target.netloc != urlsplit(BASE).netloc:
        raise ValueError("Invalid title or link")
    cents = price["value"] if price else None
    if cents is not None and not re.fullmatch(r"[0-9]{1,9}", cents):
        raise ValueError("Expected integer cents")
    return dict(id=sid, title=title, starts=time["datetime"], state=card.get("data-state"),
                price_cents=int(cents) if cents is not None else None, url=url)


def extract(html, selector=DEFAULT_SELECTOR, mode=DEFAULT_MODE):
    if mode not in ("unique", "all"):
        raise ValueError("Expected unique or all")
    soup = BeautifulSoup(html, "html.parser")
    cards = soup.select(selector)
    rows, skipped, seen = [], [], set()
    for number, card in enumerate(cards, start=1):
        try:
            row = read_card(card)
        except ValueError as exc:
            skipped.append({"match": number, "reason": str(exc)})
            continue
        if mode == "unique" and row["id"] in seen:
            skipped.append({"match": number, "reason": "Repeated id"})
            continue
        rows.append(row)
        seen.add(row["id"])
    return dict(selector=selector, mode=mode, matches=len(cards), rows=rows, skipped=skipped)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--file", type=Path, help="Local HTML with the sample's card structure")
    parser.add_argument("--selector", default=DEFAULT_SELECTOR)
    parser.add_argument("--mode", choices=("all", "unique"), default=DEFAULT_MODE)
    parser.add_argument("--format", choices=("json", "csv", "html"), default="json")
    args = parser.parse_args()
    try:
        html = args.file.read_text(encoding="utf-8") if args.file else SAMPLE
        if args.format == "html":
            print(html)
            return
        result = extract(html, args.selector, args.mode)
    except (OSError, UnicodeError, SelectorSyntaxError, NotImplementedError) as exc:
        parser.error(str(exc))
    if args.format == "csv":
        writer = csv.DictWriter(sys.stdout, fieldnames=FIELDS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(result["rows"])
    else:
        print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
