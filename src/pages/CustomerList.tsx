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
  IonBackButton,
  IonFab,
  IonFabButton
} from '@ionic/react';
import { Plus, User, ChevronRight } from 'lucide-react';
import { dbService } from '../services/db.service';
import { Customer } from '../types';
import './CustomerList.css';

import { useAppContext } from '../context/AppContext';

const CustomerList: React.FC = () => {
  const { isInitialized } = useAppContext();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchText, setSearchText] = useState('');

  const loadCustomers = async () => {
    const data = await dbService.getCustomers();
    setCustomers(data);
  };

  useEffect(() => {
    if (isInitialized) {
      loadCustomers();
    }
  }, [isInitialized]);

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

        <IonFab vertical="bottom" horizontal="end" slot="fixed">
          <IonFabButton className="fab-button-custom" routerLink="/add-customer">
            <Plus size={28} color="white" />
          </IonFabButton>
        </IonFab>
      </IonContent>
    </IonPage>
  );
};

export default CustomerList;
