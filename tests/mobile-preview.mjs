import { launchBrowser } from './helpers/chromium.mjs';

const url = 'http://localhost:3000/';
const [width = 400, height = 704] = process.argv.slice(2).map(Number);
if (![width,height].every(n => Number.isInteger(n) && n >= 320 && n <= 2048)) {
  throw new Error('Use npm run preview:mobile -- 412 924');
}
if (!await fetch(url).catch(() => null)) throw new Error('Start the store with npm run dev first.');
const browser = await launchBrowser({visible:true});
try {
  await browser.mobileViewport(width,height);
  await browser.send('Page.navigate',{url});
  console.log('Mobile preview in an isolated Chrome profile. Close the window to finish.');
  await browser.closed;
} finally {
  await browser.close();
}
