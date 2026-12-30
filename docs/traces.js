// Generated with npm run build.
window.LAB_DATA = {
  "html": "<main>\n  <aside class=\"spotlight\">\n    <article class=\"session\" data-id=\"W10\" data-state=\"open\">\n      <h3><a href=\"riso\">Two-colour <em>Riso</em></a></h3>\n      <time datetime=\"2027-01-09T10:00\">Sat · 10 am</time>\n      <data value=\"1850\">$18.50</data>\n    </article>\n  </aside>\n  <section class=\"schedule\">\n    <article class=\"session\" data-id=\"W10\" data-state=\"open\">\n      <h3><a href=\"riso\">Two-colour <em>Riso</em></a></h3>\n      <time datetime=\"2027-01-09T10:00\">Sat · 10 am</time>\n      <data value=\"1850\">$18.50</data>\n    </article>\n    <article class=\"session free\" data-id=\"W11\" data-state=\"open\">\n      <h3><a href=\"ink\">Ink &amp; paper</a></h3>\n      <time datetime=\"2027-01-09T13:00\">Sat · 1 pm</time>\n      <data value=\"0\">Free</data>\n    </article>\n    <article class=\"session\" data-id=\"W12\" data-state=\"full\">\n      <h3><a href=\"riso\">Two-colour <em>Riso</em></a></h3>\n      <time datetime=\"2027-01-09T15:00\">Sat · 3 pm</time>\n      <data value=\"1850\">$18.50</data>\n    </article>\n    <article class=\"session\" data-id=\"W13\" data-state=\"open\">\n      <h3><a href=\"binding\">Bookbinding</a></h3>\n      <time datetime=\"2027-01-10T09:00\">Sun · 9 am</time>\n    </article>\n    <article class=\"notice\"><h3>Studio holiday</h3></article>\n  </section>\n</main>",
  "baseline": {
    "selector": "article.session",
    "mode": "unique",
    "matches": 5,
    "rows": [
      {
        "id": "W10",
        "title": "Two-colour Riso",
        "starts": "2027-01-09T10:00",
        "state": "open",
        "price_cents": 1850,
        "url": "https://studio.example/workshops/riso"
      },
      {
        "id": "W11",
        "title": "Ink & paper",
        "starts": "2027-01-09T13:00",
        "state": "open",
        "price_cents": 0,
        "url": "https://studio.example/workshops/ink"
      },
      {
        "id": "W12",
        "title": "Two-colour Riso",
        "starts": "2027-01-09T15:00",
        "state": "full",
        "price_cents": 1850,
        "url": "https://studio.example/workshops/riso"
      },
      {
        "id": "W13",
        "title": "Bookbinding",
        "starts": "2027-01-10T09:00",
        "state": "open",
        "price_cents": null,
        "url": "https://studio.example/workshops/binding"
      }
    ],
    "skipped": [
      {
        "match": 2,
        "reason": "Repeated id"
      }
    ]
  },
  "script": "\"\"\"Extract structured workshop sessions from the embedded fixture or your own UTF-8 export.\"\"\"\nimport argparse\nimport csv\nimport json\nfrom pathlib import Path\nimport re\nimport sys\nfrom urllib.parse import urljoin, urlsplit\n\nfrom bs4 import BeautifulSoup\nfrom soupsieve import SelectorSyntaxError\n\nDEFAULT_SELECTOR = \"article.session\"\nDEFAULT_MODE = \"unique\"\nBASE = \"https://studio.example/workshops/\"\nFIELDS = (\"id\", \"title\", \"starts\", \"state\", \"price_cents\", \"url\")\nSAMPLE = \"\"\"<main>\n  <aside class=\"spotlight\">\n    <article class=\"session\" data-id=\"W10\" data-state=\"open\">\n      <h3><a href=\"riso\">Two-colour <em>Riso</em></a></h3>\n      <time datetime=\"2027-01-09T10:00\">Sat · 10 am</time>\n      <data value=\"1850\">$18.50</data>\n    </article>\n  </aside>\n  <section class=\"schedule\">\n    <article class=\"session\" data-id=\"W10\" data-state=\"open\">\n      <h3><a href=\"riso\">Two-colour <em>Riso</em></a></h3>\n      <time datetime=\"2027-01-09T10:00\">Sat · 10 am</time>\n      <data value=\"1850\">$18.50</data>\n    </article>\n    <article class=\"session free\" data-id=\"W11\" data-state=\"open\">\n      <h3><a href=\"ink\">Ink &amp; paper</a></h3>\n      <time datetime=\"2027-01-09T13:00\">Sat · 1 pm</time>\n      <data value=\"0\">Free</data>\n    </article>\n    <article class=\"session\" data-id=\"W12\" data-state=\"full\">\n      <h3><a href=\"riso\">Two-colour <em>Riso</em></a></h3>\n      <time datetime=\"2027-01-09T15:00\">Sat · 3 pm</time>\n      <data value=\"1850\">$18.50</data>\n    </article>\n    <article class=\"session\" data-id=\"W13\" data-state=\"open\">\n      <h3><a href=\"binding\">Bookbinding</a></h3>\n      <time datetime=\"2027-01-10T09:00\">Sun · 9 am</time>\n    </article>\n    <article class=\"notice\"><h3>Studio holiday</h3></article>\n  </section>\n</main>\"\"\"\n\n\ndef read_card(card):\n    \"\"\"Read fields inside a single card, never from parallel arrays.\"\"\"\n    sid = card.get(\"data-id\")\n    link = card.select_one(\"h3 a[href]\")\n    time = card.select_one(\"time[datetime]\")\n    price = card.select_one(\"data[value]\")\n    if not sid or not link or not time or not time[\"datetime\"].strip():\n        raise ValueError(\"Missing id, link or time\")\n    title = \" \".join(link.get_text(\" \", strip=True).split())\n    href = link[\"href\"].strip()\n    url = urljoin(BASE, href)\n    target = urlsplit(url)\n    if not title or not href or target.scheme != \"https\" or target.netloc != urlsplit(BASE).netloc:\n        raise ValueError(\"Invalid title or link\")\n    cents = price[\"value\"] if price else None\n    if cents is not None and not re.fullmatch(r\"[0-9]{1,9}\", cents):\n        raise ValueError(\"Expected integer cents\")\n    return dict(id=sid, title=title, starts=time[\"datetime\"], state=card.get(\"data-state\"),\n                price_cents=int(cents) if cents is not None else None, url=url)\n\n\ndef extract(html, selector=DEFAULT_SELECTOR, mode=DEFAULT_MODE):\n    if mode not in (\"unique\", \"all\"):\n        raise ValueError(\"Expected unique or all\")\n    soup = BeautifulSoup(html, \"html.parser\")\n    cards = soup.select(selector)\n    rows, skipped, seen = [], [], set()\n    for number, card in enumerate(cards, start=1):\n        try:\n            row = read_card(card)\n        except ValueError as exc:\n            skipped.append({\"match\": number, \"reason\": str(exc)})\n            continue\n        if mode == \"unique\" and row[\"id\"] in seen:\n            skipped.append({\"match\": number, \"reason\": \"Repeated id\"})\n            continue\n        rows.append(row)\n        seen.add(row[\"id\"])\n    return dict(selector=selector, mode=mode, matches=len(cards), rows=rows, skipped=skipped)\n\n\ndef main():\n    parser = argparse.ArgumentParser(description=__doc__)\n    parser.add_argument(\"--file\", type=Path, help=\"Local HTML with the sample's card structure\")\n    parser.add_argument(\"--selector\", default=DEFAULT_SELECTOR)\n    parser.add_argument(\"--mode\", choices=(\"all\", \"unique\"), default=DEFAULT_MODE)\n    parser.add_argument(\"--format\", choices=(\"json\", \"csv\", \"html\"), default=\"json\")\n    args = parser.parse_args()\n    try:\n        html = args.file.read_text(encoding=\"utf-8\") if args.file else SAMPLE\n        if args.format == \"html\":\n            print(html)\n            return\n        result = extract(html, args.selector, args.mode)\n    except (OSError, UnicodeError, SelectorSyntaxError, NotImplementedError) as exc:\n        parser.error(str(exc))\n    if args.format == \"csv\":\n        writer = csv.DictWriter(sys.stdout, fieldnames=FIELDS, lineterminator=\"\\n\")\n        writer.writeheader()\n        writer.writerows(result[\"rows\"])\n    else:\n        print(json.dumps(result, indent=2, ensure_ascii=False))\n\n\nif __name__ == \"__main__\":\n    main()\n"
};
