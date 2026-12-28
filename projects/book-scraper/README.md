# Book scraper

A Scrapy spider that visits every book on [Books to Scrape](https://books.toscrape.com), a site made for practising web scraping. A pipeline trims the text and turns prices, stock and star ratings into numbers. The cleaned result, 1,000 books, is in `cleandata.json`.

Prices barely change with the star rating: the averages run from £34.56 for one star to £36.09 for four. `chart.py` draws the prices as a box plot, and needs `pandas` and `matplotlib`.

## Run it

```
pip install -r requirements.txt
scrapy crawl bookspider
```

Sending ScrapeOps browser headers is optional. To use them, set `SCRAPEOPS_API_KEY` in your environment first.

## Credit

Built with the help of freeCodeCamp's [Scrapy beginners course](https://scrapeops.io/python-scrapy-playbook/freecodecamp-beginner-course) by ScrapeOps. The header middleware in `middlewares.py` is adapted from that course.
