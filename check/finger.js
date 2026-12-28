// A finger's pace for the checks. Both apps take two quick taps at one place for a double tap, and let the second go when
// another button has come there since the first, a row scrolled there too (Shell.dc.html, K4). A check taps faster than
// anyone means to: with this loaded (run-app.sh does it, and run.sh for the main app), a locator's click() at the place
// of the click before it waits until that moment has passed. page.mouse and page.touchscreen keep their own pace: the
// checks of double taps use them. The app goes by the page's clock: a check that holds that clock still has to run it on
// between two such taps itself.
const { chromium } = require('playwright');
const MS = 380;
const NEAR = 45;
const launch = chromium.launch.bind(chromium);
let done = false;
chromium.launch = async (...args) => {
  const browser = await launch(...args);
  if (done) return browser;
  done = true;
  const page = await browser.newPage();
  const proto = Object.getPrototypeOf(page.locator('body'));
  await page.close();
  const click = proto.click;
  const last = new WeakMap();
  proto.click = async function (options) {
    const on = this.page();
    const was = last.get(on);
    /* scrolled into view first, as click() would do it, so that its place is the one the click will land on */
    await this.first().scrollIntoViewIfNeeded({ timeout: 300 }).catch(() => {});
    const b = await this.first().boundingBox({ timeout: 300 }).catch(() => null);
    const at = (options && options.position) || (b && { x: b.width / 2, y: b.height / 2 });
    /* not on the screen yet (it will be scrolled to): its place is not known, and counts as the same */
    const size = on.viewportSize();
    const known = b && b.y + at.y > 0 && b.y + at.y < (size ? size.height : Infinity);
    const x = known ? b.x + at.x : NaN;
    const y = known ? b.y + at.y : NaN;
    const left = was ? was.t + MS - Date.now() : 0;
    if (left > 0 && !(Math.abs(x - was.x) > NEAR || Math.abs(y - was.y) > NEAR)) await new Promise((go) => setTimeout(go, left));
    try { return await click.call(this, options); } finally { last.set(on, { x, y, t: Date.now() }); }
  };
  return browser;
};
