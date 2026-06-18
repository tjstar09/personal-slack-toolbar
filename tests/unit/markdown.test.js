import { describe, it, expect } from 'vitest';

const { renderMarkdown, simpleMarkdownRender } = require('../../src/modules/markdown');

describe('simpleMarkdownRender (fallback parser)', () => {
  it('should render bold text', () => {
    const result = simpleMarkdownRender('Hello **world**');
    expect(result).toContain('<strong>world</strong>');
  });

  it('should render italic text', () => {
    const result = simpleMarkdownRender('Hello *world*');
    expect(result).toContain('<em>world</em>');
  });

  it('should render inline code', () => {
    const result = simpleMarkdownRender('Use `code` here');
    expect(result).toContain('<code>code</code>');
  });

  it('should render code blocks', () => {
    const result = simpleMarkdownRender('```\nconst x = 1;\n```');
    expect(result).toContain('<pre><code>');
  });

  it('should render blockquotes', () => {
    const result = simpleMarkdownRender('> quote text');
    expect(result).toContain('<blockquote>quote text</blockquote>');
  });

  it('should render links', () => {
    const result = simpleMarkdownRender('[click here](https://example.com)');
    expect(result).toContain('<a href="https://example.com" target="_blank">click here</a>');
  });

  it('should auto-link raw URLs', () => {
    const result = simpleMarkdownRender('Visit https://example.com now');
    expect(result).toContain('<a href="https://example.com" target="_blank">https://example.com</a>');
  });

  it('should render strikethrough', () => {
    const result = simpleMarkdownRender('~~deleted~~');
    expect(result).toContain('<s>deleted</s>');
  });

  it('should wrap paragraphs on double newline', () => {
    const result = simpleMarkdownRender('Para one\n\nPara two');
    expect(result).toContain('<p>Para one</p>');
    expect(result).toContain('<p>Para two</p>');
  });

  it('should escape HTML entities to prevent XSS', () => {
    const result = simpleMarkdownRender('<script>alert("xss")</script>');
    // The parser escapes &, <, > first, so < becomes <
    expect(result).not.toContain('<script>');
    expect(result).not.toContain('<Script>');
    expect(result).toContain('&');  // & is escaped to &
    expect(result).toContain('lt;script');  // <script... is rendered as entities
  });
});

describe('renderMarkdown', () => {
  it('should return empty string for null/undefined', () => {
    expect(renderMarkdown(null)).toBe('');
    expect(renderMarkdown(undefined)).toBe('');
  });

  it('should return empty string for non-string input', () => {
    expect(renderMarkdown(123)).toBe('');
  });

  it('should handle empty string', () => {
    expect(renderMarkdown('')).toBe('');
  });
});