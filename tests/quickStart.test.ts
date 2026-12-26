import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Markdown from '../app/components/Markdown';
import DockerSteps from '../app/components/install/DockerSteps';
import { useDockerSetup } from '../app/components/install/dockerSetup';
import { VsCodeSteps } from '../app/components/install/OtherPlaces';
import {
  headingAnchor,
  vscodeExistingConnectionSectionAnchor,
  vscodeExistingConnectionSectionTitle,
} from '../app/lib/docsAnchors';
import { getArticleByPath } from '../app/services/articleService';
import { documentdbLocalPrivacyUrl, documentdbVsCodeLocalQuickStartDeepLink } from '../app/services/externalLinks';

// The steps on their own, so these checks do not depend on the rest of the page
const card = renderToStaticMarkup(createElement(() => createElement(DockerSteps, { setup: useDockerSetup(), tag: 'v1.3-0' })));
const guided = renderToStaticMarkup(createElement(VsCodeSteps));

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

describe('steps for Docker', () => {
  it('starts an empty database, copies one into it, and connects the app', () => {
    expect(commands.map((command) => command.split(/\s/, 2).join(' '))).toEqual([
      'docker run', 'mongodump --uri', expect.stringMatching(/^mongodb:/), 'docker exec', 'docker rm',
    ]);
    expect(card).toContain('href="/docs/getting-started/move-from-mongodb"');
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
    expect(card.match(/<fieldset\b[^>]*>/)?.[0]).toMatch(/disabled=""/);
    expect(card.match(/<fieldset\b[^>]*>/)?.[0]).toContain('noscript:hidden');
    const copyButtons = card.match(/aria-label="Copy: /g) ?? [];
    expect(copyButtons).toHaveLength(commands.length);
    expect(card.match(/<div class="no-print noscript:hidden[^"]*"><button/g)).toHaveLength(commands.length);
  });

  it('says what usage telemetry the image sends and links the details', () => {
    expect(card).toContain('Send usage telemetry');
    expect(card).toContain('version, platform, and CPU architecture');
    expect(card).toContain('href="/docs/documentdb-local#usage-telemetry"');
    expect(card).toContain(`href="${documentdbLocalPrivacyUrl}"`);
  });
});

describe('steps for VS Code', () => {
  it('opens the setup of the extension, and leaves its versions to the guide', () => {
    expect(documentdbVsCodeLocalQuickStartDeepLink).toBe('vscode://ms-azuretools.vscode-documentdb/local');
    expect(guided).toMatch(new RegExp(`<a[^>]*href="${documentdbVsCodeLocalQuickStartDeepLink}"[^>]*>Set up in VS Code</a>`));
    expect(textOf(guided)).toContain('Nothing is downloaded until you confirm.');
    expect(textOf(guided)).toContain('The image sends usage telemetry by default.');
    expect(guided).toContain('href="/docs/getting-started/vscode-quickstart"');
    expect(textOf(guided)).not.toMatch(/\d+\.\d+\.\d+/);
    expect(guided).not.toContain('marketplace.visualstudio.com');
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
