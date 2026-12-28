import os

BOT_NAME = "bookscraper"
SPIDER_MODULES = ["bookscraper.spiders"]
NEWSPIDER_MODULE = "bookscraper.spiders"

FEEDS = {"cleandata.json": {"format": "json", "mode": "overwrite"}}
FEED_EXPORT_ENCODING = "utf-8"

ITEM_PIPELINES = {"bookscraper.pipelines.BookscraperPipeline": 300}

# Browser headers are optional. They are used only when a key is set in the environment.
SCRAPEOPS_API_KEY = os.environ.get("SCRAPEOPS_API_KEY")
SCRAPEOPS_ENDPOINT = "https://headers.scrapeops.io/v1/browser-headers"
SCRAPEOPS_NUM_RESULTS = 5
DOWNLOADER_MIDDLEWARES = {}
if SCRAPEOPS_API_KEY:
    DOWNLOADER_MIDDLEWARES[
        "bookscraper.middlewares.ScrapeOpsFakeBrowserHeaderAgentMiddleware"
    ] = 400
