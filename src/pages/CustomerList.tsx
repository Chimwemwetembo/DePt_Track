import React, { useEffect, useState } from 'react';
import { 
  IonContent, 
  IonHeader, 
  IonPage, 
  IonTitle, 
  IonToolbar, 
  IonSearchbar, 
  IonList, 
  IonItem, 
  IonLabel, 
  IonBadge,
  IonNote,
  IonButtons,
  IonButton,
  IonBackButton,
  IonFab,
  IonFabButton,
  IonRefresher,
  IonRefresherContent
} from '@ionic/react';
import { Plus, User, ChevronRight } from 'lucide-react';
import { dbService } from '../services/db.service';
import { Customer } from '../types';
import './CustomerList.css';

import { useAppContext } from '../context/AppContext';

const CustomerList: React.FC = () => {
  const { isInitialized, sync } = useAppContext();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchText, setSearchText] = useState('');

  const loadCustomers = async () => {
    const data = await dbService.getCustomers();
    setCustomers(data);
  };

  useEffect(() => {
    if (isInitialized) {
      sync().then(() => loadCustomers());
      const unsubscribe = dbService.subscribe(() => {
        console.log('[CustomerList] Data change detected, refreshing...');
        loadCustomers();
      });
      return () => unsubscribe();
    }
  }, [isInitialized, sync]);

  const handleRefresh = async (event: any) => {
    await sync();
    await loadCustomers();
    event.detail.complete();
  };

  const filteredCustomers = customers.filter(c => 
    c.name.toLowerCase().includes(searchText.toLowerCase()) || 
    c.phone.includes(searchText)
  );

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/dashboard" />
          </IonButtons>
          <IonTitle>Customers</IonTitle>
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
          </IonButtons>
        </IonToolbar>
        <IonToolbar>
          <IonSearchbar 
            value={searchText} 
            onIonInput={e => setSearchText(e.detail.value!)}
            placeholder="Search name or phone"
            className="custom-searchbar"
          />
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonRefresher slot="fixed" onIonRefresh={handleRefresh}>
          <IonRefresherContent />
        </IonRefresher>
        <IonList lines="none" className="customer-list animate-fade-in">
          {filteredCustomers.length === 0 ? (
            <div className="empty-state">
              <User size={48} color="var(--ion-color-medium)" />
              <p>No customers found</p>
            </div>
          ) : (
            filteredCustomers.map(customer => (
              <IonItem 
                key={customer.id} 
                routerLink={`/customer/${customer.id}`}
                className="glass-card customer-item"
              >
                <div className="customer-avatar" slot="start">
                  {customer.name.charAt(0).toUpperCase()}
                </div>
                <IonLabel>
                  <h2>{customer.name}</h2>
                  <p>{customer.phone}</p>
                </IonLabel>
                <div slot="end" className="balance-info">
                  {customer.balance && customer.balance > 0 ? (
                    <IonBadge color="danger">Owes K {customer.balance.toLocaleString()}</IonBadge>
                  ) : (
                    <IonBadge color="success">Paid / Settled</IonBadge>
                  )}
                  <ChevronRight size={16} color="var(--ion-color-medium)" />
                </div>
              </IonItem>
            ))
          )}
        </IonList>

      </IonContent>
    </IonPage>
  );
};

export default CustomerList;
