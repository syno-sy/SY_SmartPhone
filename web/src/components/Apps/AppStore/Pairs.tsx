import { useState } from 'react';
import { Button, SimpleGrid, Stack, Text } from '@mantine/core';
import { useLocales } from '../../../providers/LocaleProvider';
import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';

function deal() {
  const cards = Array.from('◆●★▲♥✦◆●★▲♥✦');
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
export default function Pairs() {
  const { t } = useLocales();
  const [cards, setCards] = useState(deal);
  const [turn, setTurn] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  function flip(i: number) {
    if (turn.length !== 1) {
      setTurn([i]);
      return;
    }
    const first = turn[0];
    setMoves(moves + 1);
    if (cards[first] === cards[i]) {
      setMatched([...matched, first, i]);
      setTurn([]);
    } else setTurn([first, i]);
  }
  return (
    <PhoneAppPage>
      <Stack p="md">
        <Text fw={800} size="xl">
          {t('apps.pairs')}
        </Text>
        <Text>{t('store.moves', { count: moves })}</Text>
        <SimpleGrid cols={3}>
          {cards.map((card, i) => (
            <Button
              key={i}
              style={{ aspectRatio: '1' }}
              h="auto"
              fz="xl"
              radius="lg"
              variant={matched.includes(i) ? 'light' : 'filled'}
              color={matched.includes(i) ? 'teal' : 'violet'}
              onClick={() => {
                if (!matched.includes(i) && !turn.includes(i)) flip(i);
              }}
            >
              {matched.includes(i) || turn.includes(i) ? card : '?'}
            </Button>
          ))}
        </SimpleGrid>
        <Button
          variant="light"
          onClick={() => {
            setCards(deal());
            setMoves(0);
            setMatched([]);
            setTurn([]);
          }}
        >
          {t('store.restart')}
        </Button>
      </Stack>
    </PhoneAppPage>
  );
}
