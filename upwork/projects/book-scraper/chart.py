"""Draw a box plot of book prices for each star rating, from cleandata.json."""

import matplotlib.pyplot as plt
import pandas as pd

books = pd.read_json("cleandata.json")
print(books.groupby("stars")["price"].agg(["mean", "median", "count"]).round(2))

ax = books.boxplot(column="price", by="stars", figsize=(8, 4), whis=(0, 100), grid=False)
ax.set(title="Book prices by star rating", xlabel="Stars", ylabel="Price (£)")
ax.figure.suptitle("")
plt.tight_layout()
plt.savefig("price-by-rating.png", dpi=150)
