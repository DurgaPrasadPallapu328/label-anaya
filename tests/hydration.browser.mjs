import assert from 'node:assert/strict';
import { launchBrowser } from './helpers/chromium.mjs';

// Run against a development server with at least two featured products.
// A new Chromium profile checks both clean HTML and form-extension mutations.
const origin = process.env.STOREFRONT_TEST_ORIGIN || 'http://localhost:3000';
const browser = await launchBrowser();
const errors = [];
const evaluate = expression => browser.evaluate(expression);
const wait = expression => browser.waitFor(expression);
const controls = [
  'button.menu-trigger',
  'button[aria-label="Search products and categories"]',
  'button[data-cart-flight-target]',
  'footer button[aria-haspopup="dialog"]',
  '.hero-controls button',
  '.product-grid button[title="Share product"]',
];

browser.on('Runtime.exceptionThrown', event => {
  errors.push(event.exceptionDetails.exception?.description || event.exceptionDetails.text);
});
browser.on('Runtime.consoleAPICalled', event => {
  const message = event.args.map(argument => argument.value || argument.description || '').join(' ');
  if (/hydrat|server rendered HTML/i.test(message)) errors.push(message);
});

async function navigate(injected) {
  if (injected) {
    // Hold application bundles until the extension has processed streamed HTML.
    await browser.send('Fetch.enable', { patterns: [{ resourceType: 'Script', requestStage: 'Request' }] });
  }
  const previous = await evaluate('performance.timeOrigin');
  await browser.send('Page.navigate', { url: origin + '/' });
  await wait(`performance.timeOrigin !== ${previous}`);
  if (injected) {
    await wait(`document.readyState !== 'loading' && document.querySelector('.product-grid')
      && document.querySelectorAll('.hero-dots button').length > 1`);
    const injections = await evaluate('window.extensionObserver.disconnect(); window.extensionInjections');
    assert.ok(injections.length > 0 && injections.every(injection => injection.beforeHydration),
      'extension attributes are injected before React hydrates: ' + JSON.stringify(injections));
    await browser.send('Fetch.disable');
  }
  await wait(`document.querySelector('.product-grid .wishlist-heart:enabled')
    && document.querySelectorAll('.hero-dots button').length > 1
    && !document.querySelector('.anaya-loading-screen')`);
}

async function click(selector) {
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
}

async function interactions(width) {
  const search = controls[1];
  await click(search);
  await wait('document.querySelector(".search-dialog[open]")');
  assert.ok(await evaluate(`(() => {
    const trigger = document.querySelector(${JSON.stringify(search)});
    const dialog = document.getElementById(trigger.getAttribute('aria-controls'));
    return trigger.getAttribute('aria-expanded') === 'true' && dialog.open
      && document.activeElement === dialog.querySelector('input')
      && !!document.getElementById(dialog.getAttribute('aria-labelledby'));
  })()`), 'search retains its accessible relationships and focus');
  await click('[aria-label="Close search"]');
  await wait(`document.querySelector(${JSON.stringify(search)}).getAttribute('aria-expanded') === 'false'`);

  for (const selector of [controls[2], controls[3]]) {
    await click(selector);
    await wait('document.querySelector(".cart-drawer-panel[open]")');
    await click('[aria-label="Close shopping bag"]');
    await wait('!document.querySelector(".cart-drawer-panel[open]")');
    await wait(`document.activeElement === document.querySelector(${JSON.stringify(selector)})`);
  }

  await click('.hero-dots button:nth-child(2)');
  await wait('document.querySelectorAll(".hero-panel")[1].dataset.state === "active"');
  await click('.hero-prev');
  await wait('document.querySelectorAll(".hero-panel")[0].dataset.state === "active"');
  await click('.hero-next');
  await wait('document.querySelectorAll(".hero-panel")[1].dataset.state === "active"');
  assert.equal(await evaluate('document.querySelector(".hero-dots button:nth-child(2)").getAttribute("aria-current")'), 'true');

  // Exercise the fallback dialog consistently on devices with native sharing.
  await evaluate(`Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }); true`);
  await click('.product-grid button[title="Share product"]');
  await wait(`document.querySelector('dialog[open] input[aria-label="Product link"]')?.value`);
  assert.ok(await evaluate(`(() => {
    const dialog = document.querySelector('dialog[open]');
    return dialog.querySelector('input').value === document.querySelector('.product-grid article a').href
      && !!document.getElementById(dialog.getAttribute('aria-labelledby'));
  })()`), 'sharing opens the correct product link in a labelled dialog');
  await click('[aria-label="Close sharing"]');
  await wait('!document.querySelector("dialog[open]")');

  if (width < 768) {
    await click(controls[0]);
    await wait('document.querySelector("#mobile-navigation[open]")');
    assert.equal(await evaluate('document.querySelector(".menu-trigger").getAttribute("aria-expanded")'), 'true');
    await click('[aria-label="Close navigation"]');
    await wait('document.querySelector(".menu-trigger").getAttribute("aria-expanded") === "false"');
  }
}

try {
  await browser.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  for (const injected of [false, true]) {
    if (injected) {
      await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: `
        window.extensionInjections = [];
        window.extensionObserver = new MutationObserver(() => {
          for (const control of document.querySelectorAll(${JSON.stringify(controls.join(','))})) {
            if (control.hasAttribute('fdprocessedid')) continue;
            window.extensionInjections.push({
              label: control.getAttribute('aria-label') || control.textContent.trim(),
              beforeHydration: !Object.keys(control).some(key => key.startsWith('__reactFiber$')),
            });
            control.setAttribute('fdprocessedid', 'form-extension-fixture');
          }
        });
        window.extensionObserver.observe(document, { childList: true, subtree: true });
      ` });
    }
    for (const width of [1440, 390]) {
      await browser.viewport(width, 900);
      await navigate(injected);
      if (injected) {
        for (const selector of controls) {
          assert.ok(await evaluate(`(() => {
            const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})];
            return nodes.length > 0 && nodes.every(node => node.getAttribute('fdprocessedid') === 'form-extension-fixture');
          })()`), 'extension mutated every affected control: ' + selector);
        }
      } else {
        assert.equal(await evaluate('document.querySelectorAll("[fdprocessedid]").length'), 0);
      }
      await interactions(width);
      assert.deepEqual(errors, []);
      console.log(`Hydration and controls passed: ${width}px, extension ${injected ? 'enabled' : 'disabled'}`);
    }
  }
} finally {
  await browser.close();
}
