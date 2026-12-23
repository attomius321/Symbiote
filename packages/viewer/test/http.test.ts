import { describe, expect, it } from 'vitest';
import { serverWords, whyNot } from '../src/ui/http.js';

describe('serverWords', () => {
  it("reads a refusal's words: its { error }, else its text", () => {
    expect(serverWords('{"error":"no workspace feature/x"}')).toBe('no workspace feature/x');
    expect(serverWords("branch: a workspace's branch")).toBe("branch: a workspace's branch");
    expect(serverWords('{"other":1}')).toBe('{"other":1}');
    expect(serverWords('null')).toBe('null');
  });

  it('says one for want of the page key in short: the notice beside it says where to open the page', () => {
    const error = 'Open from Symbiote to write or answer: its window, …';
    expect(serverWords(JSON.stringify({ error, refused: 'key' }))).toBe('This page can only read');
  });
});

describe('why a read failed', () => {
  it('is the server’s words, or its status when it said none', async () => {
    expect(await whyNot(new Response('{"error":"no HEAD"}', { status: 500 }))).toBe('no HEAD');
    expect(await whyNot(new Response('', { status: 502 }))).toBe('symbiote view answered 502');
  });
});
