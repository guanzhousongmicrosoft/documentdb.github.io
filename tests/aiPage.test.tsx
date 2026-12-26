import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import AIPage from '../app/ai/page';
import { samples } from '../app/data/samples';
import { answerLines, askStep, choicesFor, runCommand, scriptFile, startStep, storeStep } from '../app/lib/ai/script';
import storeMap from '../app/lib/ai/storeMap.json';

describe('AI page', () => {
  const html = renderToStaticMarkup(createElement(AIPage));

  it('shows every vector search sample from the gallery', () => {
    const aiSamples = samples.filter((sample) => sample.tags.includes('Vector Search'));
    expect(aiSamples.length).toBeGreaterThan(0);
    for (const sample of aiSamples) {
      expect(html).toContain(`href="${sample.githubUrl}"`);
    }
  });

  // A sample renamed or removed in the gallery registry would otherwise drop its link silently
  it('links the RAG, search, and agent memory use cases to their samples', () => {
    expect(html.match(/>Sample: /g)).toHaveLength(3);
  });

  it('answers the first question without JavaScript', () => {
    expect(html.match(/h0/g)!.length).toBeGreaterThan(1000);
    for (const { store } of storeMap.questions[0].answers) {
      expect(html).toContain((storeMap.stores as unknown as Record<string, [string]>)[store][0]);
    }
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
    expect(storeStep(choices)).toContain('mongodb://admin:k7mpx2qa9rtw4hzd@localhost:10260/');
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
