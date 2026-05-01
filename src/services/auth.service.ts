import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut,
  signInWithPopup,
  signInWithRedirect,
  User,
  onAuthStateChanged,
  updateProfile
} from 'firebase/auth';
import { auth, googleProvider } from './firebase.config';
import { Capacitor } from '@capacitor/core';

class AuthService {
  async loginWithEmail(email: string, pass: string): Promise<User> {
    const cred = await signInWithEmailAndPassword(auth, email, pass);
    return cred.user;
  }

  async registerWithEmail(email: string, pass: string, name: string): Promise<User> {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    await updateProfile(cred.user, { displayName: name });
    return cred.user;
  }

  async loginWithGoogle(): Promise<User | void> {
    const isNative = Capacitor.isNativePlatform();
    
    if (isNative) {
      // Popups are often blocked in mobile webviews/apps
      return await signInWithRedirect(auth, googleProvider);
    } else {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    }
  }

  async logout(): Promise<void> {
    await signOut(auth);
  }

  onAuthStateChanged(callback: (user: User | null) => void) {
    return onAuthStateChanged(auth, callback);
  }

  getCurrentUser(): User | null {
    return auth.currentUser;
  }
}

export const authService = new AuthService();
