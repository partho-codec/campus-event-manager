/**
 * Simple Selenium WebDriver End-to-End Test Script
 * ------------------------------------------------
 * Opens Campus Event Manager in headless Chrome, checks the page title,
 * verifies that seeded campus events load from the SQLite backend,
 * and tests the event type filter dropdown.
 *
 * Run with: npm run test:selenium
 */

const assert = require('assert');
const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const DatabaseSingleton = require('../src/patterns/dbSingleton');
const { seedDatabaseIfEmpty } = require('../src/services/seedService');
const app = require('../src/app');

async function runSeleniumTest() {
  // Start app against an isolated in-memory database with seeded sample events
  DatabaseSingleton.resetInstance();
  DatabaseSingleton.getInstance(':memory:');
  seedDatabaseIfEmpty();

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  let driver;

  try {
    const options = new chrome.Options();
    options.addArguments('--headless=new', '--no-sandbox', '--disable-dev-shm-usage');

    driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();

    // 1. Open the web application
    console.log(`[Selenium] Opening ${baseUrl} ...`);
    await driver.get(baseUrl);

    // 2. Verify the page title
    const title = await driver.getTitle();
    console.log(`[Selenium] Page title: "${title}"`);
    assert.strictEqual(title, 'Campus Event Manager', 'Page title should be "Campus Event Manager"');

    // 3. Wait for seeded events to load dynamically from /api/events
    await driver.wait(until.elementLocated(By.css('#events-list .event-card')), 10000);
    const cards = await driver.findElements(By.css('#events-list .event-card'));
    console.log(`[Selenium] Loaded ${cards.length} campus events on the page.`);
    assert.ok(cards.length >= 3, `Expected at least 3 seeded events, found ${cards.length}`);

    // 4. Test filtering events by type ("Workshop")
    const filterSelect = await driver.findElement(By.id('event-type-filter'));
    await filterSelect.sendKeys('Workshop');

    await driver.wait(async () => {
      const filteredCards = await driver.findElements(By.css('#events-list .event-card'));
      return filteredCards.length === 1;
    }, 5000);

    const workshopTitle = await driver
      .findElement(By.css('#events-list .event-card h3'))
      .getText();
    console.log(`[Selenium] Filtered Workshop event title: "${workshopTitle}"`);
    assert.ok(workshopTitle.includes('Workshop'), 'Filtered card should be a Workshop event');

    console.log('[Selenium] ALL E2E CHECKS PASSED!');
  } finally {
    if (driver) {
      await driver.quit();
    }
    server.close();
    DatabaseSingleton.resetInstance();
  }
}

runSeleniumTest().catch((err) => {
  console.error('[Selenium] E2E Test Failed:', err.message);
  process.exit(1);
});
