import React, { useEffect } from 'react';
import PhoneLayout from './components/Layout/PhoneLayout';
import { hydrateWallpaperFromLua } from './stores/wallpaper';

const App: React.FC = () => {
  useEffect(() => {
    void hydrateWallpaperFromLua();
  }, []);
  return <PhoneLayout></PhoneLayout>;
};

export default App;
