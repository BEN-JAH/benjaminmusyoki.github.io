import re

from itemadapter import ItemAdapter

STARS = {"zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5}


class BookscraperPipeline:
    """Trim the text and turn prices, stock and star ratings into numbers."""

    def process_item(self, item):
        book = ItemAdapter(item)

        for field, value in book.items():
            # A few books have no description.
            book[field] = value.strip() if value else ""

        for field in ("category", "product_type"):
            book[field] = book[field].lower()

        # "£51.77" becomes 51.77
        for field in ("price", "price_excl_tax", "price_inc_tax", "tax"):
            book[field] = float(re.sub(r"[^\d.]", "", book[field]))

        # "In stock (22 available)" becomes 22, and anything without a count becomes 0
        count = re.search(r"\((\d+) available\)", book["availability"])
        book["availability"] = int(count.group(1)) if count else 0

        book["num_reviews"] = int(book["num_reviews"])

        # "star-rating Three" becomes 3
        book["stars"] = STARS[book["stars"].split()[-1].lower()]

        return item
