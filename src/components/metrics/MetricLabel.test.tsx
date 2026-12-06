import type { ReactNode } from 'react';
import { describe, expect, test } from 'vitest';
import { WebsiteContext } from '@/app/(main)/websites/WebsiteProvider';
import { render, screen } from '@/test/render';
import esES from '../../../public/intl/messages/es-ES.json';
import { MetricLabel } from './MetricLabel';

const website = { id: 'website-1', name: 'Demo Blog', domain: 'blog.example.com' } as any;

function withWebsite(children: ReactNode, value = website) {
  return <WebsiteContext.Provider value={value}>{children}</WebsiteContext.Provider>;
}

describe('MetricLabel page links', () => {
  test.each(['path', 'entry', 'exit'])('%s: filters on click and links to the page', type => {
    render(withWebsite(<MetricLabel type={type} data={{ label: '/blog' }} />));

    expect(screen.getByRole('link', { name: '/blog' })).toHaveAttribute(
      'href',
      expect.stringContaining('path=eq.%2Fblog'),
    );

    const open = screen.getByRole('link', { name: 'Open page' });
    expect(open).toHaveAttribute('href', 'https://blog.example.com/blog');
    expect(open).toHaveAttribute('target', '_blank');
    expect(open).toHaveAttribute('rel', 'noreferrer noopener');
  });

  test('full URL: links to the page, there is no filter for it', () => {
    render(withWebsite(<MetricLabel type="fullPath" data={{ label: '/blog?page=2' }} />));

    expect(screen.getByText('/blog?page=2')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Open page' })).toHaveAttribute(
      'href',
      'https://blog.example.com/blog?page=2',
    );
  });

  test('uses the translated label', () => {
    render(withWebsite(<MetricLabel type="path" data={{ label: '/blog' }} />), {
      locale: 'es-ES',
      messages: esES,
    });

    expect(screen.getByRole('link', { name: 'Abrir página' })).toBeInTheDocument();
  });

  test('no page link for an empty path or without the website', () => {
    const { unmount } = render(withWebsite(<MetricLabel type="path" data={{ label: '' }} />));
    expect(screen.queryByRole('link', { name: 'Open page' })).not.toBeInTheDocument();
    unmount();

    render(<MetricLabel type="path" data={{ label: '/blog' }} />);
    expect(screen.getByRole('link', { name: '/blog' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open page' })).not.toBeInTheDocument();
  });
});
