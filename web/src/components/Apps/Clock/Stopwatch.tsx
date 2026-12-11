import { useEffect, useState } from 'react';
import { useLocales } from '../../../providers/LocaleProvider';
import {
  lapStopwatch,
  resetStopwatch,
  startStopwatch,
  stopStopwatch,
  stopwatchElapsed,
  useClock,
} from '../../../stores/clock';
import { PhoneScrollArea } from '../../PhoneAppPage/PhoneScrollArea';
import { ClockHead, RoundButton, stopwatchText } from './parts';
import classes from './Clock.module.css';

const TICKS = Array.from({ length: 60 }, (_, i) => i);
const NUMBERS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];

/** A re-render every animation frame while `on`. */
function useFrame(on: boolean) {
  const [, setFrame] = useState(0);
  useEffect(() => {
    if (!on) return;
    let id = requestAnimationFrame(function step() {
      setFrame((n) => n + 1);
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [on]);
}

/** codem's stopwatch: an analogue dial over the digits, Lap/Reset and Start/Stop, the lap list. */
export default function Stopwatch() {
  const { t } = useLocales();
  const { stopwatch } = useClock();
  const running = stopwatch.startedAt !== null;
  useFrame(running);

  const total = stopwatchElapsed(stopwatch);
  const { laps } = stopwatch;
  const current = total - laps.reduce((sum, lap) => sum + lap, 0);
  const ranked = laps.length >= 2;
  const best = ranked ? Math.min(...laps) : -1;
  const worst = ranked ? Math.max(...laps) : -1;
  const hand = (ms: number) => `rotate(${((ms % 60000) / 60000) * 360} 150 150)`;

  return (
    <>
      <PhoneScrollArea className={classes.scroll} classNames={{ viewport: classes.viewport }}>
        <div className={classes.dial}>
          <svg className={classes.dialFace} viewBox="0 0 300 300" aria-hidden="true">
            {TICKS.map((i) => (
              <line
                key={i}
                className={classes.tick}
                data-major={i % 5 === 0 || undefined}
                transform={`rotate(${i * 6} 150 150)`}
                x1="150"
                x2="150"
                y1="8"
                y2={i % 5 === 0 ? 26 : 18}
              />
            ))}
            {NUMBERS.map((n) => {
              const rad = ((n % 60) * 6 * Math.PI) / 180;
              return (
                <text
                  key={n}
                  className={classes.dialNum}
                  x={150 + Math.sin(rad) * 104}
                  y={150 - Math.cos(rad) * 104 + 5}
                >
                  {n}
                </text>
              );
            })}
            {laps.length > 0 && (
              <line
                className={classes.hand}
                data-lap
                transform={hand(current)}
                x1="150"
                x2="150"
                y1="150"
                y2="22"
              />
            )}
            <line
              className={classes.hand}
              transform={hand(total)}
              x1="150"
              x2="150"
              y1="172"
              y2="10"
            />
            <circle className={classes.pin} cx="150" cy="150" r="5" />
          </svg>
          <div className={classes.digits}>{stopwatchText(total)}</div>
        </div>

        <div className={classes.actions}>
          {running ? (
            <RoundButton tone="gray" onClick={lapStopwatch}>
              {t('clock.lap')}
            </RoundButton>
          ) : (
            <RoundButton tone="gray" disabled={total === 0} onClick={resetStopwatch}>
              {t(total > 0 ? 'common.reset' : 'clock.lap')}
            </RoundButton>
          )}
          {running ? (
            <RoundButton tone="red" onClick={stopStopwatch}>
              {t('clock.stop')}
            </RoundButton>
          ) : (
            <RoundButton tone="green" onClick={startStopwatch}>
              {t('clock.start')}
            </RoundButton>
          )}
        </div>

        <div className={classes.laps}>
          {total > 0 ? (
            <>
              <div className={classes.lap}>
                <span>{t('clock.lapNumber', { count: laps.length + 1 })}</span>
                <span>{stopwatchText(current)}</span>
              </div>
              {laps
                .map((lap, index) => ({ lap, index }))
                .reverse()
                .map(({ lap, index }) => (
                  <div
                    key={index}
                    className={classes.lap}
                    data-rank={lap === best ? 'best' : lap === worst ? 'worst' : undefined}
                  >
                    <span>{t('clock.lapNumber', { count: index + 1 })}</span>
                    <span>{stopwatchText(lap)}</span>
                  </div>
                ))}
            </>
          ) : (
            <p className={classes.lapsEmpty}>{t('clock.noLaps')}</p>
          )}
        </div>
      </PhoneScrollArea>
      <ClockHead title={t('clock.stopwatch')} />
    </>
  );
}
