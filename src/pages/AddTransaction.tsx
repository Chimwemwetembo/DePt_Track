import React, { useState, useEffect } from 'react';
import { 
  IonContent, 
  IonHeader, 
  IonPage, 
  IonTitle, 
  IonToolbar, 
  IonButtons, 
  IonBackButton, 
  IonItem, 
  IonLabel, 
  IonInput, 
  IonButton,
  IonSegment,
  IonSegmentButton,
  useIonRouter,
  useIonToast,
  IonTextarea
} from '@ionic/react';
import { useParams } from 'react-router-dom';
import { dbService } from '../services/db.service';
import { Customer } from '../types';
import { DollarSign, FileText, Check } from 'lucide-react';
import './AddTransaction.css';

import { useAppContext } from '../context/AppContext';

const AddTransaction: React.FC = () => {
  const { isInitialized } = useAppContext();
  const { customerId } = useParams<{ customerId: string }>();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [type, setType] = useState<'debt' | 'payment'>('debt');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  
  const router = useIonRouter();
  const [present] = useIonToast();

  useEffect(() => {
    const loadCustomer = async () => {
      const data = await dbService.getCustomerById(customerId);
      setCustomer(data);
    };
    if (isInitialized) {
      loadCustomer();
    }
  }, [customerId, isInitialized]);

  const handleSave = async () => {
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      present({
        message: 'Please enter a valid amount',
        duration: 2000,
        color: 'danger'
      });
      return;
    }

    setLoading(true);
    try {
      await dbService.addTransaction(customerId, type, Number(amount), description);
      present({
        message: 'Transaction recorded',
        duration: 2000,
        color: 'success'
      });
      router.goBack();
    } catch (error) {
      present({
        message: 'Error recording transaction',
        duration: 2000,
        color: 'danger'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton />
          </IonButtons>
          <IonTitle>New Transaction</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="form-container animate-fade-in">
          <div className="glass-card form-card">
            <div className="customer-context">
              <p>Recording for</p>
              <h3>{customer?.name}</h3>
            </div>

            <IonSegment 
              value={type} 
              onIonChange={e => setType(e.detail.value as any)}
              className="custom-segment"
            >
              <IonSegmentButton value="debt">
                <IonLabel>Debt (Owed)</IonLabel>
              </IonSegmentButton>
              <IonSegmentButton value="payment">
                <IonLabel>Payment</IonLabel>
              </IonSegmentButton>
            </IonSegment>

            <IonItem mode="md" className="custom-input ion-margin-top">
              <div slot="start" className="input-icon">
                <DollarSign size={20} />
              </div>
              <IonLabel position="stacked">Amount (K)</IonLabel>
              <IonInput 
                type="number"
                value={amount} 
                onIonInput={e => setAmount(e.detail.value!)} 
                placeholder="0.00"
              />
            </IonItem>

            <IonItem mode="md" className="custom-input ion-margin-top">
              <div slot="start" className="input-icon">
                <FileText size={20} />
              </div>
              <IonLabel position="stacked">Description / Item</IonLabel>
              <IonTextarea 
                value={description} 
                onIonInput={e => setDescription(e.detail.value!)} 
                placeholder="What was this for?"
                rows={3}
              />
            </IonItem>

            <IonButton 
              expand="block" 
              className={`save-button ion-margin-top ${type}`}
              onClick={handleSave}
              disabled={loading}
            >
              {loading ? 'Processing...' : `Record ${type === 'debt' ? 'Debt' : 'Payment'}`}
              <span slot="end"><Check size={20} /></span>
            </IonButton>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default AddTransaction;
