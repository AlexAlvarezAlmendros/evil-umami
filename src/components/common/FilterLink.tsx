import { Icon, Row, Text } from '@umami/react-zen';
import type { HTMLAttributes, ReactNode } from 'react';
import Link from '@/components/common/Link';
import { useMessages, useNavigation } from '@/components/hooks';
import { useFallbackMessage } from '@/components/hooks/useFallbackMessage';
import { ExternalLink } from '@/components/icons';
import styles from './FilterLink.module.css';

export interface FilterLinkProps extends HTMLAttributes<HTMLDivElement> {
  type: string;
  value: string;
  label?: string;
  icon?: ReactNode;
  externalUrl?: string;
  /** Con `false` solo muestra el texto, para columnas que no tienen filtro (la URL completa). */
  filter?: boolean;
}

export function FilterLink({
  type,
  value,
  label,
  externalUrl,
  icon,
  filter = true,
}: FilterLinkProps) {
  const { t, labels } = useMessages();
  const tr = useFallbackMessage();
  const { updateParams, query } = useNavigation();
  const active = query[type] !== undefined;
  const selected = query[type] === value;
  const openLabel = tr(labels.openPage);

  return (
    <Row
      alignItems="center"
      gap
      color={active && !selected ? 'muted' : undefined}
      className={styles.row}
    >
      {icon}
      {!value && (
        <Text weight={active && selected ? 'bold' : undefined}>({label || t(labels.unknown)})</Text>
      )}
      {value && (
        <Text title={label || value} truncate weight={active && selected ? 'bold' : undefined}>
          {filter ? (
            <Link href={updateParams({ [type]: `eq.${value}` })} replace>
              {label || value}
            </Link>
          ) : (
            label || value
          )}
        </Text>
      )}
      {externalUrl && (
        <a
          href={externalUrl}
          target="_blank"
          rel="noreferrer noopener"
          className={styles.external}
          title={openLabel}
          aria-label={openLabel}
        >
          <Icon color="muted">
            <ExternalLink />
          </Icon>
        </a>
      )}
    </Row>
  );
}
