import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { getCdnAssetUrl } from '../../utils/cdn';

const Phone = lazy(() => import('./Phone/Phone'));
const Message = lazy(() => import('./Message/Message'));
const Calculator = lazy(() => import('./Calculator/Calculator'));
const Camera = lazy(() => import('./Camera/Camera'));
const Settings = lazy(() => import('./Settings/Settings'));
const AppStore = lazy(() => import('./AppStore/AppStore'));
const Valet = lazy(() => import('./Valet/Valet'));
const Banking = lazy(() => import('./Banking/Banking'));
const Socials = lazy(() => import('./Socials/Socials'))
const Photos = lazy(() => import('./Photos/Photos'))
export type AppId = string;
type AppComponent = LazyExoticComponent<ComponentType<any>>;

export type AppMeta = {
  id: AppId;
  name: string;
  icon: string;
  component: AppComponent;
};

export const APP_LIST: AppMeta[] = [
  {
    id: 'phone',
    name: 'Phone',
    icon: './img/apps/phone.png',
    component: Phone,
  },
  {
    id: 'message',
    name: 'Message',
    icon: './img/apps/messages.png',
    component: Message,
  },
  {
    id: 'calculator',
    name: 'Calculator',
    icon: './img/apps/calculator.png',
    component: Calculator,
  },
  {
    id: 'camera',
    name: 'Camera',
    icon: getCdnAssetUrl('./img/apps/camera.png'),
    component: Camera,
  },
  {
    id: 'settings',
    name: 'Settings',
    icon: './img/apps/settings.png',
    component: Settings,
  },
  {
    id: 'appstore',
    name: 'App Store',
    icon: './img/apps/appstore.png',
    component: AppStore,
  },
  {
    id: 'valet',
    name: 'Valet',
    icon: './img/apps/garages.png',
    component: Valet,
  },
  {
    id: 'banking',
    name: 'Banking',
    icon: './img/apps/bank.png',
    component: Banking,
  },
  {
    id: 'socials',
    name: 'Socials',
    icon: './img/apps/socials.png',
    component: Socials, 
  },
  {
    id:'photos',
    name: 'Photos',
    icon: './img/apps/gallery.png',
    component: Photos,
  }
];
