# Book scraper

A Scrapy spider that visits every book on [Books to Scrape](https://books.toscrape.com), a site made for practising web scraping. A pipeline trims the text and turns prices, stock and star ratings into numbers. The cleaned result, 1,000 books, is in `cleandata.json`.

## Run it

```
pip install scrapy requests
scrapy crawl bookspider
```

Sending ScrapeOps browser headers is optional. To use them, set `SCRAPEOPS_API_KEY` in your environment first.

## Credit

Built with the help of freeCodeCamp's [Scrapy beginners course](https://scrapeops.io/python-scrapy-playbook/freecodecamp-beginner-course) by ScrapeOps. The header middleware in `middlewares.py` comes from that course.
