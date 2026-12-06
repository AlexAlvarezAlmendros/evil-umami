import { useMessages } from '@/components/hooks';
import enUS from '../../../public/intl/messages/en-US.json';

/**
 * `t()` con respaldo al inglés para las etiquetas nuevas del rediseño.
 *
 * Solo están traducidas en en-US y es-ES; sin esto, el resto de idiomas
 * mostraría la clave en bruto ("label.export-report").
 */
export function useFallbackMessage() {
  const { t } = useMessages();

  return (id: string) =>
    t.has(id) ? t(id) : (id.split('.').reduce((obj: any, key) => obj?.[key], enUS) ?? id);
}
