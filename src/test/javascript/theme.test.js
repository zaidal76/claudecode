const fs = require('fs');
const path = require('path');
const { loadApp, requireApp, THEME_KEY, APP_PATH } = require('./setup/loadApp');

const CSS_PATH = path.join(path.dirname(APP_PATH), 'style.css');
const COLOUR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
const LIGHT_SELECTOR = ':root[data-theme="light"]';

function theme(document) {
  return document.documentElement.getAttribute('data-theme');
}

function toggle(document) {
  return document.getElementById('theme-toggle');
}

/** Every CSS rule as { selector, body }, comments stripped. No nesting in style.css. */
function cssRules() {
  const css = fs.readFileSync(CSS_PATH, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let match;
  while ((match = re.exec(css)) !== null) {
    rules.push({ selector: match[1].trim(), body: match[2] });
  }
  return rules;
}

function variablesOf(body) {
  return (body.match(/--[\w-]+(?=\s*:)/g) || []).sort();
}

afterEach(() => {
  delete window.matchMedia;
});

describe('AC-1: toggle button in the header', () => {
  test('the header has a #theme-toggle button that does not submit the range form', async () => {
    const { document } = await loadApp();
    const button = toggle(document);
    expect(button).not.toBeNull();
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    expect(document.getElementById('app-header').contains(button)).toBe(true);
    expect(document.getElementById('range-form').contains(button)).toBe(false);
  });

  test('the label names the theme you get when you click', async () => {
    const { document } = await loadApp();
    expect(toggle(document).textContent).toBe('Light theme');
    expect(toggle(document).getAttribute('aria-label')).toBe('Switch to light theme');

    toggle(document).click();
    expect(toggle(document).textContent).toBe('Dark theme');
    expect(toggle(document).getAttribute('aria-label')).toBe('Switch to dark theme');
  });

  test('clicking switches between dark and light and back', async () => {
    const { document, app } = await loadApp();
    expect(theme(document)).toBe('dark');
    toggle(document).click();
    expect(theme(document)).toBe('light');
    expect(app.state.theme).toBe('light');
    toggle(document).click();
    expect(theme(document)).toBe('dark');
  });
});

describe('AC-2: data-theme attribute and CSS variables', () => {
  test('<html> always carries data-theme="dark" or "light"', async () => {
    const { document } = await loadApp();
    expect(['dark', 'light']).toContain(theme(document));
    toggle(document).click();
    expect(['dark', 'light']).toContain(theme(document));
  });

  test('app.js contains no colour literal', () => {
    const js = fs.readFileSync(APP_PATH, 'utf8');
    expect(js).not.toMatch(COLOUR_LITERAL);
  });

  test('outside the two variable blocks, style.css uses no colour literal', () => {
    const offenders = cssRules()
      .filter((r) => r.selector !== ':root' && r.selector !== LIGHT_SELECTOR)
      .filter((r) => COLOUR_LITERAL.test(r.body))
      .map((r) => r.selector);
    expect(offenders).toEqual([]);
  });

  test('the dark (:root) and light blocks define the same variables', () => {
    const rules = cssRules();
    const dark = rules.find((r) => r.selector === ':root');
    const light = rules.find((r) => r.selector === LIGHT_SELECTOR);
    expect(dark).toBeDefined();
    expect(light).toBeDefined();
    expect(variablesOf(dark.body).length).toBeGreaterThan(0);
    expect(variablesOf(light.body)).toEqual(variablesOf(dark.body));
  });

  test('both SVG charts take their bar, label and value colours from variables', () => {
    const rules = cssRules();
    ['.chart-svg .bar', '.chart-svg .bar.warn', '.chart-svg .bar-label', '.chart-svg .bar-value'].forEach((selector) => {
      const rule = rules.find((r) => r.selector === selector);
      expect(rule).toBeDefined();
      expect(rule.body).toMatch(/fill:\s*var\(--[\w-]+\)/);
    });
  });
});

describe('AC-3: the choice is persisted', () => {
  test('clicking stores the new theme in localStorage', async () => {
    const { document } = await loadApp();
    toggle(document).click();
    expect(window.localStorage.getItem(THEME_KEY)).toBe('light');
    toggle(document).click();
    expect(window.localStorage.getItem(THEME_KEY)).toBe('dark');
  });

  test('a stored light theme is restored on load', async () => {
    const { document, app } = await loadApp({ storedTheme: 'light' });
    expect(theme(document)).toBe('light');
    expect(app.state.theme).toBe('light');
    expect(toggle(document).textContent).toBe('Dark theme');
  });

  test('the theme is applied even when the API is unreachable', async () => {
    const { document } = await loadApp({ storedTheme: 'light', failing: ['/api/health'] });
    expect(theme(document)).toBe('light');
  });
});

describe('AC-4: dark by default, the OS setting is ignored', () => {
  test('with nothing stored the dashboard starts dark', async () => {
    const { document } = await loadApp();
    expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
    expect(theme(document)).toBe('dark');
  });

  test('an OS that prefers light does not change the default', async () => {
    window.matchMedia = jest.fn((query) => ({
      matches: query.includes('light'),
      media: query,
      addEventListener() {},
      removeEventListener() {}
    }));
    const { document } = await loadApp();
    expect(theme(document)).toBe('dark');
    expect(window.matchMedia).not.toHaveBeenCalled();
  });

  test('an unknown stored value falls back to dark', async () => {
    const { document } = await loadApp({ storedTheme: 'blue' });
    expect(theme(document)).toBe('dark');
  });
});

describe('theme helpers', () => {
  test('resolveTheme returns light only for a stored "light"', () => {
    const { resolveTheme } = requireApp();
    expect(resolveTheme('light')).toBe('light');
    expect(resolveTheme('dark')).toBe('dark');
    expect(resolveTheme(null)).toBe('dark');
    expect(resolveTheme('')).toBe('dark');
    expect(resolveTheme('LIGHT')).toBe('dark');
  });

  test('nextTheme flips between the two themes', () => {
    const { nextTheme } = requireApp();
    expect(nextTheme('dark')).toBe('light');
    expect(nextTheme('light')).toBe('dark');
  });
});
