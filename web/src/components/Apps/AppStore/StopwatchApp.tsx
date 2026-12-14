import { PhoneAppPage } from '../../PhoneAppPage/PhoneAppPage';
import Stopwatch from '../Clock/Stopwatch';
import classes from '../Clock/Clock.module.css';

export default function StopwatchApp() {
  return (
    <PhoneAppPage className={classes.app} scrollable={false} styles={{ root: { paddingTop: 0 } }}>
      <Stopwatch />
    </PhoneAppPage>
  );
}
