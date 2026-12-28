"""Draw the average price of a book for each star rating, from cleandata.json."""

import matplotlib.pyplot as plt
import pandas as pd

books = pd.read_json("cleandata.json")
prices = books.groupby("stars")["price"].agg(["mean", "count"])
print(prices.round(2))

ax = prices["mean"].plot.barh(color="#f8603c", figsize=(8, 4))
ax.bar_label(ax.containers[0], fmt="£%.2f", padding=4)
ax.set(title="Average price by star rating", xlabel="Price (£)", ylabel="Stars")
ax.margins(x=0.12)
plt.tight_layout()
plt.savefig("average-price-by-rating.png", dpi=150)
