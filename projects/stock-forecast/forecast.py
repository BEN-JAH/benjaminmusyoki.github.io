"""Forecast four weeks of toy sales, then turn the forecast into a stock order.

1. Add up the sales into full weeks, for each product.
2. Compare six ways to forecast on the earlier weeks, and keep the best one.
3. Test that one on the last 24 weeks, which played no part in the choice.
4. Use the size of past mistakes to decide how much stock to order.

Run:  python get_data.py   (downloads the data once)
      python forecast.py   (writes results.json, and data.js for the web page)
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler

HERE = Path(__file__).parent
FIRST_DAY = pd.Timestamp("2022-01-02")  # a Sunday, so every week is a full one
AHEAD = 4                # weeks to forecast
TEST_WEEKS = 24          # the last weeks, kept aside for the final test
FIRST_CHOICE_WEEK = 30   # history needed before the methods are compared
MIN_HISTORY = 8          # weeks of sales a product needs before it is forecast
MIN_SALES = 10           # average units a week, over the last four weeks
LEFTOVER_LOSS = 0.25     # ASSUMED: share of the cost lost on each unsold toy


# ---------- 1. Data ----------

def load():
    folder = HERE / "data"
    sales = pd.read_csv(folder / "sales.csv", parse_dates=["Date"])
    products = pd.read_csv(folder / "products.csv").set_index("Product_ID")
    for column in ("Product_Cost", "Product_Price"):
        products[column] = products[column].str.replace(r"[$ ]", "", regex=True).astype(float)
    products["Stock"] = pd.read_csv(folder / "inventory.csv").groupby("Product_ID").Stock_On_Hand.sum()

    sales = sales[sales.Date >= FIRST_DAY]
    sales["Week"] = (sales.Date - FIRST_DAY).dt.days // 7
    weekly = sales.pivot_table(index="Week", columns="Product_ID", values="Units", aggfunc="sum", fill_value=0)
    return weekly.to_numpy(float), products.loc[weekly.columns], len(sales)


def can_forecast(history):
    return (history > 0).sum() >= MIN_HISTORY and history[-4:].mean() >= MIN_SALES


# ---------- 2. Ways to forecast ----------
# Each one sees only the weeks before `now` and returns a weekly figure
# for the next four weeks: one row per week ahead, one column per product.

def last_week(sales, now, items):
    return np.repeat(sales[now - 1, items][None], AHEAD, axis=0)


def last_four_weeks(sales, now, items):
    return np.repeat(sales[now - 4:now, items].mean(axis=0)[None], AHEAD, axis=0)


def smoothing(sales, now, items, weight):
    """Exponential smoothing. Each new week moves the estimate part of the way
    towards what was just sold, so recent weeks count most."""
    level = sales[0, items].copy()
    for week in range(1, now):
        level = weight * sales[week, items] + (1 - weight) * level
    return np.repeat(level[None], AHEAD, axis=0)


def features(sales, now, item):
    """What a machine learning model is told about one product at one moment."""
    h = sales[:now, item]
    chain = sales[:now].sum(axis=1)
    recent = np.log1p(h[-4:].mean())
    return recent, [
        np.log1p(h[-1]) - recent,                                # last week against the recent average
        np.log1p(h[-2]) - recent,                                # the week before
        recent - np.log1p(h[-8:].mean()),                        # is it rising or falling?
        np.log1p(h[-13:].mean()) - recent,                       # and over three months?
        np.log1p(h.max()) - recent,                              # how far below its best week?
        np.log(chain[-4:].mean() / chain[-13:].mean()),          # is the whole chain rising?
        recent,                                                  # how big a seller is it?
    ]


def machine_learning(sales, now, items, make_model):
    """One model for each week ahead, trained on every earlier product and week."""
    scale_up, x_now = zip(*(features(sales, now, i) for i in items))
    forecast = []
    for ahead in range(AHEAD):
        x, y = [], []
        for past in range(MIN_HISTORY, now - ahead):     # the answer must already be known
            for i in products_at(sales, past):
                recent, row = features(sales, past, i)
                x.append(row)
                y.append(np.log1p(sales[past + ahead, i]) - recent)
        scaler = StandardScaler().fit(x)
        model = make_model().fit(scaler.transform(x), y)
        change = model.predict(scaler.transform(x_now))
        forecast.append(np.expm1(change + np.array(scale_up)))
    return np.array(forecast).clip(0)


METHODS = {
    "Same as last week": last_week,
    "Average of the last four weeks": last_four_weeks,
    "Linear regression": lambda s, n, i: machine_learning(s, n, i, lambda: Ridge(alpha=5)),
    "Random forest": lambda s, n, i: machine_learning(s, n, i, lambda: RandomForestRegressor(
        200, min_samples_leaf=20, random_state=0, n_jobs=-1)),
    "Gradient boosting": lambda s, n, i: machine_learning(s, n, i, lambda: GradientBoostingRegressor(
        loss="absolute_error", n_estimators=80, max_depth=2, learning_rate=0.05, random_state=0)),
}
WEIGHTS = (0.3, 0.4, 0.5, 0.6, 0.7)
for w in WEIGHTS:
    METHODS[f"Smoothing {w}"] = lambda s, n, i, w=w: smoothing(s, n, i, w)


def products_at(sales, now):
    return [i for i in range(sales.shape[1]) if can_forecast(sales[:now, i])]


def error(sales, method, starts):
    """Units missed, as a share of units sold, over four-week totals."""
    missed = sold = 0
    for now in starts:
        items = products_at(sales, now)
        actual = sales[now:now + AHEAD, items].sum(axis=0)
        missed += np.abs(method(sales, now, items).sum(axis=0) - actual).sum()
        sold += actual.sum()
    return missed / sold


# ---------- 3. From a forecast to an order ----------

def past_ratios(sales, method, now):
    """Actual sales divided by forecast, for every earlier four weeks.
    1.2 means the shop sold 20% more than the forecast."""
    total, weekly = [], []
    for past in range(MIN_HISTORY, now - AHEAD + 1):
        items = products_at(sales, past)
        guess = method(sales, past, items)
        actual = sales[past:past + AHEAD, items]
        total.extend(actual.sum(axis=0) / guess.sum(axis=0))
        weekly.append(actual / guess)
    return np.array(total), np.concatenate(weekly, axis=1)


def safe_share(price, cost, leftover_loss=LEFTOVER_LOSS):
    """How often the order should be enough. A missed sale loses the profit; a
    leftover loses part of the cost. The bigger the profit, the more to order."""
    profit = price - cost
    return profit / (profit + leftover_loss * cost)


def money_lost(order, sold, price, cost, leftover_loss=LEFTOVER_LOSS):
    short = np.maximum(sold - order, 0)
    left = np.maximum(order - sold, 0)
    return short * (price - cost) + left * leftover_loss * cost


# ---------- Run everything ----------

def main():
    sales, products, records = load()
    weeks = len(sales)
    test_start = weeks - TEST_WEEKS
    choice = range(FIRST_CHOICE_WEEK, test_start - AHEAD + 1)
    test = range(test_start, weeks, AHEAD)
    price, cost = products.Product_Price.to_numpy(), products.Product_Cost.to_numpy()

    chosen_on = {name: error(sales, m, choice) for name, m in METHODS.items()}
    best = min(chosen_on, key=chosen_on.get)
    method = METHODS[best]
    tested_on = {name: error(sales, m, test) for name, m in METHODS.items()}
    print(f"Chosen on the earlier weeks: {best}")
    for name in METHODS:
        print(f"  {name:32} earlier {chosen_on[name]:.1%}   final test {tested_on[name]:.1%}")

    levels = np.arange(1, 100) / 100
    rounds, losses, inside, better = [], {"model": 0, "simple": 0, "forecast": 0}, [], []
    for now in test:
        items = products_at(sales, now)
        guess = method(sales, now, items).sum(axis=0)
        ratios, _ = past_ratios(sales, method, now)
        actual = sales[now:now + AHEAD, items].sum(axis=0)
        p, c = price[items], cost[items]
        order = np.round(guess * np.quantile(ratios, safe_share(p, c)))
        simple = sales[now - AHEAD:now, items].sum(axis=0)
        losses["model"] += money_lost(order, actual, p, c).sum()
        losses["simple"] += money_lost(simple, actual, p, c).sum()
        losses["forecast"] += money_lost(guess, actual, p, c).sum()
        low, high = np.quantile(ratios, [0.1, 0.9])
        inside.extend((actual >= guess * low) & (actual <= guess * high))
        better.extend(np.abs(guess - actual) < np.abs(simple - actual))
        rounds.append({"start": now, "forecast": {int(i): round(g, 1) for i, g in zip(items, guess)},
                       "ratios": np.quantile(ratios, levels).round(3).tolist()})
    print("Money lost in the test:", {k: round(v) for k, v in losses.items()})
    print(f"Inside the 8 in 10 range: {np.mean(inside):.1%} of {len(inside)}; closer than simple: {np.mean(better):.1%}")

    items = products_at(sales, weeks)
    guess = method(sales, weeks, items)
    ratios, weekly = past_ratios(sales, method, weeks)
    results = {
        "records": records, "weeks": weeks, "firstDay": str(FIRST_DAY.date()), "method": best,
        "leftoverLoss": LEFTOVER_LOSS, "testStart": test_start,
        "chosenOn": chosen_on, "testedOn": tested_on, "moneyLost": losses,
        "insideRange": float(np.mean(inside)), "forecastsTested": len(inside),
        "closerThanSimple": float(np.mean(better)),
    }
    page = {
        **results,
        "products": [{"name": r.Product_Name, "price": r.Product_Price, "cost": r.Product_Cost,
                      "stock": int(r.Stock), "sales": sales[:, i].astype(int).tolist(),
                      "forecast": round(float(guess[0, items.index(i)]), 1) if i in items else None}
                     for i, r in enumerate(products.itertuples())],
        "ratios": np.quantile(ratios, levels).round(3).tolist(),
        "weekRanges": np.quantile(weekly, [0.1, 0.9], axis=1).T.round(3).tolist(),
        "rounds": rounds,
    }
    (HERE / "results.json").write_text(json.dumps(results, indent=2) + "\n")
    (HERE / "data.js").write_text("// Written by forecast.py\nconst DATA = " + json.dumps(page, separators=(",", ":")) + ";\n")


if __name__ == "__main__":
    main()
