import React, { useEffect, useState, useCallback } from 'react';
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
  IonBadge,
  IonNote,
  IonFab,
  IonFabButton,
  useIonViewWillEnter,
  IonGrid,
  IonRow,
  IonCol,
  IonButton,
  useIonAlert
} from '@ionic/react';
import { useParams, useHistory } from 'react-router-dom';
import { Plus, ArrowUpRight, ArrowDownLeft, Calendar, Trash2, Info } from 'lucide-react';
import { dbService } from '../services/db.service';
import { syncService } from '../services/sync.service';
import { Customer, Transaction } from '../types';
import { format } from 'date-fns';
import './CustomerDetail.css';

import { useAppContext } from '../context/AppContext';
import { useIonToast } from '@ionic/react';

const CustomerDetail: React.FC = () => {
  const { isInitialized } = useAppContext();
  const { id } = useParams<{ id: string }>();
  const history = useHistory();
  const [presentAlert] = useIonAlert();
  const [presentToast] = useIonToast();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const loadData = useCallback(async () => {
    if (!id) return;
    const cust = await dbService.getCustomerById(id);
    const txs = await dbService.getTransactions(id);
    setCustomer(cust);
    setTransactions(txs);
  }, [id]);

  useIonViewWillEnter(() => {
    if (isInitialized) {
      loadData();
    }
  });

  useEffect(() => {
    if (isInitialized) {
      loadData();
      const unsubscribe = dbService.subscribe(() => {
        console.log('[CustomerDetail] Data change detected, refreshing...');
        loadData();
      });
      return () => unsubscribe();
    }
  }, [isInitialized, loadData]);

  const calculateBalance = () => {
    return transactions.reduce((acc, tx) => {
      return tx.type === 'debt' ? acc + tx.amount : acc - tx.amount;
    }, 0);
  };

  const handleDeleteCustomer = async () => {
    console.log('Delete button clicked for customer:', id);
    presentAlert({
      header: 'Delete Customer',
      subHeader: 'Permanent Action',
      message: `Are you sure you want to delete this customer? This will remove all associated transactions.`,
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel',
          handler: () => console.log('Delete cancelled')
        },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            console.log('Starting deletion process for:', id);
            try {
              await dbService.deleteCustomer(id!);
              await syncService.sync(); // Push deletion to cloud
              console.log('Deletion successful, redirecting...');
              presentToast({
                message: 'Customer deleted successfully',
                duration: 2000,
                color: 'success',
                position: 'bottom'
              });
              history.push('/customers');
            } catch (error: any) {
              console.error('Delete handler failed:', error);
              presentToast({
                message: 'Delete failed: ' + (error.message || 'Unknown error'),
                duration: 3000,
                color: 'danger'
              });
            }
          },
        },
      ],
    });
  };

  const balance = calculateBalance();

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/customers" />
          </IonButtons>
          <IonTitle>Customer Ledger</IonTitle>
          <IonButtons slot="end">
            <IonButton 
              routerLink={`/add-transaction/${id}`} 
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
            <IonButton 
              color="danger" 
              onClick={handleDeleteCustomer}
              title="Delete customer"
            >
              <Trash2 size={20} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {customer && (
          <div className="customer-info-header animate-fade-in">
            <div className="glass-card profile-card">
              <div className="avatar-large">
                {customer.name.charAt(0).toUpperCase()}
              </div>
              <h2>{customer.name}</h2>
              <p>{customer.phone}</p>
              
              <div className="balance-pill">
                <span className="label">Current Balance</span>
                <span className={`value ${balance > 0 ? 'debt' : 'credit'}`}>
                  {balance > 0 ? `K ${balance.toLocaleString()}` : 'Settled (K 0)'}
                  <small>{balance > 0 ? ' (Owed by Customer)' : balance < 0 ? ' (Credit Balance)' : ' (No Outstanding)'}</small>
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="transaction-history animate-fade-in" style={{ animationDelay: '0.2s' }}>
          <div className="flex-between ion-margin-bottom">
            <h3 className="section-title">Transactions</h3>
            <IonNote>{transactions.length} records</IonNote>
          </div>

          <IonList lines="none" className="tx-list">
            {transactions.length === 0 ? (
              <div className="empty-state">
                <Calendar size={48} color="var(--ion-color-medium)" />
                <p>No transactions yet</p>
              </div>
            ) : (
              transactions.map(tx => (
                <div key={tx.id} className="glass-card tx-item">
                  <div className={`tx-icon ${tx.type}`}>
                    {tx.type === 'debt' ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
                  </div>
                  <div className="tx-details">
                    <div className="flex-between">
                      <span className="tx-type">{tx.type === 'debt' ? 'Goods/Service' : 'Payment'}</span>
                      <span className={`tx-amount ${tx.type}`}>
                        {tx.type === 'debt' ? '+' : '-'} K {tx.amount.toLocaleString()}
                      </span>
                    </div>
                    <p className="tx-desc">{tx.description || 'No description'}</p>
                    <div className="flex-between tx-footer">
                      <span className="tx-date">{format(new Date(tx.createdAt), 'MMM dd, yyyy HH:mm')}</span>
                      <IonBadge color={tx.synced ? 'success' : 'warning'} mode="ios">
                        {tx.synced ? 'Synced' : 'Pending'}
                      </IonBadge>
                    </div>
                  </div>
                </div>
              ))
            )}
          </IonList>
        </div>

      </IonContent>
    </IonPage>
  );
};

export default CustomerDetail;
