import { Icon, LoadingButton, Text } from '@umami/react-zen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMessages } from '@/components/hooks';
import { useFallbackMessage } from '@/components/hooks/useFallbackMessage';
import { FileText } from '@/components/icons';
import { WebsiteReport } from '@/components/report/WebsiteReport';

// La clase que activa las reglas de impresión de report-print.css.
const PRINTING_CLASS = 'umami-report-printing';

/**
 * Exporta la vista general de la web a PDF.
 *
 * Monta el informe oculto, espera a que carguen todos sus datos y abre el
 * diálogo de impresión del navegador, donde se elige "Guardar como PDF". El
 * título del documento se cambia mientras tanto porque es lo que el navegador
 * propone como nombre de archivo.
 */
export function ReportButton({ websiteId }: { websiteId: string }) {
  const { labels } = useMessages();
  const tr = useFallbackMessage();
  const [isOpen, setIsOpen] = useState(false);
  const cleanup = useRef<() => void>(null);

  useEffect(() => () => cleanup.current?.(), []);

  const handleReady = useCallback(async (title: string) => {
    const root = document.documentElement;
    const previousTitle = document.title;

    const finish = () => {
      window.removeEventListener('afterprint', finish);
      root.classList.remove(PRINTING_CLASS);
      document.title = previousTitle;
      cleanup.current = null;
      setIsOpen(false);
    };

    cleanup.current = finish;
    root.classList.add(PRINTING_CLASS);
    document.title = title;
    window.addEventListener('afterprint', finish);

    // Space Mono y Syne tienen que estar cargadas antes de que el navegador
    // maquete las páginas; luego un frame para que el DOM esté pintado.
    await document.fonts?.ready;
    requestAnimationFrame(() => window.print());
  }, []);

  return (
    <>
      <LoadingButton
        variant="outline"
        isLoading={isOpen}
        isDisabled={isOpen}
        showText={!isOpen}
        onPress={() => setIsOpen(true)}
      >
        <Icon>
          <FileText />
        </Icon>
        <Text>{tr(labels.exportReport)}</Text>
      </LoadingButton>
      {isOpen &&
        createPortal(<WebsiteReport websiteId={websiteId} onReady={handleReady} />, document.body)}
    </>
  );
}
