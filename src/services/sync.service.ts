import { Network } from '@capacitor/network';
import { dbService } from './db.service';
import { db as firestore } from './firebase.config';
import { collection, doc, setDoc, writeBatch } from 'firebase/firestore';

class SyncService {
  private isOnline: boolean = true;
  private currentUserId: string | null = null;

  async initialize(userId: string) {
    this.currentUserId = userId;
    const status = await Network.getStatus();
    this.isOnline = status.connected;

    Network.addListener('networkStatusChange', status => {
      this.isOnline = status.connected;
      if (this.isOnline) {
        this.sync();
      }
    });

    // Initial sync check
    if (this.isOnline) {
      try {
        await this.sync();
      } catch (err) {
        console.warn('Initial sync failed:', err);
      }
    }
  }

  async sync() {
    if (!this.isOnline || !this.currentUserId) return;

    try {
      console.log('Starting sync for user', this.currentUserId);
      const { getDocs, query, collection: fireCollection, where, setDoc } = await import('firebase/firestore');
      
      // --- 1. Fetch Cloud Data ---
      const customersCol = fireCollection(firestore, 'customers');
      const qCust = query(customersCol, where('userId', '==', this.currentUserId));
      const snapshotCust = await getDocs(qCust);
      
      const cloudCustomerIds = new Set();
      for (const docSnapshot of snapshotCust.docs) {
        const data = docSnapshot.data();
        cloudCustomerIds.add(data.id);
        
        // Save customer locally if not exists
        const cust = await dbService.getCustomerById(data.id);
        if (!cust) {
          await dbService.importCustomer(data);
        }
      }

      const transactionsCol = fireCollection(firestore, 'transactions');
      const qTx = query(transactionsCol, where('userId', '==', this.currentUserId));
      const snapshotTx = await getDocs(qTx);
      
      const cloudTxIds = new Set();
      for (const docSnapshot of snapshotTx.docs) {
        const data = docSnapshot.data();
        cloudTxIds.add(data.id);
        
        // Save transaction locally if not exists
        await dbService.importTransaction(data);
      }

      // --- 2. Push Local Data ---
      const batch = writeBatch(firestore);
      let operations = 0;

      // Push Unsynced Customers (wait, we need to track if customers are synced!)
      // To simplify, we can just push ALL local customers that aren't in the cloud.
      const localCustomers = await dbService.getCustomers();
      for (const cust of localCustomers) {
        if (!cloudCustomerIds.has(cust.id)) {
          const custRef = doc(fireCollection(firestore, 'customers'), cust.id);
          batch.set(custRef, {
            ...cust,
            userId: this.currentUserId,
            updatedAt: new Date().toISOString()
          });
          operations++;
        }
      }

      const unsyncedTransactions = await dbService.getUnsyncedTransactions();
      const syncedTxIds: string[] = [];

      for (const tx of unsyncedTransactions) {
        if (!cloudTxIds.has(tx.id)) {
          const txRef = doc(fireCollection(firestore, 'transactions'), tx.id);
          batch.set(txRef, {
            ...tx,
            userId: this.currentUserId,
            synced: 1, 
            updatedAt: new Date().toISOString()
          });
          syncedTxIds.push(tx.id);
          operations++;
        } else {
           // Already in cloud, just mark synced
           syncedTxIds.push(tx.id);
        }
      }

      if (operations > 0) {
        await batch.commit();
      }
      if (syncedTxIds.length > 0) {
        await dbService.markAsSynced(syncedTxIds);
      }
      
      console.log(`Sync complete. Pushed ${operations} records.`);
    } catch (error) {
      console.error('Sync failed', error);
    }
  }

  async clearCloudData() {
    if (!this.isOnline || !this.currentUserId) return;
    try {
      const { getDocs, deleteDoc, query, where } = await import('firebase/firestore');
      const transactionsCol = collection(firestore, 'transactions');
      const q = query(transactionsCol, where('userId', '==', this.currentUserId));
      const snapshot = await getDocs(q);
      
      const batch = writeBatch(firestore);
      snapshot.docs.forEach((doc) => {
        batch.delete(doc.ref);
      });
      
      await batch.commit();
      console.log('Cloud transactions cleared for user');
    } catch (error) {
      console.error('Cloud reset failed', error);
    }
  }

  getConnectivityStatus() {
    return this.isOnline;
  }
}

export const syncService = new SyncService();
