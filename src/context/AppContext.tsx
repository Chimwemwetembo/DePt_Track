import React, { createContext, useContext, useEffect, useState } from 'react';
import { dbService } from '../services/db.service';
import { syncService } from '../services/sync.service';
import { authService } from '../services/auth.service';
import { User, getRedirectResult } from 'firebase/auth';
import { auth } from '../services/firebase.config';

interface AppContextType {
  isInitialized: boolean;
  isOnline: boolean;
  currentUser: User | null;
  authLoading: boolean;
  sync: () => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isInitialized, setIsInitialized] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // 1. Listen for Auth Changes
  useEffect(() => {
    // Handle redirect result (important for mobile)
    getRedirectResult(auth).catch(err => {
      console.error('Redirect login error', err);
    });

    const unsubscribe = authService.onAuthStateChanged((user) => {
      setCurrentUser(user);
      setAuthLoading(false);
      
      if (!user) {
        setIsInitialized(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // 2. Initialize DB only when user is logged in
  useEffect(() => {
    let isMounted = true;
    
    const init = async () => {
      if (!currentUser) return; // Wait for login

      try {
        await Promise.race([
          (async () => {
            try { await dbService.initialize(currentUser.uid); } catch (e) { console.error('DB Init Error', e); }
            try { await syncService.initialize(currentUser.uid); } catch (e) { console.error('Sync Init Error', e); }
          })(),
          new Promise(resolve => setTimeout(resolve, 5000))
        ]);
      } catch (e) {
        console.error('Initialization error', e);
      } finally {
        if (isMounted) {
          setIsInitialized(true);
          try {
            setIsOnline(syncService.getConnectivityStatus());
          } catch(e) {}
        }
      }
    };

    if (currentUser && !isInitialized) {
      init();
    }
    
    return () => { isMounted = false; };
  }, [currentUser, isInitialized]);

  const sync = async () => {
    if (currentUser) {
      await syncService.sync();
    }
  };

  const logout = async () => {
    // Removed dbService.clearAllData() per user request. Data is securely isolated by userId.
    await authService.logout();
  };

  return (
    <AppContext.Provider value={{ isInitialized, isOnline, currentUser, authLoading, sync, logout }}>
      {children}
    </AppContext.Provider>
  );
};

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};
