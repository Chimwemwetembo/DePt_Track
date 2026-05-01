import React, { useState } from 'react';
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
  IonIcon,
  useIonRouter,
  useIonToast
} from '@ionic/react';
import { User, Phone, Check } from 'lucide-react';
import { dbService } from '../services/db.service';
import { syncService } from '../services/sync.service';
import './AddCustomer.css';
import { useAppContext } from '../context/AppContext';

const AddCustomer: React.FC = () => {
  const { isInitialized } = useAppContext();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useIonRouter();
  const [present] = useIonToast();

  const handleSave = async () => {
    if (!name.trim()) {
      present({
        message: 'Please enter a customer name',
        duration: 2000,
        color: 'danger'
      });
      return;
    }

    setLoading(true);
    try {
      await dbService.addCustomer(name, phone);
      present({
        message: 'Customer added successfully',
        duration: 2000,
        color: 'success'
      });
      syncService.sync(); // Trigger sync in background
      router.push('/customers', 'root');
    } catch (error: any) {
      console.error('Customer creation error:', error);
      present({
        message: `Error: ${error.message || 'Unknown error'}`,
        duration: 3000,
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
            <IonBackButton defaultHref="/customers" />
          </IonButtons>
          <IonTitle>Add Customer</IonTitle>
          <IonButtons slot="end">
            <IonButton 
              onClick={handleSave} 
              disabled={loading || !isInitialized}
              style={{ 
                '--background': 'var(--app-gradient-primary)', 
                '--border-radius': '10px',
                '--color': 'white',
                'width': '36px',
                'height': '36px',
                '--box-shadow': '0 4px 10px rgba(124, 77, 255, 0.3)'
              }}
            >
              <Check size={22} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="form-container animate-fade-in">
          <div className="glass-card form-card">
            <IonItem mode="md" className="custom-input">
              <div slot="start" className="input-icon">
                <User size={20} />
              </div>
              <IonLabel position="stacked">Full Name</IonLabel>
              <IonInput 
                value={name} 
                onIonInput={e => setName(e.detail.value!)} 
                placeholder="Enter customer name"
              />
            </IonItem>

            <IonItem mode="md" className="custom-input ion-margin-top">
              <div slot="start" className="input-icon">
                <Phone size={20} />
              </div>
              <IonLabel position="stacked">Phone Number</IonLabel>
              <IonInput 
                type="tel"
                value={phone} 
                onIonInput={e => setPhone(e.detail.value!)} 
                placeholder="Enter phone number"
              />
            </IonItem>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default AddCustomer;
