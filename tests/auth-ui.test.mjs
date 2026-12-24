import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
require('./helpers/load-typescript.cjs');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { FormField } = require('../components/auth/form-field.tsx');

test('password visibility uses a labelled, non-submitting icon control for its own masked input', () => {
  const html = renderToStaticMarkup(createElement(FormField, {
    field: { name: 'password', label: 'Password', type: 'password', autoComplete: 'current-password' },
  }));
  const inputId = /<input id="([^"]+)"/.exec(html)?.[1];
  assert.ok(inputId);
  assert.match(html, /type="password"/);
  assert.match(html, /autoComplete="current-password"/);
  assert.ok(html.includes(`aria-controls="${inputId}"`));
  const button = /<button\b[^>]*>([\s\S]*?)<\/button>/.exec(html);
  assert.ok(button);
  assert.match(button[0], /type="button"/);
  assert.match(button[0], /aria-label="Show password"/);
  assert.match(button[0], /aria-pressed="false"/);
  const icon = /<svg\b[^>]*>/.exec(button[1])?.[0];
  assert.ok(icon, 'the visibility control renders an icon');
  assert.match(icon, /aria-hidden="true"/);
  assert.match(icon, /focusable="false"/);
  assert.equal(button[1].replace(/<[^>]*>/g, '').trim(), '');
});

test('password guidance and inline errors stay associated with their input when an icon is present', () => {
  const html = renderToStaticMarkup(createElement(FormField, {
    field: { name: 'newPassword', label: 'New password', type: 'password', autoComplete: 'new-password', help: 'Use 12–128 characters.' },
    error: 'Passwords do not match.',
  }));
  const inputId = /<input id="([^"]+)"/.exec(html)?.[1];
  assert.ok(html.includes(`aria-describedby="${inputId}-help ${inputId}-error"`));
  assert.match(html, /aria-invalid="true"/);
  assert.ok(html.includes(`id="${inputId}-help"`));
  assert.ok(html.includes(`id="${inputId}-error"`));
  assert.match(html, /aria-label="Show new password"/);
});
