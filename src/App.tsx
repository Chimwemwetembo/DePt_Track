import { Redirect, Route } from 'react-router-dom';
import { IonApp, IonRouterOutlet, setupIonicReact, IonSpinner, IonPage } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import Home from './pages/Home';
import Dashboard from './pages/Dashboard';
import CustomerList from './pages/CustomerList';
import CustomerDetail from './pages/CustomerDetail';
import AddCustomer from './pages/AddCustomer';
import AddTransaction from './pages/AddTransaction';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Profile from './pages/Profile';
import { AppProvider, useAppContext } from './context/AppContext';

/* Core CSS required for Ionic components to work properly */
import '@ionic/react/css/core.css';

/* Basic CSS for apps built with Ionic */
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';

/* Optional CSS utils that can be commented out */
import '@ionic/react/css/padding.css';
import '@ionic/react/css/float-elements.css';
import '@ionic/react/css/text-alignment.css';
import '@ionic/react/css/text-transformation.css';
import '@ionic/react/css/flex-utils.css';
import '@ionic/react/css/display.css';

/**
 * Ionic Dark Mode
 * -----------------------------------------------------
 * For more info, please see:
 * https://ionicframework.com/docs/theming/dark-mode
 */

/* import '@ionic/react/css/palettes/dark.always.css'; */
/* import '@ionic/react/css/palettes/dark.class.css'; */
import '@ionic/react/css/palettes/dark.system.css';

/* Theme variables */
import './theme/variables.css';

setupIonicReact();

const ProtectedRoutes: React.FC = () => {
  const { currentUser, authLoading } = useAppContext();

  if (authLoading) {
    return (
      <IonPage style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <IonSpinner name="crescent" />
      </IonPage>
    );
  }

  return (
    <IonReactRouter>
      <IonRouterOutlet>
        {/* Auth Routes */}
        <Route exact path="/login">
          {currentUser ? <Redirect to="/dashboard" /> : <Login />}
        </Route>
        <Route exact path="/signup">
          {currentUser ? <Redirect to="/dashboard" /> : <Signup />}
        </Route>

        {/* Protected Routes */}
        <Route exact path="/dashboard">
          {currentUser ? <Dashboard /> : <Redirect to="/login" />}
        </Route>
        <Route exact path="/customers">
          {currentUser ? <CustomerList /> : <Redirect to="/login" />}
        </Route>
        <Route exact path="/customer/:id">
          {currentUser ? <CustomerDetail /> : <Redirect to="/login" />}
        </Route>
        <Route exact path="/add-customer">
          {currentUser ? <AddCustomer /> : <Redirect to="/login" />}
        </Route>
        <Route exact path="/add-transaction/:customerId">
          {currentUser ? <AddTransaction /> : <Redirect to="/login" />}
        </Route>
        <Route exact path="/profile">
          {currentUser ? <Profile /> : <Redirect to="/login" />}
        </Route>
        
        <Route exact path="/">
          <Redirect to={currentUser ? "/dashboard" : "/login"} />
        </Route>
      </IonRouterOutlet>
    </IonReactRouter>
  );
};

const App: React.FC = () => (
  <IonApp>
    <AppProvider>
      <ProtectedRoutes />
    </AppProvider>
  </IonApp>
);

export default App;
