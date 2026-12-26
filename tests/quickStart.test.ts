import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Home from '../app/page';
import Markdown from '../app/components/Markdown';
import QuickStartTabs from '../app/components/QuickStartTabs';
import {
  headingAnchor,
  vscodeExistingConnectionSectionAnchor,
  vscodeExistingConnectionSectionTitle,
} from '../app/lib/docsAnchors';
import { getArticleByPath } from '../app/services/articleService';
import { documentdbLocalPrivacyUrl, documentdbVsCodeLocalQuickStartDeepLink } from '../app/services/externalLinks';

// The component on its own, so these checks do not depend on the rest of the page
const card = renderToStaticMarkup(createElement(QuickStartTabs));
const vscodeGuideUrl = '/docs/getting-started/vscode-quickstart';
const existingConnectionUrl = `${vscodeGuideUrl}#${vscodeExistingConnectionSectionAnchor}`;

function panel(id: 'command' | 'guided') {
  const start = card.indexOf(`id="quickstart-panel-${id}"`);
  const end = id === 'command'
    ? card.indexOf('id="quickstart-panel-guided"', start + 1)
    : card.length;
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return card.slice(start, end);
}

const guide = getArticleByPath('getting-started', ['vscode-quickstart']);
if (!guide) {
  throw new Error('The VS Code quick-start guide must exist');
}
const guideContent = guide.content;
const guideHtml = renderToStaticMarkup(
  createElement(Markdown, {
    content: guideContent,
    sourcePath: 'getting-started/vscode-quickstart.md',
  }),
);

const textOf = (markup: string) => markup
  .replace(/<[^>]+>/g, '')
  .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&#x27;', "'").replaceAll('&quot;', '"')
  .replaceAll('&amp;', '&');

const commands = [...card.matchAll(/<pre\b[\s\S]*?<\/pre>/g)].map(([markup]) => textOf(markup));

describe('homepage local quick start', () => {
  it('keeps the public anchor on the home page', () => {
    expect(renderToStaticMarkup(createElement(Home))).toContain('id="run-with-docker"');
  });

  it('selects the Docker command by default and wires each tab to its panel', () => {
    expect(card).toContain('role="tablist"');
    for (const id of ['command', 'guided']) {
      const selected = id === 'command';
      const tab = card.match(new RegExp(`<button\\b[^>]*id="quickstart-tab-${id}"[^>]*>`))?.[0];
      expect(tab).toContain('role="tab"');
      expect(tab).toContain(`aria-selected="${selected}"`);
      expect(tab).toContain(`aria-controls="quickstart-panel-${id}"`);
      expect(tab).toContain(`tabindex="${selected ? 0 : -1}"`);

      const panelTag = card.match(new RegExp(`<div\\b[^>]*id="quickstart-panel-${id}"[^>]*>`))?.[0];
      expect(panelTag).toContain('role="tabpanel"');
      expect(panelTag).toContain(`aria-labelledby="quickstart-tab-${id}"`);
      // Hidden from everyone until its tab is selected, but shown where scripts are off
      if (selected) {
        expect(panelTag).not.toContain('hidden');
      } else {
        expect(panelTag).toContain('hidden noscript:block');
      }
    }
  });

  it('starts the official image on loopback with placeholders in the static page', () => {
    const [start] = commands;
    expect(start).toContain('-p 127.0.0.1:10260:10260');
    expect(start).not.toMatch(/-p 10260:10260/);
    expect(start).toContain("-e USERNAME='<YOUR_USERNAME>'");
    expect(start).toContain("-e PASSWORD='<YOUR_PASSWORD>'");
    expect(start).not.toContain('--password');
    expect(start).toContain('ghcr.io/documentdb/documentdb/documentdb-local:latest');
  });

  it('puts no password in the static page', () => {
    const field = card.match(/<label[^>]*for="([^"]+)"[^>]*>Password<\/label>/)?.[1];
    const input = card.match(new RegExp(`<input[^>]*id="${field}"[^>]*>`))?.[0];
    expect(input).toContain('value=""');
  });

  it('gives a page without scripts no controls that do nothing', () => {
    // Everything interactive sits in an element that the noscript variant removes
    expect(card.match(/<div\b[^>]*role="tablist"[^>]*>/)?.[0]).toContain('noscript:hidden');
    expect(card.match(/<fieldset\b[^>]*>/)?.[0]).toMatch(/disabled=""/);
    expect(card.match(/<fieldset\b[^>]*>/)?.[0]).toContain('noscript:hidden');
    const copyButtons = card.match(/aria-label="Copy: /g) ?? [];
    expect(copyButtons).toHaveLength(commands.length);
    expect(card.match(/<div class="no-print noscript:hidden[^"]*"><button/g)).toHaveLength(commands.length);
  });

  it('shows the commands in the order they are used', () => {
    expect(commands.map((command) => command.split(/\s/, 2).join(' '))).toEqual([
      'docker run', 'docker exec', 'use StoreData', expect.stringMatching(/^mongodb:/), 'docker rm',
    ]);
  });

  it('labels both ways and identifies the extension before selection', () => {
    const selector = card.slice(card.indexOf('role="tablist"'), card.indexOf('role="tabpanel"'));
    for (const text of ['Docker command', 'Run it yourself', 'Guided setup', 'VS Code extension']) {
      expect(selector).toContain(text);
    }
  });

  it('states the shared Docker requirement once, before the tabs', () => {
    const text = textOf(card);
    expect(text.split('Both ways need Docker.')).toHaveLength(2);
    expect(textOf(card.slice(0, card.indexOf('role="tablist"')))).toContain('Both ways need Docker.');
  });

  it('offers the Linux packages guide once, below both ways', () => {
    const href = 'href="/docs/getting-started/packages"';
    expect(card.split(href)).toHaveLength(2);
    const link = card.indexOf(href);
    expect(link).toBeGreaterThan(card.indexOf('id="quickstart-panel-guided"'));
    expect(card.slice(link)).toMatch(/^href="[^"]+"[^>]*>Linux packages guide</);
    // Both panels are closed again, so the line shows whichever tab is selected
    const before = card.slice(0, link);
    const depth = (before.match(/<div\b/g) ?? []).length - (before.match(/<\/div>/g) ?? []).length;
    expect(depth).toBe(1);
  });

  it('says what usage telemetry the image sends and links the details', () => {
    const command = panel('command');
    expect(command).toContain('Send usage telemetry');
    expect(command).toContain('version, platform, and CPU architecture');
    expect(command).toContain('href="/docs/documentdb-local#usage-telemetry"');
    expect(command).toContain(`href="${documentdbLocalPrivacyUrl}"`);
    expect(panel('guided')).toContain('The image sends usage telemetry by default.');
  });

  it('describes the guided setup as it is', () => {
    const guided = textOf(panel('guided'));
    expect(guided).toContain('creates your local database, generates credentials, and saves a connection');
    expect(guided).toContain('Nothing is downloaded until you confirm.');
    expect(guided).toContain('When setup finishes, select Open Connection.');
    expect(guided).toContain('10260, or the next free one');
    expect(card).not.toContain('One click');
  });

  it('offers one guided launch action, with VS Code itself as the only thing to get first', () => {
    expect(documentdbVsCodeLocalQuickStartDeepLink).toBe('vscode://ms-azuretools.vscode-documentdb/local');
    const guided = panel('guided');
    const launch = guided.match(/<a\b[^>]*>Set up in VS Code<\/a>/)?.[0];
    expect(launch).toContain(`href="${documentdbVsCodeLocalQuickStartDeepLink}"`);
    expect(launch).toContain('aria-describedby="quickstart-vscode-setup-caption"');
    expect(card.split(`href="${documentdbVsCodeLocalQuickStartDeepLink}"`)).toHaveLength(2);

    const captionStart = guided.indexOf('id="quickstart-vscode-setup-caption"');
    const caption = guided.slice(captionStart, guided.indexOf('</p>', captionStart));
    expect(caption).toMatch(/Don&#x27;t have VS Code\? <a [^>]*href="https:\/\/code\.visualstudio\.com\/"[^>]*>Download it<\/a> first\./);
    expect(card).not.toContain('marketplace.visualstudio.com');
    expect(card).not.toContain('vscode:extension/');
  });

  it('leaves extension versions in the guide, not the homepage', () => {
    expect(textOf(card).replaceAll('127.0.0.1', '')).not.toMatch(/\d+\.\d+\.\d+/);
  });

  it('links the full guide for each way', () => {
    expect(panel('command')).toMatch(/href="\/docs\/getting-started\/docker"[^>]*>Docker setup guide</);
    expect(panel('guided')).toMatch(new RegExp(`href="${vscodeGuideUrl}"[^>]*>VS Code setup guide<`));
  });

  it('leaves connecting an existing instance to the guide', () => {
    expect(card).not.toContain(`href="${existingConnectionUrl}"`);
  });
});

describe('VS Code quick-start guide', () => {
  it('renders the existing-instance destination using the shared heading algorithm', () => {
    expect(vscodeExistingConnectionSectionAnchor).toBe(
      headingAnchor(vscodeExistingConnectionSectionTitle),
    );
    expect(vscodeExistingConnectionSectionAnchor).toBe('connect-an-existing-instance');
    expect(guideHtml).toContain(`id="${vscodeExistingConnectionSectionAnchor}"`);
    expect(guideHtml).toContain('id="set-up-document-db-local"');
  });

  it('keeps guided setup first and connects an existing instance without provisioning', () => {
    const setup = guideContent.indexOf('## Set up DocumentDB Local');
    const manual = guideContent.indexOf('## Alternative: start the container yourself');
    const connect = guideContent.indexOf(`## ${vscodeExistingConnectionSectionTitle}`);
    expect(setup).toBeGreaterThan(-1);
    expect(manual).toBeGreaterThan(setup);
    expect(connect).toBeGreaterThan(manual);
    const instructions = guideContent.slice(
      connect,
      guideContent.indexOf('## Verify the connection in the extension'),
    );
    expect(instructions).toContain('instance that is already running');
    expect(instructions).toContain('do not need to run the setup wizard or create another container');
    expect(instructions).toContain('New Local Connection');
    expect(instructions).toContain("your instance's port");
    expect(instructions).not.toContain('docker run');
  });

  it('explains both sample-data defaults without assuming a specific database exists', () => {
    const verification = guideContent.slice(
      guideContent.indexOf('## Verify the connection in the extension'),
      guideContent.indexOf('## Import, export, and querying'),
    );
    expect(verification).toContain('Guided setup loads sample data by default unless you turn that option off');
    expect(verification).toContain('manual Docker command above starts without sample data');
    expect(verification).toContain('An empty instance is expected when sample data is disabled');
    expect(verification).toContain('add a test document');
    expect(verification).not.toContain('StoreData');
    expect(verification).not.toContain('sampledb');
  });

  it('retains prerequisites and launch recovery in the guide', () => {
    expect(guideContent).toContain('## Prerequisites');
    expect(guideContent).toContain('Docker Desktop or Docker Engine');
    expect(guideContent).toContain('container and persistent data volume');
    expect(guideContent).toContain('It does not install Docker.');
    expect(guideContent).not.toContain('changes nothing else on your machine');
    expect(guideContent).toContain('DocumentDB: Set up DocumentDB Local');
    expect(guideContent).toContain('No extension gallery service configured');
    expect(guideContent).toContain('code --install-extension ms-azuretools.vscode-documentdb');
    // Without --force the CLI keeps an older version, and old versions reject the /local link.
    expect(guideContent).toContain('code --install-extension ms-azuretools.vscode-documentdb --force');
    expect(guideContent).toContain('opened without a connection string');
    expect(guideContent).toContain('Reload VS Code after installing or updating');
    expect(guideContent).not.toContain('VS Code offers to install it first');
  });
});
