# Browser automation

`LoginAutomation.java` runs a hotel search on Booking.com on its own. It closes pop-ups, switches prices to US dollars, picks New York, chooses a five-night stay 30 days from today, sets 20 adults and 2 rooms, and searches.

## Run it

You need Java 17 or later, Maven and Microsoft Edge.

```
mvn compile exec:java
```

To search for something else, change the values in `main`. Booking.com changes its pages often, so the labels the script looks for may need an update from time to time. Booking.com sometimes sends automated visits to its general city page instead of the list of results.
