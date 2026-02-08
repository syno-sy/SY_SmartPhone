import AppStore from './AppStore/AppStore';
import Banking from './Banking/Banking';
import Calculator from './Calculator/Calculator';
import Camera from './Camera/Camera';
import Message from './Message/Message';
import Phone from './Phone/Phone';
import Settings from './Settings/Settings';
import Valet from './Valet/Valet';
export type AppId = string;
export type AppMeta = {
    id: AppId;
    name: string;
    icon: string;
    component: React.ComponentType;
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
        icon: './img/apps/camera.png',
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
    }
];
