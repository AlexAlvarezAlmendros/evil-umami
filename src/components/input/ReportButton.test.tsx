import { describe, expect, test } from 'vitest';
import { render, screen } from '@/test/render';
import esES from '../../../public/intl/messages/es-ES.json';
import frFR from '../../../public/intl/messages/fr-FR.json';
import { ReportButton } from './ReportButton';

describe('ReportButton', () => {
  test('uses the translated label', () => {
    render(<ReportButton websiteId="website-1" />, { locale: 'es-ES', messages: esES });

    expect(screen.getByRole('button', { name: 'Exportar informe' })).toBeInTheDocument();
  });

  test('falls back to English where the label is not translated', () => {
    render(<ReportButton websiteId="website-1" />, { locale: 'fr-FR', messages: frFR });

    expect(screen.getByRole('button', { name: 'Export report' })).toBeInTheDocument();
  });
});
