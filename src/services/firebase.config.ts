import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

// These should be replaced with real config from the user
const firebaseConfig = {
  apiKey: "AIzaSyABD5az8qbG2kIm-D7x0Ux_KKFS32FxoZk",
  authDomain: "safegreen-system.firebaseapp.com",
  projectId: "safegreen-system",
  storageBucket: "safegreen-system.firebasestorage.app",
  messagingSenderId: "766927991430",
  appId: "1:766927991430:web:26dbd10cf134056d34d707"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
