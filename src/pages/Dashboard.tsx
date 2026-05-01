import React, { useEffect, useState } from 'react';
import { 
  IonContent, 
  IonHeader, 
  IonPage, 
  IonTitle, 
  IonToolbar, 
  IonGrid, 
  IonRow, 
  IonCol, 
  IonFab, 
  IonFabButton, 
  IonIcon,
  IonRefresher,
  IonRefresherContent,
  RefresherEventDetail,
  IonButtons,
  IonButton,
  useIonAlert,
  useIonRouter
} from '@ionic/react';
import { Plus, Users, User, TrendingUp, TrendingDown, Wallet, RefreshCw, Trash2, LogOut } from 'lucide-react';
import { dbService } from '../services/db.service';
import { syncService } from '../services/sync.service';
import { useAppContext } from '../context/AppContext';
import './Dashboard.css';

const Dashboard: React.FC = () => {
  const { isInitialized, isOnline, sync, logout } = useAppContext();
  const [summary, setSummary] = useState({ totalDebt: 0, totalPayments: 0, totalCustomers: 0 });
  const [storageType, setStorageType] = useState('Checking...');
  const [presentAlert] = useIonAlert();
  const [syncInfo, setSyncInfo] = useState(syncService.getStatus());
  const router = useIonRouter();

  const loadSummary = async () => {
    const data = await dbService.getSummary();
    setSummary(data);
    setStorageType((dbService as any).useFallback ? 'Local Memory' : 'Secure Database');
  };

  useEffect(() => {
    if (isInitialized) {
      loadSummary();
      const unsubscribe = dbService.subscribe(() => {
        console.log('[Dashboard] Data change detected, refreshing...');
        loadSummary();
      });
      
      const unsubSync = syncService.onStatusChange((status) => {
        setSyncInfo(status);
      });

      return () => {
        unsubscribe();
        unsubSync();
      };
    }
  }, [isInitialized]);

  const handleRefresh = async (event?: CustomEvent<RefresherEventDetail>) => {
    await sync();
    await loadSummary();
    if (event) event.detail.complete();
  };

  const handleLogout = async () => {
    presentAlert({
      header: 'Log Out',
      message: 'Are you sure you want to log out? Local data will be cleared for your security.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { 
          text: 'Log Out', 
          role: 'destructive',
          handler: async () => {
            await logout();
            router.push('/login', 'root', 'replace');
          }
        }
      ]
    });
  };

  const handleReset = () => {
    presentAlert({
      header: 'Reset All Data?',
      message: 'This will permanently delete all your cloud and local data. This action cannot be undone.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { 
          text: 'Reset Everything', 
          role: 'destructive',
          handler: async () => {
            await dbService.clearAllData();
            await syncService.clearCloudData();
            window.location.reload();
          }
        }
      ]
    });
  };

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonTitle className="gradient-text">DePt Track</IonTitle>
          <IonButtons slot="end">
            <IonButton 
              routerLink="/add-customer" 
              className="header-add-button"
              style={{ 
                '--background': 'var(--app-gradient-primary)', 
                '--border-radius': '10px',
                '--color': 'white',
                'width': '36px',
                'height': '36px',
                'marginRight': '8px',
                '--box-shadow': '0 4px 10px rgba(124, 77, 255, 0.3)'
              }}
            >
              <Plus size={22} />
            </IonButton>
            <IonButton onClick={() => handleRefresh()}>
              <RefreshCw size={20} color="var(--ion-color-primary)" />
            </IonButton>
            <IonButton routerLink="/profile">
              <User size={20} color="var(--ion-color-primary)" />
            </IonButton>
            <IonButton onClick={handleReset} color="danger">
              <Trash2 size={20} />
            </IonButton>
            <IonButton onClick={handleLogout} color="var(--ion-color-medium)">
              <LogOut size={20} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="ion-padding">
        <IonRefresher slot="fixed" onIonRefresh={handleRefresh}>
          <IonRefresherContent />
        </IonRefresher>

        <div className="dashboard-hero animate-fade-in">
          <div className="glass-card main-balance-card">
            <p className="label">Net Balance</p>
            <h1 className="amount">K {((summary.totalDebt || 0) - (summary.totalPayments || 0)).toLocaleString()}</h1>
            <div className="status-badge">
              <span className="dot"></span>
              {storageType}
            </div>
          </div>

          <div className="glass-card sync-status-card ion-margin-top animate-fade-in" style={{ animationDelay: '0.05s' }}>
            <div className="flex-between">
              <div className="sync-info">
                <p className="label">Cloud Sync</p>
                <div className={`sync-indicator ${syncInfo.status}`}>
                  <span className="dot"></span>
                  <span className="status-text">{syncInfo.status === 'connected' ? 'Connected' : syncInfo.status === 'syncing' ? 'Syncing...' : syncInfo.status === 'error' ? 'Sync Error' : 'Offline'}</span>
                </div>
                <p className="sub-label">Account: {syncInfo.userId?.substring(0, 12)}...</p>
                <p className="sub-label">Last Sync: {syncInfo.lastSync || 'Never'}</p>
              </div>
              <IonButton 
                fill="clear" 
                onClick={() => handleRefresh()}
                disabled={syncInfo.status === 'syncing'}
              >
                <RefreshCw size={24} className={syncInfo.status === 'syncing' ? 'spin' : ''} />
              </IonButton>
            </div>
          </div>
        </div>

        <IonGrid className="stats-grid">
          <IonRow>
            <IonCol size="6">
              <div className="glass-card stat-card animate-fade-in" style={{ animationDelay: '0.1s' }}>
                <div className="icon-box debt">
                  <TrendingUp size={20} color="#ff4d4d" />
                </div>
                <p className="label">Total Debts</p>
                <h3 className="value">K {summary.totalDebt.toLocaleString()}</h3>
              </div>
            </IonCol>
            <IonCol size="6">
              <div className="glass-card stat-card animate-fade-in" style={{ animationDelay: '0.2s' }}>
                <div className="icon-box payment">
                  <TrendingDown size={20} color="#00e676" />
                </div>
                <p className="label">Payments</p>
                <h3 className="value">K {summary.totalPayments.toLocaleString()}</h3>
              </div>
            </IonCol>
          </IonRow>
          <IonRow>
            <IonCol size="12">
              <div className="glass-card stat-card full animate-fade-in" style={{ animationDelay: '0.3s' }}>
                <div className="flex-between">
                  <div>
                    <p className="label">Active Customers</p>
                    <h3 className="value">{summary.totalCustomers}</h3>
                  </div>
                  <div className="icon-box customers">
                    <Users size={24} color="#7c4dff" />
                  </div>
                </div>
              </div>
            </IonCol>
          </IonRow>
        </IonGrid>

        <div className="quick-actions ion-margin-top animate-fade-in" style={{ animationDelay: '0.4s' }}>
          <h2 className="section-title">Quick Actions</h2>
          <IonGrid>
            <IonRow>
              <IonCol size="6">
                <div className="action-btn" onClick={() => window.location.href = '/add-customer'}>
                  <div className="btn-inner">
                    <Users size={24} />
                    <span>Add Customer</span>
                  </div>
                </div>
              </IonCol>
              <IonCol size="6">
                <div className="action-btn" onClick={() => window.location.href = '/customers'}>
                  <div className="btn-inner">
                    <Wallet size={24} />
                    <span>View Ledger</span>
                  </div>
                </div>
              </IonCol>
            </IonRow>
          </IonGrid>
        </div>

      </IonContent>
    </IonPage>
  );
};

export default Dashboard;
