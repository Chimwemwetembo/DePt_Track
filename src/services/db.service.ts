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
    const customersTable = `CREATE TABLE IF NOT EXISTS customers (id TEXT PRIMARY KEY, userId TEXT, name TEXT, phone TEXT, createdAt TEXT);`;
    const transactionsTable = `CREATE TABLE IF NOT EXISTS transactions (id TEXT PRIMARY KEY, userId TEXT, customerId TEXT, type TEXT, amount REAL, description TEXT, createdAt TEXT, synced INTEGER DEFAULT 0);`;
    await this.db.execute(customersTable);
    await this.db.execute(transactionsTable);
  }

  async addCustomer(name: string, phone: string): Promise<Customer> {
    const customer: Customer = { id: uuidv4(), name, phone, createdAt: new Date().toISOString() };
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      await this.db.run('INSERT INTO customers (id, userId, name, phone, createdAt) VALUES (?, ?, ?, ?, ?)', [customer.id, this.currentUserId, customer.name, customer.phone, customer.createdAt]);
      if (Capacitor.getPlatform() === 'web') this.sqlite.saveToStore(this.dbName).catch(e => console.warn('Save failed', e));
      return customer;
    } catch (e) {
      this.useFallback = true;
      this.initFallback();
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      const fallbackCustomer = { ...customer, userId: this.currentUserId };
      customers.push(fallbackCustomer);
      localStorage.setItem('customers', JSON.stringify(customers));
      return customer;
    }
  }

  async getCustomers(): Promise<Customer[]> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      const query = `SELECT c.*, (SELECT TOTAL(CASE WHEN t.type = 'debt' THEN t.amount ELSE -t.amount END) FROM transactions t WHERE t.customerId = c.id AND t.userId = ?) as balance FROM customers c WHERE c.userId = ? ORDER BY c.name ASC`;
      const result = await this.db.query(query, [this.currentUserId, this.currentUserId]);
      return result.values || [];
    } catch (e) {
      this.useFallback = true;
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      return customers
        .filter((c: any) => c.userId === this.currentUserId)
        .map((c: any) => ({
          ...c,
          balance: transactions
            .filter((t: any) => t.customerId === c.id && t.userId === this.currentUserId)
            .reduce((acc: number, t: any) => t.type === 'debt' ? acc + t.amount : acc - t.amount, 0)
        }));
    }
  }

  async getCustomerById(id: string): Promise<Customer | null> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      const result = await this.db.query('SELECT * FROM customers WHERE id = ? AND userId = ?', [id, this.currentUserId]);
      return result.values && result.values.length > 0 ? result.values[0] : null;
    } catch (e) {
      this.useFallback = true;
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      return customers.find((c: any) => c.id === id && c.userId === this.currentUserId) || null;
    }
  }

  async importCustomer(data: any): Promise<void> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      await this.db.run('INSERT OR IGNORE INTO customers (id, userId, name, phone, createdAt) VALUES (?, ?, ?, ?, ?)', [data.id, this.currentUserId, data.name, data.phone, data.createdAt]);
      if (Capacitor.getPlatform() === 'web') this.sqlite.saveToStore(this.dbName).catch(e => console.warn('Save failed', e));
    } catch (e) {
      this.useFallback = true;
      this.initFallback();
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      if (!customers.find((c: any) => c.id === data.id)) {
        customers.push({ ...data, userId: this.currentUserId });
        localStorage.setItem('customers', JSON.stringify(customers));
      }
    }
  }

  async importTransaction(data: any): Promise<void> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      await this.db.run('INSERT OR IGNORE INTO transactions (id, userId, customerId, type, amount, description, createdAt, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [data.id, this.currentUserId, data.customerId, data.type, data.amount, data.description, data.createdAt, 1]);
      if (Capacitor.getPlatform() === 'web') this.sqlite.saveToStore(this.dbName).catch(e => console.warn('Save failed', e));
    } catch (e) {
      this.useFallback = true;
      this.initFallback();
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      if (!transactions.find((t: any) => t.id === data.id)) {
        transactions.push({ ...data, userId: this.currentUserId, synced: 1 });
        localStorage.setItem('transactions', JSON.stringify(transactions));
      }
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
      const result = await this.db.query('SELECT * FROM transactions WHERE customerId = ? AND userId = ? ORDER BY createdAt DESC', [customerId, this.currentUserId]);
      return result.values || [];
    } catch (e) {
      this.useFallback = true;
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      return transactions
        .filter((t: any) => t.customerId === customerId && t.userId === this.currentUserId)
        .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
  }

  async getUnsyncedTransactions(): Promise<Transaction[]> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      const result = await this.db.query('SELECT * FROM transactions WHERE synced = 0 AND userId = ?', [this.currentUserId]);
      return result.values || [];
    } catch (e) {
      this.useFallback = true;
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

  async getSummary() {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      
      const resC = await this.db.query('SELECT COUNT(*) as count FROM customers WHERE userId = ?', [this.currentUserId]);
      const resD = await this.db.query("SELECT SUM(amount) as total FROM transactions WHERE type = 'debt' AND userId = ?", [this.currentUserId]);
      const resP = await this.db.query("SELECT SUM(amount) as total FROM transactions WHERE type = 'payment' AND userId = ?", [this.currentUserId]);
      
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
      const userTxs = transactions.filter((t: any) => t.userId === this.currentUserId);

      return {
        totalCustomers: customers.filter((c: any) => c.userId === this.currentUserId).length,
        totalDebt: userTxs.filter((t: any) => t.type === 'debt').reduce((acc: number, t: any) => acc + t.amount, 0),
        totalPayments: userTxs.filter((t: any) => t.type === 'payment').reduce((acc: number, t: any) => acc + t.amount, 0)
      };
    }
  }

  async deleteCustomer(id: string): Promise<void> {
    try {
      if (this.useFallback || !this.db) throw new Error('Using fallback');
      // Delete all transactions for this customer
      await this.db.run('DELETE FROM transactions WHERE customerId = ? AND userId = ?', [id, this.currentUserId]);
      // Delete the customer
      await this.db.run('DELETE FROM customers WHERE id = ? AND userId = ?', [id, this.currentUserId]);
      if (Capacitor.getPlatform() === 'web') this.sqlite.saveToStore(this.dbName).catch(e => console.warn('Save failed', e));
    } catch (e) {
      console.warn('Delete customer failed, using fallback', e);
      this.useFallback = true;
      // Remove from fallback storage
      const customers = JSON.parse(localStorage.getItem('customers') || '[]');
      const transactions = JSON.parse(localStorage.getItem('transactions') || '[]');
      const updatedCustomers = customers.filter((c: any) => !(c.id === id && c.userId === this.currentUserId));
      const updatedTransactions = transactions.filter((t: any) => !(t.customerId === id && t.userId === this.currentUserId));
      localStorage.setItem('customers', JSON.stringify(updatedCustomers));
      localStorage.setItem('transactions', JSON.stringify(updatedTransactions));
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
