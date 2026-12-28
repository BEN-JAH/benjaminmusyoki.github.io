import scrapy

from bookscraper.items import BookItem


class BookspiderSpider(scrapy.Spider):
    """Visit every catalogue page, then every book on it."""

    name = "bookspider"
    allowed_domains = ["books.toscrape.com"]
    start_urls = ["https://books.toscrape.com/"]

    def parse(self, response):
        for link in response.css("article.product_pod h3 a::attr(href)").getall():
            yield response.follow(link, callback=self.parse_book_page)

        next_page = response.css("li.next a::attr(href)").get()
        if next_page is not None:
            yield response.follow(next_page, callback=self.parse)

    def parse_book_page(self, response):
        # The product table always lists its rows in this order.
        table = [row.css("td::text").get() for row in response.css("table tr")]

        yield BookItem(
            url=response.url,
            title=response.css(".product_main h1::text").get(),
            upc=table[0],
            product_type=table[1],
            price_excl_tax=table[2],
            price_inc_tax=table[3],
            tax=table[4],
            availability=table[5],
            num_reviews=table[6],
            stars=response.css("p.star-rating").attrib["class"],
            category=response.css("ul.breadcrumb li:nth-last-child(2) a::text").get(),
            description=response.css("#product_description + p::text").get(),
            price=response.css("p.price_color::text").get(),
        )
