import { useState, type MouseEvent } from 'react';
import { Icon } from '@iconify/react';
import { useNuiEvent } from '../../../hooks/useNuiEvent';
import { debugData } from '../../../utils/debugData';
import classes from './Island.module.css';
const config = {
    islandZoo: true,
    islandZoo_url: './img/zoo/cat.gif',
    displayCallAlert: 'none',
    callAlertTopValue: -10,
    callAlert: true,
    callAlert_url: './img/app_details/default.png',
};
debugData([
    {
        action: 'islandNotification',
        data: {
            visible: false,
            title: 'Call',
            message: 'John Doe is calling',
        },
    },
]);
function Island() {
    const [notif, setNotif] = useState({
        visible: false,
        title: 'Call',
        message: 'John Doe is calling',
    });
    function handleOpenCallContiner(): void {
        console.log('Clicked OpenCallContainer');
    }
    function handleCallAcceptClick(e: MouseEvent<HTMLDivElement>): void {
        e.stopPropagation();
        console.log('Clicked CallAccept');
    }
    function handleCallCancelClick(e: MouseEvent<HTMLDivElement>): void {
        e.stopPropagation();
        console.log('Clicked CallCancel');
    }
    useNuiEvent('islandNotification', (data) => {
        setNotif({
            visible: true,
            title: data.title,
            message: data.message,
        });
    });
    return (<div className={classes.island}>
      <div className={classes.islandContainer}></div>
      

      {config.islandZoo && (<div className={classes.island_zoo}>
          <img className={classes.island_zoo_img} src={config.islandZoo_url} alt=""/>
        </div>)}
      
      <div className={classes.islandCallAlert} style={{
            transform: `scale(${config.displayCallAlert !== 'none' ? 1 : 0})`,
            top: `${config.callAlertTopValue}px`,
            display: config.displayCallAlert !== 'none' ? 'flex' : 'none',
        }}>
        <div className={classes.islandCallAlertContainer} onClick={handleOpenCallContiner}>
          <img className={classes.phoneCurrentcallImage} src={config.callAlert_url}/>

          <div className={classes.phoneCurrentcallTitle}>{notif.title}</div>
          <div className={classes.phoneCurrentcallContact}>{notif.message}</div>
          <div className={classes.phoneCurrentcallIcon} onClick={handleCallAcceptClick}>
            <Icon icon="solar:phone-rounded-bold" width="0.9rem" height="0.9rem"/>
          </div>
          <div className={classes.phoneCurrentcallCancel} onClick={handleCallCancelClick}>
            <Icon icon="solar:phone-rounded-bold" width="0.9rem" height="0.9rem"/>
          </div>
        </div>
      </div>
      
    </div>);
}
export default Island;
