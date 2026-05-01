import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import { Capacitor } from '@capacitor/core';
import { v4 as uuidv4 } from 'uuid';
import { Customer, Transaction } from '../types';

class DatabaseService {
  private sqlite: SQLiteConnection = new SQLiteConnection(CapacitorSQLite);
  private db: SQLiteDBConnection | null = null;
  private dbName: string = 'customer_manager_db_v2';
  private useFallback: boolean = false;
  private currentUserId: string | null = null;

  private isInitializing: boolean = false;
  private isInitialized: boolean = false;
  private listeners: (() => void)[] = [];

  subscribe(callback: () => void) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  private notify() {
    this.listeners.forEach(l => l());
  }

  async initialize(userId: string) {
    this.currentUserId = userId;
    if (this.isInitialized) return;
    
    // Prevent concurrent initialization calls (e.g., from React StrictMode)
    if (this.isInitializing) {
      while (this.isInitializing) {
        await new Promise(r => setTimeout(r, 100));
      }
      return;
    }

    this.isInitializing = true;
    console.log('DatabaseService initialize started for user:', userId);
    const platform = Capacitor.getPlatform();
    
    try {
      // Check if connection already exists
      const isConn = await this.sqlite.isConnection(this.dbName, false);
      if (isConn.result) {
        this.db = await this.sqlite.retrieveConnection(this.dbName, false);
      }

      if (platform !== 'web') {
        if (!this.db) {
          this.db = await this.sqlite.createConnection(this.dbName, false, 'no-encryption', 1, false);
        }
        await this.db.open();
        await this.createTables();
        this.isInitialized = true;
        return;
      }

      // Web logic
      console.log('Initializing Web SQLite...');
      await customElements.whenDefined('jeep-sqlite');
      await Promise.race([
        this.sqlite.initWebStore(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Database Timeout')), 10000))
      ]);
      
      if (!this.db) {
        this.db = await this.sqlite.createConnection(this.dbName, false, 'no-encryption', 1, false);
      }
      await this.db.open();
      await this.createTables();
      console.log('--- STORAGE: SQLite Active ---');
      this.isInitialized = true;
    } catch (error) {
      console.warn('--- STORAGE: Falling back to LocalStorage ---', error);
      this.useFallback = true;
      this.initFallback();
    } finally {
      this.isInitializing = false;
    }
  }

  private initFallback() {
    if (!localStorage.getItem('customers')) localStorage.setItem('customers', JSON.stringify([]));
    if (!localStorage.getItem('transactions')) localStorage.setItem('transactions', JSON.stringify([]));
  }

  private async createTables() {
    if (!this.db) return;
    const customersTable = `CREATE TABLE IF NOT EXISTS customers (id TEXT PRIMARY KEY, userId TEXT, name TEXT, phone TEXT, createdAt TEXT, synced INTEGER DEFAULT 0, deleted INTEGER DEFAULT 0);`;
    const transactionsTable = `CREATE TABLE IF NOT EXISTS transactions (id TEXT PRIMARY KEY, userId TEXT, customerId TEXT, type TEXT, amount REAL, description TEXT, createdAt TEXT, synced INTEGER DEFAULT 0, deleted INTEGER DEFAULT 0);`;
    await this.db.execute(customersTable);
    await this.db.execute(transactionsTable);
    
    // Migration: Add deleted and synced columns if they don't exist
    try {
      const tableInfo = await this.db.query(`PRAGMA table_info(customers);`);
      const columns = tableInfo.values || [];
      
      const hasDeleted = columns.some((col: any) => col.name === 'deleted');
      if (!hasDeleted) {
        await this.db.execute(`ALTER TABLE customers ADD COLUMN deleted INTEGER DEFAULT 0;`);
        console.log('Migration: Added deleted column to customers');
      }

      const hasSynced = columns.some((col: any) => col.name === 'synced');
      if (!hasSynced) {
        await this.db.execute(`ALTER TABLE customers ADD COLUMN synced INTEGER DEFAULT 0;`);
        await this.db.execute(`UPDATE customers SET synced = 1;`); // Assume existing are synced
        console.log('Migration: Added synced column to customers');
      }
    } catch (e) { console.error('Migration failed for customers', e); }
    
    try {
      const tableInfo = await this.db.query(`PRAGMA table_info(transactions);`);
      const hasDeleted = (tableInfo.values || []).some((col: any) => col.name === 'deleted');
      if (!hasDeleted) {
        await this.db.execute(`ALTER TABLE transactions ADD COLUMN deleted INTEGER DEFAULT 0;`);
        console.log('Migration: Added deleted column to transactions');
      }
    } catch (e) { console.error('Migration failed for transactions', e); }
  }

  async addCustomer(name: string, phone: string): Promise<Customer> {
    const customer: Customer = { id: uuidv4(), name, phone, createdAt: new Date().toISOString(), synced: 0 };
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      await this.db.run('INSERT INTO customers (id, userId, name, phone, createdAt, synced) VALUES (?, ?, ?, ?, ?, 0)', [customer.id, this.currentUserId, customer.name, customer.phone, customer.createdAt]);
      if (Capacitor.getPlatform() === 'web') this.sqlite.saveToStore(this.dbName).catch(e => console.warn('Save failed', e));
      console.log('[DB] Customer added to SQLite:', customer.id);
      return customer;
    } catch (e) {
      this.useFallback = true;
      this.initFallback();
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      const fallbackCustomer = { ...customer, userId: this.currentUserId };
      customers.push(fallbackCustomer);
      localStorage.setItem('customers', JSON.stringify(customers));
      console.log('[DB] Customer added to Fallback:', customer.id);
      return customer;
    }
  }

  async getCustomers(): Promise<Customer[]> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      const query = `SELECT c.*, (SELECT TOTAL(CASE WHEN t.type = 'debt' THEN t.amount ELSE -t.amount END) FROM transactions t WHERE t.customerId = c.id AND t.userId = ? AND t.deleted = 0) as balance FROM customers c WHERE c.userId = ? AND c.deleted = 0 ORDER BY c.name ASC`;
      const result = await this.db.query(query, [this.currentUserId, this.currentUserId]);
      return result.values || [];
    } catch (e) {
      this.useFallback = true;
    const customers = JSON.parse(localStorage.getItem('customers') || '[]');
    const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
    return customers
      .filter((c: any) => c.userId === this.currentUserId && !c.deleted)
      .map((c: any) => ({
        ...c,
        balance: transactions
          .filter((t: any) => t.customerId === c.id && t.userId === this.currentUserId && !t.deleted)
          .reduce((acc: number, t: any) => t.type === 'debt' ? acc + t.amount : acc - t.amount, 0)
      }));
    }
  }

  async getCustomerById(id: string): Promise<Customer | null> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      const result = await this.db.query('SELECT * FROM customers WHERE id = ? AND userId = ? AND deleted = 0', [id, this.currentUserId]);
      return result.values && result.values.length > 0 ? result.values[0] : null;
    } catch (e) {
      this.useFallback = true;
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      return customers.find((c: any) => c.id === id && c.userId === this.currentUserId) || null;
    }
  }

  async importCustomer(data: any, userId: string): Promise<void> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      await this.db.run('INSERT OR IGNORE INTO customers (id, userId, name, phone, createdAt, synced) VALUES (?, ?, ?, ?, ?, 1)', [data.id, userId, data.name, data.phone, data.createdAt]);
      if (Capacitor.getPlatform() === 'web') this.sqlite.saveToStore(this.dbName).catch(e => console.warn('Save failed', e));
    } catch (e) {
      this.useFallback = true;
      this.initFallback();
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      if (!customers.find((c: any) => c.id === data.id)) {
        customers.push({ ...data, userId: userId, synced: 1 });
        localStorage.setItem('customers', JSON.stringify(customers));
      }
      this.notify();
    }
  }

  async importTransaction(data: any, userId: string): Promise<void> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      await this.db.run('INSERT OR IGNORE INTO transactions (id, userId, customerId, type, amount, description, createdAt, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [data.id, userId, data.customerId, data.type, data.amount, data.description, data.createdAt, 1]);
      if (Capacitor.getPlatform() === 'web') this.sqlite.saveToStore(this.dbName).catch(e => console.warn('Save failed', e));
    } catch (e) {
      this.useFallback = true;
      this.initFallback();
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      if (!transactions.find((t: any) => t.id === data.id)) {
        transactions.push({ ...data, userId: userId, synced: 1 });
        localStorage.setItem('transactions', JSON.stringify(transactions));
      }
      this.notify();
    }
  }

  async addTransaction(customerId: string, type: 'debt' | 'payment', amount: number, description: string): Promise<Transaction> {
    const transaction: Transaction = { id: uuidv4(), customerId, type, amount, description, createdAt: new Date().toISOString(), synced: 0 };
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      const query = 'INSERT INTO transactions (id, userId, customerId, type, amount, description, createdAt, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?)';
      await this.db.run(query, [transaction.id, this.currentUserId, transaction.customerId, transaction.type, transaction.amount, transaction.description, transaction.createdAt, transaction.synced]);
      if (Capacitor.getPlatform() === 'web') this.sqlite.saveToStore(this.dbName).catch(e => console.warn('Save failed', e));
      return transaction;
    } catch (e) {
      console.warn('Transaction failed, using fallback', e);
      this.useFallback = true;
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      const fallbackTx = { ...transaction, userId: this.currentUserId };
      transactions.push(fallbackTx);
      localStorage.setItem('transactions', JSON.stringify(transactions));
      return transaction;
    }
  }

  async getTransactions(customerId: string): Promise<Transaction[]> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      const result = await this.db.query('SELECT * FROM transactions WHERE customerId = ? AND userId = ? AND deleted = 0 ORDER BY createdAt DESC', [customerId, this.currentUserId]);
      return result.values || [];
    } catch (e) {
      this.useFallback = true;
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      return transactions
        .filter((t: any) => t.customerId === customerId && t.userId === this.currentUserId && !t.deleted)
        .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
  }

  async getAllTransactions(): Promise<Transaction[]> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      const result = await this.db.query('SELECT * FROM transactions WHERE userId = ? AND deleted = 0', [this.currentUserId]);
      return result.values || [];
    } catch (e) {
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      return transactions.filter((t: any) => t.userId === this.currentUserId && !t.deleted);
    }
  }

  async getUnsyncedTransactions(): Promise<Transaction[]> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      const result = await this.db.query('SELECT * FROM transactions WHERE synced = 0 AND userId = ? AND deleted = 0', [this.currentUserId]);
      return result.values || [];
    } catch (e) {
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      return transactions.filter((t: any) => t.synced === 0 && t.userId === this.currentUserId);
    }
  }

  async markAsSynced(ids: string[]) {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      await this.db.run(`UPDATE transactions SET synced = 1 WHERE id IN (${ids.map(() => '?').join(',')}) AND userId = ?`, [...ids, this.currentUserId]);
      if (Capacitor.getPlatform() === 'web') this.sqlite.saveToStore(this.dbName).catch(e => console.warn('Save failed', e));
    } catch (e) {
      this.useFallback = true;
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      transactions.forEach((t: any) => { if (ids.includes(t.id) && t.userId === this.currentUserId) t.synced = 1; });
      localStorage.setItem('transactions', JSON.stringify(transactions));
    }
  }

  async markCustomersAsSynced(ids: string[]) {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      await this.db.run(`UPDATE customers SET synced = 1 WHERE id IN (${ids.map(() => '?').join(',')}) AND userId = ?`, [...ids, this.currentUserId]);
      if (Capacitor.getPlatform() === 'web') this.sqlite.saveToStore(this.dbName).catch(e => console.warn('Save failed', e));
    } catch (e) {
      this.useFallback = true;
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      customers.forEach((c: any) => { if (ids.includes(c.id) && c.userId === this.currentUserId) c.synced = 1; });
      localStorage.setItem('customers', JSON.stringify(customers));
    }
  }

  async getSummary() {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      
      const resC = await this.db.query('SELECT COUNT(*) as count FROM customers WHERE userId = ? AND deleted = 0', [this.currentUserId]);
      const resD = await this.db.query("SELECT SUM(amount) as total FROM transactions WHERE type = 'debt' AND userId = ? AND deleted = 0", [this.currentUserId]);
      const resP = await this.db.query("SELECT SUM(amount) as total FROM transactions WHERE type = 'payment' AND userId = ? AND deleted = 0", [this.currentUserId]);
      
      const totalCustomers = resC.values?.[0]?.count || 0;
      const totalDebt = resD.values?.[0]?.total || 0;
      const totalPayments = resP.values?.[0]?.total || 0;

      console.log('--- DATA LOADED FROM SQLITE ---');
      return {
        totalCustomers: Number(totalCustomers),
        totalDebt: Number(totalDebt),
        totalPayments: Number(totalPayments)
      };
    } catch (e) {
      console.warn('--- DATA LOADED FROM FALLBACK ---', e);
      this.useFallback = true;
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      const userTxs = transactions.filter((t: any) => t.userId === this.currentUserId && !t.deleted);

      return {
        totalCustomers: customers.filter((c: any) => c.userId === this.currentUserId && !c.deleted).length,
        totalDebt: userTxs.filter((t: any) => t.type === 'debt').reduce((acc: number, t: any) => acc + t.amount, 0),
        totalPayments: userTxs.filter((t: any) => t.type === 'payment').reduce((acc: number, t: any) => acc + t.amount, 0)
      };
    }
  }

  async deleteCustomer(id: string): Promise<void> {
    console.log('[DB] Deleting customer:', id);
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      
      // 1. Mark as deleted locally (soft delete for safety)
      await this.db.run('UPDATE transactions SET deleted = 1, synced = 0 WHERE customerId = ? AND userId = ?', [id, this.currentUserId]);
      await this.db.run('UPDATE customers SET deleted = 1 WHERE id = ? AND userId = ?', [id, this.currentUserId]);
      if (Capacitor.getPlatform() === 'web') await this.sqlite.saveToStore(this.dbName);
      
      this.notify();
    } catch (e) {
      console.warn('[DB] Soft delete failed, trying fallback:', e);
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      
      customers.forEach((c: any) => { if (c.id === id) c.deleted = 1; });
      transactions.forEach((t: any) => { if (t.customerId === id) t.deleted = 1; });
      
      localStorage.setItem('customers', JSON.stringify(customers));
      localStorage.setItem('transactions', JSON.stringify(transactions));
      
      this.notify();
    }
  }

  async getDeletedCustomers(): Promise<any[]> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      const result = await this.db.query('SELECT id FROM customers WHERE deleted = 1 AND userId = ?', [this.currentUserId]);
      return result.values || [];
    } catch (e) {
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      return customers.filter((c: any) => c.deleted === 1 && c.userId === this.currentUserId);
    }
  }

  async getDeletedTransactions(): Promise<any[]> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      const result = await this.db.query('SELECT id FROM transactions WHERE deleted = 1 AND userId = ?', [this.currentUserId]);
      return result.values || [];
    } catch (e) {
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      return transactions.filter((t: any) => t.deleted === 1 && t.userId === this.currentUserId);
    }
  }

  async hardDeleteCustomer(id: string) {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      await this.db.run('DELETE FROM customers WHERE id = ?', [id]);
      if (Capacitor.getPlatform() === 'web') await this.sqlite.saveToStore(this.dbName);
      this.notify();
    } catch (e) {
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      const initialCount = customers.length;
      const filtered = customers.filter((c: any) => c.id !== id);
      localStorage.setItem('customers', JSON.stringify(filtered));
      console.log(`[DB] Hard delete fallback: ${id}. Initial: ${initialCount}, Final: ${filtered.length}`);
      this.notify();
    }
  }

  async hardDeleteTransaction(id: string) {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      await this.db.run('DELETE FROM transactions WHERE id = ?', [id]);
      if (Capacitor.getPlatform() === 'web') await this.sqlite.saveToStore(this.dbName);
      this.notify();
    } catch (e) {
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      const initialCount = transactions.length;
      const filtered = transactions.filter((t: any) => t.id !== id);
      localStorage.setItem('transactions', JSON.stringify(filtered));
      console.log(`[DB] Hard delete transaction fallback: ${id}. Initial: ${initialCount}, Final: ${filtered.length}`);
      this.notify();
    }
  }

  async clearAllData() {
    try {
      if (this.db) {
        await this.db.execute('DELETE FROM transactions');
        await this.db.execute('DELETE FROM customers');
        if (Capacitor.getPlatform() === 'web') {
          await this.sqlite.saveToStore(this.dbName);
        }
      }
    } catch (e) {
      console.warn('SQLite clear failed, trying fallback clear', e);
    }
    localStorage.removeItem('customers');
    localStorage.removeItem('transactions');
    console.log('All data cleared');
  }

}

export const dbService = new DatabaseService();
