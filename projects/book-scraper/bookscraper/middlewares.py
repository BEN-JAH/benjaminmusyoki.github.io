"""Send realistic browser headers from ScrapeOps with each request.

Adapted from freeCodeCamp's Scrapy beginners course by ScrapeOps:
https://scrapeops.io/python-scrapy-playbook/freecodecamp-beginner-course
"""

from random import choice

import requests


class ScrapeOpsFakeBrowserHeaderAgentMiddleware:
    @classmethod
    def from_crawler(cls, crawler):
        return cls(crawler.settings)

    def __init__(self, settings):
        response = requests.get(
            settings["SCRAPEOPS_ENDPOINT"],
            params={
                "api_key": settings["SCRAPEOPS_API_KEY"],
                "num_results": settings["SCRAPEOPS_NUM_RESULTS"],
            },
            timeout=30,
        )
        response.raise_for_status()
        self.headers_list = response.json().get("result", [])

    def process_request(self, request):
        if self.headers_list:
            for name, value in choice(self.headers_list).items():
                request.headers[name] = value
