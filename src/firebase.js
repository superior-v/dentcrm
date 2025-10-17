import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { getStorage, connectStorageEmulator } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyDI1mfn2yimYiY2maJ9yEt08JephI-eqgs",
  authDomain: "jayadentalclinic-177f9.firebaseapp.com",
  projectId: "jayadentalclinic-177f9",
  storageBucket: "jayadentalclinic-177f9.firebasestorage.app",
  messagingSenderId: "1067198094673",
  appId: "1:1067198094673:web:ae305563d334650ee1c770",
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

// Environment detection
const isDevelopment = process.env.NODE_ENV === 'development' || 
                     import.meta.env.DEV ||
                     window.location.hostname === 'localhost' ||
                     window.location.hostname === '127.0.0.1';

// Force production mode (comment out to re-enable emulators)
const USE_EMULATORS = false; // Set to true to use emulators

if (isDevelopment && USE_EMULATORS) {
  let firestoreConnected = false;
  let storageConnected = false;

  // Connect to Firestore emulator
  try {
    connectFirestoreEmulator(db, '127.0.0.1', 8085);
    firestoreConnected = true;
    console.log('🔥 Connected to Firestore emulator (127.0.0.1:8085)');
  } catch (error) {
    if (error.code === 'firestore/failed-precondition') {
      firestoreConnected = true;
      console.log('🔥 Firestore emulator already connected');
    } else {
      console.warn('Firestore emulator connection failed:', error.message);
    }
  }
  
  // Connect to Storage emulator
  try {
    connectStorageEmulator(storage, '127.0.0.1', 9199);
    storageConnected = true;
    console.log('📁 Connected to Storage emulator (127.0.0.1:9199)');
  } catch (error) {
    if (error.code === 'storage/failed-precondition') {
      storageConnected = true;
      console.log('📁 Storage emulator already connected');
    } else {
      console.warn('Storage emulator connection failed:', error.message);
    }
  }

  console.log('🚀 Firebase configured for DEVELOPMENT mode (Emulators)');
  console.log(`   Firestore: ${firestoreConnected ? '✅' : '❌'}`);
  console.log(`   Storage: ${storageConnected ? '✅' : '❌'}`);
} else {
  console.log('🌐 Firebase configured for PRODUCTION mode');
  console.log('   Firestore: ✅ Production');
  console.log('   Storage: ✅ Production');  
  console.log('   Functions: ✅ Production (deployed)');
}