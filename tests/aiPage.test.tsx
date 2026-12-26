import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import AIPage from '../app/ai/page';
import { samples } from '../app/data/samples';
import { answerLines, askStep, choicesFor, runCommand, scriptFile, startStep, storeStep } from '../app/lib/ai/script';
import { getSupport } from '../app/lib/support/support';

describe('AI page', () => {
  const html = renderToStaticMarkup(createElement(AIPage));

  it('shows every vector search sample from the gallery', () => {
    const aiSamples = samples.filter((sample) => sample.tags.includes('Vector Search'));
    expect(aiSamples.length).toBeGreaterThan(0);
    for (const sample of aiSamples) {
      expect(html).toContain(`href="${sample.githubUrl}"`);
    }
  });

  it('tells people from Atlas what the checks found: the query stays, the index changes', () => {
    const state = (name: string) => getSupport().entries.find((entry) => entry.name === name)?.state;
    expect(state('$vectorSearch')).toBe('works');
    expect(state('createSearchIndexes')).toBe('no');
    const text = html.replace(/<[^>]+>/g, '');
    expect(text).toContain('The query stays');
    expect(text.indexOf('createSearchIndex(')).toBeLessThan(text.indexOf('cosmosSearchOptions'));
  });

  it('ships placeholders, and never a password that works', () => {
    const text = html.replace(/<[^>]+>/g, '');
    expect(text).toContain("PASSWORD=&#x27;&lt;YOUR_PASSWORD&gt;&#x27;");
    expect(text).not.toContain('admin:password');
    expect(text).toContain('DOCUMENTDB_USAGE_TELEMETRY=false');
  });

  it('puts the same user name and password into the container and the script', () => {
    const choices = choicesFor({ password: 'k7mpx2qa9rtw4hzd', terminal: 'sh' });
    expect(startStep(choices)).toContain("-p 127.0.0.1:10260:10260");
    expect(startStep(choices)).toContain("USERNAME='admin'");
    expect(startStep(choices)).toContain("PASSWORD='k7mpx2qa9rtw4hzd'");
    expect(storeStep(choices)).toContain('mongodb://admin:k7mpx2qa9rtw4hzd@localhost:10260');
    // Like every other sample: the server does not recognize a write that a driver sends again
    expect(storeStep(choices)).toContain('retryWrites=False');
  });

  it('names the file, the command that runs it, and what it prints', () => {
    const text = html.replace(/<[^>]+>/g, '');
    expect(runCommand).toContain(scriptFile);
    expect(text).toContain(`Save this as ${scriptFile}.`);
    expect(text).toContain(runCommand);
    // A second run would otherwise store the notes again and find the same one twice
    const store = storeStep(choicesFor({ password: 'k7mpx2qa9rtw4hzd', terminal: 'sh' }));
    expect(store.indexOf('db.notes.drop()')).toBeGreaterThan(0);
    expect(store.indexOf('db.notes.drop()')).toBeLessThan(store.indexOf('insert_many'));
    expect(askStep).toContain(`"limit": ${answerLines.length}`);
    for (const line of answerLines) {
      expect(store).toContain(`"${line.replace(/^\d\.\d\d {2}/, '')}"`);
      expect(text).toContain(line);
    }
  });
});
