import React, { useEffect, useState } from 'react';
import {
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonList,
  IonItem,
  IonLabel,
  IonIcon,
  IonButton,
  IonGrid,
  IonRow,
  IonCol,
  IonCard,
  IonCardContent,
  IonAvatar,
  IonSpinner
} from '@ionic/react';
import { User, Mail, Calendar, Shield, LogOut, TrendingUp, TrendingDown, Users } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { dbService } from '../services/db.service';
import './Dashboard.css';

const Profile: React.FC = () => {
  const { currentUser, logout } = useAppContext();
  const [summary, setSummary] = useState({ totalDebt: 0, totalPayments: 0, totalCustomers: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      const data = await dbService.getSummary();
      setSummary(data);
      setLoading(false);
    };
    loadData();
  }, []);

  const handleLogout = async () => {
    await logout();
    window.location.href = '/login';
  };

  if (!currentUser) return null;

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/dashboard" />
          </IonButtons>
          <IonTitle>My Profile</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        <div className="profile-header animate-fade-in">
          <div className="profile-avatar-container">
            <div className="profile-avatar-glow"></div>
            <IonAvatar className="profile-avatar">
              <div className="avatar-initials">
                {currentUser.displayName ? currentUser.displayName.charAt(0).toUpperCase() : currentUser.email?.charAt(0).toUpperCase()}
              </div>
            </IonAvatar>
          </div>
          <h2 className="profile-name">{currentUser.displayName || 'Account Holder'}</h2>
          <p className="profile-email">{currentUser.email}</p>
        </div>

        <IonGrid className="profile-stats-grid animate-fade-in" style={{ animationDelay: '0.1s' }}>
          <IonRow>
            <IonCol size="4">
              <div className="stat-pill">
                <Users size={16} />
                <span>{summary.totalCustomers}</span>
                <label>Customers</label>
              </div>
            </IonCol>
            <IonCol size="4">
              <div className="stat-pill debt">
                <TrendingUp size={16} />
                <span>K {summary.totalDebt.toLocaleString()}</span>
                <label>Debt</label>
              </div>
            </IonCol>
            <IonCol size="4">
              <div className="stat-pill payment">
                <TrendingDown size={16} />
                <span>K {summary.totalPayments.toLocaleString()}</span>
                <label>Paid</label>
              </div>
            </IonCol>
          </IonRow>
        </IonGrid>

        <div className="profile-menu animate-fade-in" style={{ animationDelay: '0.2s' }}>
          <h3 className="menu-title">Account Settings</h3>
          <IonList lines="none" className="glass-list">
            <IonItem className="glass-item">
              <div slot="start">
                <User size={20} color="var(--ion-color-primary)" />
              </div>
              <IonLabel>
                <h2>Full Name</h2>
                <p>{currentUser.displayName || 'Not set'}</p>
              </IonLabel>
            </IonItem>
            <IonItem className="glass-item">
              <div slot="start">
                <Mail size={20} color="var(--ion-color-primary)" />
              </div>
              <IonLabel>
                <h2>Email</h2>
                <p>{currentUser.email}</p>
              </IonLabel>
            </IonItem>
            <IonItem className="glass-item">
              <div slot="start">
                <Calendar size={20} color="var(--ion-color-primary)" />
              </div>
              <IonLabel>
                <h2>Joined</h2>
                <p>{currentUser.metadata.creationTime ? new Date(currentUser.metadata.creationTime).toLocaleDateString() : 'N/A'}</p>
              </IonLabel>
            </IonItem>
            <IonItem className="glass-item">
              <div slot="start">
                <Shield size={20} color="var(--ion-color-primary)" />
              </div>
              <IonLabel>
                <h2>Privacy & Security</h2>
                <p>Data isolation active</p>
              </IonLabel>
            </IonItem>
          </IonList>

          <IonButton 
            expand="block" 
            color="danger" 
            fill="clear" 
            className="logout-btn ion-margin-top"
            onClick={handleLogout}
          >
            <LogOut size={20} style={{ marginRight: '8px' }} />
            Log Out Securely
          </IonButton>
        </div>

        <div className="app-info ion-text-center animate-fade-in" style={{ animationDelay: '0.3s' }}>
          <p>DePt Track v0.0.1</p>
          <p className="ion-text-uppercase">Offline-First Ledger System</p>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Profile;
