import { useEffect, useState } from 'react';
import { getStatusBarStyle, StatusBarStyle, subscribeStatusBar } from '../stores/statusBar';

export const useStatusBarStyle = (): StatusBarStyle => {
  const [style, setStyle] = useState<StatusBarStyle>(getStatusBarStyle());

  useEffect(() => {
    const unsubscribe = subscribeStatusBar(setStyle);
    return () => {
      unsubscribe();
    };
  }, []);

  return style;
};
