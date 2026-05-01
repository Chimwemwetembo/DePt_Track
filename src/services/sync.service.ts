import { collection, doc, setDoc, writeBatch, getDocs, query, where, deleteDoc, onSnapshot } from 'firebase/firestore';
import { db as firestore } from './firebase.config';
import { dbService } from './db.service';
import { Network } from '@capacitor/network';

class SyncService {
  private isOnline: boolean = true;
  private currentUserId: string | null = null;
  private unsubscribers: (() => void)[] = [];
  private syncStatus: 'connected' | 'syncing' | 'offline' | 'error' = 'connected';
  private lastSyncTime: string | null = null;
  private statusListeners: ((status: any) => void)[] = [];

  constructor() {
    this.initNetwork();
  }

  onStatusChange(callback: (status: any) => void) {
    this.statusListeners.push(callback);
    return () => {
      this.statusListeners = this.statusListeners.filter(l => l !== callback);
    };
  }

  private notifyStatus() {
    this.statusListeners.forEach(l => l({
      status: this.syncStatus,
      lastSync: this.lastSyncTime,
      userId: this.currentUserId
    }));
  }

  getStatus() {
    return {
      status: this.syncStatus,
      lastSync: this.lastSyncTime,
      userId: this.currentUserId
    };
  }

  private async initNetwork() {
    this.isOnline = navigator.onLine;
    this.syncStatus = this.isOnline ? 'connected' : 'offline';
    this.notifyStatus();
    
    const handleStatusChange = (online: boolean) => {
      this.isOnline = online;
      this.syncStatus = online ? 'connected' : 'offline';
      this.notifyStatus();
      if (this.isOnline && this.currentUserId) {
        this.sync();
        this.setupListeners();
      }
    };

    window.addEventListener('online', () => handleStatusChange(true));
    window.addEventListener('offline', () => handleStatusChange(false));
  }

  async initialize(userId: string) {
    if (!userId) {
      console.error('[Sync] CANNOT INITIALIZE: userId is empty');
      return;
    }
    this.currentUserId = userId;
    console.log('[Sync] Initializing for user:', userId);

    // Initial sync
    if (this.isOnline) {
      this.sync();
      this.setupListeners();
    }
  }

  private setupListeners() {
    if (!this.currentUserId || !this.isOnline) return;
    
    // Clear old listeners
    this.unsubscribers.forEach(unsub => unsub());
    this.unsubscribers = [];

    console.log('[Sync] Setting up simplified real-time snapshot listeners...');

    // 1. Listen for Customers
    const qCust = query(collection(firestore, 'customers'), where('userId', '==', this.currentUserId));
    const unsubCust = onSnapshot(qCust, async (snapshot) => {
      const cloudIds = snapshot.docs.map(doc => doc.id);
      
      // Update/Add everything from cloud
      for (const doc of snapshot.docs) {
        await dbService.importCustomer({ ...doc.data(), id: doc.id }, this.currentUserId!);
      }

      // Remove anything local that's not in cloud (Handle Deletions)
      const localCustomers = await dbService.getCustomers();
      for (const local of localCustomers) {
        if (local.synced === 1 && !cloudIds.includes(local.id)) {
          console.log('[Sync] Removing local customer not found in cloud snapshot:', local.id);
          await dbService.hardDeleteCustomer(local.id);
        }
      }
    }, (err) => console.error('[Sync] Customer snapshot error:', err));
    this.unsubscribers.push(unsubCust);

    // 2. Listen for Transactions
    const qTx = query(collection(firestore, 'transactions'), where('userId', '==', this.currentUserId));
    const unsubTx = onSnapshot(qTx, async (snapshot) => {
      const cloudIds = snapshot.docs.map(doc => doc.id);
      
      // Update/Add everything from cloud
      for (const doc of snapshot.docs) {
        await dbService.importTransaction({ ...doc.data(), id: doc.id }, this.currentUserId!);
      }

      // Remove anything local that's not in cloud (Handle Deletions)
      const localTxs = await dbService.getAllTransactions();
      for (const local of localTxs) {
        if (local.synced === 1 && !cloudIds.includes(local.id)) {
          console.log('[Sync] Removing local transaction not found in cloud snapshot:', local.id);
          await dbService.hardDeleteTransaction(local.id);
        }
      }
    }, (err) => console.error('[Sync] Transaction snapshot error:', err));
    this.unsubscribers.push(unsubTx);
  }

  async sync() {
    if (!this.currentUserId) {
      console.warn('[Sync] Sync requested but currentUserId is NULL. Attempting to recover...');
      const dbUserId = (dbService as any).currentUserId;
      if (dbUserId) {
        this.currentUserId = dbUserId;
      }
    }

    if (!this.isOnline || !this.currentUserId) {
      return;
    }

    try {
      this.syncStatus = 'syncing';
      this.notifyStatus();
      console.log('[Sync] Starting synchronization pulse...');
      
      const deletedCustomers = await dbService.getDeletedCustomers();
      const deletedTransactions = await dbService.getDeletedTransactions();
      
      if (deletedCustomers.length > 0 || deletedTransactions.length > 0) {
        for (const dc of deletedCustomers) {
          await deleteDoc(doc(firestore, 'customers', dc.id));
          await dbService.hardDeleteCustomer(dc.id);
        }
        for (const dt of deletedTransactions) {
          await deleteDoc(doc(firestore, 'transactions', dt.id));
          await dbService.hardDeleteTransaction(dt.id);
        }
        await new Promise(resolve => setTimeout(resolve, 1000));
      }

      const customersCol = collection(firestore, 'customers');
      const qCust = query(customersCol, where('userId', '==', this.currentUserId));
      const snapshotCust = await getDocs(qCust);
      
      const cloudCustomerIds = new Set();
      for (const docSnapshot of snapshotCust.docs) {
        const data = docSnapshot.data();
        cloudCustomerIds.add(data.id);
        const localCust = await dbService.getCustomerById(data.id);
        if (!localCust) {
          await dbService.importCustomer(data, this.currentUserId);
        }
      }

      const transactionsCol = collection(firestore, 'transactions');
      const qTx = query(transactionsCol, where('userId', '==', this.currentUserId));
      const snapshotTx = await getDocs(qTx);
      
      const cloudTxIds = new Set();
      for (const docSnapshot of snapshotTx.docs) {
        const data = docSnapshot.data();
        cloudTxIds.add(data.id);
        await dbService.importTransaction(data, this.currentUserId);
      }

      const batch = writeBatch(firestore);
      let ops = 0;

      const localCustomers = await dbService.getCustomers();
      const syncedCustomerIds: string[] = [];
      for (const cust of localCustomers) {
        if (!cloudCustomerIds.has(cust.id)) {
          const custRef = doc(collection(firestore, 'customers'), cust.id);
          batch.set(custRef, {
            ...cust,
            userId: this.currentUserId,
            synced: 1,
            updatedAt: new Date().toISOString()
          });
          syncedCustomerIds.push(cust.id);
          ops++;
        } else if (cust.synced === 0) {
          syncedCustomerIds.push(cust.id);
        }
      }

      const unsyncedTransactions = await dbService.getUnsyncedTransactions();
      const syncedTxIds: string[] = [];

      for (const tx of unsyncedTransactions) {
        if (!cloudTxIds.has(tx.id)) {
          const txRef = doc(collection(firestore, 'transactions'), tx.id);
          batch.set(txRef, {
            ...tx,
            userId: this.currentUserId,
            synced: 1, 
            updatedAt: new Date().toISOString()
          });
          syncedTxIds.push(tx.id);
          ops++;
        } else {
           syncedTxIds.push(tx.id);
        }
      }

      if (ops > 0) {
        await batch.commit();
      }
      if (syncedTxIds.length > 0) {
        await dbService.markAsSynced(syncedTxIds);
      }
      if (syncedCustomerIds.length > 0) {
        await dbService.markCustomersAsSynced(syncedCustomerIds);
      }
      
      this.lastSyncTime = new Date().toLocaleTimeString();
      this.syncStatus = 'connected';
      this.notifyStatus();
      console.log('[Sync] Success! Pulse complete. Pushed', ops, 'records.');
    } catch (error: any) {
      this.syncStatus = 'error';
      this.notifyStatus();
      console.error('[Sync] ERROR during synchronization:', error);
      if (error.message && error.message.includes('FAILED_PRECONDITION')) {
        console.error('[Sync] CRITICAL: Firestore requires an index. Check browser console for the link.');
      }
    }
  }

  async clearCloudData() {
    if (!this.currentUserId) return;
    try {
      const { getDocs, query, where, collection, writeBatch } = await import('firebase/firestore');
      const transactionsCol = collection(firestore, 'transactions');
      const customersCol = collection(firestore, 'customers');
      
      const qTx = query(transactionsCol, where('userId', '==', this.currentUserId));
      const qCust = query(customersCol, where('userId', '==', this.currentUserId));
      
      const snapshotTx = await getDocs(qTx);
      const snapshotCust = await getDocs(qCust);
      
      const batch = writeBatch(firestore);
      snapshotTx.docs.forEach((doc) => batch.delete(doc.ref));
      snapshotCust.docs.forEach((doc) => batch.delete(doc.ref));
      
      await batch.commit();
      console.log('Cloud data cleared for user');
    } catch (error) {
      console.error('Cloud reset failed', error);
    }
  }

  getConnectivityStatus() {
    return this.isOnline;
  }
}

export const syncService = new SyncService();
