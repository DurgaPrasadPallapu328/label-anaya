import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { launchBrowser } from "./helpers/chromium.mjs";

const server = spawn(process.execPath, [
  "--require", "./tests/helpers/catalog-fixture.cjs", "--require", "./tests/helpers/auth-fixture.cjs",
  "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3159",
], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"],
  env: { ...process.env, AUTH_API_BASE_URL: "http://localhost:5000", AUTH_FIXTURE_BACKEND_ORIGIN: "http://localhost:5000" } });
let browser;
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Test server timeout")), 30000);
    server.once("exit", () => { clearTimeout(timer); reject(Error("Test server unavailable")); });
    server.stdout.on("data", chunk => { if (String(chunk).includes("Ready")) { clearTimeout(timer); resolve(); } });
  });
  browser = await launchBrowser();
  const { send, evaluate: run, waitFor: wait } = browser;
  const shown = text => wait("document.querySelector('main')?.innerText.includes(" + JSON.stringify(text) + ")", 7000);
  const click = selector => run("document.querySelector(" + JSON.stringify(selector) + ").click()");
  const submit = () => run("document.querySelector('.auth-form').requestSubmit()");
  async function fill(name, value) {
    await run(`(() => {
      const el = document.querySelector('[name="${name}"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});
      el.dispatchEvent(new Event('input',{ bubbles:true }));
    })()`);
  }
  await send("Page.navigate", { url: "http://127.0.0.1:3159/login" });
  await wait('document.readyState === "complete" && !!document.querySelector(".auth-recovery a[href=\'/forgot-password\']")');
  await click('.auth-recovery a[href="/forgot-password"]');
  await shown("Send OTP");
  await run(`window.realTime = Date.now; window.offset = 0; Date.now = () => realTime() + offset;
    window.calls = []; window.realFetch = window.fetch;
    window.fetch = async (url,options) => {
      if (typeof url === 'string' && options?.method === 'POST' && url.includes('/api/auth/')) {
        calls.push(JSON.parse(options.body));
        if (window.offlineTest) throw Error('offline');
        if (window.hold) await new Promise(resolve => window.resume = resolve);
      }
      return realFetch(url,options);
    }`);
  await submit(); await shown("Enter a valid email");
  await fill("email", "bad"); await submit(); await shown("Enter a valid email");
  await fill("email", "  Customer@Example.invalid ");
  await run("window.offlineTest=true");
  await submit(); await shown("Unable to reach");
  await run("window.offlineTest=false; window.hold=true; calls.length=0");
  await submit(); await submit();
  await wait('!!window.resume && document.querySelector("button[type=submit]").disabled');
  assert.deepEqual(await run("calls"), [{ email: "customer@example.invalid" }]);
  await run("window.hold=false; resume()");
  await shown("cu***@example.invalid");
  await shown("Resend OTP in");
  assert.ok(await run('document.querySelector("#resend-otp").disabled'));
  for (const width of [320, 390, 768, 1366]) {
    await browser.viewport(width);
    assert.ok(await run(`(() => {
      const boxes = [...document.querySelectorAll("#recovery-code ~ span")].map(el => el.getBoundingClientRect());
      const input = document.querySelector("#recovery-code");
      const email = document.querySelector(".recovery-address strong").getBoundingClientRect();
      const change = document.querySelector(".recovery-address button").getBoundingClientRect();
      return document.documentElement.scrollWidth <= innerWidth && boxes.length === 6 &&
        getComputedStyle(input).opacity === "0" && (change.left > email.right || change.top >= email.bottom) &&
        boxes.every((box, i) => box.width >= 30 && box.height >= 40 && box.top === boxes[0].top &&
          (!i || box.left > boxes[i-1].right));
    })()`), "OTP layout at " + width);
    if (process.env.OTP_SCREENSHOTS) await browser.screenshot("coverage/otp-" + width + ".png");
  }
  await fill("otp", "1a2"); await submit(); await shown("Enter the six-digit code");
  await click(".auth-fields button"); await shown("Send OTP");
  assert.equal(await run('document.querySelector("[name=email]").value'), "customer@example.invalid");
  await submit(); await shown("Enter OTP");
  await run("window.offset += 301000");
  await shown("Your OTP has expired");
  await click("#resend-otp"); await shown("most recent OTP");
  await fill("otp", "111111"); await submit(); await shown("Invalid or expired OTP");
  await run(`(() => { const input = document.querySelector("#recovery-code");
    input.focus(); const clipboardData = new DataTransfer(); clipboardData.setData("text","012345");
    input.dispatchEvent(new ClipboardEvent("paste",{clipboardData, bubbles:true, cancelable:true})); })()`);
  await wait('document.querySelector("#recovery-code").value==="012345"');
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowLeft", windowsVirtualKeyCode: 37 });
  assert.equal(await run('document.querySelector("#recovery-code").selectionStart'), 5);
  await submit(); await shown("Create New Password");
  await run("window.offset += 601000"); await shown("session has expired");
  await click("main button"); await shown("Send OTP");
  await submit(); await shown("Enter OTP");
  await fill("otp","012345"); await submit(); await shown("Create New Password");
  await click(".auth-password button");
  assert.deepEqual(await run('[...document.querySelectorAll("main:has([name=newPassword]) .auth-password input")].map(e=>e.type)'), ["text","password"]);
  await fill("newPassword","previous password"); await fill("confirmPassword","previous password");
  await submit(); await shown("different from your previous password");
  await fill("newPassword","  exact password  "); await submit(); await shown("Passwords do not match");
  await fill("confirmPassword","  exact password  "); await submit(); await shown("Password Reset Successful");
  assert.deepEqual(await run("calls.at(-1)"), { token: "r".repeat(43), newPassword: "  exact password  " });
  assert.ok(await run('!location.search && !JSON.stringify([history.state,localStorage,sessionStorage]).includes("r".repeat(43))'));
  await click("main a"); await wait('location.pathname === "/login"');
  console.log("Recovery browser checks passed with isolated upstream fixtures.");
} catch (error) {
  if (browser) console.log(await browser.evaluate('document.querySelector("main h1")?.textContent'));
  throw error;
} finally {
  server.kill();
  await browser?.close();
}