# Beautiful Soup web scraping

<a href="#get-started"><img src="assets/guide-banner.svg" width="100%" alt="LundProxy — Parse each listing. Get started."></a>

<a href="#get-started"><img src="assets/get-started.png" width="131" alt="Get started"></a>
<a href="https://www.lundproxy.com/developers/?utm_source=github&amp;utm_medium=referral&amp;utm_campaign=beautifulsoup_web_scraping&amp;utm_content=documentation"><img src="assets/documentation.png" width="160" alt="Documentation"></a>
<a href="https://www.lundproxy.com/app/?utm_source=github&amp;utm_medium=referral&amp;utm_campaign=beautifulsoup_web_scraping&amp;utm_content=dashboard"><img src="assets/dashboard.png" width="128" alt="Dashboard"></a>
<a href="https://lundproxy.github.io/unlimited-residential-proxies/"><img src="assets/cost-calculator.svg" width="160" alt="Cost calculator"></a>
<a href="https://t.me/lundproxy?text=I'd%20like%20help%20with%20Beautiful%20Soup%20web%20scraping."><img src="assets/telegram.png" width="117" alt="Telegram"></a>

A workshop appears twice on the same page. A different workshop has the same title. A third has no price. How do you collect one row per session without dropping a time slot or accidentally offering a free ticket?

[**Open the selector lab →**](https://lundproxy.github.io/beautifulsoup-web-scraping/) · [Choose an entry gateway](https://lundproxy.github.io/beautifulsoup-web-scraping/#gateway)

Inspect the HTML behind any match, switch between keeping all cards and keeping the first valid ID, then save the result as JSON or download a full Python script. The lab works on embedded HTML. It never uploads markup or sends a request to the example domain.

## Get started

Use Python 3.12 in the project directory. On Windows, create the environment with `py -3.12 -m venv .venv` and activate it with `.venv\Scripts\Activate.ps1`. On macOS or Linux:

~~~sh
python3.12 -m venv .venv
source .venv/bin/activate
~~~

Then run on either platform:

~~~sh
python -m pip install -r requirements.txt
python examples/extract.py
python examples/extract.py --selector ".schedule .session" --format csv
~~~

No proxy, account, browser or Node.js installation is needed for extraction. Once dependencies are installed, the script runs offline. To inspect the synthetic source, run `python examples/extract.py --format html`.

## Extract one workshop at a time

### 1. Find the unit of data

Use `article.session` rather than collecting three independent lists of headings, times and prices. The card for W13 has no price. Pairing separate lists with `zip` would silently drop a session when one list ran out.

~~~python
from bs4 import BeautifulSoup
from examples.extract import SAMPLE, read_card

soup = BeautifulSoup(SAMPLE, "html.parser")
for card in soup.select(".schedule .session"):
    row = read_card(card)
    print(row["id"], row["title"], row["price_cents"])
~~~

Run the snippet from the project root. The schedule contains these four records:

| ID | Session | Local time | Price in cents |
| --- | --- | --- | ---: |
| W10 | Two-colour Riso | Jan 9, 10:00 | 1850 |
| W11 | Ink & paper | Jan 9, 13:00 | 0 |
| W12 | Two-colour Riso | Jan 9, 15:00 | 1850 |
| W13 | Bookbinding | Jan 10, 09:00 | null |

### 2. Prefer machine-readable fields

In W10 the word Riso sits inside an emphasis tag. `get_text(" ", strip=True)` joins the text fragments before whitespace is normalized. The date comes from `time[datetime]`, not the short human label. The fixture supplies local times without a time zone; do not silently append a UTC suffix.

~~~html
<article class="session free" data-id="W11" data-state="open">
  <h3><a href="ink">Ink &amp; paper</a></h3>
  <time datetime="2027-01-09T13:00">Sat · 1 pm</time>
  <data value="0">Free</data>
</article>
~~~

The data value is already in integer cents. Check `price_cents is None` to distinguish a missing price from zero. JSON preserves `null`; CSV uses an empty cell. The extractor resolves relative links against `https://studio.example/workshops/` and rejects off-origin URLs. It does not retrieve the links.

### 3. Count duplicates separately from bad cards

~~~sh
python examples/extract.py --mode all
python examples/extract.py --selector article
python examples/extract.py --selector ".session[data-state='open']"
~~~

The spotlight repeats W10 before the schedule. The default `unique` mode validates each match, keeps the first valid record for each ID and reports the skipped one-based match number. With `all` you can compare duplicates before deciding which fields should win. Two sessions share both a title and a link, so neither field alone is a safe identifier.

| Selector | Matched | Saved in unique mode | Why |
| --- | ---: | ---: | --- |
| `article` | 6 | 4 | One duplicate and a holiday notice |
| `article.session` | 5 | 4 | One duplicate |
| `.schedule .session` | 4 | 4 | Only the schedule |
| `article[data-state='open']` | 4 | 3 | Excludes the full session |
| `.free` | 1 | 1 | A valid zero price |

### 4. Test with your own saved HTML

Pass a local UTF-8 export that you own or have permission to process. The script expects this workshop schema; change `BASE`, the selector and `read_card` together for a new template.

~~~sh
python examples/extract.py --file my-schedule.html --selector ".schedule article" --format json
~~~

Compare `matches`, `rows` and `skipped` before using CSV. If matches suddenly drop to zero, look for a template change or missing server-rendered markup. Beautiful Soup does not execute JavaScript. Treat untrusted CSV as data, not spreadsheet formulas.

## Where a proxy fits

A proxy is part of **fetching** an authorized HTML page, not parsing it. Save one permitted response, remove sensitive material and test selectors against that snapshot. Re-parsing a file costs no additional requests. If your application needs a network step, [see the LundProxy Python examples](https://github.com/lundproxy/rotating-proxies-with-python) and keep access limits, credentials and retries outside the parser. The example here only reads local files.

For Rotating Proxies, choose `us.proxy.lundproxy.com`, `eu.proxy.lundproxy.com` or `as.proxy.lundproxy.com`. Premium Residential uses `us.residential.lundproxy.com`, `eu.residential.lundproxy.com` or `as.residential.lundproxy.com`. Select the entry near the worker; set exit targeting separately. Use the port and authentication details shown in the console. For dedicated ports, use the assigned hostname and port, not a regional substitute.

## Check the examples and rebuild the lab

With the Python environment still active, run `python -m unittest discover -s test -v` for the parser tests alone. To check the browser lab too, use Node.js 24.2+ and npm:

~~~sh
npm ci --ignore-scripts
npx playwright install chromium --only-shell
npm run build:check
npm test
npm run preview
~~~

`npm run build:check` compares the embedded HTML, default records and script with the Python example. After an intentional change, use `npm run build` and review `docs/traces.js`. The lab uses browser selectors on a fixed sample, not a Python runtime. It accepts article names, classes, data-id and data-state filters, optionally scoped to the schedule or spotlight. Use the Python CLI for full Soup Sieve syntax.

Open `preview/index.html` for the portable README or `preview/explorer.html` for the lab. Each is a self-contained file. The standalone site lives in `docs/`. Both previews work without a web server.
