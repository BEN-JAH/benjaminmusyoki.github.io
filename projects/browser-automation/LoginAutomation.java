import java.time.Duration;
import java.time.LocalDate;

import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.TimeoutException;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.edge.EdgeDriver;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

/**
 * Runs a hotel search on Booking.com without anyone touching the keyboard:
 * currency, destination, dates, guests and rooms, then the search itself.
 */
public class LoginAutomation {

	private static final String SITE = "https://www.booking.com";
	private static final int MONTHS_TO_LOOK_AHEAD = 16;

	private final WebDriver driver;
	private final WebDriverWait wait;

	public LoginAutomation(WebDriver driver) {
		this.driver = driver;
		this.wait = new WebDriverWait(driver, Duration.ofSeconds(15));
	}

	public static void main(String[] args) {
		// Selenium finds or downloads the right Edge driver by itself.
		WebDriver driver = new EdgeDriver();
		try {
			LocalDate checkIn = LocalDate.now().plusDays(30);
			String results = new LoginAutomation(driver)
					.search(SITE, "USD", "New York", checkIn, checkIn.plusDays(5), 20, 0, 2);
			System.out.println("Search results: " + results);
		} finally {
			driver.quit();
		}
	}

	/** Fills in the whole search form and returns the address of the results page. */
	public String search(String site, String currency, String place, LocalDate checkIn, LocalDate checkOut,
			int adults, int children, int rooms) {
		driver.manage().window().maximize();
		driver.get(site);

		dismissIfShown(By.id("onetrust-accept-btn-handler"));
		dismissIfShown(By.cssSelector("button[aria-label^='Dismiss sign']"));

		chooseCurrency(currency);
		choosePlace(place);
		chooseDates(checkIn, checkOut);
		chooseGuests(adults, children, rooms);

		String searchPage = driver.getCurrentUrl();
		click(By.cssSelector("form button[type='submit']"));
		wait.until(ExpectedConditions.not(ExpectedConditions.urlToBe(searchPage)));
		return driver.getCurrentUrl();
	}

	private void chooseCurrency(String currency) {
		click(By.cssSelector("button[data-testid='header-currency-picker-trigger']"));
		By option = By.xpath("//button[@data-testid='selection-item'][contains(., '" + currency + "')]");
		WebElement picked = wait.until(ExpectedConditions.elementToBeClickable(option));
		click(option);
		// Choosing a currency reloads the page, so wait for the old one to go.
		wait.until(ExpectedConditions.stalenessOf(picked));
	}

	private void choosePlace(String place) {
		WebElement box = wait.until(ExpectedConditions.elementToBeClickable(By.name("ss")));
		box.clear();
		box.sendKeys(place);
		// Wait for a suggestion that matches, not the list shown before typing.
		click(By.xpath("//li[starts-with(@id, 'autocomplete-result-')][contains(., '" + place + "')]"));
	}

	private void chooseDates(LocalDate checkIn, LocalDate checkOut) {
		if (driver.findElements(By.cssSelector("span[data-date]")).isEmpty()) {
			click(By.cssSelector("button[data-testid='date-display-field-start']"));
		}
		wait.until(ExpectedConditions.presenceOfElementLocated(By.cssSelector("span[data-date]")));
		clickDay(checkIn);
		clickDay(checkOut);
	}

	private void clickDay(LocalDate day) {
		// LocalDate prints as 2027-01-27, which is how the calendar labels each day.
		By cell = By.cssSelector("span[data-date='" + day + "']");
		for (int month = 0; month < MONTHS_TO_LOOK_AHEAD && driver.findElements(cell).isEmpty(); month++) {
			click(By.cssSelector("button[aria-label='Next month']"));
		}
		click(cell);
	}

	private void chooseGuests(int adults, int children, int rooms) {
		click(By.cssSelector("button[data-testid='occupancy-config']"));
		setCount("group_adults", adults);
		setCount("group_children", children);
		setCount("no_rooms", rooms);
	}

	/** Presses plus or minus until the counter shows the number wanted. */
	private void setCount(String counterId, int wanted) {
		WebElement counter = wait.until(ExpectedConditions.presenceOfElementLocated(By.id(counterId)));
		int current = Integer.parseInt(counter.getAttribute("value"));
		String button = wanted > current ? "last()" : "1";
		By press = By.xpath("//input[@id='" + counterId + "']/following-sibling::div//button[" + button + "]");
		for (int i = 0; i < Math.abs(wanted - current); i++) {
			click(press);
		}
	}

	private void click(By target) {
		WebElement element = wait.until(ExpectedConditions.elementToBeClickable(target));
		((JavascriptExecutor) driver).executeScript("arguments[0].scrollIntoView({block: 'center'});", element);
		element.click();
	}

	/** Pop-ups appear only sometimes, so give each one a moment and carry on without it. */
	private void dismissIfShown(By button) {
		try {
			new WebDriverWait(driver, Duration.ofSeconds(3))
					.until(ExpectedConditions.elementToBeClickable(button)).click();
		} catch (TimeoutException notShown) {
			// Nothing to close.
		}
	}
}
