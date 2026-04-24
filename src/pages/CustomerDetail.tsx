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
import { Plus, ArrowUpRight, ArrowDownLeft, Calendar, Trash2 } from 'lucide-react';
import { dbService } from '../services/db.service';
import { Customer, Transaction } from '../types';
import { format } from 'date-fns';
import './CustomerDetail.css';

import { useAppContext } from '../context/AppContext';

const CustomerDetail: React.FC = () => {
  const { isInitialized } = useAppContext();
  const { id } = useParams<{ id: string }>();
  const history = useHistory();
  const [presentAlert] = useIonAlert();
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
    }
  }, [isInitialized, loadData]);

  const calculateBalance = () => {
    return transactions.reduce((acc, tx) => {
      return tx.type === 'debt' ? acc + tx.amount : acc - tx.amount;
    }, 0);
  };

  const handleDeleteCustomer = async () => {
    presentAlert({
      header: 'Delete Customer',
      message: `Are you sure you want to delete ${customer?.name}? This will remove all transactions associated with this customer.`,
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel',
        },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            try {
              await dbService.deleteCustomer(id!);
              history.push('/customers');
            } catch (error) {
              console.error('Error deleting customer:', error);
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

        <IonFab vertical="bottom" horizontal="end" slot="fixed">
          <IonFabButton className="fab-button-custom" routerLink={`/add-transaction/${id}`}>
            <Plus size={28} color="white" />
          </IonFabButton>
        </IonFab>
      </IonContent>
    </IonPage>
  );
};

export default CustomerDetail;
