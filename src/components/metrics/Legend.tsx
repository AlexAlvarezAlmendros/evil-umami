import { Row, StatusLight, Text } from '@umami/react-zen';
import { colord } from 'colord';

export interface LegendItem {
  text: string;
  fillStyle: string;
  hidden?: boolean;
  datasetIndex?: number;
  index?: number;
}

export function Legend({
  items = [],
  onClick,
}: {
  items: LegendItem[];
  onClick: (item: LegendItem) => void;
}) {
  if (!items.find(({ text }) => text)) {
    return null;
  }

  return (
    <Row gap wrap="wrap" justifyContent="center">
      {items.map(item => {
        const { text, fillStyle, hidden } = item;
        const color = colord(fillStyle);

        return (
          <Row key={text} onClick={() => onClick(item)}>
            <StatusLight color={color.alpha(color.alpha() + 0.2).toHex()}>
              <Text
                size="sm"
                color={hidden ? 'disabled' : undefined}
                truncate={true}
                style={{ maxWidth: '300px' }}
              >
                {text}
              </Text>
            </StatusLight>
          </Row>
        );
      })}
    </Row>
  );
}
