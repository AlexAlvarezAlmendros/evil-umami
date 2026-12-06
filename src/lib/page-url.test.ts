import { describe, expect, test } from 'vitest';
import { getPageUrl } from './page-url';

describe('getPageUrl', () => {
  test('joins the website domain and the path over https', () => {
    expect(getPageUrl('blog.example.com', '/blog/privacy-first-tracking')).toBe(
      'https://blog.example.com/blog/privacy-first-tracking',
    );
    expect(getPageUrl('blog.example.com', '/')).toBe('https://blog.example.com/');
  });

  test('keeps the query string of a full path', () => {
    expect(getPageUrl('blog.example.com', '/blog?utm_source=x&page=2')).toBe(
      'https://blog.example.com/blog?utm_source=x&page=2',
    );
  });

  test('respects a domain that already has a protocol or a trailing slash', () => {
    expect(getPageUrl('http://localhost:4321/', '/about')).toBe('http://localhost:4321/about');
    expect(getPageUrl('  example.com  ', '/about')).toBe('https://example.com/about');
  });

  test('encodes characters that are not valid in a URL', () => {
    expect(getPageUrl('example.com', '/año nuevo')).toBe('https://example.com/a%C3%B1o%20nuevo');
  });

  test('never links to another domain', () => {
    expect(getPageUrl('example.com', '//evil.com/x')).toBe('https://example.com//evil.com/x');
    expect(getPageUrl('javascript:alert(1)', '/x')).toBeNull();
  });

  test('returns null without a domain or a real path', () => {
    expect(getPageUrl(null, '/about')).toBeNull();
    expect(getPageUrl('', '/about')).toBeNull();
    expect(getPageUrl('example.com', '')).toBeNull();
    expect(getPageUrl('example.com', null)).toBeNull();
    expect(getPageUrl('example.com', 'about')).toBeNull();
  });
});
