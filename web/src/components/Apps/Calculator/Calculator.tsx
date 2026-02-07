import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { Box, Text } from '@mantine/core';
import { setStatusBarOverride } from '../../../stores/statusBar';
import classes from './Calculator.module.css';

function Calculator() {
  useEffect(() => {
    setStatusBarOverride('light');
    return () => setStatusBarOverride(null);
  }, []);

  const [input, setInput] = useState<string>('0');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const parseNumericValue = (expression: string): number | null => {
    try {
      const numeric = Number(eval(expression));
      return Number.isFinite(numeric) ? numeric : null;
    } catch {
      return null;
    }
  };

  const addToInput = (key: string) => {
    setInput((prev) => {
      if (prev === '0' || prev === 'Error') {
        return key === '.' ? '0.' : key;
      }
      return prev + key;
    });
  };

  const calculateResult = () => {
    const numeric = parseNumericValue(input);
    setInput(numeric === null ? 'Error' : String(numeric));
  };

  const clearInput = () => {
    setInput('0');
  };

  const toggleSign = () => {
    const numeric = parseNumericValue(input);
    setInput(numeric === null ? 'Error' : String(numeric * -1));
  };

  const convertToPercent = () => {
    const numeric = parseNumericValue(input);
    setInput(numeric === null ? 'Error' : String(numeric / 100));
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const sanitized = e.currentTarget.value.replace(/[^0-9+\-*/().]/g, '');
    setInput(sanitized === '' ? '0' : sanitized);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      calculateResult();
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const allowedControlKeys = new Set([
      'Backspace',
      'Delete',
      'Tab',
      'Escape',
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'Home',
      'End',
    ]);

    if (allowedControlKeys.has(e.key)) return;
    if (/^[0-9+\-*/().]$/.test(e.key)) return;

    e.preventDefault();
  };

  return (
    <Box p="sm" h="100%" w="100%" bg="black" pt="xl">
      <Text c="white">Calculator</Text>
      {/* <div className={classes['calculator-app']} onClick={() => inputRef.current?.focus()}> */}
      <div className={classes['calculator-cover']}>
        <form
          className={classes['calculator-input']}
          name="form"
          action=""
          onSubmit={(e) => {
            e.preventDefault();
            calculateResult();
          }}
        >
          <input
            ref={inputRef}
            className={classes['calculator-text']}
            name="text"
            type="text"
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            value={input}
          />
        </form>

        <div className={classes['calculator-buttons']}>
          <div
            className={`${classes['calculator-button']} ${classes['calculator-operator-others']}`}
            onClick={clearInput}
          >
            <span>AC</span>
          </div>
          <div
            className={`${classes['calculator-button']} ${classes['calculator-operator-others']}`}
            onClick={toggleSign}
          >
            <span>+/-</span>
          </div>
          <div
            className={`${classes['calculator-button']} ${classes['calculator-operator-others']}`}
            onClick={convertToPercent}
          >
            <span>%</span>
          </div>
          <div
            className={`${classes['calculator-button']} ${classes['calculator-operator']}`}
            onClick={() => addToInput('/')}
          >
            <span>÷</span>
          </div>

          <div className={classes['calculator-button']} onClick={() => addToInput('7')}>
            <span>7</span>
          </div>
          <div className={classes['calculator-button']} onClick={() => addToInput('8')}>
            <span>8</span>
          </div>
          <div className={classes['calculator-button']} onClick={() => addToInput('9')}>
            <span>9</span>
          </div>
          <div
            className={`${classes['calculator-button']} ${classes['calculator-operator']}`}
            onClick={() => addToInput('*')}
          >
            <span>X</span>
          </div>

          <div className={classes['calculator-button']} onClick={() => addToInput('4')}>
            <span>4</span>
          </div>
          <div className={classes['calculator-button']} onClick={() => addToInput('5')}>
            <span>5</span>
          </div>
          <div className={classes['calculator-button']} onClick={() => addToInput('6')}>
            <span>6</span>
          </div>
          <div
            className={`${classes['calculator-button']} ${classes['calculator-operator']}`}
            onClick={() => addToInput('-')}
          >
            <span>-</span>
          </div>

          <div className={classes['calculator-button']} onClick={() => addToInput('1')}>
            <span>1</span>
          </div>
          <div className={classes['calculator-button']} onClick={() => addToInput('2')}>
            <span>2</span>
          </div>
          <div className={classes['calculator-button']} onClick={() => addToInput('3')}>
            <span>3</span>
          </div>
          <div
            className={`${classes['calculator-button']} ${classes['calculator-operator']}`}
            onClick={() => addToInput('+')}
          >
            <span>+</span>
          </div>

          <div className={classes['calculator-double-button']} onClick={() => addToInput('0')}>
            <span>0</span>
          </div>
          <div className={classes['calculator-button']} onClick={() => addToInput('.')}>
            <span>.</span>
          </div>
          <div
            className={`${classes['calculator-button']} ${classes['calculator-operator']}`}
            onClick={calculateResult}
          >
            <span>=</span>
          </div>
        </div>
      </div>
      {/* </div> */}
    </Box>
  );
}

export default Calculator;
